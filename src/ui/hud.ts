// HTML panels: station status (time, orbit, totals) and the module inspector.
import { patch } from "./patch";
import { setText } from "./setText";
import { heatWhy } from "./contractCards";
import { LEVEL_CLASS, statusLines, TIER_NAMES } from "./statusLines";
import { floorLabels } from "./powerGauge";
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
  moduleWaitsOf,
  wideIdleReason,
  cutOffFromAirOf,
  sealedOff,
  BATTERY_FLOORS,
  offlineWhy,
  cargoSupplies,
  inWords,
  EQUIPMENT_TYPES,
  LOWEST_PRIORITY,
  RACKS_PER_CREW,
  hardpointsOf,
  MODULE_TYPES,
  crewSourceFor,
  orbitOf,
  TICKS_PER_SECOND_AT_1X,
  type EquipmentType,
  type EquipmentTypeId,
  type ModuleId,
  type ModulePower,
  type Priority,
  type MountRef,
  type ShedReason,
  type Warning,
  type PlacedModule,
  type Station,
  stationReadings,
  leakAlerts,
  pressureLevel,
  pressureOf,
  TICKS_PER_ORBIT,
  type LeakAlert,
  PATCH_SPARES,
  REPAIR_SPARES,
  SERVICE_SPARES,
  WEAR,
  isDamaged,
  wearOf,
  wearRuns,
  equipmentName,
  fireIn,
  FIRE,
  REFIT_SPARES,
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


const kw = (n: number) => `${n.toFixed(1)} kW`;
const sideName = { north: "N", east: "E", south: "S", west: "W" } as const;

export function renderStatus(station: Station): void {
  const orbit = orbitOf(station);

  const power = stationReadings(station).power;

  // Every headline row, from the one place that works them out.
  const lines = statusLines(station);
  for (const [id, line] of Object.entries(lines)) {
    if (line.className === undefined) text(id, line.text);
    else status(id, line.text, line.className);
  }
  // The crossing's countdown shows only while one is coming (#160); the Reserve from chapter 4, and the stand-down while it lasts (#168).
  for (const row of ["crossing", "reserve", "stand-down", "escalation", "scrutiny", "disinformation", "shed-soon"]) {
    for (const id of [row, `${row}-label`]) {
      const el = document.getElementById(id);
      if (el) el.hidden = lines[row] === undefined;
    }
  }
  const phase = document.getElementById("phase-label");
  if (phase) {
    phase.textContent = orbit.phase === "day" ? "Day" : "Eclipse";
    phase.className = orbit.phase;
  }
  const marker = document.getElementById("orbit-marker");
  if (marker) marker.style.left = `${orbit.progress * 100}%`;
  const charge = power.capacity > 0 ? power.stored / power.capacity : 0;
  const bar = document.getElementById("battery-bar");
  if (bar) {
    bar.hidden = power.capacity === 0;
    if (!bar.querySelector(".floor")) {
      for (const [tier, floor] of Object.entries(BATTERY_FLOORS)) {
        if (floor === 0) continue;
        const mark = document.createElement("span");
        mark.className = "floor";
        mark.style.left = `${floor * 100}%`;
        mark.title = `${TIER_NAMES[Number(tier) as Priority]} (P${tier}) stop below ${Math.round(floor * 100)}%`;
        bar.append(mark);
      }
    }
    // What each floor sheds, in words (#119).
    const labels = document.getElementById("floor-labels");
    if (labels) {
      labels.hidden = bar.hidden;
      if (!labels.firstElementChild) labels.innerHTML = floorLabels().map((f) => `<li>${f.text}</li>`).join("");
    }
    const fill = bar.querySelector<HTMLElement>(".fill");
    if (fill) fill.style.width = `${charge * 100}%`;
  }
}

const seconds = (ticks: number) => `${Math.ceil(ticks / TICKS_PER_SECOND_AT_1X)}s`;

/** A warning in player terms. */
export function warningText(w: Warning): string {
  switch (w.condition) {
    case "temperature":
      return `Hot: ${w.value.toFixed(1)} °C`;
    case "o2":
      return `Low O₂: ${w.value.toFixed(1)} kPa`;
    case "co2":
      return `High CO₂: ${w.value.toFixed(2)} kPa`;
    case "pressure":
      return `Low pressure: ${w.value.toFixed(1)} kPa`;
    case "smoke":
      return `Smoke: ${w.value.toFixed(2)} g/m³`;
    case "water":
      return w.value <= 0 ? "No water" : `Water low: ${w.value.toFixed(1)} kg`;
    case "food":
      return w.value <= 0 ? "No food" : `Food low: ${w.value.toFixed(1)} kg`;
    case "power":
      return w.level === "red" ? "No power" : "Shedding equipment";
  }
}

/** How long a leak leaves, in words: "red in about 1.4 orbits". */
export function timeToRed(ticks: number): string {
  if (ticks <= 0) return "red now";
  const orbits = ticks / TICKS_PER_ORBIT;
  return orbits < 0.1 ? "red in moments" : `red in about ${orbits.toFixed(1)} orbit${orbits.toFixed(1) === "1.0" ? "" : "s"}`;
}

/** A leak's row in the alerts: the part of the station losing air, and its time to red. */
function leakRow(station: Station, leak: LeakAlert): string {
  // A known leak points at its module; an unknown one at the part of the station it's in.
  const known = leak.leaks.find((l) => l.found)?.moduleId;
  const where = known !== undefined ? MODULE_TYPES[station.modules.find((m) => m.id === known)?.type ?? "core-node"].name : `${leak.moduleIds.length} module${leak.moduleIds.length === 1 ? "" : "s"}`;
  const level = leak.ticksToRed <= 0 || leak.ticksToRed < TICKS_PER_ORBIT / 2 ? "red" : "yellow";
  return `<li class="${level} leak"><button type="button" data-module="${known ?? leak.moduleIds[0]}"><span>Air is being lost: ${where}</span><span>${timeToRed(leak.ticksToRed)}</span></button></li>`;
}

export interface AlertActions {
  select(moduleId: ModuleId): void;
}

/** The alerts list: every current warning and offline module, red first. */
export function renderAlerts(station: Station, actions: AlertActions): void {
  const panel = document.getElementById("alerts");
  if (!panel) return;
  const failure = stationReadings(station).failure;
  const name = (id: number) => {
    const module = station.modules.find((m) => m.id === id);
    return module ? MODULE_TYPES[module.type].name : "Module";
  };
  const rows: string[] = [];
  // Fires first (#165): the worst emergency.
  for (const fire of station.fires) {
    rows.push(`<li class="red fire"><button type="button" data-module="${fire.moduleId}"><span>${name(fire.moduleId)}</span><span>Fire: ${fire.size}</span></button></li>`);
  }
  // A part of the station losing air (#155): how long until it's red, which closing hatches changes.
  for (const leak of leakAlerts(station)) rows.push(leakRow(station, leak));
  for (const [id, s] of Object.entries(failure.modules)) {
    if (s.offline) rows.push(`<li class="offline"><button type="button" data-module="${id}"><span>${name(Number(id))}</span><span>Offline</span></button></li>`);
  }
  for (const w of failure.warnings) {
    const countdown = w.level === "red" ? failure.modules[w.moduleId]?.ticksToOffline : null;
    const detail = `${warningText(w)}${countdown != null ? ` · ${seconds(countdown)}` : ""}`;
    rows.push(
      `<li class="${w.level}"><button type="button" data-module="${w.moduleId}"><span>${name(w.moduleId)}</span><span>${detail}</span></button></li>`,
    );
  }
  panel.hidden = rows.length === 0;
  const markup = rows.length === 0 ? "" : `<h2>Alerts (${rows.length})</h2><ul>${rows.join("")}</ul>`;
  if (panel.dataset.markup === markup) return;
  panel.dataset.markup = markup;
  const next = document.createElement("template");
  next.innerHTML = markup;
  if (patch(panel, next.content)) return;
  panel.replaceChildren(next.content);
  // One listener for the whole list, reading the row's module when clicked.
  if (!panel.dataset.wired) {
    panel.dataset.wired = "1";
    panel.addEventListener("click", (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>("[data-module]");
      if (button) actions.select(Number(button.dataset.module));
    });
  }
}

/** The CSS class for each warning level. */


function status(id: string, value: string, className: string): void {
  text(id, value);
  const el = document.getElementById(id);
  if (el && el.className !== className) el.className = className;
}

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

export function renderInspector(station: Station, module: PlacedModule | undefined, actions: InspectorActions): void {
  const panel = document.getElementById("inspector");
  if (!panel) return;
  if (!module) {
    panel.hidden = true;
    panel.replaceChildren();
    return;
  }
  panel.hidden = false;
  const type = MODULE_TYPES[module.type];
  const power = stationReadings(station).power.modules[module.id];
  const failure = stationReadings(station).failure.modules[module.id];

  const html: string[] = [];
  html.push(`<h2>${type.name}</h2>`);
  html.push(`<p class="muted">${sizeText(module.type)} · ${type.pressurised ? "pressurised" : "unpressurised"}</p>`);
  // A timed wait: how far along, and how long is left.
  const wait = moduleWaitsOf(station).find((w) => w.moduleId === module.id);
  if (wait) {
    const left = seconds(wait.ticksLeft);
    const what = { docking: "Docking", "hook-up": "Hook-up", unloading: "Unloading", handover: "Handover", "spin-up": "Spinning up" }[wait.kind];
    const crewWork = wait.kind === "hook-up" || wait.kind === "unloading";
    html.push(`<p class="small wait"${wait.kind === "spin-up" ? " data-spin-up" : ""}>${what} · ${Math.floor(wait.progress * 100)}% · ${crewWork ? `about ${left} of crew work left` : `${left} left`} at 1×</p>`);
    if (wait.kind === "spin-up") html.push(`<p class="small muted">Its beds can be used once it's spun up.</p>`);
  }
  // A Greenhouse's crop (#237).
  const crop = cropReading(station, module.id);
  if (crop) {
    const lines = cropLines(crop);
    html.push(
      `<h3>Crop</h3><dl class="totals"><dt>Crop</dt><dd data-crop class="${crop.state === "stopped" ? "bad" : ""}">${esc(lines.state)}</dd>` +
        `<dt>Food</dt><dd>${esc(lines.food)}</dd></dl>` +
        (lines.warn ? `<p class="small bad">${esc(lines.warn)}</p>` : ""),
    );
  }
  // A Workshop's making (#239).
  const shop = workshopReading(station, module.id);
  if (shop) {
    const lines = workshopLines(shop);
    const held = station.campaign?.cargo.spares ?? 0;
    const need = WORKSHOP.extinguisherSpares;
    html.push(
      `<h3>Workshop</h3><dl class="totals"><dt>Making</dt><dd data-workshop class="${shop.making ? "" : "bad"}">${esc(lines.state)}</dd>` +
        `<dt>Ore</dt><dd>${esc(lines.ore)}</dd></dl>` +
        `<button type="button" data-make-extinguisher ${held < need ? attrs({ why: `An extinguisher takes ${need} kg of spare parts, and the hold has ${Math.floor(held)} kg.` }) : ""}>Make an extinguisher</button>` +
        `<p class="small muted">Takes ${need} kg of spare parts and half an orbit of crew work.</p>`,
    );
  }
  // The Control centre setting (#240).
  const mode = modeReading(station, module.id);
  if (mode) {
    const line = modeLine(mode);
    const buttons = (["normal", "boost", "economy"] as const)
      .map((m) => `<button type="button" data-mode="${m}" aria-pressed="${mode.set === m}" title="${esc(modeEffect(m))}"${mode.why && m !== "normal" ? ` ${attrs({ why: `It can't be set: ${mode.why}.` })}` : ""}>${MODE_NAMES[m]}</button>`)
      .join("");
    html.push(`<h3>Control</h3><div class="segmented" role="group" aria-label="Control centre setting">${buttons}</div><p class="small ${line.warn ? "bad" : "muted"}" data-mode-line>${esc(line.text)}</p>`);
  }
  if (failure && (failure.offline || failure.level !== "ok")) {
    html.push(`<h3>Status</h3><dl class="totals">`);
    if (failure.offline) {
      html.push(`<dt>State</dt><dd class="bad">Offline</dd>`);
      html.push(`<dt></dt><dd class="muted">${esc(offlineWhy(station, module))}</dd>`);
    } else if (failure.ticksToOffline !== null) {
      html.push(`<dt>State</dt><dd class="bad">Offline in ${seconds(failure.ticksToOffline)} at 1×</dd>`);
    }
    for (const w of failure.warnings) {
      html.push(`<dt>${w.level === "red" ? "Red" : "Yellow"}</dt><dd class="${w.level === "red" ? "bad" : "warn"}">${warningText(w)}</dd>`);
    }
    html.push(`</dl>`);
  }
  if (sealedOff(station, module.id)) {
    html.push(`<p class="warn small">Sealed off from the station's air by a closed hatch. Click the hatch to open it.</p>`);
  } else if (cutOffFromAirOf(station).includes(module.id)) {
    html.push(
      `<p class="warn small">Cut off from the station's air: it's joined only through truss, which carries no air. Join it to a pressurised module.</p>`,
    );
  }
  // Leaks (#156): a found leak can be patched; while any leak is still hidden, any module can be searched.
  const campaign = station.campaign;
  if (campaign && MODULE_TYPES[module.type].pressurised && station.leaks.length > 0) {
    const found = station.leaks.find((l) => l.moduleId === module.id && l.found);
    const queued = (kind: string) => campaign.jobs.some((j) => j.moduleId === module.id && j.kind === kind);
    html.push(`<h3>Leak</h3>`);
    if (found) {
      const needed = PATCH_SPARES[found.size];
      const held = campaign.cargo.spares ?? 0;
      html.push(`<p class="bad small">A ${found.size} leak is here. Patching it takes ${needed} kg of spare parts (${Math.floor(held)} kg in the hold).</p>`);
      html.push(
        queued("patch")
          ? `<p class="small">Crew are queued to patch it.</p>`
          : `<button type="button" data-leak-job="patch" ${held < needed ? attrs({ why: `It takes ${needed} kg of spare parts, and the hold has ${Math.floor(held)} kg. Order more on a launch.` }) : ""}>Patch</button>`,
      );
    } else if (station.leaks.some((l) => !l.found)) {
      html.push(`<p class="small">Air is being lost somewhere. Crew can search this module: about a tenth of an orbit.</p>`);
      html.push(queued("find-leak") ? `<p class="small">Crew are queued to search it.</p>` : `<button type="button" data-leak-job="find-leak">Find leak</button>`);
    } else html.pop();
  }
  // A fire (#165): fight it with extinguishers, or seal it off.
  const fire = campaign ? fireIn(station, module.id) : undefined;
  if (campaign && fire) {
    const needed = FIRE.extinguishers[fire.size];
    const held = campaign.cargo.extinguishers ?? 0;
    const queued = campaign.jobs.some((j) => j.moduleId === module.id && j.kind === "fight-fire");
    html.push(`<h3 class="bad">Fire</h3>`);
    html.push(`<p class="bad small" data-fire="${fire.size}">A ${fire.size} fire is burning here${fire.size === "small" ? ": it will grow" : ": it will spread through open hatches"}. Fighting it takes ${needed} ${needed === 1 ? "extinguisher" : "extinguishers"} (${held} in the hold).</p>`);
    html.push(
      queued
        ? `<p class="small">Crew are queued to fight it.</p>`
        : `<button type="button" data-fight-fire ${held < needed ? attrs({ why: `It takes ${needed} ${needed === 1 ? "extinguisher" : "extinguishers"}, and the hold has ${held}. Seal it off, or order more on a launch.` }) : ""}>Fight fire</button>`,
    );
  }
  // Burnt out (#166): offline, everything inside damaged, until crew refit it.
  if (campaign && station.burntOut.includes(module.id) && !fire) {
    const held = campaign.cargo.spares ?? 0;
    const queued = campaign.jobs.some((j) => j.moduleId === module.id && j.kind === "refit");
    html.push(`<h3 class="bad">Burnt out</h3>`);
    html.push(`<p class="bad small" data-burnt-out>A fire burnt itself out here. The module is offline and everything inside is damaged. A refit takes ${REFIT_SPARES} kg of spare parts (${Math.floor(held)} kg in the hold) and half an orbit of crew work.</p>`);
    html.push(
      queued
        ? `<p class="small">Crew are queued to refit it.</p>`
        : `<button type="button" data-refit ${held < REFIT_SPARES ? attrs({ why: `It takes ${REFIT_SPARES} kg of spare parts, and the hold has ${Math.floor(held)} kg. Order more on a launch.` }) : ""}>Refit</button>`,
    );
  }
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
  if (power) {
    html.push(`<h3 class="net power">Power</h3><dl class="totals">`);
    const status = power.offline
      ? `<dd class="bad">Offline</dd>`
      : !power.powered
      ? `<dd class="bad">Dark: ${shedText(power.shed[1])}</dd>`
      : power.draw < power.demand
        ? `<dd class="warn">Shedding P${power.runningUpTo + 1}+</dd>`
        : `<dd class="good">Powered</dd>`;
    html.push(`<dt>Status</dt>${status}`);
    html.push(`<dt>Uses</dt><dd>${kw(power.draw)}${power.draw < power.demand ? ` of ${kw(power.demand)}` : ""}</dd>`);
    html.push(`<dt>Makes</dt><dd>${kw(power.production)}</dd>`);
    if (power.capacity > 0) html.push(`<dt>Stores</dt><dd>${power.stored.toFixed(2)} / ${power.capacity} kWh</dd>`);
    html.push(`</dl>`);
  }

  const life = stationReadings(station).lifeSupport;
  const air = life.modules[module.id];
  if (air) {
    // Visitors take beds and room too (#147).
    const bedsFree = life.beds - life.crew - life.visitors;
    const roomFree = type.maxCrew - module.crew - (module.visitors ?? 0);
    const name = type.name.toLowerCase();
    const nameOf = (id: number) => {
      const m = station.modules.find((x) => x.id === id);
      return m ? MODULE_TYPES[m.type].name.toLowerCase() : "module";
    };
    // What + does here: add a new crew member, move one in from elsewhere, or explain why not.
    const source = crewSourceFor(station, module.id);
    let plus: string;
    if (roomFree <= 0) {
      plus = attrs({ why: `No room: a ${name} holds ${type.maxCrew} crew. Use another module, or move someone out first.` });
    } else if (life.beds === 0) {
      plus = attrs({ why: "Crew need somewhere to sleep: build a habitat first. Each habitat sleeps 4." });
    } else if (bedsFree > 0 && station.campaign === null) {
      plus = attrs({ crew: "1", title: `${bedsFree} bed${bedsFree === 1 ? "" : "s"} free on the station` });
    } else if (source !== undefined) {
      plus = attrs({ moveFrom: String(source), title: `All beds are taken: + moves one crew member here from the ${nameOf(source)}.` });
    } else if (station.campaign !== null) {
      plus = attrs({ why: "Everyone aboard is here already. In the campaign, new crew arrive by launch." });
    } else {
      plus = attrs({ why: "All beds are taken. Build another habitat to add crew." });
    }
    const minus =
      module.crew === 0
        ? attrs({ why: "There's no one here to remove." })
        : station.campaign !== null
          ? attrs({ why: "Crew can't leave the station in the campaign. Use + on another module to move someone there." })
          : attrs({ crew: "-1" });
    html.push(`<h3 class="net air">Crew and air</h3><dl class="totals">`);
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

  const heatReport = stationReadings(station).heat;
  const heat = heatReport.modules[module.id];
  if (heat) {
    html.push(`<h3 class="net heat">Heat</h3><dl class="totals">`);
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
  // Connections: what each connection to a neighbour carries, against its capacity.
  const powerConnections = stationReadings(station).power.connections.filter((j) => j.a === module.id || j.b === module.id);
  if (powerConnections.length > 0) {
    html.push(`<h3>Connections</h3><dl class="totals">`);
    for (const pj of powerConnections) {
      const other = pj.a === module.id ? pj.b : pj.a;
      const otherModule = station.modules.find((m) => m.id === other);
      const hj = heatReport.connections.find((h) => (h.a === pj.a && h.b === pj.b) || (h.a === pj.b && h.b === pj.a));
      const part = (flow: number, capacity: number, bottleneck: boolean, unit: string) =>
        `<span class="${bottleneck ? "bad" : Math.abs(flow) >= capacity * 0.75 ? "warn" : ""}">${Math.abs(flow).toFixed(1)}/${capacity} ${unit}</span>`;
      html.push(
        `<dt>${otherModule ? MODULE_TYPES[otherModule.type].short : "?"}</dt><dd>` +
          `power ${part(pj.flow, pj.capacity, pj.bottleneck, "kW")}` +
          (hj ? ` · heat ${part(hj.flow, hj.capacity, hj.bottleneck, "kW")}` : "") +
          `</dd>`,
      );
    }
    html.push(`</dl>`);
  }


  const data = stationReadings(station).data.modules[module.id];
  if (data && (data.produced > 0 || data.racksUntended > 0 || data.capacity > 0 || data.downlink > 0)) {
    html.push(`<h3 class="net data">Data</h3><dl class="totals">`);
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

  html.push(`<h3>Slots (${module.slots.length})</h3>`);
  if (module.slots.length === 0) html.push(`<p class="muted">No internal slots.</p>`);
  else {
    html.push("<ul>");
    // Racks are tended in slot order; running racks past the crew's reach idle.
    let tendable = (data?.racksWorking ?? 0);
    module.slots.forEach((equipment, index) => {
      let idle = "";
      if (equipment && (EQUIPMENT_TYPES[equipment] as EquipmentType).dataPerHour && power?.running.slots[index]) {
        if (tendable > 0) tendable--;
        else idle = `<br><small class="warn">Idle: needs crew to tend it</small>`;
      }
      html.push(
        equipment
          ? pieceRow(station, module.id, { kind: "slot", index }, equipment, `${equipmentNote(equipment, power, power?.running.slots[index])}${idle}`, "")
          : `<li class="muted"><span>Empty</span></li>`,
      );
    });
    html.push("</ul>");
  }

  const hardpoints = hardpointsOf(station, module);
  html.push(`<h3>Hardpoints (${hardpoints.length})</h3>`);
  if (hardpoints.length === 0) html.push(`<p class="muted">No hardpoints.</p>`);
  else {
    html.push("<ul>");
    for (const h of hardpoints) {
      const where = `${sideName[h.side]} face`;
      if (h.equipment) {
        const running = power?.running.hardpoints[h.index];
        // The Deep-space dish (#256): off a flank face, or with no radiator beside it, it doesn't run.
        const idle = wideIdleReason(station, module, h.index);
        const note = idle ? ` <br><small class="bad" data-dish-idle>Off: ${esc(idle)}</small>` : equipmentNote(h.equipment, power, running);
        html.push(pieceRow(station, module.id, { kind: "hardpoint", index: h.index }, h.equipment, note, ` <small>${where}</small>`));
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
  html.push(`<button type="button" class="close" aria-label="Close inspector">✕</button>`);

  const markup = html.join("");
  if (panel.dataset.markup === markup) return;
  panel.dataset.markup = markup;
  // While time runs the figures change every tick. Patch them in place when the
  // structure is unchanged, so buttons survive long enough to be clicked.
  const next = document.createElement("template");
  next.innerHTML = markup;
  if (panel.dataset.module === String(module.id) && patch(panel, next.content)) {
    inspectorActions = actions;
    return;
  }
  panel.dataset.module = String(module.id);
  panel.replaceChildren(next.content);
  inspectorActions = actions;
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

/**
 * One fitted piece in the inspector: its name and notes, then what can be done.
 * Damaged (#158, #164): Repair, with spare parts, or take it off (scrapped).
 * Worn (#164, from chapter 4): its wear, and Service.
 */
function pieceRow(station: Station, moduleId: ModuleId, mount: MountRef, equipment: EquipmentTypeId, notes: string, where: string): string {
  const name = EQUIPMENT_TYPES[equipment].name;
  const key = mountKey(moduleId, mount);
  const held = station.campaign?.cargo.spares ?? 0;
  const queued = (kind: string) => station.campaign?.jobs.some((j) => j.kind === kind && j.moduleId === moduleId && j.mount?.kind === mount.kind && j.mount.index === mount.index);
  const how = mount.kind === "hardpoint" ? "a spacewalk" : "inside work";
  const short = (needed: number, doing: string) => attrs({ why: `${doing} takes ${needed} kg of spare parts, and the hold has ${Math.floor(held)} kg. Order more on a launch.` });
  if (isDamaged(station, moduleId, mount.index, mount.kind)) {
    const needed = REPAIR_SPARES[equipment] ?? 0;
    return (
      `<li class="bad"><span>${name}<br><small class="bad">Damaged: does nothing until repaired (${needed} kg of spare parts, ${how})</small>${where}</span>` +
      (queued("repair") ? `<small>Repair queued</small>` : `<button type="button" data-repair="${key}" ${held < needed ? short(needed, "Repairing it") : ""}>Repair</button>`) +
      `</li>`
    );
  }
  // Built-in pieces (#237, E12) stay: Remove says why.
  const remove = (EQUIPMENT_TYPES[equipment] as EquipmentType).builtIn
    ? `<button type="button" ${attrs({ why: `The ${name.toLowerCase()} are built in: they come with the module and can't be taken out.` })}>Remove</button>`
    : `<button type="button" data-unfit="${key}">Remove</button>`;
  const wear = wearRuns(station) && (EQUIPMENT_TYPES[equipment] as EquipmentType).shields === undefined ? wearOf(station, moduleId, mount) : null;
  if (wear === null) return `<li><span>${name}${notes}${where}</span>${remove}</li>`;
  const level = wear >= WEAR.safeBelow ? "warn" : "muted";
  const wearNote = `<br><small class="${level}" data-wear="${key}">Wear ${Math.round(wear * 100)}%${wear >= WEAR.safeBelow ? ": due for service" : ""}</small>`;
  const service = queued("service")
    ? `<small>Service queued</small>`
    : wear > 0
      ? `<button type="button" data-service="${key}" ${held < SERVICE_SPARES ? short(SERVICE_SPARES, "Servicing it") : ""} title="${esc(`Clears its wear: ${SERVICE_SPARES} kg of spare parts, ${how}.`)}">Service</button>`
      : "";
  return `<li><span>${name}${notes}${wearNote}${where}</span>${service}${remove}</li>`;
}

/** Priority tier and, when shed, why it has stopped. Zero-draw equipment never needs power. */
function equipmentNote(equipment: EquipmentTypeId, power: ModulePower | undefined, running: boolean | undefined): string {
  const type = EQUIPMENT_TYPES[equipment];
  if (type.draw === 0) return "";
  const floor = BATTERY_FLOORS[type.priority];
  const tip = `Priority ${type.priority} of ${LOWEST_PRIORITY} (${LOWEST_PRIORITY} is shed first). Runs on batteries down to ${Math.round(floor * 100)}% charge.`;
  const stopped = running === false ? `<br><small class="bad">Off: ${shedText(power?.shed[type.priority])}</small>` : "";
  return ` <small title="${esc(tip)}">P${type.priority}</small>${stopped}`;
}

/** Why a tier is shed, in player terms. */
function shedText(reason: ShedReason | undefined): string {
  switch (reason?.kind) {
    case "no-supply":
      return "not enough power";
    case "battery-floor":
      return reason.floor > 0 ? `battery below ${Math.round(reason.floor * 100)}%` : "battery empty";
    case "waiting-for-full-battery":
      return "waiting for full battery";
    case "bottleneck":
      return "a connection on the way is full";
    default:
      return "no power";
  }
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


const text = setText;
