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
  type CampaignReport,
  type Command,
  type LaunchVehicleId,
  type ModuleTypeId,
  type Station,
} from "../sim";
import { chooseVehicle, chooseWindow, currentPlan, emptyPlan, planFor, planView, setModule, setRotation, stepItem, type Plan, type PlanItem, type PlanRow } from "./launchPlan";
import { runWarningFor } from "./runText";
import { foldedGroup } from "./foldedGroup";
import { createFold } from "./folding";
import { esc } from "./html";
import { harvesterLine } from "./harvesterText";
import { renderHtml as render } from "./renderHtml";
import { shown } from "./shown";
import type { CampaignActions } from "./campaignPanels";
import { money, orbitAt } from "./words";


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
    `<div class="timeline-labels"><span>Now · orbit ${orbitAt(now)}</span><span style="left:${at(liftoff)}">Lifts off · ${orbitAt(liftoff)}</span><span>Arrives · ${orbitAt(arrival)}</span></div>` +
    `</div>`
  );
}

export function bindLaunchesWindow(actions: CampaignActions): { render(station: Station, c: CampaignReport): void; reset(): void } {
  // The launch plan (#125): kept here while the window is closed or another is open, until ordered or cleared.
  const listEl = document.getElementById("launches-list") as HTMLElement;
  const plannerEl = document.getElementById("planner") as HTMLElement;
  // The vehicle, its load and Order: under what scrolls, so they stay in view (#371).
  const orderEl = document.getElementById("planner-order") as HTMLElement;
  const scroller = document.getElementById("launches-scroll") as HTMLElement;
  const fold = createFold();
  let plan: Plan = emptyPlan();
  let orderCommand: Command | null = null;
  const replan = (next: Plan) => {
    plan = next;
    actions.changed();
  };
  const keyed = (key: string | undefined) => [...plannerEl.querySelectorAll<HTMLElement>("[data-key]")].find((el) => el.dataset.key === key);
  /**
   * Does what a button in the planner asks, and keeps that button where it was: a first piece added puts a line at
   * the top, which would otherwise push the next click onto another row. Where its row has gone, the focus goes on
   * to what's left on the launch, or to the groups.
   */
  let settle: (() => void) | null = null;
  const inPlace = (button: HTMLElement, act: () => void) => {
    const key = button.dataset.key;
    const before = button.getBoundingClientRect().top;
    const focused = button === document.activeElement;
    act();
    // Once it's drawn, at the next frame.
    settle = () => {
      const now = keyed(key);
      if (now) scroller.scrollTop += now.getBoundingClientRect().top - before;
      else if (focused) (plannerEl.querySelector<HTMLElement>(".on-launch button") ?? plannerEl.querySelector<HTMLElement>(".group-face"))?.focus({ preventScroll: true });
      if (button.dataset.fold !== undefined) plannerEl.querySelector(".group.open")?.scrollIntoView({ block: "nearest" });
    };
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
    const { item, step, fold: group } = button.dataset;
    if (item !== undefined) inPlace(button, () => replan(stepItem(plan, item as PlanItem, Number(step))));
    if (button.dataset.offModule !== undefined) inPlace(button, () => replan(setModule(plan, null)));
    if (group !== undefined) {
      inPlace(button, () => {
        fold.toggle(group);
        actions.changed();
      });
    }
  });
  orderEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    // Ordered: the plan empties for the next one.
    if (button?.dataset.order !== undefined && orderCommand && actions.run(orderCommand)) replan(emptyPlan());
    if (button?.dataset.clear !== undefined) replan(emptyPlan());
  });
  for (const el of [plannerEl, orderEl]) el.addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    if (select.dataset.field === "vehicle") replan(chooseVehicle(plan, select.value ? (select.value as LaunchVehicleId) : null));
    if (select.dataset.field === "window") replan(chooseWindow(plan, Number(select.value)));
    if (select.dataset.field === "module") replan(setModule(plan, select.value ? (select.value as ModuleTypeId) : null));
    if (select.dataset.field === "rotation") replan(setRotation(plan, (e.target as HTMLInputElement).checked));
  });

  return {
    reset() {
      plan = emptyPlan();
      fold.set(null);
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
    // The same row can show twice, on the launch and in its group: `where` tells their buttons apart.
    const row = (where: string) => (r: PlanRow) =>
      `<li><span>${esc(r.name)} <small>${esc(r.note)}</small></span><span class="stepper">` +
      `<button type="button" data-key="${where}-fewer-${r.item}" data-item="${r.item}" data-step="-1" aria-label="Fewer: ${esc(r.name)}">−</button><span class="count">${r.count}</span>` +
      `<button type="button" data-key="${where}-more-${r.item}" data-item="${r.item}" data-step="1" aria-label="More: ${esc(r.name)}">+</button></span></li>`;
    const manifest = (where: string, rows: PlanRow[]) => `<ul class="manifest">${rows.map(row(where)).join("")}</ul>`;
    const arrives = arrivalTick(view.window);

    const module = view.module.options.find((o) => o.id === view.module.current);
    const nothing = !module && view.onLaunch.length === 0;

    // What to know before ordering: a run it sets back, or no docking port free when it arrives.
    const warnings: string[] = [];
    // The self-sufficient run (#242): supplies from Earth set it back to zero when they lift off.
    if (resetsRun(station, plan.manifest)) warnings.push(`<p class="warn small" id="planner-run">${esc(runWarningFor(runOrbits(station), runMilestone(station)?.orbits ?? 0))}</p>`);
    const ports = needsDockingPort(plan.manifest) ? dockingPortsFreeAt(station, arrives, plan.launchId ?? undefined) : null;
    if (ports === 0 && !nothing) warnings.push(`<p class="warn small">No docking port will be free: it will wait in orbit, cargo safe, until one is. Send a cargo ship home, or keep fewer escape vehicles, to free one.</p>`);

    const bodies: Record<string, () => string> = {
      module: () =>
        `<label class="setting">Module <select data-field="module">` +
        `<option value=""${view.module.current ? "" : " selected"}>None</option>` +
        view.module.options.map((o) => `<option value="${o.id}"${o.id === view.module.current ? " selected" : ""}${o.unlocked ? "" : " disabled"}>${esc(o.label)}</option>`).join("") +
        `</select></label>`,
      crew: () =>
        manifest("add", [view.crew, ...(view.scientists ? [view.scientists] : [])]) +
        // Crew rotation, offered once Fatigue gives crew a reason to go home (#236).
        (fatigueRuns(station) && (plan.manifest.crew ?? 0) > 0
          ? `<label class="setting rotation" title="The new crew replace as many old crew, who go home in an old escape vehicle after a quarter-orbit handover, freeing its docking port. You pick who goes when it docks.">` +
            `<input type="checkbox" data-field="rotation"${plan.manifest.rotation ? " checked" : ""} /> Crew rotation: as many old crew go home</label>`
          : ""),
    };
    render(
      plannerEl,
      [
        `<h3 id="planner-title">${view.title}</h3>`,
        `<div class="planner-when"><label>Window <select data-field="window">` +
          (stationReadings(station).campaign?.windows ?? []).map((w) => `<option value="${w}"${w === view.window ? " selected" : ""}>Orbit ${orbitAt(w)}</option>`).join("") +
          `</select></label><span class="muted">arrives orbit ${orbitAt(arrives)}</span></div>`,
        warnings.length > 0 ? `<div class="planner-warnings">${warnings.join("")}</div>` : "",
        `<section class="on-launch" aria-label="On this launch"><h4>On this launch</h4>`,
        nothing
          ? `<p class="muted small">Nothing yet. Add to it below.</p>`
          : `<ul class="manifest">` +
            (module ? `<li><span>${esc(MODULE_TYPES[module.id].name)} <small>${esc(module.label.split(" · ").slice(1).join(" · "))}</small></span><button type="button" class="inline" data-key="off-module" data-off-module>Take off</button></li>` : "") +
            view.onLaunch.map(row("on")).join("") +
            `</ul>`,
        `</section>`,
        `<h4 class="add-to-it">Add to it</h4>`,
        ...view.groups.map((g) => foldedGroup(g, fold.open === g.key, bodies[g.key] ?? (() => manifest("add", g.rows)))),
        `<dl class="totals">`,
        `<dt>Money after</dt><dd class="${view.moneyAfter < 0 ? "bad" : ""}">${money(view.moneyAfter)}</dd>`,
        view.credit > 0 ? `<dt>Launch credit</dt><dd>${money(view.credit)} off</dd>` : "",
        view.paid > 0 ? `<dt>Already paid</dt><dd>${money(view.paid)}</dd>` : "",
        ports !== null ? `<dt>Docking ports free then</dt><dd class="${ports === 0 ? "warn" : ""}" id="planner-ports">${ports}</dd>` : "",
        `</dl>`,
        timeline(station.tick, view.window, arrives),
        // Scrubs (#234): said up front, so a margin before a deadline is the player's choice.
        scrubsPossible(station) ? `<p class="small muted" id="planner-scrubs">Weather or a fault can hold a launch to the next window.</p>` : "",
      ].join(""),
    );

    const filled = view.massLimit === null ? 0 : Math.min(100, (view.mass / view.massLimit) * 100);
    render(
      orderEl,
      [
        `<div class="load-line"><select data-field="vehicle" aria-label="Vehicle" title="The vehicle it flies on">` +
          `<option value=""${view.chosen ? "" : " selected"}>${view.vehicle && !view.chosen ? `${esc(LAUNCH_VEHICLES[view.vehicle].name)} (cheapest)` : "Cheapest that fits"}</option>` +
          view.vehicles
            .map((v) => `<option value="${v.id}"${view.chosen && v.id === view.vehicle ? " selected" : ""}${v.cannot ? ` disabled title="${esc(v.cannot)}"` : ""}>${esc(v.label)}${v.grounded ? " (grounded)" : v.cannot ? " (can't carry this)" : ""}</option>`)
            .join("") +
          `</select>` +
          `<span class="load${view.overloaded ? " bad" : ""}">${Math.round(view.mass).toLocaleString("en")}${view.massLimit === null ? "" : ` of ${view.massLimit.toLocaleString("en")}`} kg</span></div>`,
        `<div class="load-bar${view.overloaded ? " bad" : ""}" aria-hidden="true"><span style="width:${filled.toFixed(1)}%"></span></div>`,
        view.note ? `<p class="small" role="status">${esc(view.note)}</p>` : "",
        view.vehicle && !view.chosen ? `<p class="muted small" id="planner-vehicle">${esc(view.vehicleWhy)}</p>` : "",
        // Why it can't go, next to the button that would send it.
        view.blockers.length > 0 ? `<p class="${nothing ? "muted" : "bad"} small" id="planner-blockers">${esc(view.blockers.join(" "))}</p>` : "",
        `<div class="planner-actions">` +
          `<button type="button" class="primary" data-order${view.command ? "" : " disabled"}>${view.orderLabel}</button>` +
          `<button type="button" data-clear>${plan.launchId === null ? "Clear" : "Stop changing"}</button></div>`,
      ].join(""),
    );
    settle?.();
    settle = null;
  }

  function renderLaunches(station: Station, c: CampaignReport): void {
    const launches: string[] = [];
    for (const l of c.launches) {
      const when = (l.status === "ordered" ? `lifts off orbit ${orbitAt(l.window)}` : `in flight, arrives orbit ${orbitAt(l.arrives)}`) + (l.scrubbed ? " · scrubbed once" : "");
      launches.push(
        `<div class="launch list-row"><span><strong>${LAUNCH_VEHICLES[l.vehicle].name}</strong><small>${when} · ${Math.round(l.mass)} kg</small></span>` +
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
        `<div class="launch list-row" data-harvester><span><strong>Harvester</strong><small>${esc(line.text)}</small>${line.warn ? `<small class="warn">${esc(line.warn)}</small>` : ""}</span></div>`,
      );
    }
    for (const a of c.arrivals) {
      launches.push(
        `<div class="launch list-row arrived"><span><strong>${a.harvester ? "Harvester" : MODULE_TYPES[a.module].name}</strong><small>${a.crew ? `${a.crew} crew aboard · ` : ""}${a.visitors ? `${a.visitors} ${a.visitors === 1 ? "visitor" : "visitors"} aboard · ` : ""}arrived · waiting for a ${isSpacecraft(a.module) ? "docking " : ""}port</small></span>` +
          `<span class="launch-actions"><button type="button" data-dock="${a.id}">Dock…</button></span></div>`,
      );
    }
    for (const d of c.decisions) {
      launches.push(
        `<div class="launch list-row arrived"><span><strong>${d.rotation ? "Crew rotation" : "New crew aboard"}</strong><small>${
          d.rotation ? `handover until orbit ${orbitAt(d.rotation.handoverUntil)}: pick the old crew's vehicle${station.campaign?.roles ? "; crew aboard it go first, then engineers" : ""}` : "keep the old escape vehicle, or send it home"
        }</small></span>` +
          `<span class="launch-actions"><button type="button" data-decide="${d.id}">Decide…</button></span></div>`,
      );
    }
    render(listEl, launches.join(""));
  }
}
