// The Launches window (#125, split out of campaignPanels by #229): the launch list, arrivals and crew
// Decisions waiting, and the planner beside them. The plan is kept while the window is closed or another is
// open, until it's ordered or cleared.
import {
  arrivalTick,
  fatigueRuns,
  harvesterReading,
  dockingPortsFreeAt,
  isSpacecraft,
  LAUNCH_VEHICLES,
  MODULE_TYPES,
  needsDockingPort,
  scrubsPossible,
  resetsRun,
  runMilestone,
  runOrbits,
  stationReadings,
  TICKS_PER_ORBIT,
  type CampaignReport,
  type Command,
  type LaunchVehicleId,
  type ModuleTypeId,
  type Station,
} from "../sim";
import { money } from "./contractCards";
import { chooseVehicle, chooseWindow, currentPlan, emptyPlan, planFor, planView, setModule, setRotation, stepItem, type Plan, type PlanItem, type PlanRow } from "./launchPlan";
import { runWarningFor } from "./runText";
import { esc } from "./html";
import { harvesterLine } from "./harvesterText";
import { renderHtml as render } from "./renderHtml";
import { shown } from "./shown";
import type { CampaignActions } from "./campaignPanels";
import { orbitsLong } from "./words";

const orbitOfTick = (tick: number) => Math.floor(tick / TICKS_PER_ORBIT) + 1;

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

export function bindLaunchesWindow(actions: CampaignActions): { render(station: Station, c: CampaignReport): void; reset(): void } {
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
    if (select.dataset.field === "rotation") replan(setRotation(plan, (e.target as HTMLInputElement).checked));
  });


  return {
    reset() {
      plan = emptyPlan();
    },
    render(station, c) {
      if (shown(listEl)) renderLaunches(station, c);
      if (shown(plannerEl)) renderPlanner(station);
    },
  };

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
      section(
        "Crew",
        `<ul class="manifest">${row(view.crew)}${view.scientists ? row(view.scientists) : ""}</ul>` +
          // Crew rotation, offered once Fatigue gives crew a reason to go home (#236).
          (fatigueRuns(station) && (plan.manifest.crew ?? 0) > 0
            ? `<label class="setting rotation" title="The new crew replace as many old crew, who go home in an old escape vehicle after a quarter-orbit handover, freeing its docking port. You pick who goes when it docks.">` +
              `<input type="checkbox" data-field="rotation"${plan.manifest.rotation ? " checked" : ""} /> Crew rotation: as many old crew go home</label>`
            : ""),
      ),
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
      `<dt>Arrives</dt><dd>orbit ${orbitOfTick(arrivalTick(view.window))}</dd>`,
      // Scrubs (#234): said up front, so a margin before a deadline is the player's choice.
      ...(scrubsPossible(station) ? [`<dt></dt><dd class="small muted" id="planner-scrubs">Weather or a fault can hold a launch to the next window.</dd>`] : []),
      // The self-sufficient run (#242): supplies from Earth set it back to zero when they lift off.
      ...(resetsRun(station, plan.manifest) ? [`<dt></dt><dd class="warn small" id="planner-run">${esc(runWarningFor(runOrbits(station), runMilestone(station)?.orbits ?? 0))}</dd>`] : []),
      ...(needsDockingPort(plan.manifest)
        ? (() => {
            const free = dockingPortsFreeAt(station, arrivalTick(view.window), plan.launchId ?? undefined);
            return [
              `<dt>Docking ports free then</dt><dd class="${free === 0 ? "warn" : ""}" id="planner-ports">${free}</dd>`,
              ...(free === 0
                ? [`<dt></dt><dd class="warn small">None will be free: it will wait in orbit, cargo safe, until one is. Send a cargo ship home, or keep fewer escape vehicles, to free one.</dd>`]
                : []),
            ];
          })()
        : []),
      `</dl>`,
      timeline(station.tick, view.window, arrivalTick(view.window)),
      // Why it can't go, next to the button that would send it.
      `<div class="planner-actions">` +
        `<button type="button" data-order${view.command ? "" : " disabled"}>${view.orderLabel}</button>` +
        `<button type="button" data-clear>${plan.launchId === null ? "Clear" : "Stop changing"}</button>` +
        `</div>`,
      ...(view.blockers.length > 0 ? [`<p class="bad small" id="planner-blockers">${view.blockers.join(" ")}</p>`] : []),
    ];
    render(plannerEl, html.join(""));
  }

  function renderLaunches(station: Station, c: CampaignReport): void {
    const launches: string[] = [];
    for (const l of c.launches) {
      const when = (l.status === "ordered" ? `lifts off orbit ${orbitOfTick(l.window)}` : `in flight, arrives orbit ${orbitOfTick(l.arrives)}`) + (l.scrubbed ? " · scrubbed once" : "");
      launches.push(
        `<div class="launch"><span>${LAUNCH_VEHICLES[l.vehicle].name}<br /><small>${when} · ${Math.round(l.mass)} kg</small></span>` +
          (l.status === "ordered"
            ? `<span class="launch-actions"><button type="button" data-change data-launch="${l.id}">Change</button><button type="button" data-cancel data-launch="${l.id}">Cancel</button></span>`
            : "") +
          `</div>`,
      );
    }
    // The Harvester (#238): its countdown, and a warning when no docking port is free.
    const harvester = harvesterReading(station);
    if (harvester) {
      const line = harvesterLine(harvester);
      launches.push(
        `<div class="launch" data-harvester><span>Harvester<br /><small>${esc(line.text)}</small>${line.warn ? `<br /><small class="warn">${esc(line.warn)}</small>` : ""}</span></div>`,
      );
    }
    for (const a of c.arrivals) {
      launches.push(
        `<div class="launch arrived"><span>${a.harvester ? "Harvester" : MODULE_TYPES[a.module].name}<br /><small>${a.crew ? `${a.crew} crew aboard · ` : ""}${a.visitors ? `${a.visitors} ${a.visitors === 1 ? "visitor" : "visitors"} aboard · ` : ""}arrived · waiting for a ${isSpacecraft(a.module) ? "docking " : ""}port</small></span>` +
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
    if (c.launches.length === 0) launches.push(`<p class="muted">Next window: orbit ${orbitOfTick(c.windows[0] ?? 0)}. Launches arrive ${orbitsLong(arrivalTick(0))} later.</p>`);
    render(listEl, launches.join(""));
  }
}
