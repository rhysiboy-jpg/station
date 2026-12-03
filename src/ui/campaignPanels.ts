// The campaign's launches and jobs: the launch list and planner, and the job
// queue. Buttons are handled by delegation on each container, so the panels
// can be patched in place every frame without losing clicks.
import {
  EQUIPMENT_COSTS,
  EQUIPMENT_TYPES,
  launchPrice,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_VEHICLES,
  manifestMass,
  moduleUnlocked,
  MODULE_COSTS,
  dockingPortsFreeAt,
  isSpacecraft,
  needsDockingPort,
  MODULE_TYPES,
  TICKS_PER_ORBIT,
  type Command,
  type EquipmentTypeId,
  type JobReport,
  type UnlockId,
  type LaunchVehicleId,
  type Manifest,
  type ModuleTypeId,
  type Station,
  stationReadings,
} from "../sim";
import { contractCards, money, type CardAction, type CardLine, type ContractCard } from "./contractCards";
import { patch } from "./patch";

const METHOD_KEY = "orbitwright.externalMethod";

/** How external work is done, once the robotic arm is developed: a per-browser choice. */
export function externalMethod(station: Station): "arm" | undefined {
  if (!station.campaign?.developed.includes("robotic-arm")) return undefined;
  try {
    return localStorage.getItem(METHOD_KEY) === "arm" ? "arm" : undefined;
  } catch {
    return undefined;
  }
}

function setExternalMethod(method: "arm" | "spacewalk"): void {
  try {
    localStorage.setItem(METHOD_KEY, method);
  } catch {
    // Storage blocked: the choice just won't be remembered.
  }
}

export interface CampaignActions {
  /** Runs a command; returns whether it was accepted. */
  run(command: Command): boolean;
  current(): Station;
  changed(): void;
  /** Pick a port for an arrived module: the placement preview, then a click docks it. */
  dock(arrivalId: number, module: ModuleTypeId): void;
  /** Reopens a crew decision's pop-up. */
  decide(decisionId: number): void;
}

const orbitOfTick = (tick: number) => Math.floor(tick / TICKS_PER_ORBIT) + 1;
const SUPPLY_STEP = 10;

function render(el: HTMLElement, html: string): void {
  const next = document.createElement("div");
  next.innerHTML = html;
  if (!patch(el, next)) el.replaceChildren(...next.childNodes);
}

/** The planner's draft: a new order, or changes to an existing one. */
interface Draft {
  launchId: number | null;
  vehicle: LaunchVehicleId;
  window: number;
  manifest: Manifest;
  /** What the planner dropped from the launch, and why, since the last change. */
  note?: string;
}

/**
 * When a launch happens, drawn as a line from now: waiting for its window, then
 * in transit, then arrival. Low Earth orbit's frequent windows keep the wait short.
 */
function timeline(now: number, liftoff: number, arrival: number): string {
  const span = Math.max(1, arrival - now);
  const at = (tick: number) => `${(((tick - now) / span) * 100).toFixed(1)}%`;
  return (
    `<div class="timeline" aria-label="Launch timeline">` +
    `<div class="timeline-bar"><span class="wait" style="width:${at(liftoff)}"></span><span class="transit" style="left:${at(liftoff)};width:calc(100% - ${at(liftoff)})"></span></div>` +
    `<div class="timeline-labels"><span>Now · orbit ${orbitOfTick(now)}</span><span style="left:${at(liftoff)}">Lifts off · ${orbitOfTick(liftoff)}</span><span>Arrives · ${orbitOfTick(arrival)}</span></div>` +
    `</div>`
  );
}

/** A job in player terms: "Install antenna", "Hook up lab". */
export function describeJob(job: JobReport, moduleName: string): string {
  if (job.kind === "hook-up") return `Hook up ${moduleName}`;
  if (job.kind === "unload") return `Unload ${moduleName}`;
  const equipment = job.equipment ? EQUIPMENT_TYPES[job.equipment].name.toLowerCase() : "equipment";
  return `${job.kind === "install" ? "Install" : "Remove"} ${equipment}`;
}

export function bindCampaignPanels(actions: CampaignActions): { render(station: Station): void } {
  const launchesEl = document.getElementById("launches") as HTMLElement;
  const jobsEl = document.getElementById("jobs") as HTMLElement;
  const developmentEl = document.getElementById("development") as HTMLElement;
  developmentEl.addEventListener("click", (e) => {
    const id = (e.target as Element).closest<HTMLButtonElement>("[data-develop]")?.dataset.develop;
    if (id) actions.run({ type: "develop", unlock: id as UnlockId });
  });
  jobsEl.addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    if (select.dataset.method === undefined) return;
    setExternalMethod(select.value === "arm" ? "arm" : "spacewalk");
    actions.changed();
  });
  const contractsEl = document.getElementById("contracts") as HTMLElement;
  /** The commands the contracts window's buttons send, by their data-action index. */
  let cardCommands: Command[] = [];
  contractsEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    // Each button sends the command its card gave it.
    const command = button.dataset.action === undefined ? undefined : cardCommands[Number(button.dataset.action)];
    if (command) actions.run(command);
  });
  // Choosing the rack an experiment runs in ("" pauses it).
  contractsEl.addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    if (select.dataset.experiment === undefined) return;
    const [moduleId, slot] = select.value.split(":").map(Number);
    actions.run({
      type: "assign-experiment",
      contractId: Number(select.dataset.experiment),
      rack: select.value && moduleId !== undefined && slot !== undefined ? { moduleId, slot } : null,
    });
  });
  const planner = document.getElementById("planner") as HTMLElement;
  const body = document.getElementById("planner-body") as HTMLElement;
  const confirm = document.getElementById("planner-confirm") as HTMLButtonElement;
  let draft: Draft | null = null;

  const openPlanner = (next: Draft) => {
    draft = next;
    planner.hidden = false;
    actions.changed();
  };
  const closePlanner = () => {
    draft = null;
    planner.hidden = true;
    actions.changed();
  };

  launchesEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    const c = stationReadings(actions.current()).campaign;
    if (!button || !c) return;
    if (button.dataset.plan !== undefined) {
      openPlanner({ launchId: null, vehicle: "light-cargo", window: c.windows[0] ?? 0, manifest: { equipment: {}, food: 0, water: 0 } });
    }
    const id = Number(button.dataset.launch);
    const launch = c.launches.find((l) => l.id === id);
    if (button.dataset.change !== undefined && launch) {
      openPlanner({ launchId: id, vehicle: launch.vehicle, window: launch.window, manifest: structuredClone(launch.manifest) });
    }
    if (button.dataset.cancel !== undefined && launch) actions.run({ type: "cancel-launch", launchId: id });
    const arrival = c.arrivals.find((a) => a.id === Number(button.dataset.dock));
    if (arrival) actions.dock(arrival.id, arrival.module);
    if (button.dataset.decide !== undefined) actions.decide(Number(button.dataset.decide));
  });

  body.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button || !draft) return;
    const step = Number(button.dataset.step);
    const item = button.dataset.item;
    delete draft.note;
    if (item === "crew") {
      const crew = Math.max(0, (draft.manifest.crew ?? 0) + step);
      if (crew > 0) draft.manifest.crew = crew;
      else delete draft.manifest.crew;
    } else if (item === "food" || item === "water") draft.manifest[item] = Math.max(0, draft.manifest[item] + step * SUPPLY_STEP);
    else if (item) {
      const id = item as EquipmentTypeId;
      draft.manifest.equipment[id] = Math.max(0, (draft.manifest.equipment[id] ?? 0) + step);
    }
    actions.changed();
  });
  body.addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    if (!draft) return;
    delete draft.note;
    if (select.dataset.field === "vehicle") {
      draft.vehicle = select.value as LaunchVehicleId;
      const vehicle = LAUNCH_VEHICLES[draft.vehicle];
      const dropped: string[] = [];
      if (!vehicle.carriesModule && draft.manifest.module) {
        dropped.push(`the ${MODULE_TYPES[draft.manifest.module].name.toLowerCase()}`);
        delete draft.manifest.module;
      }
      if (vehicle.seats === 0 && draft.manifest.crew) {
        dropped.push(draft.manifest.crew === 1 ? "1 crew member" : `${draft.manifest.crew} crew`);
        delete draft.manifest.crew;
      }
      if (vehicle.seats === 0) delete draft.manifest.rotation;
      if (dropped.length > 0) draft.note = `Took off ${dropped.join(" and ")}: the ${vehicle.name.toLowerCase()} can't carry ${dropped.length > 1 ? "them" : "it"}.`;
    }
    if (select.dataset.field === "rotation") {
      if ((select as unknown as HTMLInputElement).checked) draft.manifest.rotation = true;
      else delete draft.manifest.rotation;
    }
    if (select.dataset.field === "window") draft.window = Number(select.value);
    if (select.dataset.field === "module") {
      if (select.value) draft.manifest.module = select.value as ModuleTypeId;
      else delete draft.manifest.module;
    }
    actions.changed();
  });
  confirm.addEventListener("click", () => {
    if (!draft) return;
    const command: Command =
      draft.launchId === null
        ? { type: "order-launch", vehicle: draft.vehicle, window: draft.window, manifest: draft.manifest }
        : { type: "change-launch", launchId: draft.launchId, vehicle: draft.vehicle, window: draft.window, manifest: draft.manifest };
    if (actions.run(command)) closePlanner();
  });
  document.getElementById("planner-cancel")?.addEventListener("click", closePlanner);

  jobsEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    const jobId = Number(button.dataset.job);
    if (button.dataset.cancelJob !== undefined) actions.run({ type: "cancel-job", jobId });
    if (button.dataset.to !== undefined) actions.run({ type: "move-job", jobId, to: Number(button.dataset.to) });
  });

  function renderPlanner(station: Station): void {
    const c = stationReadings(station).campaign;
    if (!draft || !c) {
      if (!planner.hidden) closePlanner();
      return;
    }
    // A window that has passed while planning moves to the soonest one.
    if (!c.windows.includes(draft.window)) draft.window = c.windows[0] ?? draft.window;
    const vehicle = LAUNCH_VEHICLES[draft.vehicle];
    const mass = manifestMass(draft.manifest);
    const price = launchPrice(draft.vehicle, draft.manifest);
    const paid = draft.launchId === null ? 0 : (c.launches.find((l) => l.id === draft?.launchId)?.paid ?? 0);
    const after = c.money + paid - price;
    const row = (item: string, name: string, count: string, note: string) =>
      `<li><span>${name} <small>${note}</small></span><span class="stepper">` +
      `<button type="button" data-item="${item}" data-step="-1" aria-label="Fewer: ${name}">−</button>${count}` +
      `<button type="button" data-item="${item}" data-step="1" aria-label="More: ${name}">+</button></span></li>`;
    const html: string[] = [
      `<label class="setting">Vehicle <select data-field="vehicle">` +
        (Object.keys(LAUNCH_VEHICLES) as LaunchVehicleId[])
          .map((id) => `<option value="${id}"${id === draft?.vehicle ? " selected" : ""}>${LAUNCH_VEHICLES[id].name} · ${LAUNCH_VEHICLES[id].massLimit} kg · ${money(LAUNCH_VEHICLES[id].price)}</option>`)
          .join("") +
        `</select></label>`,
      `<label class="setting">Window <select data-field="window">` +
        c.windows.map((w) => `<option value="${w}"${w === draft?.window ? " selected" : ""}>Orbit ${orbitOfTick(w)}</option>`).join("") +
        `</select></label>`,
      `<label class="setting">Module <select data-field="module"${vehicle.carriesModule ? "" : " disabled title=\"This vehicle can't carry a module\""}>` +
        `<option value=""${draft.manifest.module ? "" : " selected"}>None</option>` +
        (Object.keys(MODULE_TYPES) as ModuleTypeId[])
          .filter((id) => MODULE_TYPES[id].orderable)
          .map((id) => {
            const open = moduleUnlocked(station, id);
            return `<option value="${id}"${id === draft?.manifest.module ? " selected" : ""}${open ? "" : " disabled"}>${MODULE_TYPES[id].name}${open ? ` · ${MODULE_COSTS[id].mass} kg · ${money(MODULE_COSTS[id].price)}` : " (not unlocked)"}</option>`;
          })
          .join("") +
        `</select></label>`,
      ...(draft.note ? [`<p class="hint" role="status">${draft.note}</p>`] : []),
      // Crew rotation is hidden until a later chapter gives crew a reason to go home (long-stay effects).
      `<ul class="manifest">`,
      ...(Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).map((id) =>
        row(id, EQUIPMENT_TYPES[id].name, String(draft?.manifest.equipment[id] ?? 0), `${EQUIPMENT_COSTS[id].mass} kg · ${money(EQUIPMENT_COSTS[id].price)}`),
      ),
      ...(vehicle.seats > 0 ? [row("crew", "Crew", String(draft.manifest.crew ?? 0), `up to ${vehicle.seats}; their capsule stays as an escape vehicle`)] : []),
      row("food", "Food", `${draft.manifest.food} kg`, `±${SUPPLY_STEP} kg`),
      row("water", "Water", `${draft.manifest.water} kg`, `±${SUPPLY_STEP} kg`),
      `</ul>`,
      `<dl class="totals">`,
      `<dt>Mass</dt><dd class="${mass > vehicle.massLimit ? "bad" : ""}">${Math.round(mass)} / ${vehicle.massLimit} kg</dd>`,
      `<dt>Price</dt><dd>${money(price)}${paid > 0 ? ` <small>(${money(paid)} already paid)</small>` : ""}</dd>`,
      `<dt>Money after</dt><dd class="${after < 0 ? "bad" : ""}">${money(after)}</dd>`,
      `<dt>Arrives</dt><dd>orbit ${orbitOfTick(draft.window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT)}</dd>`,
      ...(needsDockingPort(draft.manifest)
        ? (() => {
            const free = dockingPortsFreeAt(station, draft.window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT, draft.launchId ?? undefined);
            return [
              `<dt>Docking ports free then</dt><dd class="${free === 0 ? "warn" : ""}" id="planner-ports">${free}</dd>`,
              ...(free === 0
                ? [`<dt></dt><dd class="warn small">None will be free: it will wait in orbit, cargo safe, until one is. Send a cargo ship home, or keep fewer escape vehicles, to free one.</dd>`]
                : []),
            ];
          })()
        : []),
      `</dl>`,
      timeline(station.tick, draft.window, draft.window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT),
    ];
    (document.getElementById("planner-title") as HTMLElement).textContent = draft.launchId === null ? "Plan a launch" : "Change a launch";
    confirm.textContent = draft.launchId === null ? `Order for ${money(price)}` : "Save changes";
    render(body, html.join(""));
  }

  return {
    render(station) {
      const c = stationReadings(station).campaign;
      if (!c) return;
      const launches: string[] = [];
      for (const l of c.launches) {
        const when = l.status === "ordered" ? `lifts off orbit ${orbitOfTick(l.window)}` : `in flight, arrives orbit ${orbitOfTick(l.arrives)}`;
        launches.push(
          `<div class="launch"><span>${LAUNCH_VEHICLES[l.vehicle].name}<br /><small>${when} · ${Math.round(l.mass)} kg</small></span>` +
            (l.status === "ordered"
              ? `<span class="launch-actions"><button type="button" data-change data-launch="${l.id}">Change</button><button type="button" data-cancel data-launch="${l.id}">Cancel</button></span>`
              : "") +
            `</div>`,
        );
      }
      for (const a of c.arrivals) {
        launches.push(
          `<div class="launch arrived"><span>${MODULE_TYPES[a.module].name}<br /><small>${a.crew ? `${a.crew} crew aboard · ` : ""}arrived · waiting for a ${isSpacecraft(a.module) ? "docking " : ""}port</small></span>` +
            `<span class="launch-actions"><button type="button" data-dock="${a.id}">Dock…</button></span></div>`,
        );
      }
      for (const d of c.decisions) {
        launches.push(
          `<div class="launch arrived"><span>${d.rotation ? "Crew rotation" : "New crew aboard"}<br /><small>${
            d.rotation ? `handover until orbit ${orbitOfTick(d.rotation.handoverUntil)}: pick the old crew's vehicle` : "keep the old escape vehicle, or send it home"
          }</small></span>` +
            `<span class="launch-actions"><button type="button" data-decide="${d.id}">Decide…</button></span></div>`,
        );
      }
      if (c.launches.length === 0) launches.push(`<p class="muted">Next window: orbit ${orbitOfTick(c.windows[0] ?? 0)}. Launches arrive 2 orbits later.</p>`);
      launches.push(`<button type="button" data-plan>Plan a launch…</button>`);
      render(launchesEl, launches.join(""));

      const jobs: string[] = [];
      const name = (id: number) => {
        const m = station.modules.find((x) => x.id === id);
        return m ? MODULE_TYPES[m.type].name.toLowerCase() : "module";
      };
      c.jobs.forEach((j, i) => {
        const what = describeJob(j, name(j.moduleId));
        const state =
          j.state === "working" ? "working" : j.state === "paused" ? "paused: module offline" : j.method === "arm" ? "waiting for the arm" : "waiting for crew";
        jobs.push(
          `<div class="job ${j.state}"><span>${what}<br /><small>${j.method === "arm" ? "robotic arm · " : j.spacewalk ? "spacewalk · " : ""}${name(j.moduleId)} · ${state}</small></span>` +
            `<span class="job-actions">` +
            `<button type="button" data-job="${j.id}" data-to="${Math.max(0, i - 1)}" aria-label="Sooner: ${what}">↑</button>` +
            `<button type="button" data-job="${j.id}" data-to="${i + 1}" aria-label="Later: ${what}">↓</button>` +
            (j.kind === "hook-up" || j.kind === "unload" ? "" : `<button type="button" data-job="${j.id}" data-cancel-job aria-label="Cancel: ${what}">✕</button>`) +
            `</span>` +
            `<span class="job-bar"><span style="width:${Math.round((j.progress / j.duration) * 100)}%"></span></span></div>`,
        );
      });
      if (c.jobs.length === 0) jobs.push(`<p class="muted">No jobs. Install equipment from the cargo hold, or remove it from a module's inspector.</p>`);
      if (station.campaign?.developed.includes("robotic-arm")) {
        const arm = externalMethod(station) === "arm";
        jobs.push(
          `<label class="setting">External work <select data-method>` +
            `<option value="spacewalk"${arm ? "" : " selected"}>Spacewalk (2 crew)</option>` +
            `<option value="arm"${arm ? " selected" : ""}>Robotic arm (no crew, slower)</option></select></label>`,
        );
      }
      render(jobsEl, jobs.join(""));

      const development = c.unlocks
        .filter((u) => u.status !== "locked" || u.chapter === c.chapter + 1)
        .map((u) => {
          const state =
            u.status === "developed"
              ? `<span class="good">Ready</span>`
              : u.status === "developing"
                ? `<small>ready at orbit ${orbitOfTick(u.readyAt ?? 0)}</small>`
                : u.status === "locked"
                  ? `<small>chapter ${u.chapter}</small>`
                  : `<button type="button" data-develop="${u.id}">Develop</button>`;
          const off = u.discount > 0 && u.status === "available" ? ` (${money(Math.min(u.price, u.discount))} off, won from a contract)` : "";
          const cost = u.price > 0 ? ` · ${money(Math.max(0, u.price - u.discount))}${off}, ${u.orbits} orbits` : "";
          return `<div class="contract"><span><strong>${u.name}</strong><br /><small>${u.description}${cost}</small></span>${state}</div>`;
        });
      render(developmentEl, development.join("") || `<p class="muted">Nothing to develop yet.</p>`);

      const { cards, notes } = contractCards(station, c);
      cardCommands = [];
      const html = [...cards.map((card) => cardHtml(card, (command) => cardCommands.push(command) - 1)), ...notes.map((n) => `<p class="muted">${n}</p>`)];
      render(contractsEl, html.join(""));
      renderPlanner(station);
    },
  };
}

/** An offer's Needs line: each item ticked or crossed against the station now (#124). */
function needsHtml(card: ContractCard): string {
  if (!card.needs || card.needs.length === 0) return "";
  const items = card.needs.map((n) => `<span class="need ${n.met ? "good" : "bad"}" title="${n.met ? "The station has this now" : "The station doesn't have this yet"}">${n.met ? "✓" : "✗"} ${n.text}</span>`);
  return `<br /><small class="needs-line">Needs: ${items.join(" · ")}</small>`;
}

/** A contract card as markup: the card decides what it says and what its buttons send. */
function cardHtml(card: ContractCard, command: (c: Command) => number): string {
  const button = (a: CardAction) =>
    a.command
      ? `<button type="button" data-action="${command(a.command)}"${a.command.type === "accept-contract" ? " data-accept" : ""}${a.title ? ` title="${a.title}"` : ""}>${a.label}</button>`
      : `<button type="button" disabled${a.title ? ` title="${a.title}"` : ""}>${a.label}</button>`;
  const buttons = card.actions.length > 1 ? `<span class="reward-choices">${card.actions.map(button).join("")}</span>` : card.actions.map(button).join("");
  const sponsor = `<small>${card.sponsor}</small> <small class="standing standing-${card.standing.level}" title="${card.standing.title}">${card.standing.word}</small>`;
  const tags = card.tags.map((t) => ` <small class="${t.className}">${t.text}</small>`).join("");
  if (card.state !== "running") {
    return (
      `<div class="contract offer${card.state === "teaser" ? " teaser" : ""}"><span><strong>${card.title}</strong> ${sponsor}${tags}<br />` +
      `<small>${card.brief ?? ""}</small><br /><small>${card.terms}</small>${needsHtml(card)}</span>${buttons}</div>`
    );
  }
  const line = (l: CardLine) =>
    l.kind === "hold"
      ? `<li class="${l.tone} hold"${l.moduleId === undefined ? "" : ` data-point-out="${l.moduleId}" title="Hover to see where"`}><span class="light ${l.tone}"></span>${l.text}</li>`
      : l.kind === "goal"
        ? `<li class="${l.tone}">${l.text}<span class="job-bar goal-bar"><span style="width:${Math.round((l.progress ?? 0) * 100)}%"></span></span></li>`
        : `<li class="${l.tone}">${l.text}</li>`;
  const tracked = card.lines.filter((l) => l.kind === "hold" || l.kind === "goal").map(line);
  const p = card.rackPicker;
  const picker = p
    ? [
        `<li><select data-experiment="${p.contractId}" aria-label="${p.label}">` +
          p.options.map((o) => `<option value="${o.value}"${o.value === p.current ? " selected" : ""}>${o.label}</option>`).join("") +
          `</select></li>`,
      ]
    : [];
  const rest = card.lines.filter((l) => l.kind !== "hold" && l.kind !== "goal").map(line);
  const share = Math.round((card.elapsed?.share ?? 0) * 100);
  const comp = card.complication
    ? `<div class="complication"><small>${card.complication.text}</small><span class="reward-choices">${card.complication.actions.map(button).join("")}</span></div>`
    : "";
  return (
    `<div class="contract running"><span><strong>${card.title}</strong> ${sponsor}<br /><small>${card.terms}</small></span>${buttons}` +
    `<span class="job-bar contract-bar" title="${card.elapsed?.title ?? ""}"><span style="width:${share}%"></span></span>` +
    `<ul class="conditions">${[...tracked, ...picker, ...rest].join("")}</ul>${comp}</div>`
  );
}
