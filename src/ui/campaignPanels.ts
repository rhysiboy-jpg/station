// The campaign's launches and jobs: the launch list and the planner beside it (#125), and the job
// queue. Buttons are handled by delegation on each container, so the panels
// can be patched in place every frame without losing clicks.
import {
  EQUIPMENT_TYPES,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_VEHICLES,
  dockingPortsFreeAt,
  isSpacecraft,
  needsDockingPort,
  MODULE_TYPES,
  TICKS_PER_ORBIT,
  dueForService,
  equipmentName,
  type CampaignReport,
  type Command,
  type JobReport,
  type MountRef,
  type UnlockId,
  type LaunchVehicleId,
  type ModuleTypeId,
  type Station,
  stationReadings,
} from "../sim";
import { contractCards, money, sponsorsPage, type CardAction, type CardLine, type ContractCard, type ShownOffer } from "./contractCards";
import { chooseVehicle, chooseWindow, currentPlan, emptyPlan, planFor, planView, setModule, stepItem, type Plan, type PlanItem, type PlanRow } from "./launchPlan";
import { currentGuideStep } from "./chapterPanel";
import { patch } from "./patch";
import { esc } from "./html";

const METHOD_KEY = "orbitwright.externalMethod";
/** Room kept free at the foot of the screen for the bottom bar and the message above it, in pixels. */
export const BOTTOM_CLEAR = 92;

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

/** Whether a panel can be seen: none of it, or what holds it, is hidden (a closed window or another page). */
export const shown = (el: HTMLElement): boolean => el.closest("[hidden]") === null;

function render(el: HTMLElement, html: string): void {
  const next = document.createElement("div");
  next.innerHTML = html;
  if (!patch(el, next)) el.replaceChildren(...next.childNodes);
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
  if (job.kind === "find-leak") return `Search the ${moduleName} for a leak`;
  if (job.kind === "patch") return `Patch the leak in the ${moduleName}`;
  if (job.kind === "fight-fire") return `Fight the fire in the ${moduleName}`;
  if (job.kind === "refit") return `Refit the burnt-out ${moduleName}`;
  if (job.kind === "review") return `Independent review, in the ${moduleName}`;
  if (job.kind === "repair" || job.kind === "service") {
    return `${job.kind === "repair" ? "Repair" : "Service"} the ${job.equipment ? equipmentName(job.equipment) : "equipment"} ${job.mount?.kind === "slot" ? "in" : "on"} the ${moduleName}`;
  }
  const equipment = job.equipment ? EQUIPMENT_TYPES[job.equipment].name.toLowerCase() : "equipment";
  return `${job.kind === "install" ? "Install" : "Remove"} ${equipment}`;
}

/** A row of the Jobs window's "Due for service" list (#164). */
export interface ServiceRow {
  moduleId: number;
  mount: MountRef;
  text: string;
  /** A service is already queued for it. */
  queued: boolean;
}

/** Everything past half worn, most worn first, as the Jobs window lists it (#164). */
export function serviceRows(station: Station): ServiceRow[] {
  const jobs = station.campaign?.jobs ?? [];
  return dueForService(station).map((p) => {
    const module = station.modules.find((m) => m.id === p.moduleId);
    const where = `${p.mount.kind === "slot" ? "in" : "on"} the ${module ? MODULE_TYPES[module.type].name.toLowerCase() : "module"}`;
    return {
      moduleId: p.moduleId,
      mount: p.mount,
      text: `${EQUIPMENT_TYPES[p.equipment].name} ${where} · wear ${Math.round(p.wear * 100)}%`,
      queued: jobs.some((j) => j.kind === "service" && j.moduleId === p.moduleId && j.mount?.kind === p.mount.kind && j.mount.index === p.mount.index),
    };
  });
}

export function bindCampaignPanels(actions: CampaignActions): { render(station: Station): void; reset(): void } {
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
  /** The offers shown while the window stays open, so the board holds still (#133); null while it's closed. */
  let heldOffers: ShownOffer[] | null = null;
  /** Whether the contracts window was open at the last render, to scroll to guided offers as it opens (#191). */
  let contractsOpen = false;
  /** The Contracts window's tab: the board and running contracts, or the sponsors met (#145). */
  let contractsTab: "offers" | "sponsors" = "offers";
  // An offer's detail (#144): shown beside the window while an offer is hovered,
  // pinned by a click (a tap on a touchscreen), and closed by its ✕ or another click.
  const detailEl = document.getElementById("offer-detail") as HTMLElement;
  let detailOffer: number | null = null;
  let pinned = false;
  const showDetail = (offerId: number | null, pin: boolean) => {
    detailOffer = offerId;
    pinned = offerId !== null && pin;
    actions.changed();
  };
  const placeDetail = () => {
    const card = contractsEl.querySelector<HTMLElement>(`.offer[data-offer="${detailOffer}"]`);
    const win = contractsEl.closest<HTMLElement>(".window");
    if (!card || !win || detailEl.hidden) return;
    const w = win.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const width = detailEl.offsetWidth;
    const height = detailEl.offsetHeight;
    // Beside the window, on the side toward the middle of the screen, where there's room; otherwise over it, under the card.
    const toLeft = win.classList.contains("window-right");
    const beside = toLeft ? w.left - 8 - width >= 8 : w.right + 8 + width <= window.innerWidth - 8;
    const left = beside ? (toLeft ? w.left - 8 - width : w.right + 8) : Math.max(8, Math.min(w.left, window.innerWidth - width - 8));
    // Never over the bottom bar (#190).
    const top = Math.max(8, Math.min(beside ? c.top : c.bottom + 4, window.innerHeight - height - BOTTOM_CLEAR));
    detailEl.style.left = `${left}px`;
    detailEl.style.top = `${top}px`;
  };
  // Hovering: a short grace before it hides, so the pointer can cross to the detail.
  let hiding: number | undefined;
  const keep = () => window.clearTimeout(hiding);
  contractsEl.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse" || pinned) return;
    const card = (e.target as Element).closest<HTMLElement>(".offer[data-offer]");
    if (!card) return;
    keep();
    if (Number(card.dataset.offer) !== detailOffer) showDetail(Number(card.dataset.offer), false);
  });
  const leaving = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || pinned || detailOffer === null) return;
    const to = e.relatedTarget as Element | null;
    if (to && (detailEl.contains(to) || to.closest(".offer[data-offer]"))) return;
    keep();
    hiding = window.setTimeout(() => {
      if (!pinned) showDetail(null, false);
    }, 300);
  };
  contractsEl.addEventListener("pointerout", (e) => {
    if ((e.target as Element).closest(".offer[data-offer]")) leaving(e);
  });
  detailEl.addEventListener("pointerenter", keep);
  detailEl.addEventListener("pointerleave", leaving);
  detailEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button.dataset.closeDetail !== undefined) return showDetail(null, false);
    const command = button.dataset.action === undefined ? undefined : cardCommands[Number(button.dataset.action)];
    if (command?.type === "accept-contract") {
      heldOffers = heldOffers?.filter((o) => o.offerId !== command.offerId) ?? null;
      showDetail(null, false);
    }
    if (command) actions.run(command);
  });
  contractsEl.addEventListener("keydown", (e) => {
    const card = (e.target as Element).closest<HTMLElement>(".offer[data-offer]");
    if (!card || e.target !== card || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    card.click();
  });
  contractsEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    const tab = button?.dataset.contractsTab;
    if (tab === "offers" || tab === "sponsors") {
      contractsTab = tab;
      if (tab === "sponsors") showDetail(null, false);
      else actions.changed();
      return;
    }
    if (!button) {
      // A click (or tap) on an offer pins its detail, or unpins it if pinned already.
      const card = (e.target as Element).closest<HTMLElement>(".offer[data-offer]");
      if (card) {
        const id = Number(card.dataset.offer);
        showDetail(pinned && detailOffer === id ? null : id, true);
      }
      return;
    }
    // Each button sends the command its card gave it.
    const command = button.dataset.action === undefined ? undefined : cardCommands[Number(button.dataset.action)];
    // An offer taken leaves the board as accepted, not withdrawn.
    if (command?.type === "accept-contract") heldOffers = heldOffers?.filter((o) => o.offerId !== command.offerId) ?? null;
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
  // The launch plan (#125): kept here while the window is closed or another is open, until ordered or cleared.
  const listEl = document.getElementById("launches-list") as HTMLElement;
  const plannerEl = document.getElementById("planner") as HTMLElement;
  let plan: Plan = emptyPlan();
  let orderCommand: Command | null = null;
  const replan = (next: Plan) => {
    plan = next;
    actions.changed();
  };

  listEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    const c = stationReadings(actions.current()).campaign;
    if (!button || !c) return;
    const id = Number(button.dataset.launch);
    const launch = c.launches.find((l) => l.id === id);
    if (button.dataset.change !== undefined && launch) {
      replan(planFor(launch));
      plannerEl.scrollIntoView({ block: "nearest" });
    }
    if (button.dataset.cancel !== undefined && launch) {
      if (actions.run({ type: "cancel-launch", launchId: id }) && plan.launchId === id) replan(emptyPlan());
    }
    const arrival = c.arrivals.find((a) => a.id === Number(button.dataset.dock));
    if (arrival) actions.dock(arrival.id, arrival.module);
    if (button.dataset.decide !== undefined) actions.decide(Number(button.dataset.decide));
  });

  plannerEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button.dataset.item !== undefined) replan(stepItem(plan, button.dataset.item as PlanItem, Number(button.dataset.step)));
    // Ordered: the plan empties for the next one.
    if (button.dataset.order !== undefined && orderCommand && actions.run(orderCommand)) replan(emptyPlan());
    if (button.dataset.clear !== undefined) replan(emptyPlan());
  });
  plannerEl.addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    if (select.dataset.field === "vehicle") replan(chooseVehicle(plan, select.value ? (select.value as LaunchVehicleId) : null));
    if (select.dataset.field === "window") replan(chooseWindow(plan, Number(select.value)));
    if (select.dataset.field === "module") replan(setModule(plan, select.value ? (select.value as ModuleTypeId) : null));
  });

  jobsEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    const jobId = Number(button.dataset.job);
    if (button.dataset.cancelJob !== undefined) actions.run({ type: "cancel-job", jobId });
    if (button.dataset.to !== undefined) actions.run({ type: "move-job", jobId, to: Number(button.dataset.to) });
    if (button.dataset.service !== undefined) {
      const [kind, index] = button.dataset.service.split(":");
      actions.run({ type: "queue-service", moduleId: Number(button.dataset.module), mount: { kind: kind as MountRef["kind"], index: Number(index) } });
    }
  });

  function renderPlanner(station: Station): void {
    plan = currentPlan(station, plan);
    const view = planView(station, plan);
    orderCommand = view.command;
    const row = (r: PlanRow) =>
      `<li><span>${r.name} <small>${r.note}</small></span><span class="stepper">` +
      `<button type="button" data-item="${r.item}" data-step="-1" aria-label="Fewer: ${esc(r.name)}">−</button>${r.count}` +
      `<button type="button" data-item="${r.item}" data-step="1" aria-label="More: ${esc(r.name)}">+</button></span></li>`;
    const section = (title: string, body: string) => `<h4>${title}</h4>${body}`;
    const html: string[] = [
      `<h3 id="planner-title">${view.title}</h3>`,
      section("Crew", `<ul class="manifest">${row(view.crew)}${view.scientists ? row(view.scientists) : ""}</ul>`),
      section(
        "Module",
        `<label class="setting">Module <select data-field="module">` +
          `<option value=""${view.module.current ? "" : " selected"}>None</option>` +
          view.module.options.map((o) => `<option value="${o.id}"${o.id === view.module.current ? " selected" : ""}${o.unlocked ? "" : " disabled"}>${o.label}</option>`).join("") +
          `</select></label>`,
      ),
      ...view.equipment.map((g) => section(g.title, `<ul class="manifest">${g.rows.map(row).join("")}</ul>`)),
      section("Supplies", `<ul class="manifest">${view.supplies.map(row).join("")}</ul>`),
      section(
        "Vehicle and window",
        `<label class="setting">Vehicle <select data-field="vehicle">` +
          `<option value=""${view.chosen ? "" : " selected"}>Cheapest that fits</option>` +
          view.vehicles
            .map((v) => `<option value="${v.id}"${view.chosen && v.id === view.vehicle ? " selected" : ""}${v.cannot ? ` disabled title="${esc(v.cannot)}"` : ""}>${v.label}${v.grounded ? " (grounded)" : v.cannot ? " (can't carry this)" : ""}</option>`)
            .join("") +
          `</select></label>` +
          `<p class="small" id="planner-vehicle">${view.vehicleWhy}</p>` +
          (view.note ? `<p class="hint" role="status">${view.note}</p>` : "") +
          `<label class="setting">Window <select data-field="window">` +
          (stationReadings(station).campaign?.windows ?? []).map((w) => `<option value="${w}"${w === view.window ? " selected" : ""}>Orbit ${orbitOfTick(w)}</option>`).join("") +
          `</select></label>`,
      ),
      `<dl class="totals">`,
      `<dt>Mass</dt><dd class="${view.massLimit !== null && view.mass > view.massLimit ? "bad" : ""}">${Math.round(view.mass)}${view.massLimit === null ? "" : ` / ${view.massLimit}`} kg</dd>`,
      `<dt>Price</dt><dd>${money(view.price)}${view.credit > 0 ? ` <small>(${money(view.credit)} launch credit off)</small>` : ""}${view.paid > 0 ? ` <small>(${money(view.paid)} already paid)</small>` : ""}</dd>`,
      `<dt>Money after</dt><dd class="${view.moneyAfter < 0 ? "bad" : ""}">${money(view.moneyAfter)}</dd>`,
      `<dt>Arrives</dt><dd>orbit ${orbitOfTick(view.window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT)}</dd>`,
      ...(needsDockingPort(plan.manifest)
        ? (() => {
            const free = dockingPortsFreeAt(station, view.window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT, plan.launchId ?? undefined);
            return [
              `<dt>Docking ports free then</dt><dd class="${free === 0 ? "warn" : ""}" id="planner-ports">${free}</dd>`,
              ...(free === 0
                ? [`<dt></dt><dd class="warn small">None will be free: it will wait in orbit, cargo safe, until one is. Send a cargo ship home, or keep fewer escape vehicles, to free one.</dd>`]
                : []),
            ];
          })()
        : []),
      `</dl>`,
      timeline(station.tick, view.window, view.window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT),
      // Why it can't go, next to the button that would send it.
      `<div class="planner-actions">` +
        `<button type="button" data-order${view.command ? "" : " disabled"}>${view.orderLabel}</button>` +
        `<button type="button" data-clear>${plan.launchId === null ? "Clear" : "Stop changing"}</button>` +
        `</div>`,
      ...(view.blockers.length > 0 ? [`<p class="bad small" id="planner-blockers">${view.blockers.join(" ")}</p>`] : []),
    ];
    render(plannerEl, html.join(""));
  }

  return {
    /** Another station (#225): the launch being planned and the offers held in view belong to the old one. */
    reset() {
      plan = emptyPlan();
      heldOffers = null;
    },
    render(station) {
      const c = stationReadings(station).campaign;
      if (!c) return;
      // Only what can be seen is rendered (#187): a window shows up to date as soon as it opens.
      if (shown(listEl)) renderLaunches(station, c);
      if (shown(jobsEl)) renderJobs(station, c);
      if (shown(developmentEl)) renderDevelopment(c);
      renderContracts(station, c);
      if (shown(plannerEl)) renderPlanner(station);
    },
  };

  function renderLaunches(station: Station, c: CampaignReport): void {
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
        `<div class="launch arrived"><span>${MODULE_TYPES[a.module].name}<br /><small>${a.crew ? `${a.crew} crew aboard · ` : ""}${a.visitors ? `${a.visitors} ${a.visitors === 1 ? "visitor" : "visitors"} aboard · ` : ""}arrived · waiting for a ${isSpacecraft(a.module) ? "docking " : ""}port</small></span>` +
          `<span class="launch-actions"><button type="button" data-dock="${a.id}">Dock…</button></span></div>`,
      );
    }
    for (const d of c.decisions) {
      launches.push(
        `<div class="launch arrived"><span>${d.rotation ? "Crew rotation" : "New crew aboard"}<br /><small>${
          d.rotation ? `handover until orbit ${orbitOfTick(d.rotation.handoverUntil)}: pick the old crew's vehicle${station.campaign?.roles ? "; crew aboard it go first, then engineers" : ""}` : "keep the old escape vehicle, or send it home"
        }</small></span>` +
          `<span class="launch-actions"><button type="button" data-decide="${d.id}">Decide…</button></span></div>`,
      );
    }
    if (c.launches.length === 0) launches.push(`<p class="muted">Next window: orbit ${orbitOfTick(c.windows[0] ?? 0)}. Launches arrive 2 orbits later.</p>`);
    render(listEl, launches.join(""));
  }

  function renderJobs(station: Station, c: CampaignReport): void {
    const jobs: string[] = [];
    const name = (id: number) => {
      const m = station.modules.find((x) => x.id === id);
      return m ? MODULE_TYPES[m.type].name.toLowerCase() : "module";
    };
    c.jobs.forEach((j, i) => {
      const what = describeJob(j, name(j.moduleId));
      const state =
        j.state === "working" ? (j.engineerSpeed ? "working: an engineer, a quarter faster" : "working") : j.state === "paused" ? "paused: module offline" : j.method === "arm" ? "waiting for the arm" : j.behindHatch ? "waiting: a closed hatch is in the way" : "waiting for crew";
      jobs.push(
        `<div class="job ${j.state}"><span>${what}<br /><small>${j.method === "arm" ? "robotic arm · " : j.spacewalk ? "spacewalk · " : ""}${name(j.moduleId)} · ${state}</small></span>` +
          `<span class="job-actions">` +
          `<button type="button" data-job="${j.id}" data-to="${Math.max(0, i - 1)}" aria-label="Sooner: ${esc(what)}">↑</button>` +
          `<button type="button" data-job="${j.id}" data-to="${i + 1}" aria-label="Later: ${esc(what)}">↓</button>` +
          (j.kind === "hook-up" || j.kind === "unload" ? "" : `<button type="button" data-job="${j.id}" data-cancel-job aria-label="Cancel: ${esc(what)}">✕</button>`) +
          `</span>` +
          `<span class="job-bar"><span style="width:${Math.round((j.progress / j.duration) * 100)}%"></span></span></div>`,
      );
    });
    if (c.jobs.length === 0) jobs.push(`<p class="muted">No jobs. Install equipment from the cargo hold, or remove it from a module's inspector.</p>`);
    // Due for service (#164): everything past half worn, most worn first.
    const due = serviceRows(station);
    if (due.length > 0) {
      jobs.push(`<h3 class="due">Due for service</h3>`);
      for (const row of due) {
        jobs.push(
          `<div class="job due"><span>${row.text}</span><span class="job-actions">` +
            (row.queued ? `<small>queued</small>` : `<button type="button" data-service="${row.mount.kind}:${row.mount.index}" data-module="${row.moduleId}">Service</button>`) +
            `</span></div>`,
        );
      }
    }
    if (station.campaign?.developed.includes("robotic-arm")) {
      const arm = externalMethod(station) === "arm";
      jobs.push(
        `<label class="setting">External work <select data-method>` +
          `<option value="spacewalk"${arm ? "" : " selected"}>Spacewalk (2 crew)</option>` +
          `<option value="arm"${arm ? " selected" : ""}>Robotic arm (no crew, slower)</option></select></label>`,
      );
    }
    render(jobsEl, jobs.join(""));
  }

  function renderDevelopment(c: CampaignReport): void {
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
  }

  function renderContracts(station: Station, c: CampaignReport): void {
    const open = shown(contractsEl);
    if (!open) {
      // Closed: nothing is drawn, and the detail closes with it.
      heldOffers = null;
      detailOffer = null;
      pinned = false;
      detailEl.hidden = true;
      contractsOpen = false;
      return;
    }
    const opening = !contractsOpen;
    contractsOpen = true;
    const { cards, notes, offers } = contractCards(station, c, open ? heldOffers : null, currentGuideStep(station)?.offers);
    heldOffers = open ? offers : null;
    cardCommands = [];
    const toCommand = (command: Command) => cardCommands.push(command) - 1;
    const tabs =
      `<div class="tabs" role="tablist" aria-label="Contracts">` +
      (["offers", "sponsors"] as const)
        .map((t) => `<button type="button" role="tab" data-contracts-tab="${t}" aria-selected="${contractsTab === t}">${t === "offers" ? "Contracts" : "Sponsors"}</button>`)
        .join("") +
      `</div>`;
    const html =
      contractsTab === "sponsors"
        ? [tabs, sponsorsHtml(c)]
        : [tabs, ...cards.map((card) => cardHtml(card, toCommand, card.offerId === detailOffer, pinned)), ...notes.map((n) => `<p class="muted">${n}</p>`)];
    render(contractsEl, html.join(""));
    // Opening onto a guide step's offers: they're at the top, so bring the top into view.
    if (opening && contractsTab === "offers") contractsEl.querySelector(".contract.guided")?.scrollIntoView({ block: "nearest" });
    // The detail follows its offer while the window is open; it closes when the offer goes.
    const detailCard = open && contractsTab === "offers" ? cards.find((card) => card.offerId !== undefined && card.offerId === detailOffer) : undefined;
    if (!detailCard) {
      detailOffer = null;
      pinned = false;
    }
    detailEl.hidden = !detailCard;
    if (detailCard) {
      render(detailEl, detailHtml(detailCard, toCommand, pinned));
      placeDetail();
    }
  }
}

/** The Sponsors tab (#145): each sponsor met, and the public interest each tier needs. */
function sponsorsHtml(report: Parameters<typeof sponsorsPage>[0]): string {
  const page = sponsorsPage(report);
  const cards = page.cards.map(
    (s) =>
      `<div class="contract sponsor"><span><strong>${esc(s.name)}</strong> <small class="tier">${esc(s.tier)}</small> ${s.bloc ? `<small class="bloc">${esc(s.bloc)}</small> ` : ""}` +
      `<small class="standing standing-${s.standing.level}" title="${esc(s.standing.title)}">${esc(s.standing.word)}</small><br />` +
      `<small>${s.progress}</small><br /><small>${s.leaning}</small><br /><small>${s.offers}</small></span></div>`,
  );
  return [...(page.empty ? [`<p class="muted">${page.empty}</p>`] : []), ...cards, `<p class="muted tiers-note">${page.tiers}</p>`].join("");
}

/** A card's button: it sends its command, or shows disabled with why. */
function buttonHtml(a: CardAction, command: (c: Command) => number): string {
  return a.command
    ? `<button type="button" data-action="${command(a.command)}"${a.command.type === "accept-contract" ? " data-accept" : ""}${a.title ? ` title="${esc(a.title)}"` : ""}>${esc(a.label)}</button>`
    : `<button type="button" disabled${a.title ? ` title="${esc(a.title)}"` : ""}>${esc(a.label)}</button>`;
}
const actionsHtml = (card: ContractCard, command: (c: Command) => number) =>
  card.actions.length > 1
    ? `<span class="reward-choices">${card.actions.map((a) => buttonHtml(a, command)).join("")}</span>`
    : card.actions.map((a) => buttonHtml(a, command)).join("");
const sponsorHtml = (card: ContractCard) =>
  `<small>${esc(card.sponsor)}</small>${card.tier ? ` <small class="tier">${esc(card.tier)}</small>` : ""}${card.bloc ? ` <small class="bloc">${esc(card.bloc)}</small>` : ""} <small class="standing standing-${card.standing.level}" title="${esc(card.standing.title)}">${esc(card.standing.word)}</small>`;

/**
 * An offer's detail (#144): its brief, every Need ticked or crossed against
 * the station now (#124), its length and what's at risk, and its actions.
 */
function detailHtml(card: ContractCard, command: (c: Command) => number, pinned: boolean): string {
  const d = card.detail;
  if (!d) return "";
  const needs = d.needs.map(
    (n) =>
      `<li class="need ${n.met ? "good" : "bad"}" title="${esc(n.met ? "The station has this now" : "The station doesn't have this yet")}">${n.met ? "✓" : "✗"} ${esc(n.text)}` +
      // What would meet it, and how soon it pays for itself (#147).
      (n.payback ? `<br /><small class="payback">${esc(n.payback)}</small>` : "") +
      `</li>`,
  );
  return (
    `<header class="window-header"><h2>${esc(card.title)}</h2>${pinned ? `<button type="button" data-close-detail aria-label="Close">✕</button>` : ""}</header>` +
    `<p>${sponsorHtml(card)}</p>${d.pitch ? `<p class="pitch">“${esc(d.pitch)}”</p>` : ""}<p class="brief">${esc(d.brief)}</p>` +
    (d.host ? d.host.map((line) => `<p class="host">${esc(line)}</p>`).join("") : "") +
    (needs.length > 0 ? `<h3>Needs</h3><ul class="needs-list">${needs.join("")}</ul>` : `<p class="good">Needs nothing more.</p>`) +
    `<p class="terms">${esc(card.face?.pay ?? "")}<br /><small>${esc(d.terms)}</small></p>` +
    (d.bonus ? `<p class="bonus">Their leaning: ${esc(d.bonus)}.</p>` : "") +
    (card.rivalry ? `<p class="rivalry warn">${esc(card.rivalry)}</p>` : "") +
    (card.scrutiny ? `<p class="scrutiny warn">${esc(card.scrutiny)}</p>` : "") +
    (d.withdraw ? `<p class="withdraw">${esc(d.withdraw)}</p>` : "") +
    `<div class="detail-actions">${actionsHtml(card, command)}</div>`
  );
}

/** A contract card as markup: the card decides what it says and what its buttons send. */
function cardHtml(card: ContractCard, command: (c: Command) => number, detailed = false, pinned = false): string {
  const button = (a: CardAction) => buttonHtml(a, command);
  const buttons = actionsHtml(card, command);
  const sponsor = sponsorHtml(card);
  const tags = card.tags.map((t) => ` <small class="${t.className}">${esc(t.text)}</small>`).join("");
  if (card.state !== "running") {
    // The face (#144): title, sponsor and standing, flags, pay and one Needs verdict. A click or tap opens the detail.
    const f = card.face;
    const verdict = f ? `<small class="verdict ${f.verdict.ready ? "good" : "bad"}">${esc(f.verdict.text)}</small>` : "";
    return (
      `<div class="contract offer${card.state === "teaser" ? " teaser" : ""}${card.guided ? " guided" : ""}${card.held ? ` ${card.held}` : ""}${detailed ? " detailed" : ""}" data-offer="${card.offerId}" tabindex="0" aria-expanded="${detailed && pinned}" title="Click for the detail">` +
      `<span><strong>${esc(card.title)}</strong> ${sponsor}${tags}<br /><small class="pay">${esc(f?.pay ?? "")}</small><br />${verdict}${card.rivalry ? `<br /><small class="rivalry warn">${esc(card.rivalry)}</small>` : ""}${card.scrutiny ? `<br /><small class="scrutiny warn">${esc(card.scrutiny)}</small>` : ""}</span>` +
      `<span class="face-actions">${buttons}</span></div>`
    );
  }
  const line = (l: CardLine) =>
    l.kind === "hold"
      ? `<li class="${l.tone} hold"${l.moduleId === undefined ? "" : ` data-point-out="${l.moduleId}" title="Hover to see where"`}><span class="light ${l.tone}"></span>${esc(l.text)}</li>`
      : l.kind === "goal"
        ? `<li class="${l.tone}">${esc(l.text)}<span class="job-bar goal-bar"><span style="width:${Math.round((l.progress ?? 0) * 100)}%"></span></span></li>`
        : `<li class="${l.tone}">${esc(l.text)}</li>`;
  const tracked = card.lines.filter((l) => l.kind === "hold" || l.kind === "goal").map(line);
  const p = card.rackPicker;
  const picker = p
    ? [
        `<li><select data-experiment="${p.contractId}" aria-label="${esc(p.label)}"${p.locked ? ` disabled title="${esc(p.locked)}"` : ""}>` +
          p.options.map((o) => `<option value="${o.value}"${o.value === p.current ? " selected" : ""}>${esc(o.label)}</option>`).join("") +
          `</select></li>`,
      ]
    : [];
  const rest = card.lines.filter((l) => l.kind !== "hold" && l.kind !== "goal").map(line);
  const share = Math.round((card.elapsed?.share ?? 0) * 100);
  const comp = card.complication
    ? `<div class="complication"><small>${esc(card.complication.text)}</small><span class="reward-choices">${card.complication.actions.map(button).join("")}</span></div>`
    : "";
  return (
    `<div class="contract running"><span><strong>${esc(card.title)}</strong> ${sponsor}${tags}<br /><small>${esc(card.terms)}</small></span>${buttons}` +
    `<span class="job-bar contract-bar" title="${esc(card.elapsed?.title ?? "")}"><span style="width:${share}%"></span></span>` +
    `<ul class="conditions">${[...tracked, ...picker, ...rest].join("")}</ul>${comp}</div>`
  );
}
