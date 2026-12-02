// The campaign's launches and jobs: the launch list and planner, and the job
// queue. Buttons are handled by delegation on each container, so the panels
// can be patched in place every frame without losing clicks.
import {
  campaignOf,
  EXPERIMENT_PASS,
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
  TICKS_PER_SECOND_AT_1X,
  STANDING,
  UNLOCKS,
  type Contract,
  type RewardChoice,
  type Command,
  type EquipmentTypeId,
  type JobReport,
  type UnlockId,
  type LaunchVehicleId,
  type Manifest,
  type ModuleTypeId,
  type Station,
} from "../sim";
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

const money = (m: number) => `${m < 0 ? "−" : ""}$${Math.abs(m).toFixed(1)}M`;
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
  contractsEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button.dataset.accept !== undefined) {
      const reward = button.dataset.reward === undefined ? {} : { reward: Number(button.dataset.reward) };
      actions.run({ type: "accept-contract", offerId: Number(button.dataset.accept), ...reward });
    }
    if (button.dataset.complication !== undefined) {
      actions.run({ type: "decide-complication", contractId: Number(button.dataset.complication), take: button.dataset.take === "yes" });
    }
    if (button.dataset.abandon !== undefined) actions.run({ type: "abandon-contract", contractId: Number(button.dataset.abandon) });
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
    const c = campaignOf(actions.current());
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
    if (select.dataset.field === "vehicle") {
      draft.vehicle = select.value as LaunchVehicleId;
      if (LAUNCH_VEHICLES[draft.vehicle].seats === 0) delete draft.manifest.rotation;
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
    const c = campaignOf(station);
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
        `<option value="">None</option>` +
        (Object.keys(MODULE_TYPES) as ModuleTypeId[])
          .filter((id) => MODULE_TYPES[id].orderable)
          .map((id) => {
            const open = moduleUnlocked(station, id);
            return `<option value="${id}"${id === draft?.manifest.module ? " selected" : ""}${open ? "" : " disabled"}>${MODULE_TYPES[id].name}${open ? ` · ${MODULE_COSTS[id].mass} kg · ${money(MODULE_COSTS[id].price)}` : " (not unlocked)"}</option>`;
          })
          .join("") +
        `</select></label>`,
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
      const c = campaignOf(station);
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

      const contracts: string[] = [];
      for (const k of c.contracts) {
        const check = (met: boolean, label: string) => `<li class="${met ? "good" : "warn"}">${met ? "✓" : "✗"} ${label}</li>`;
        // A light per hold: green while held; red with how long it's been broken and how long until it fails.
        const seconds = (ticks: number) => `${Math.ceil(ticks / TICKS_PER_SECOND_AT_1X)}s`;
        const lines = [
          ...k.holds.map((h) =>
            h.met
              ? `<li class="good hold"><span class="light good"></span>${h.label}</li>`
              : `<li class="bad hold"><span class="light bad"></span>${h.label} · broken ${seconds(h.brokenTicks)}${h.ticksToFail !== null ? `, fails in ${seconds(h.ticksToFail)}` : ""}</li>`,
          ),
          ...k.goals.map(
            (g) =>
              `<li class="${g.met ? "good" : ""}">${g.label}: ${g.value.toFixed(1)} of ${g.target}` +
              `<span class="job-bar goal-bar"><span style="width:${Math.round(Math.min(1, g.value / g.target) * 100)}%"></span></span></li>`,
          ),
        ];
        const e = k.experiment;
        if (e) {
          const quality = e.quality === null ? "–" : `${Math.round(e.quality * 100)}%`;
          const passing = e.quality === null || e.quality >= EXPERIMENT_PASS;
          if (e.stage === "sending") {
            lines.push(`<li class="good">✓ Passed at ${quality}. Sending results: ${e.dataSent.toFixed(1)} / ${e.dataGB} GB</li>`);
          } else {
            const racks = station.modules.flatMap((m) =>
              m.slots.flatMap((s, i) => (s === "lab-rack" ? [{ value: `${m.id}:${i}`, label: `${MODULE_TYPES[m.type].name} · rack in slot ${i + 1}` }] : [])),
            );
            const current = e.rack ? `${e.rack.moduleId}:${e.rack.slot}` : "";
            lines.push(
              `<li><select data-experiment="${k.id}" aria-label="Rack for ${k.contract.title}">` +
                `<option value=""${current ? "" : " selected"}>${racks.length === 0 ? "No lab rack yet" : "Not running"}</option>` +
                racks.map((r) => `<option value="${r.value}"${r.value === current ? " selected" : ""}>${r.label}</option>`).join("") +
                `</select></li>`,
              `<li class="${passing ? "" : "warn"}">Quality ${quality} (needs ${Math.round(EXPERIMENT_PASS * 100)}%) · ${e.hoursDone.toFixed(1)} / ${e.rackHours} rack-hours</li>`,
            );
            if (e.rack) {
              const t = e.conditions.temperature;
              lines.push(
                check(e.conditions.powered, "Rack powered"),
                check(e.conditions.tended, "Rack tended by crew"),
                check(t.met, `Lab at ${t.value.toFixed(1)} °C (${t.min} to ${t.max} °C)`),
              );
            }
          }
        }
        const chosen = k.rewardChoice === undefined ? undefined : k.contract.rewardChoices?.[k.rewardChoice];
        const pays =
          k.contract.kind === "research"
            ? `pays up to ${money(k.contract.reward.money)} and +${k.contract.reward.publicInterest} interest`
            : chosen
              ? `pays ${rewardWords(chosen)}`
              : `pays ${money(k.contract.reward.money)}`;
        contracts.push(
          `<div class="contract running"><span><strong>${k.contract.title}</strong> ${sponsorWords(k.contract.sponsor, c.standing)}<br />` +
            `<small>${Math.ceil(k.orbitsLeft)} orbit${Math.ceil(k.orbitsLeft) === 1 ? "" : "s"} left · ${pays}</small></span>` +
            `<button type="button" data-abandon="${k.id}" title="Costs the same as missing it">Abandon</button>` +
            `<span class="job-bar contract-bar" title="${Math.round(k.elapsed * 100)}% of its ${k.contract.orbits} orbits used"><span style="width:${Math.round(k.elapsed * 100)}%"></span></span>` +
            `<ul class="conditions">${lines.join("")}</ul>${complicationOf(k)}</div>`,
        );
      }
      // Offers the station can meet first; a teaser it can't meet yet, greyed, last.
      for (const offer of [...c.board].sort((a, b) => Number(a.teaser ?? false) - Number(b.teaser ?? false))) {
        const k = offer.contract;
        // A choice of reward is picked by the button that accepts it.
        const accept = offer.teaser
          ? `<button type="button" disabled title="Develop and dock a lab to take research contracts">Accept</button>`
          : k.rewardChoices
            ? `<span class="reward-choices">${k.rewardChoices
                .map((r, i) => `<button type="button" data-accept="${offer.offerId}" data-reward="${i}" title="Accept, for ${rewardWords(r)}">Take ${rewardWords(r)}</button>`)
                .join("")}</span>`
            : `<button type="button" data-accept="${offer.offerId}">Accept</button>`;
        contracts.push(
          `<div class="contract offer${offer.teaser ? " teaser" : ""}"><span><strong>${k.title}</strong> ${sponsorWords(k.sponsor, c.standing)}` +
            `${offer.teaser ? ` <small class="needs">Needs a lab</small>` : ""}${k.template === undefined ? ` <small class="story">Story</small>` : ""}<br /><small>${k.brief}</small><br />` +
            `<small>${k.orbits} orbits · ${
              k.kind === "research"
                ? `research: up to ${money(k.reward.money)} and +${k.reward.publicInterest} interest, by quality · −${k.penalty.publicInterest} interest if it fails`
                : k.rewardChoices
                  ? `choose a reward · fee ${money(k.penalty.money)}`
                  : `pays ${money(k.reward.money)} · fee ${money(k.penalty.money)}`
            }</small></span>${accept}</div>`,
        );
      }
      if (c.board.length === 0) contracts.push(`<p class="muted">No offers right now.</p>`);
      contracts.push(`<p class="muted">More offers each orbit; a fresh board at orbit ${orbitOfTick(c.boardRefreshesAt)}.</p>`);
      render(contractsEl, contracts.join(""));
      renderPlanner(station);
    },
  };
}

/** A reward choice in words: "$6.0M", "+3 interest", "$9.0M off the lab". */
function rewardWords(r: RewardChoice): string {
  if (r.kind === "money") return money(r.money);
  if (r.kind === "interest") return `+${r.publicInterest} interest`;
  return `${money(r.money)} off the ${UNLOCKS[r.unlock].name.toLowerCase()}`;
}

/** A running contract's complication, while it waits for an answer: its new terms, and the choice. */
function complicationOf(k: { id: number; contract: Contract; complication?: string }): string {
  const comp = k.contract.complication;
  if (!comp || k.complication !== "pending") return "";
  const more = comp.reward.money > 0 ? `+${money(comp.reward.money)}` : `+${comp.reward.publicInterest} interest`;
  return (
    `<div class="complication"><small>${comp.text} (${more})</small>` +
    `<span class="reward-choices"><button type="button" data-complication="${k.id}" data-take="yes">Take new terms</button>` +
    `<button type="button" data-complication="${k.id}" data-take="no">Carry on</button></span></div>`
  );
}

/** A sponsor's name, and the station's standing with them: new, trusted or favoured. */
function sponsorWords(sponsor: string, standing: Record<string, number>): string {
  const level = standing[sponsor] ?? 0;
  const word = STANDING.levels[level] ?? "new";
  const title = level === 0 ? "Meet their contracts to be trusted" : level === 1 ? "Trusted: bigger offers, better paid" : "Favoured: their biggest offers, best paid";
  return `<small>${sponsor}</small> <small class="standing standing-${level}" title="${title}">${word}</small>`;
}
