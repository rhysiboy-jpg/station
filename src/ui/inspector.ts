// The module inspector: one module's readings, and what can be done to it.
import { createFold } from "./folding";
import { foldedGroup, type FoldedGroup } from "./foldedGroup";
import { renderHtml } from "./renderHtml";
import { canShed, connectionsFigure, connectionsOf, crewFigure, equipmentFigure, moduleProblems, moduleState, powerFigure, shedOrder, shedText } from "./moduleDetails";
import { heatWhy } from "./contractCards";
import { LEVEL_CLASS } from "./statusLines";
import { crewLine, exerciseLine } from "./fatigueText";
import { cropLines } from "./cropText";
import { workshopLines } from "./workshopText";
import { MODE_NAMES, modeEffect, modeLine } from "./modeText";
import {
  approachHardpoint,
  sizeText,
  o2Level,
  mountKey,
  parseMountKey,
  co2Level,
  temperatureLevel,
  wideIdleReason,
  cargoSupplies,
  inWords,
  EQUIPMENT_TYPES,
  RACKS_PER_CREW,
  hardpointsOf,
  MODULE_TYPES,
  crewButtons,
  refusalOf,
  pieceWear,
  JOB_TICKS,
   Command,
  type EquipmentType,
  type EquipmentTypeId,
  type ModuleId,
  type ModulePower,
  type MountRef,
  type PlacedModule,
  type Station,
  stationReadings,
  pressureLevel,
  pressureOf,
  REPAIR_SPARES,
  SERVICE_SPARES,
  isDamaged,
  equipmentName,
  smokeLevel,
  engineersIn,
  rolesRun,
  crewFatigueIn,
  exerciseNow,
  cropReading,
  workshopReading,
  modeReading,
  type RunMode,
  WORKSHOP,
  scientistsIn,
  type CrewRole,
} from "../sim";
import { esc } from "./html";
import { orbitsLong, plural } from "./words";

import { seconds } from "./hud";

const kw = (n: number) => `${n.toFixed(1)} kW`;
const sideName = { north: "N", east: "E", south: "S", west: "W" } as const;

export interface InspectorActions {
  unfit(moduleId: ModuleId, mount: MountRef): void;
  /** Add (positive) or remove (negative) crew, from the current headcount. */
  changeCrew(moduleId: ModuleId, delta: number): void;
  moveCrew(from: number, to: number, role?: CrewRole): void;
  /** Send a docked cargo ship home early. */
  sendHome(moduleId: ModuleId): void;
  /** Queue crew to search a module for a leak, or to patch a found one (#156). */
  leakJob(moduleId: ModuleId, job: "find-leak" | "patch"): void;
  /** Queue repairing damaged equipment (#158, #164). */
  repair(moduleId: ModuleId, mount: MountRef): void;
  /** Queue fighting a fire (#165). */
  fightFire(moduleId: ModuleId): void;
  refit(moduleId: ModuleId): void;
  /** Set a module to Normal, Boost or Economy through a Control centre (#240). */
  setMode(moduleId: ModuleId, mode: RunMode): void;
  /** Queue making an extinguisher in a Workshop (#239). */
  makeExtinguisher(moduleId: ModuleId): void;
  /** Queue servicing worn equipment (#164). */
  service(moduleId: ModuleId, mount: MountRef): void;
  /** Say why something can't be done, next to the control the player tried. */
  explain(near: Element, text: string): void;
  close(): void;
}

/** Its name and its state. */
function heading(station: Station, module: PlacedModule): string {
  const state = moduleState(station, module);
  return `<header class="module-name"><h2>${MODULE_TYPES[module.type].name}</h2><span class="state ${state.tone}">${state.text}</span></header>`;
}

/** What's wrong and what fixes it, first; then what it's waiting for (#372). */
function problemsSection(station: Station, module: PlacedModule): string {
  return moduleProblems(station, module)
    .map(
      (p) =>
        `<div class="problem ${p.tone}" data-${p.mark}><p><strong class="${p.tone}">${esc(p.title)}</strong>${p.text ? ` <span>${esc(p.text)}</span>` : ""}</p>` +
        (p.queued ? `<p class="muted">${esc(p.queued)}</p>` : "") +
        (p.action ? `<button type="button" data-key="fix-${p.mark}" ${Object.entries(p.action.data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ")} ${ifRefused(station, p.action.command)}>${esc(p.action.label)}</button>` : "") +
        `</div>`,
    )
    .join("");
}

/** A Greenhouse's crop (#237). */
function cropSection(station: Station, module: PlacedModule): string {
  const html: string[] = [];
  const crop = cropReading(station, module.id);
  if (crop) {
    const lines = cropLines(crop);
    html.push(
      `<h3>Crop</h3><dl class="totals"><dt>Crop</dt><dd data-crop class="${crop.state === "stopped" ? "bad" : ""}">${esc(lines.state)}</dd>` +
        `<dt>Food</dt><dd>${esc(lines.food)}</dd></dl>` +
        (lines.warn ? `<p class="small bad">${esc(lines.warn)}</p>` : ""),
    );
  }
  return html.join("");
}

/** A Workshop's making (#239). */
function workshopSection(station: Station, module: PlacedModule): string {
  const html: string[] = [];
  const shop = workshopReading(station, module.id);
  if (shop) {
    const lines = workshopLines(shop);
    html.push(
      `<h3>Workshop</h3><dl class="totals"><dt>Making</dt><dd data-workshop class="${shop.making ? "" : "bad"}">${esc(lines.state)}</dd>` +
        `<dt>Ore</dt><dd>${esc(lines.ore)}</dd></dl>` +
        `<button type="button" data-make-extinguisher ${ifRefused(station, { type: "queue-make-extinguisher", moduleId: module.id })}>Make an extinguisher</button>` +
        `<p class="small muted">Takes ${WORKSHOP.extinguisherSpares} kg of spare parts and ${orbitsLong(JOB_TICKS["make-extinguisher"])} of crew work.</p>`,
    );
  }
  return html.join("");
}

/** The Control centre setting (#240). */
function controlSection(station: Station, module: PlacedModule): string {
  const html: string[] = [];
  const mode = modeReading(station, module.id);
  if (mode) {
    const line = modeLine(mode);
    const buttons = (["normal", "boost", "economy"] as const)
      .map((m) => `<button type="button" data-mode="${m}" aria-pressed="${mode.set === m}" title="${esc(modeEffect(m))}"${mode.why && m !== "normal" ? ` ${attrs({ why: `It can't be set: ${mode.why}.` })}` : ""}>${MODE_NAMES[m]}</button>`)
      .join("");
    html.push(`<h3>Control</h3><div class="segmented" role="group" aria-label="Control centre setting">${buttons}</div><p class="small ${line.warn ? "bad" : "muted"}" data-mode-line>${esc(line.text)}</p>`);
  }
  return html.join("");
}

/** A cargo ship's load, and sending it home. */
function cargoSection(station: Station, module: PlacedModule): string {
  const html: string[] = [];
  const ship = stationReadings(station).campaign?.cargoShips.find((x) => x.moduleId === module.id);
  if (ship) {
    const items = (Object.entries(ship.cargo.equipment) as [EquipmentTypeId, number][]).filter(([, n]) => n > 0);
    html.push(`<h3>Cargo</h3><dl class="totals">`);
    // Every supply it carries, spare parts and extinguishers too (#227), to the hold on docking.
    const supplies = cargoSupplies(ship.cargo);
    if (ship.docking && supplies.length > 0) html.push(`<dt>Supplies</dt><dd>${esc(inWords(supplies))}, to the hold on docking</dd>`);
    for (const [id, n] of items) html.push(`<dt>${EQUIPMENT_TYPES[id].name}</dt><dd>${n}</dd>`);
    if (items.length === 0 && !ship.docking) html.push(`<dt>Aboard</dt><dd class="muted">Nothing: it's unloaded</dd>`);
    if (ship.unloading) {
      const pct = Math.floor((ship.unloading.progress / ship.unloading.duration) * 100);
      html.push(`<dt>Unloading</dt><dd>${pct}% · ${seconds(ship.unloading.duration - ship.unloading.progress)} of crew work left</dd>`);
    }
    if (ship.leavesAt !== null) html.push(`<dt>Leaves</dt><dd>in ${seconds(Math.max(0, ship.leavesAt - station.tick))} at 1×</dd>`);
    html.push(`</dl>`);
    if (!ship.docking) {
      const lost = items.reduce((sum, [, n]) => sum + n, 0);
      html.push(
        `<button type="button" data-send-home title="${esc(`Frees its docking port now.${lost > 0 ? " Equipment not yet unloaded goes with it and is lost." : ""}`)}">Send home${lost > 0 ? ` (${lost} not unloaded)` : ""}</button>`,
      );
    }
  }
  return html.join("");
}

/** What it draws, makes and stores. */
function powerSection(station: Station, module: PlacedModule): string {
  const power = stationReadings(station).power.modules[module.id];
  const html: string[] = [];
  if (power) {
    html.push(`<h5>Power</h5><dl class="totals">`);
    const status = power.offline
      ? `<dd class="bad">Offline</dd>`
      : !power.powered
      ? `<dd class="bad">Dark: ${shedText(power.shed[1])}</dd>`
      : power.draw < power.demand
        ? `<dd class="warn">Some equipment shed</dd>`
        : `<dd class="good">Powered</dd>`;
    html.push(`<dt>Status</dt>${status}`);
    html.push(`<dt>Uses</dt><dd>${kw(power.draw)}${power.draw < power.demand ? ` of ${kw(power.demand)}` : ""}</dd>`);
    html.push(`<dt>Makes</dt><dd>${kw(power.production)}</dd>`);
    if (power.capacity > 0) html.push(`<dt>Stores</dt><dd>${power.stored.toFixed(2)} / ${power.capacity} kWh</dd>`);
    html.push(`</dl>`);
  }
  return html.join("");
}

/** Who's here, what they're doing, and the air they breathe. */
function crewSection(station: Station, module: PlacedModule): string {
  const type = MODULE_TYPES[module.type];
  const html: string[] = [];
  const life = stationReadings(station).lifeSupport;
  const air = life.modules[module.id];
  if (air) {
    const roomFree = type.maxCrew - module.crew - (module.visitors ?? 0);
    const nameOf = (id: number) => {
      const m = station.modules.find((x) => x.id === id);
      return m ? MODULE_TYPES[m.type].name.toLowerCase() : "module";
    };
    // What + does here: add a new crew member, move one in from elsewhere, or explain why not.
    const buttons = crewButtons(station, module);
    const plus =
      buttons.plus.does === "add"
        ? attrs({ crew: "1", title: `${plural(buttons.plus.bedsFree, "bed")} free on the station` })
        : buttons.plus.does === "move"
          ? attrs({ moveFrom: String(buttons.plus.from), title: `${station.campaign ? "" : "All beds are taken: "}+ moves one crew member here from the ${nameOf(buttons.plus.from)}.` })
          : attrs({ why: buttons.plus.why });
    const minus = buttons.minus.does === "remove" ? attrs({ crew: "-1" }) : attrs({ why: buttons.minus.why });
    html.push(`<dl class="totals">`);
    html.push(
      `<dt>Crew</dt><dd><span class="crew-control">` +
        `<button type="button" ${minus} aria-label="One fewer crew">−</button>` +
        `${module.crew} / ${type.maxCrew}` +
        `<button type="button" ${plus} aria-label="One more crew">+</button>` +
        `</span></dd>`,
    );
    // Crew roles (#172), from chapter 5.
    const roles = rolesRun(station);
    if (roles && module.crew > 0) {
      const sci = scientistsIn(module);
      html.push(`<dt>Roles</dt><dd data-roles>${sci} scientist${sci === 1 ? "" : "s"}, ${module.crew - sci} engineer${module.crew - sci === 1 ? "" : "s"}</dd>`);
    }
    // Fatigue (#236), from chapter 6: who's here, and how long they've been aboard.
    const aboard = crewFatigueIn(station, module.id);
    if (aboard.length > 0) {
      html.push(`<dt>Aboard</dt><dd data-crew-roster>${aboard.map((p) => `<div${p.fatigued ? ' class="fatigued"' : ""}>${esc(crewLine(p))}</div>`).join("")}</dd>`);
      // Exercise kits (#254): enough for everyone slows Fatigue.
      const exercise = exerciseLine(exerciseNow(station, stationReadings(station).power));
      if (exercise) html.push(`<dt>Exercise</dt><dd data-exercise>${esc(exercise)}</dd>`);
    }
    if (module.visitors) html.push(`<dt>Visitors</dt><dd>${module.visitors}, not crew. They do no jobs.</dd>`);
    // Move a crew member here from a particular module.
    const others = station.modules.filter((m) => m.id !== module.id && m.crew > 0);
    if (others.length > 0 && roomFree > 0) {
      html.push(
        `<dt>Move here</dt><dd><span class="crew-move"><select data-move-select aria-label="Move a crew member here from">` +
          others
            .flatMap((m) =>
              !roles
                ? [`<option value="${m.id}">${MODULE_TYPES[m.type].short} (${m.crew})</option>`]
                : (["engineer", "scientist"] as const)
                    .filter((r) => (r === "scientist" ? scientistsIn(m) : engineersIn(m)) > 0)
                    .map((r) => `<option value="${m.id}" data-role="${r}">${MODULE_TYPES[m.type].short}: ${r} (${r === "scientist" ? scientistsIn(m) : engineersIn(m)})</option>`),
            )
            .join("") +
          `</select><button type="button" data-move>Move</button></span></dd>`,
      );
    }
    const campaign = stationReadings(station).campaign;
    if (campaign && module.crew > 0) {
      const working = campaign.jobs.filter((j) => j.workersFrom.includes(module.id));
      // Two spacewalkers can both come from this module (#225): count crew, not jobs.
      const tending = module.crew - (campaign.crewOnJobs[module.id] ?? 0);
      const doing = working.map((j) => {
        if (j.kind === "hook-up") return "spacewalk: hooking up a module";
        if (j.kind === "find-leak") return "searching for a leak";
        if (j.kind === "patch") return "patching a leak";
        if (j.kind === "fight-fire") return "fighting a fire";
        if (j.kind === "refit") return "refitting a module";
        if (j.kind === "review") return "on the independent review";
        if (j.kind === "make-extinguisher") return "making an extinguisher";
        if (j.kind === "repair" || j.kind === "service") {
          return `${j.spacewalk ? "spacewalk: " : ""}${j.kind === "repair" ? "repairing" : "servicing"} ${j.equipment ? equipmentName(j.equipment) : "equipment"}`;
        }
        if (j.kind === "unload") return "unloading a cargo ship";
        const equipment = j.equipment ? EQUIPMENT_TYPES[j.equipment].name.toLowerCase() : "equipment";
        return `${j.spacewalk ? "spacewalk: " : ""}${j.kind === "install" ? "installing" : "removing"} ${equipment}`;
      });
      html.push(`<dt>Doing</dt><dd>${[...doing, ...(tending > 0 ? [`${tending} free to tend racks`] : [])].join("; ")}</dd>`);
    }
    if (type.beds > 0) html.push(`<dt>Beds</dt><dd>${type.beds}</dd>`);
    html.push(`<dt>O₂</dt><dd class="${LEVEL_CLASS[o2Level(air.o2)]}">${air.o2.toFixed(2)} kPa</dd>`);
    html.push(`<dt>CO₂</dt><dd class="${LEVEL_CLASS[co2Level(air.co2)]}">${air.co2.toFixed(2)} kPa</dd>`);
    // Smoke from a fire (#165), while there is some.
    if (air.smoke > 0.005) html.push(`<dt>Smoke</dt><dd class="${LEVEL_CLASS[smokeLevel(air.smoke)]}">${air.smoke.toFixed(2)} g/m³</dd>`);
    const pressure = pressureOf(station, module.id);
    html.push(`<dt>Pressure</dt><dd class="${LEVEL_CLASS[pressureLevel(pressure)]}">${pressure.toFixed(1)} kPa</dd>`);
    const network = life.water.networks.find((n) => n.moduleIds.includes(module.id));
    if (network) {
      html.push(
        `<dt>Water</dt><dd>${network.stored.toFixed(1)} / ${network.capacity.toFixed(0)} kg${type.waterTank > 0 ? ` <small>(${type.waterTank} kg tank here)</small>` : ""}</dd>`,
      );
    }
    html.push(`</dl>`);
  }
  return html.join("");
}

/** Its temperature, and what cooling takes away. */
function heatSection(station: Station, module: PlacedModule): string {
  const html: string[] = [];
  const heatReport = stationReadings(station).heat;
  const heat = heatReport.modules[module.id];
  if (heat) {
    html.push(`<h5>Heat</h5><dl class="totals">`);
    html.push(
      `<dt>Temperature</dt><dd class="${LEVEL_CLASS[temperatureLevel(heat.temperature)]}">${heat.temperature.toFixed(1)} °C</dd>`,
    );
    html.push(`<dt>Makes</dt><dd>${kw(heat.made)}</dd>`);
    html.push(`<dt>Cooling takes</dt><dd>${kw(heat.removed)}</dd>`);
    const why = heatWhy(station, module.id);
    if (why) html.push(`<dt>Held back</dt><dd class="bad heat-why">${why.replace(/: .*$/, "")}</dd>`);
    if (Math.abs(heat.leaked) >= 0.05) {
      html.push(`<dt>${heat.leaked > 0 ? "Leaks out" : "Leaks in"}</dt><dd>${kw(Math.abs(heat.leaked))}</dd>`);
    }
    html.push(`</dl>`);
  }
  return html.join("");
}

/** What each connection to a neighbour carries, against its capacity; and its size. */
function connectionsSection(station: Station, module: PlacedModule): string {
  const part = (flow: number, capacity: number, bottleneck: boolean) =>
    `<span class="${bottleneck ? "bad" : Math.abs(flow) >= capacity * 0.75 ? "warn" : ""}">${Math.abs(flow).toFixed(1)} of ${capacity} kW</span>`;
  const rows = connectionsOf(station, module).map(({ other, pj, hj }) => {
    const neighbour = station.modules.find((m) => m.id === other);
    return (
      `<li><h5>${neighbour ? MODULE_TYPES[neighbour.type].name : "Module"}</h5><dl class="totals"><dt>Power</dt><dd>${part(pj.flow, pj.capacity, pj.bottleneck)}</dd>` +
      (hj ? `<dt>Heat</dt><dd>${part(hj.flow, hj.capacity, hj.bottleneck)}</dd>` : "") +
      `</dl></li>`
    );
  });
  return (
    (rows.length > 0 ? `<ul class="connections">${rows.join("")}</ul>` : `<p class="muted">Joined to nothing.</p>`) +
    `<p class="muted small">${sizeText(module.type)} · ${MODULE_TYPES[module.type].pressurised ? "pressurised" : "unpressurised"}</p>`
  );
}

/** The data it makes, stores and sends. */
function dataSection(station: Station, module: PlacedModule): string {
  const html: string[] = [];
  const data = stationReadings(station).data.modules[module.id];
  if (data && (data.produced > 0 || data.racksUntended > 0 || data.capacity > 0 || data.downlink > 0)) {
    html.push(`<h5>Data</h5><dl class="totals">`);
    if (data.racksWorking + data.racksUntended > 0) {
      html.push(`<dt>Racks</dt><dd class="${data.racksUntended > 0 ? "warn" : ""}">${data.racksWorking} of ${data.racksWorking + data.racksUntended} tended</dd>`);
      if (data.racksUntended > 0) {
        html.push(`<dt></dt><dd class="muted">Each crew member tends ${RACKS_PER_CREW} racks.</dd>`);
      }
      html.push(`<dt>Makes</dt><dd>${data.produced.toFixed(1)} GB/h</dd>`);
    }
    if (data.capacity > 0) html.push(`<dt>Stores</dt><dd>${data.stored.toFixed(1)} / ${data.capacity} GB</dd>`);
    if (data.downlink > 0) html.push(`<dt>Sends</dt><dd>up to ${data.downlink.toFixed(1)} GB/h</dd>`);
    html.push(`</dl>`);
  }
  return html.join("");
}

/** What's in its slots. */
function slotsSection(station: Station, module: PlacedModule): string {
  const power = stationReadings(station).power.modules[module.id];
  const data = stationReadings(station).data.modules[module.id];
  const html: string[] = [];
  if (module.slots.length > 0) {
    html.push(`<h5>Slots</h5>`);
    html.push("<ul>");
    // Racks are tended in slot order; running racks past the crew's reach idle.
    let tendable = (data?.racksWorking ?? 0);
    module.slots.forEach((equipment, index) => {
      let idle = "";
      if (equipment && (EQUIPMENT_TYPES[equipment] as EquipmentType).dataPerHour && power?.running.slots[index]) {
        if (tendable > 0) tendable--;
        else idle = `<small class="warn">Idle: needs crew to tend it</small>`;
      }
      html.push(
        equipment
          ? pieceRow(station, module.id, { kind: "slot", index }, equipment, `${offNote(equipment, power, power?.running.slots[index])}${idle}`, "")
          : `<li class="muted"><span>Empty</span></li>`,
      );
    });
    html.push("</ul>");
  }
  return html.join("");
}

/** What's on its hardpoints. */
function hardpointsSection(station: Station, module: PlacedModule): string {
  const power = stationReadings(station).power.modules[module.id];
  const html: string[] = [];
  const hardpoints = hardpointsOf(station, module);
  if (hardpoints.length > 0) {
    html.push(`<h5>Hardpoints</h5>`);
    html.push("<ul>");
    for (const h of hardpoints) {
      const where = `${sideName[h.side]} face`;
      if (h.equipment) {
        const running = power?.running.hardpoints[h.index];
        // The Deep-space dish (#256): off a flank face, or with no radiator beside it, it doesn't run.
        const idle = wideIdleReason(station, module, h.index);
        const note = idle ? `<small class="bad" data-dish-idle>Off: ${esc(idle)}</small>` : offNote(h.equipment, power, running);
        html.push(pieceRow(station, module.id, { kind: "hardpoint", index: h.index }, h.equipment, note, where));
      } else if (h.blocked) {
        html.push(`<li class="bad"><span>Blocked <small>${where}</small></span></li>`);
      } else if (h.inEnvelope) {
        html.push(`<li class="muted" title="It faces into a Spin hub's spin envelope, where the Centrifuge ring turns."><span>Spin envelope <small>${where}</small></span></li>`);
      } else if (h.approach) {
        html.push(`<li class="muted" title="${esc(approachHardpoint(h.approach))}"><span>Docking approach <small>${where}</small></span></li>`);
      } else if (h.taken) {
        html.push(`<li class="muted" title="Equipment on a neighbouring module already uses the cell this faces."><span>Space taken <small>${where}</small></span></li>`);
      } else {
        html.push(`<li class="muted"><span>Empty <small>${where}</small></span></li>`);
      }
    }
    html.push("</ul>");
  }
  return html.join("");
}

/** The folded groups, in order, with what's in each: only those this module has. */
function groups(station: Station, module: PlacedModule): { group: FoldedGroup; body: () => string }[] {
  const crew = crewFigure(station, module);
  const power = powerFigure(station, module);
  const fitted = module.slots.length + module.hardpoints.length > 0;
  return [
    ...(fitted ? [{ group: { key: "equipment", title: "Equipment", ...equipmentFigure(station, module) }, body: () => slotsSection(station, module) + hardpointsSection(station, module) }] : []),
    ...(crew ? [{ group: { key: "crew", title: "Crew and air", ...crew }, body: () => crewSection(station, module) }] : []),
    ...(power ? [{ group: { key: "power", title: "Power and heat", ...power }, body: () => powerSection(station, module) + heatSection(station, module) + dataSection(station, module) }] : []),
    { group: { key: "connections", title: "Connections", ...connectionsFigure(station, module) }, body: () => connectionsSection(station, module) },
  ];
}

/** The group that's open; the one last opened, which opens on the next module; and the piece of equipment that's open. */
const group = createFold("equipment");
let lastGroup = "equipment";
const piece = createFold();
let shown: { station: Station; module: PlacedModule } | null = null;

export function renderInspector(station: Station, module: PlacedModule | undefined, actions: InspectorActions): void {
  const panel = document.getElementById("inspector");
  if (!panel) return;
  if (!module) {
    panel.hidden = true;
    panel.replaceChildren();
    delete panel.dataset.module;
    shown = null;
    return;
  }
  panel.hidden = false;
  inspectorActions = actions;
  shown = { station, module };
  const all = groups(station, module);
  const same = panel.dataset.module === String(module.id);
  if (!same) {
    group.set(all.some((g) => g.group.key === lastGroup) ? lastGroup : (all[0]?.group.key ?? null));
    piece.set(null);
  }
  const markup =
    heading(station, module) +
    problemsSection(station, module) +
    cargoSection(station, module) +
    cropSection(station, module) +
    workshopSection(station, module) +
    controlSection(station, module) +
    all.map((g) => foldedGroup(g.group, group.open === g.group.key, g.body)).join("") +
    `<button type="button" class="close" aria-label="Close inspector">✕</button>`;
  if (same && panel.dataset.markup === markup) return;
  panel.dataset.markup = markup;
  // While time runs the figures change every tick. They're patched in place while the
  // structure is unchanged, so buttons survive long enough to be clicked.
  if (same) renderHtml(panel, markup);
  else {
    panel.dataset.module = String(module.id);
    panel.innerHTML = markup;
    panel.scrollTop = 0;
  }
  if (!panel.dataset.bound) {
    panel.dataset.bound = "1";
    panel.addEventListener("click", (e) => inspectorClick(panel, e));
  }
}

/** The inspector's actions, as last rendered: its one click handler reads them live. */
let inspectorActions: InspectorActions | null = null;

/**
 * Every click in the inspector (#225): one handler, reading the clicked
 * button's data as it is now. Patching the panel in place changes a button's
 * attributes without rebuilding it, so per-button listeners went stale.
 */
function inspectorClick(panel: HTMLElement, e: Event): void {
  const actions = inspectorActions;
  const button = (e.target as Element).closest<HTMLButtonElement>("button");
  if (!actions || !button || !panel.contains(button)) return;
  const moduleId = Number(panel.dataset.module);
  const d = button.dataset;
  // Buttons name their piece by its mount key, which the sim reads back (#229).
  const mountIn = (value: string | undefined): MountRef => parseMountKey(value ?? "")?.mount ?? { kind: "slot", index: -1 };
  if (button.classList.contains("close")) return actions.close();
  // Folding is the panel's own: it's drawn again at once.
  if (d.fold !== undefined || d.piece !== undefined) {
    if (d.fold !== undefined) {
      group.toggle(d.fold);
      lastGroup = d.fold;
    } else if (d.piece !== undefined) piece.toggle(d.piece);
    if (shown) renderInspector(shown.station, shown.module, actions);
    panel.querySelector(d.piece !== undefined ? ".piece.open" : ".group.open")?.scrollIntoView({ block: "nearest" });
    return;
  }
  // Buttons that can't act say why when clicked (data-why), rather than being disabled.
  if (d.why !== undefined) return actions.explain(button, d.why);
  if (d.moveFrom !== undefined) return actions.moveCrew(Number(d.moveFrom), moduleId);
  if (d.move !== undefined) {
    const picked = panel.querySelector<HTMLSelectElement>("[data-move-select]")?.selectedOptions[0];
    if (!picked?.value) return;
    const role = picked.dataset.role;
    return actions.moveCrew(Number(picked.value), moduleId, role === "scientist" || role === "engineer" ? role : undefined);
  }
  if (d.crew !== undefined) return actions.changeCrew(moduleId, Number(d.crew));
  if (d.sendHome !== undefined) return actions.sendHome(moduleId);
  if (d.fightFire !== undefined) return actions.fightFire(moduleId);
  if (d.refit !== undefined) return actions.refit(moduleId);
  if (d.makeExtinguisher !== undefined) return actions.makeExtinguisher(moduleId);
  if (d.mode === "normal" || d.mode === "boost" || d.mode === "economy") return actions.setMode(moduleId, d.mode);
  if (d.leakJob !== undefined) return actions.leakJob(moduleId, d.leakJob as "find-leak" | "patch");
  if (d.repair !== undefined) return actions.repair(moduleId, mountIn(d.repair));
  if (d.service !== undefined) return actions.service(moduleId, mountIn(d.service));
  if (d.unfit !== undefined) return actions.unfit(moduleId, mountIn(d.unfit) as { kind: "slot" | "hardpoint"; index: number });
}

/** The command that queues repairing a piece, in a slot or on a hardpoint. */
export const repairOf = (moduleId: ModuleId, mount: MountRef): Command =>
  mount.kind === "slot" ? { type: "queue-repair", moduleId, slot: mount.index } : { type: "queue-repair", moduleId, hardpoint: mount.index };

/**
 * One fitted piece in the inspector (#372): its name and Wear, with Service beside it, or Repair if it's
 * damaged (#158, #164). Selected, it opens: where it is, when it's shed, and Remove.
 */
function pieceRow(station: Station, moduleId: ModuleId, mount: MountRef, equipment: EquipmentTypeId, notes: string, where: string): string {
  const name = EQUIPMENT_TYPES[equipment].name;
  const key = mountKey(moduleId, mount);
  const open = piece.open === key;
  const queued = (kind: string) => station.campaign?.jobs.some((j) => j.kind === kind && j.moduleId === moduleId && j.mount?.kind === mount.kind && j.mount.index === mount.index);
  const how = mount.kind === "hardpoint" ? "a spacewalk" : "inside work";
  const damaged = isDamaged(station, moduleId, mount.index, mount.kind);
  const worn = damaged ? null : pieceWear(station, moduleId, mount, equipment);
  let note = notes;
  let beside = "";
  if (damaged) {
    note = `<small class="bad">Damaged: does nothing until repaired (${REPAIR_SPARES[equipment] ?? 0} kg of spare parts, ${how})</small>`;
    beside = queued("repair") ? `<small>Repair queued</small>` : `<button type="button" data-key="repair-${key}" data-repair="${key}" aria-label="Repair: ${esc(name)}" ${ifRefused(station, repairOf(moduleId, mount))}>Repair</button>`;
  } else if (worn) {
    note += `<small class="${worn.due ? "warn" : "muted"}" data-wear="${key}">Wear ${Math.round(worn.wear * 100)}%${worn.due ? ": due for service" : ""}</small>`;
    if (queued("service")) beside = `<small>Service queued</small>`;
    else if (worn.wear > 0) {
      beside = `<button type="button" data-key="service-${key}" data-service="${key}" aria-label="Service: ${esc(name)}" ${ifRefused(station, { type: "queue-service", moduleId, mount }) || attrs({ title: `Clears its wear: ${SERVICE_SPARES} kg of spare parts, ${how}.` })}>Service</button>`;
    }
  }
  // Built-in pieces (#237, E12) stay: Remove says why.
  const remove = (EQUIPMENT_TYPES[equipment] as EquipmentType).builtIn
    ? `<button type="button" ${attrs({ why: `The ${name.toLowerCase()} are built in: they come with the module and can't be taken out.` })}>Remove</button>`
    : `<button type="button" data-unfit="${key}">Remove</button>`;
  return (
    `<li class="piece${open ? " open" : ""}"><div class="piece-line"><button type="button" class="piece-face" data-key="piece-${key}" data-piece="${key}" aria-expanded="${open}">` +
    `<span>${esc(name)}${where ? ` <small class="muted">${esc(where)}</small>` : ""}</span>${note}</button>${beside}</div>` +
    (open ? `<div class="piece-body">${canShed(equipment) ? `<p>${esc(shedOrder(EQUIPMENT_TYPES[equipment].priority))}</p>` : `<p>It uses no power.</p>`}${remove}</div>` : "") +
    `</li>`
  );
}

/** Why a piece has stopped, if it was shed. Equipment that draws nothing never needs power. */
function offNote(equipment: EquipmentTypeId, power: ModulePower | undefined, running: boolean | undefined): string {
  if (!canShed(equipment) || running !== false) return "";
  return `<small class="bad">Off: ${shedText(power?.shed[EQUIPMENT_TYPES[equipment].priority])}</small>`;
}

/** Greys a button out with the game's own reason, if its command would be refused now (#321). */
function ifRefused(station: Station, command: Command): string {
  const why = refusalOf(station, command);
  return why === null ? "" : attrs({ why });
}

/** Data attributes for a button: what it does, or why it can't (shown greyed, still clickable). */
function attrs(a: { crew?: string; moveFrom?: string; why?: string; title?: string }): string {
  const out: string[] = [];
  if (a.crew) out.push(`data-crew="${a.crew}"`);
  if (a.moveFrom) out.push(`data-move-from="${a.moveFrom}"`);
  // Not aria-disabled: clicking it does something (it explains why), and the title carries the reason.
  if (a.why) out.push(`data-why="${esc(a.why)}" class="unavailable" title="${esc(a.why)}"`);
  else if (a.title) out.push(`title="${esc(a.title)}"`);
  return out.join(" ");
}

