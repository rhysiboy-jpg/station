// The station's headline figures, each with its colour (#101): what the status
// panel's rows say, worked out from the station's readings. The status panel
// writes them to the page; the systems' lines show the same figures, so it no longer reads them back from another panel's elements. Pure:
// no DOM.
import {
  FOOD_LOW_ORBITS,
  orbitOf,
  hasEclipse,
  stationReadings,
  TICKS_PER_SECOND_AT_1X,
  timeToShed,
  waterLevel,
  airLevel,
  smokeLevel,
  NOMINAL_PRESSURE_KPA,
  temperatureLevel,
  foodLevel,
  crossingStatus,
  CAMPAIGN_ECONOMY,
  interestFade,
  reserveOf,
  standDownTicksLeft,
  escalationTicksLeft,
  BLOCS,
  TICKS_PER_ORBIT,
  type CrossingStatus,
  type Level,
  type Priority,
  type Station,
  NOMINAL_O2_KPA,
} from "../sim";

/** A headline row: its text, and its colour class ("" for none; undefined leaves the row's class alone). */
export interface StatusLine {
  text: string;
  className?: string;
}

export const LEVEL_CLASS: Record<Level, string> = { ok: "good", yellow: "warn", red: "bad" };
export const TIER_NAMES: Record<Priority, string> = {
  1: "Life-critical systems",
  2: "Water",
  3: "Cooling",
  4: "Science and comms",
};

const kw = (n: number) => `${n.toFixed(1)} kW`;

/** The debris crossing's countdown (#160): orbits to go, then each pass, and whether the crew are sheltering. */
export function crossingLine(x: CrossingStatus): StatusLine {
  const orbits = x.ticks / TICKS_PER_ORBIT;
  const shelter = x.sheltered > 0 ? " · crew sheltering" : "";
  if (x.phase === "pass") return { text: `pass ${x.pass} of ${x.passes} under way${shelter}`, className: "bad" };
  if (x.phase === "warning") return { text: `pass ${x.pass} of ${x.passes} in ${orbits.toFixed(2)} orbits${shelter}`, className: "bad" };
  const text = x.phase === "between" ? `pass ${x.pass} of ${x.passes} in ${orbits.toFixed(1)} orbits` : `in ${orbits.toFixed(1)} orbits`;
  return { text, className: orbits < 5 ? "warn" : "" };
}

/** Public interest (#171): out of 100, and how fast it fades once the fade is steeper than its base. */
export function interestLine(interest: number, scale = 1): StatusLine & { fade: string } {
  const fade = interestFade(interest, scale);
  const steep = fade > scale * CAMPAIGN_ECONOMY.publicInterest.fade.base + 1e-9;
  return { text: interest.toFixed(1), fade: `of 100${steep ? ` · −${fade.toFixed(1)} an orbit` : ""}`, className: interest < 15 ? "warn" : "" };
}

const kept = new WeakMap<Station, Record<string, StatusLine>>();

/** How soon a coming shed shows in the HUD: within half an orbit (#194). */
export const SHED_SOON_TICKS = TICKS_PER_ORBIT / 2;

/** Every headline row for this station, by the id of the element that shows it. */
export function statusLines(station: Station): Record<string, StatusLine> {
  const known = kept.get(station);
  if (known) return known;
  const r = stationReadings(station);
  const lines: Record<string, StatusLine> = {};
  const orbit = orbitOf(station);
  lines["orbit-label"] = { text: `Orbit ${orbit.orbit}` };
  // Geostationary has no Eclipse (#245): the sun never sets.
  lines["phase-countdown"] = {
    text: !hasEclipse(station) ? "Always in sunlight" : `${orbit.phase === "day" ? "Eclipse" : "Sunrise"} in ${Math.ceil(orbit.ticksToNextPhase / TICKS_PER_SECOND_AT_1X)}s at 1×`,
  };

  const power = r.power;
  const net = `${power.balance >= 0 ? "+" : "−"}${kw(Math.abs(power.balance))}`;
  lines["power-balance"] = {
    text: !power.powered ? "No power" : !power.supplied ? `Shedding · ${net}` : net,
    className: !power.powered ? "bad" : !power.supplied || power.balance < 0 ? "warn" : "good",
  };
  lines["power-flow"] = { text: `${power.production.toFixed(1)} / ${power.draw.toFixed(1)}${power.draw < power.demand ? ` of ${power.demand.toFixed(1)}` : ""} kW` };
  const charge = power.capacity > 0 ? power.stored / power.capacity : 0;
  const shed = timeToShed(power);
  lines["power-shed"] = {
    text: shed ? `${TIER_NAMES[shed.priority]} in ${Math.ceil(shed.ticks / TICKS_PER_SECOND_AT_1X)}s at 1×` : power.balance >= 0 ? "nothing: charging" : "–",
    className: shed ? (shed.priority <= 2 ? "bad" : "warn") : "",
  };
  // Shedding soon (#194): said in the HUD itself, not only in the power detail.
  if (shed && shed.ticks <= SHED_SOON_TICKS) lines["shed-soon"] = { text: `Sheds next: ${TIER_NAMES[shed.priority]} in ${Math.ceil(shed.ticks / TICKS_PER_SECOND_AT_1X)}s at 1×`, className: lines["power-shed"].className ?? "warn" };
  lines["power-stored"] = { text: power.capacity > 0 ? `${power.stored.toFixed(2)} / ${power.capacity.toFixed(0)} kWh · ${Math.round(charge * 100)}%` : "none" };

  const life = r.lifeSupport;
  lines["crew-total"] = { text: `${life.crew} / ${life.beds} beds`, className: life.beds === 0 ? "muted" : "" };
  const airs = Object.values(life.modules).filter((a) => a.crew > 0 || a.co2 > 0 || a.o2 < NOMINAL_O2_KPA - 0.1 || a.pressure < NOMINAL_PRESSURE_KPA || a.smoke > 0);
  if (airs.length === 0) lines["air-worst"] = { text: "fresh", className: "good" };
  else {
    const o2 = Math.min(...airs.map((a) => a.o2));
    const co2 = Math.max(...airs.map((a) => a.co2));
    const pressure = Math.min(...Object.values(life.modules).map((a) => a.pressure));
    const smoke = Math.max(...airs.map((a) => a.smoke));
    const level = airLevel({ o2, co2, pressure, smoke });
    // Low pressure (#155) leads: a leak is the emergency. Then smoke (#165, #225), once there's enough to warn of.
    const low = pressure < NOMINAL_PRESSURE_KPA ? `${pressure.toFixed(1)} kPa · ` : "";
    const smoky = smokeLevel(smoke) !== "ok" ? `Smoke ${smoke.toFixed(2)} · ` : "";
    lines["air-worst"] = { text: `${low}${smoky}O₂ ${o2.toFixed(1)} · CO₂ ${co2.toFixed(2)}`, className: LEVEL_CLASS[level] };
  }
  lines["air-oxygen"] = { text: `${life.oxygen.toFixed(1)} kg` };
  const water = life.water;
  lines["water-total"] = {
    text: water.capacity > 0 ? `${water.stored.toFixed(1)} / ${water.capacity.toFixed(0)} kg` : "no tanks",
    className: water.capacity > 0 && life.crew > 0 ? LEVEL_CLASS[waterLevel(water.stored, water.capacity)] : "muted",
  };

  const heat = r.heat;
  const hottest = Math.max(...Object.values(heat.modules).map((h) => h.temperature));
  lines["heat-worst"] = { text: `${hottest.toFixed(1)} °C`, className: LEVEL_CLASS[temperatureLevel(hottest)] };
  const load = heat.networks.reduce((sum, n) => sum + n.load, 0);
  const capacity = heat.networks.reduce((sum, n) => sum + n.capacity, 0);
  lines["heat-loop"] = { text: `${load.toFixed(1)} / ${capacity.toFixed(1)} kW`, className: load > capacity ? "warn" : "good" };

  const data = r.data;
  lines["data-flow"] = {
    text: dataFlowText(data),
    className: data.produced === 0 && data.downlink === 0 ? "muted" : data.produced > data.downlink ? "warn" : "good",
  };
  const filling = data.capacity > 0 && data.stored >= data.capacity * 0.95;
  lines["data-stored"] = { text: data.capacity > 0 ? `${data.stored.toFixed(1)} / ${data.capacity} GB` : "no storage", className: filling ? "warn" : data.capacity === 0 ? "muted" : "" };
  lines["data-sent"] = { text: `${data.downlinked.toFixed(1)} GB${data.lost > 0.05 ? ` · ${data.lost.toFixed(1)} lost` : ""}`, className: data.lost > 0.05 ? "warn" : "" };
  lines["data-contact"] = { text: data.contact ? "yes" : "no", className: data.contact ? "good" : "bad" };

  // The campaign's supplies.
  const c = r.campaign;
  if (c) {
    const orbits = (n: number | null) => (n === null ? "–" : n > 999 ? "999+ orbits" : `${Math.floor(n)} orbit${Math.floor(n) === 1 ? "" : "s"}`);
    // Food runs out at the rate the crew eat it: the same judgement as the food warning.
    const food = foodLevel(c.cargo.food, c.foodOrbitsLeft === null ? 0 : c.cargo.food / c.foodOrbitsLeft);
    lines["food"] = { text: c.cargo.food <= 0 ? "none left" : orbits(c.foodOrbitsLeft), className: food === "ok" ? "" : LEVEL_CLASS[food] };
    // Until an orbit has measured how fast it goes, say how much there is.
    // None left is red (#225), as food's is.
    lines["water-left"] =
      c.waterAboard <= 0
        ? { text: "none left", className: "bad" }
        : {
            text: c.waterOrbitsLeft === null ? `${Math.round(c.waterAboard)} kg aboard` : orbits(c.waterOrbitsLeft),
            className: c.waterOrbitsLeft !== null && c.waterOrbitsLeft < FOOD_LOW_ORBITS ? "warn" : "",
          };
    // The debris crossing's countdown (#160), until the station is through.
    const x = crossingStatus(station);
    if (x && x.phase !== "through") lines["crossing"] = crossingLine(x);
    // The Reserve (#168), from chapter 4: orbits with no launches, and what runs out first.
    const reserve = reserveOf(station);
    if (reserve) {
      const what = { food: "food", water: "water", spares: "spare parts", extinguishers: "extinguishers" }[reserve.shortest];
      lines["reserve"] = { text: reserve.orbits === Infinity ? "999+ orbits" : `${orbits(reserve.orbits)} · ${what}`, className: LEVEL_CLASS[reserve.level] };
    }
    // The Launch stand-down's countdown (#168), while launches are grounded.
    const grounded = standDownTicksLeft(station);
    if (grounded !== null) lines["stand-down"] = { text: `launches return in ${(grounded / TICKS_PER_ORBIT).toFixed(1)} orbits`, className: "bad" };
    // The Escalation's countdown (#176), while a bloc's vehicles are grounded.
    const escalated = escalationTicksLeft(station);
    const e = station.campaign?.escalation;
    if (escalated !== null && e) lines["escalation"] = { text: `${BLOCS[e.bloc].short} vehicles fly in ${(escalated / TICKS_PER_ORBIT).toFixed(1)} orbits`, className: "bad" };
    // World events (#175), while they last.
    const w = c.world;
    if (w.scrutiny) lines["scrutiny"] = { text: `${BLOCS[w.scrutiny.bloc].short} · ${w.scrutiny.orbitsLeft.toFixed(1)} orbits`, className: "warn" };
    if (w.disinformation.length > 0) lines["disinformation"] = { text: w.disinformation.map((d) => `${BLOCS[d.bloc].short} · ${d.orbitsLeft.toFixed(1)} orbits`).join(", "), className: "bad" };
  }
  kept.set(station, lines);
  return lines;
}

/** GB/h made and GB/h being sent, as the sim reports them (#229). */
export function dataFlowText(data: { produced: number; sending: number }): string {
  return `${data.produced.toFixed(1)} / ${data.sending.toFixed(1)} GB/h`;
}
