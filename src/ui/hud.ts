// HTML panels: station status (time, orbit, totals) and the module inspector.
import { patch } from "./patch";
import {
  AIR_LIMITS,
  moduleWaitsOf,
  timeToShed,
  cutOffFromAirOf,
  levelAbove,
  levelBelow,
  worseLevel,
  WATER_LOW_FRACTION,
  type Level,
  BATTERY_FLOORS,
  failureOf,
  dataOf,
  heatOf,
  lifeSupportOf,
  TEMPERATURE_LIMITS,
  EQUIPMENT_TYPES,
  LOWEST_PRIORITY,
  RACKS_PER_CREW,
  hardpointsOf,
  MODULE_TYPES,
  campaignOf,
  crewSourceFor,
  orbitOf,
  powerOf,
  TICKS_PER_SECOND_AT_1X,
  type EquipmentType,
  type EquipmentTypeId,
  type ModulePower,
  type Priority,
  type MountRef,
  type ShedReason,
  type Warning,
  type PlacedModule,
  type Station,
} from "../sim";

const TIER_NAMES: Record<Priority, string> = {
  1: "Life-critical systems",
  2: "Water",
  3: "Cooling",
  4: "Science and comms",
};

const kw = (n: number) => `${n.toFixed(1)} kW`;
const sideName = { north: "N", east: "E", south: "S", west: "W" } as const;

export function renderStatus(station: Station): void {
  const orbit = orbitOf(station);

  const power = powerOf(station);

  text("orbit-label", `Orbit ${orbit.orbit}`);
  const phase = document.getElementById("phase-label");
  if (phase) {
    phase.textContent = orbit.phase === "day" ? "Day" : "Eclipse";
    phase.className = orbit.phase;
  }
  const marker = document.getElementById("orbit-marker");
  if (marker) marker.style.left = `${orbit.progress * 100}%`;
  const seconds = Math.ceil(orbit.ticksToNextPhase / TICKS_PER_SECOND_AT_1X);
  text("phase-countdown", `${orbit.phase === "day" ? "Eclipse" : "Sunrise"} in ${seconds}s at 1×`);

  const balance = document.getElementById("power-balance");
  if (balance) {
    const net = `${power.balance >= 0 ? "+" : "−"}${kw(Math.abs(power.balance))}`;
    balance.textContent = !power.powered ? "No power" : !power.supplied ? `Shedding · ${net}` : net;
    balance.className = !power.powered ? "bad" : !power.supplied || power.balance < 0 ? "warn" : "good";
  }
  text(
    "power-flow",
    `${power.production.toFixed(1)} / ${power.draw.toFixed(1)}${power.draw < power.demand ? ` of ${power.demand.toFixed(1)}` : ""} kW`,
  );
  const charge = power.capacity > 0 ? power.stored / power.capacity : 0;
  const shed = timeToShed(power);
  status(
    "power-shed",
    shed ? `${TIER_NAMES[shed.priority]} in ${Math.ceil(shed.ticks / TICKS_PER_SECOND_AT_1X)}s at 1×` : power.balance >= 0 ? "nothing: charging" : "–",
    shed ? (shed.priority <= 2 ? "bad" : "warn") : "",
  );
  text(
    "power-stored",
    power.capacity > 0 ? `${power.stored.toFixed(2)} / ${power.capacity.toFixed(0)} kWh · ${Math.round(charge * 100)}%` : "none",
  );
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
    const fill = bar.querySelector<HTMLElement>(".fill");
    if (fill) fill.style.width = `${charge * 100}%`;
  }

  const life = lifeSupportOf(station);
  status("crew-total", `${life.crew} / ${life.beds} beds`, life.beds === 0 ? "muted" : "");
  const airs = Object.values(life.modules).filter((a) => a.crew > 0 || a.co2 > 0 || a.o2 < 20.9);
  if (airs.length === 0) status("air-worst", "fresh", "good");
  else {
    const o2 = Math.min(...airs.map((a) => a.o2));
    const co2 = Math.max(...airs.map((a) => a.co2));
    const level = worseLevel(levelBelow(o2, AIR_LIMITS.o2), levelAbove(co2, AIR_LIMITS.co2));
    status("air-worst", `O₂ ${o2.toFixed(1)} · CO₂ ${co2.toFixed(2)}`, LEVEL_CLASS[level]);
  }
  text("air-oxygen", `${life.oxygen.toFixed(1)} kg`);
  const water = life.water;
  const waterLevel: Level =
    water.capacity === 0 ? "ok" : water.stored === 0 ? "red" : water.stored < water.capacity * WATER_LOW_FRACTION ? "yellow" : "ok";
  status(
    "water-total",
    water.capacity > 0 ? `${water.stored.toFixed(1)} / ${water.capacity.toFixed(0)} kg` : "no tanks",
    water.capacity > 0 && life.crew > 0 ? LEVEL_CLASS[waterLevel] : "muted",
  );

  const heat = heatOf(station);
  const hottest = Math.max(...Object.values(heat.modules).map((h) => h.temperature));
  status("heat-worst", `${hottest.toFixed(1)} °C`, LEVEL_CLASS[levelAbove(hottest, TEMPERATURE_LIMITS)]);
  const load = heat.networks.reduce((sum, n) => sum + n.load, 0);
  const capacity = heat.networks.reduce((sum, n) => sum + n.capacity, 0);
  status("heat-loop", `${load.toFixed(1)} / ${capacity.toFixed(1)} kW`, load > capacity ? "warn" : "good");

  const data = dataOf(station);
  status(
    "data-flow",
    `${data.produced.toFixed(1)} / ${Math.min(data.downlink, data.produced + data.stored).toFixed(1)} GB/h`,
    data.produced === 0 && data.downlink === 0 ? "muted" : data.produced > data.downlink ? "warn" : "good",
  );
  const filling = data.capacity > 0 && data.stored >= data.capacity * 0.95;
  status(
    "data-stored",
    data.capacity > 0 ? `${data.stored.toFixed(1)} / ${data.capacity} GB` : "no storage",
    filling ? "warn" : data.capacity === 0 ? "muted" : "",
  );
  status(
    "data-sent",
    `${data.downlinked.toFixed(1)} GB${data.lost > 0.05 ? ` · ${data.lost.toFixed(1)} lost` : ""}`,
    data.lost > 0.05 ? "warn" : "",
  );
  status("data-contact", data.contact ? "yes" : "no", data.contact ? "good" : "bad");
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
    case "water":
      return w.value <= 0 ? "No water" : `Water low: ${w.value.toFixed(1)} kg`;
    case "food":
      return w.value <= 0 ? "No food" : `Food low: ${w.value.toFixed(1)} kg`;
    case "power":
      return w.level === "red" ? "No power" : "Shedding equipment";
  }
}

export interface AlertActions {
  select(moduleId: number): void;
}

/** The alerts list: every current warning and offline module, red first. */
export function renderAlerts(station: Station, actions: AlertActions): void {
  const panel = document.getElementById("alerts");
  if (!panel) return;
  const failure = failureOf(station);
  const name = (id: number) => {
    const module = station.modules.find((m) => m.id === id);
    return module ? MODULE_TYPES[module.type].name : "Module";
  };
  const rows: string[] = [];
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
const LEVEL_CLASS: Record<Level, string> = { ok: "good", yellow: "warn", red: "bad" };


function status(id: string, value: string, className: string): void {
  text(id, value);
  const el = document.getElementById(id);
  if (el && el.className !== className) el.className = className;
}

export interface InspectorActions {
  unfit(moduleId: number, mount: MountRef): void;
  /** Add (positive) or remove (negative) crew, from the current headcount. */
  changeCrew(moduleId: number, delta: number): void;
  moveCrew(from: number, to: number): void;
  /** Send a docked cargo ship home early. */
  sendHome(moduleId: number): void;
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
  const power = powerOf(station).modules[module.id];
  const failure = failureOf(station).modules[module.id];

  const html: string[] = [];
  html.push(`<h2>${type.name}</h2>`);
  html.push(`<p class="muted">${type.width}×${type.height} · ${type.pressurised ? "pressurised" : "unpressurised"}</p>`);
  // A timed wait: how far along, and how long is left.
  const wait = moduleWaitsOf(station).find((w) => w.moduleId === module.id);
  if (wait) {
    const left = seconds(wait.ticksLeft);
    const what = { docking: "Docking", "hook-up": "Hook-up", unloading: "Unloading", handover: "Handover" }[wait.kind];
    const crewWork = wait.kind === "hook-up" || wait.kind === "unloading";
    html.push(`<p class="small wait">${what} · ${Math.floor(wait.progress * 100)}% · ${crewWork ? `about ${left} of crew work left` : `${left} left`} at 1×</p>`);
  }
  if (failure && (failure.offline || failure.level !== "ok")) {
    html.push(`<h3>Status</h3><dl class="totals">`);
    if (failure.offline) {
      html.push(`<dt>State</dt><dd class="bad">Offline</dd>`);
      html.push(`<dt></dt><dd class="muted">Crew moved out. Recovers below ${TEMPERATURE_LIMITS.yellow} °C.</dd>`);
    } else if (failure.ticksToOffline !== null) {
      html.push(`<dt>State</dt><dd class="bad">Offline in ${seconds(failure.ticksToOffline)} at 1×</dd>`);
    }
    for (const w of failure.warnings) {
      html.push(`<dt>${w.level === "red" ? "Red" : "Yellow"}</dt><dd class="${w.level === "red" ? "bad" : "warn"}">${warningText(w)}</dd>`);
    }
    html.push(`</dl>`);
  }
  if (cutOffFromAirOf(station).includes(module.id)) {
    html.push(
      `<p class="warn small">Cut off from the station's air: it's joined only through truss, which carries no air. Join it to a pressurised module.</p>`,
    );
  }
  const ship = campaignOf(station)?.cargoShips.find((x) => x.moduleId === module.id);
  if (ship) {
    const items = (Object.entries(ship.cargo.equipment) as [EquipmentTypeId, number][]).filter(([, n]) => n > 0);
    html.push(`<h3>Cargo</h3><dl class="totals">`);
    if (ship.docking) html.push(`<dt>Food / water</dt><dd>${ship.cargo.food.toFixed(0)} / ${ship.cargo.water.toFixed(0)} kg, to the hold on docking</dd>`);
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
        `<button type="button" data-send-home title="Frees its docking port now.${lost > 0 ? " Equipment not yet unloaded goes with it and is lost." : ""}">Send home${lost > 0 ? ` (${lost} not unloaded)` : ""}</button>`,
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

  const life = lifeSupportOf(station);
  const air = life.modules[module.id];
  if (air) {
    const bedsFree = life.beds - life.crew;
    const roomFree = type.maxCrew - module.crew;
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
    // Move a crew member here from a particular module.
    const others = station.modules.filter((m) => m.id !== module.id && m.crew > 0);
    if (others.length > 0 && roomFree > 0) {
      html.push(
        `<dt>Move here</dt><dd><span class="crew-move"><select data-move-select aria-label="Move a crew member here from">` +
          others.map((m) => `<option value="${m.id}">${MODULE_TYPES[m.type].short} (${m.crew})</option>`).join("") +
          `</select><button type="button" data-move>Move</button></span></dd>`,
      );
    }
    const campaign = campaignOf(station);
    if (campaign && module.crew > 0) {
      const working = campaign.jobs.filter((j) => j.workersFrom.includes(module.id));
      const tending = module.crew - working.length;
      const doing = working.map((j) => {
        if (j.kind === "hook-up") return "spacewalk: hooking up a module";
        const equipment = j.equipment ? EQUIPMENT_TYPES[j.equipment].name.toLowerCase() : "equipment";
        return `${j.spacewalk ? "spacewalk: " : ""}${j.kind === "install" ? "installing" : "removing"} ${equipment}`;
      });
      html.push(`<dt>Doing</dt><dd>${[...doing, ...(tending > 0 ? [`${tending} free to tend racks`] : [])].join("; ")}</dd>`);
    }
    if (type.beds > 0) html.push(`<dt>Beds</dt><dd>${type.beds}</dd>`);
    html.push(`<dt>O₂</dt><dd class="${LEVEL_CLASS[levelBelow(air.o2, AIR_LIMITS.o2)]}">${air.o2.toFixed(2)} kPa</dd>`);
    html.push(`<dt>CO₂</dt><dd class="${LEVEL_CLASS[levelAbove(air.co2, AIR_LIMITS.co2)]}">${air.co2.toFixed(2)} kPa</dd>`);
    const network = life.water.networks.find((n) => n.moduleIds.includes(module.id));
    if (network) {
      html.push(
        `<dt>Water</dt><dd>${network.stored.toFixed(1)} / ${network.capacity.toFixed(0)} kg${type.waterTank > 0 ? ` <small>(${type.waterTank} kg tank here)</small>` : ""}</dd>`,
      );
    }
    html.push(`</dl>`);
  }

  const heatReport = heatOf(station);
  const heat = heatReport.modules[module.id];
  if (heat) {
    html.push(`<h3 class="net heat">Heat</h3><dl class="totals">`);
    html.push(
      `<dt>Temperature</dt><dd class="${LEVEL_CLASS[levelAbove(heat.temperature, TEMPERATURE_LIMITS)]}">${heat.temperature.toFixed(1)} °C</dd>`,
    );
    html.push(`<dt>Makes</dt><dd>${kw(heat.made)}</dd>`);
    html.push(`<dt>Cooling takes</dt><dd>${kw(heat.removed)}</dd>`);
    if (Math.abs(heat.leaked) >= 0.05) {
      html.push(`<dt>${heat.leaked > 0 ? "Leaks out" : "Leaks in"}</dt><dd>${kw(Math.abs(heat.leaked))}</dd>`);
    }
    html.push(`</dl>`);
  }
  // Connections: what each connection to a neighbour carries, against its capacity.
  const powerConnections = powerOf(station).connections.filter((j) => j.a === module.id || j.b === module.id);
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


  const data = dataOf(station).modules[module.id];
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
          ? `<li><span>${EQUIPMENT_TYPES[equipment].name}${equipmentNote(equipment, power, power?.running.slots[index])}${idle}</span><button type="button" data-unfit="slot:${index}">Remove</button></li>`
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
        html.push(
          `<li><span>${EQUIPMENT_TYPES[h.equipment].name}${equipmentNote(h.equipment, power, power?.running.hardpoints[h.index])} <small>${where}</small></span><button type="button" data-unfit="hardpoint:${h.index}">Remove</button></li>`,
        );
      } else if (h.blocked) {
        html.push(`<li class="bad"><span>Blocked <small>${where}</small></span></li>`);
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
  if (panel.dataset.module === String(module.id) && patch(panel, next.content)) return;
  panel.dataset.module = String(module.id);
  panel.replaceChildren(next.content);
  panel.querySelector(".close")?.addEventListener("click", actions.close);
  // Buttons that can't act say why when clicked (data-why), rather than being disabled.
  for (const button of panel.querySelectorAll<HTMLButtonElement>("[data-why]")) {
    button.addEventListener("click", () => actions.explain(button, button.dataset.why ?? ""));
  }
  for (const button of panel.querySelectorAll<HTMLButtonElement>("[data-move-from]")) {
    button.addEventListener("click", () => actions.moveCrew(Number(button.dataset.moveFrom), module.id));
  }
  panel.querySelector("[data-move]")?.addEventListener("click", () => {
    const from = panel.querySelector<HTMLSelectElement>("[data-move-select]")?.value;
    if (from) actions.moveCrew(Number(from), module.id);
  });
  for (const button of panel.querySelectorAll<HTMLButtonElement>("[data-crew]")) {
    // The station moves on after this panel is built, so the action reads the live headcount.
    button.addEventListener("click", () => actions.changeCrew(module.id, Number(button.dataset.crew)));
  }
  panel.querySelector("[data-send-home]")?.addEventListener("click", () => actions.sendHome(module.id));
  for (const button of panel.querySelectorAll<HTMLButtonElement>("[data-unfit]")) {
    const [kind, index] = (button.dataset.unfit ?? "").split(":");
    button.addEventListener("click", () =>
      actions.unfit(module.id, { kind: kind as "slot" | "hardpoint", index: Number(index) }),
    );
  }
}

/** Priority tier and, when shed, why it has stopped. Zero-draw equipment never needs power. */
function equipmentNote(equipment: EquipmentTypeId, power: ModulePower | undefined, running: boolean | undefined): string {
  const type = EQUIPMENT_TYPES[equipment];
  if (type.draw === 0) return "";
  const floor = BATTERY_FLOORS[type.priority];
  const tip = `Priority ${type.priority} of ${LOWEST_PRIORITY} (${LOWEST_PRIORITY} is shed first). Runs on batteries down to ${Math.round(floor * 100)}% charge.`;
  const stopped = running === false ? `<br><small class="bad">Off: ${shedText(power?.shed[type.priority])}</small>` : "";
  return ` <small title="${tip}">P${type.priority}</small>${stopped}`;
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
  if (a.why) out.push(`data-why="${escapeAttr(a.why)}" class="unavailable" title="${escapeAttr(a.why)}"`);
  else if (a.title) out.push(`title="${escapeAttr(a.title)}"`);
  return out.join(" ");
}

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function text(id: string, value: string): void {
  const el = document.getElementById(id);
  if (el && el.textContent !== value) el.textContent = value;
}
