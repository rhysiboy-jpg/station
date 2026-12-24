// Docking (campaign): what arrives on a launch waits in the dock queue until
// the player picks a free port: a module at a module port, a spacecraft (cargo
// ship, crew spacecraft) at a docking port. It then flies itself in over about a
// quarter orbit, joining nothing until it's done. A module with equipment
// slots then needs a hook-up spacewalk before anything but air passes.
//
// Cargo travels with what docks. When it has docked, its food and water go to
// the hold; so does a module's or crew spacecraft's equipment. A cargo ship's
// equipment waits for crew to unload it (a job), and then the ship leaves,
// freeing its docking port.
import { CARGO_SHIP, CENTRIFUGE, DOCKING_TICKS, ROBOTIC_ARM, HANDOVER_TICKS, LAUNCH_TRANSIT_ORBITS, EQUIPMENT_COSTS, MODULE_TYPES, isPayload, isSpacecraft, type EquipmentTypeId, type ModuleTypeId, type Side } from "./content";
import { RING, spinUpTicks } from "./centrifuge";
import { claimedCells } from "./equipment";
import { facingCell, heldCells, opposite, portsOf, type GridCell, type Placement, type Rotation } from "./geometry";
import { dropJobsOn, withHookUp, withUnload } from "./jobs";
import { checkPlacement, connectionsOf, type PlacementCheck } from "./placement";
import { withoutLeftovers } from "./leftovers";
import { scientistsIn } from "./roles";
import { spaceportOf, touristsFor } from "./spaceport";
import { crewRoomOf, escapeSeatsOf, newModule, type ModuleId, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** Supplies and equipment travelling on a launch. Supplies are in kg. */
export interface Cargo {
  food: number;
  water: number;
  /** Spare parts, kg (#156); none if absent. */
  spares?: number;
  /** Extinguishers (#165), by the unit; none if absent. */
  extinguishers?: number;
  /** Ore, kg (#238): only the Harvester brings it. */
  ore?: number;
  equipment: Partial<Record<EquipmentTypeId, number>>;
}

/** Something that has arrived and is waiting for a port. */
export interface Arrival {
  id: number;
  module: ModuleTypeId;
  /** Crew aboard, for a crew spacecraft: they come aboard with it. */
  crew?: number;
  /** How many of them are scientists (#172). */
  scientists?: number;
  /** A crew rotation: as many old crew go home after the handover. */
  rotation?: boolean;
  /** What it carries. */
  cargo?: Cargo;
  /** The running Host contract it's for: its payload, or its visitors' spacecraft (#147). */
  hostFor?: number;
  /** Visitors aboard a Host contract's spacecraft. */
  visitors?: number;
  /** A kept payload module (BEAM, #148): the robotic arm re-berths it at a module port, slowly. */
  reberth?: true;
  /** The Harvester (#238): a cargo ship from a nearby body, not a launch. */
  harvester?: true;
  /** The tick it gives up waiting for a port and leaves with its cargo (the Harvester, #238). */
  leavesAt?: number;
}

/**
 * A crew spacecraft has docked beside an escape vehicle already there: keep the
 * old one (more seats, its docking port stays taken) or send it home empty
 * (port freed). Until the player chooses, both stay.
 */
export interface CrewDecision {
  id: number;
  /** The spacecraft that has just docked. */
  newVehicleId: ModuleId;
  /**
   * A crew rotation instead: after the handover, this many old crew go home
   * in the old escape vehicle the player picks (the oldest, if they don't),
   * freeing its docking port.
   */
  rotation?: {
    crew: number;
    handoverUntil: number;
    leaving: ModuleId | null;
    /** The crew members the player chose to send home (#235), by record; the rest are picked as before. */
    goingHome?: number[];
  };
}

/** Cargo still aboard something docking or docked: a cargo ship until it's unloaded and leaves. */
export interface Delivery {
  moduleId: ModuleId;
  cargo: Cargo;
  /** The tick an unloaded cargo ship leaves. */
  leavesAt?: number;
  /** A crew rotation's spacecraft, until it has docked. */
  rotation?: boolean;
  /** The Harvester (#238). */
  harvester?: true;
}

export const equipmentCount = (equipment: Cargo["equipment"]) => Object.values(equipment).reduce((sum: number, n) => sum + (n ?? 0), 0);

export const equipmentMass = (equipment: Cargo["equipment"]) =>
  (Object.entries(equipment) as [EquipmentTypeId, number][]).reduce((sum, [id, n]) => sum + EQUIPMENT_COSTS[id].mass * n, 0);

/** Ticks of crew work to unload a cargo ship's equipment. */
export const unloadTicks = (equipment: Cargo["equipment"]) =>
  Math.max(CARGO_SHIP.minUnloadTicks, Math.round(equipmentMass(equipment) * CARGO_SHIP.unloadTicksPerKg));

export type DockRejection = "sandbox" | "no-such-arrival" | "docking-busy" | "no-arm" | "buries-equipment" | "not-at-spaceport" | Extract<PlacementCheck, { ok: false }>["reason"];

/** Whether a module placed here would sit where external equipment hangs, or is queued to (Rule E2a, #213). */
const buriesEquipment = (station: Station, placement: Placement): boolean => {
  const claimed = claimedCells(station);
  // A spacecraft's length lies in its port's approach (#298): only its cell at the port need be free of equipment.
  return heldCells(placement).some((c) => claimed.has(`${c.x},${c.y}`));
};
type Result = { ok: true; station: Station } | { ok: false; reason: DockRejection; message: string };

export function dockModule(station: Station, arrivalId: number, position: GridCell, rotation: Rotation): Result {
  const c = station.campaign;
  if (!c) return { ok: false, reason: "sandbox", message: "Docking is part of the campaign." };
  const arrival = c.arrivals.find((a) => a.id === arrivalId);
  if (!arrival) return { ok: false, reason: "no-such-arrival", message: "There's no such module waiting to dock." };
  if (station.modules.some((m) => m.attachment?.stage === "docking")) {
    return { ok: false, reason: "docking-busy", message: "Another module is docking. Wait for it to finish." };
  }
  if (arrival.reberth && !c.developed.includes("robotic-arm")) {
    return { ok: false, reason: "no-arm", message: `Re-berthing the ${MODULE_TYPES[arrival.module].name.toLowerCase()} needs the robotic arm: develop it first. It waits safely till then.` };
  }
  const placement = { type: arrival.module, position, rotation };
  const check = checkPlacement(station, placement);
  if (!check.ok) return check;
  // Tourists' ships dock only at a Spaceport (#257, R33).
  if (touristsFor(station, arrival.hostFor)) {
    const candidate = { ...newModule(station.nextModuleId, placement), attachment: { stage: "docking" as const, until: station.tick } };
    if (!spaceportOf([...station.modules, candidate], candidate.id)) {
      return { ok: false, reason: "not-at-spaceport", message: "Tourists' spacecraft dock only at a Spaceport. Choose one of its docking ports." };
    }
  }
  if (buriesEquipment(station, placement)) {
    return {
      ok: false,
      reason: "buries-equipment",
      message: "External equipment hangs in that space, or is queued to be fitted there. Remove it or cancel the install first, or dock somewhere else.",
    };
  }
  const module = {
    ...newModule(station.nextModuleId, placement),
    crew: arrival.crew ?? 0,
    // Crew roles (#172): the new scientists join the station's count once roles run.
    ...(arrival.scientists && c.roles ? { scientists: Math.min(arrival.scientists, arrival.crew ?? 0) } : {}),
    ...(arrival.hostFor === undefined ? {} : { hostFor: arrival.hostFor }),
    ...(arrival.visitors ? { visitors: arrival.visitors } : {}),
    // The robotic arm re-berths a kept module more slowly than a spacecraft docks itself.
    attachment: arrival.reberth
      ? { stage: "docking" as const, until: station.tick + DOCKING_TICKS * ROBOTIC_ARM.slowdown, ticks: DOCKING_TICKS * ROBOTIC_ARM.slowdown }
      : { stage: "docking" as const, until: station.tick + DOCKING_TICKS },
  };
  return {
    ok: true,
    station: {
      ...station,
      modules: [...station.modules, module],
      nextModuleId: station.nextModuleId + 1,
      campaign: {
        ...c,
        arrivals: c.arrivals.filter((a) => a !== arrival),
        ...(arrival.scientists && c.roles ? { roles: { ...c.roles, scientists: c.roles.scientists + Math.min(arrival.scientists, arrival.crew ?? 0) } } : {}),
        deliveries:
          arrival.cargo || arrival.rotation
            ? [
                ...c.deliveries,
                { moduleId: module.id, cargo: arrival.cargo ?? { food: 0, water: 0, equipment: {} }, ...(arrival.rotation ? { rotation: true } : {}), ...(arrival.harvester ? { harvester: true as const } : {}) },
              ]
            : c.deliveries,
      },
    },
  };
}

/** A free docking port a waiting spacecraft could dock at, and where it would sit. */
export interface DockingSpot {
  /** The module the docking port is on, and the side. */
  moduleId: ModuleId;
  side: Side;
  /** Where the spacecraft goes. */
  position: GridCell;
  rotation: Rotation;
}

const SIDES: Side[] = ["north", "east", "south", "west"];

/** The free docking ports a waiting spacecraft could dock at now, in module order. Empty for a module, or if none is free. */
export function dockingSpots(station: Station, arrivalId: number): DockingSpot[] {
  const arrival = station.campaign?.arrivals.find((a) => a.id === arrivalId);
  if (!arrival) return [];
  const spots = spotsFor(station, arrival.module);
  // Tourists' ships dock only at a Spaceport (#257, R33).
  if (!touristsFor(station, arrival.hostFor)) return spots;
  return spots.filter((spot) => station.modules.find((m) => m.id === spot.moduleId)?.type === "spaceport");
}

/** Where a spacecraft of this type could dock now. */
/** Docking ports free right now for a visiting vehicle. */
export const freeDockingPorts = (station: Station): number => spotsFor(station, "cargo-ship").length;

function spotsFor(station: Station, type: ModuleTypeId): DockingSpot[] {
  if (!isSpacecraft(type)) return [];
  const own = MODULE_TYPES[type].ports[0];
  if (!own) return [];
  const joined = new Set(connectionsOf(station).flatMap(({ a, b }) => [a, b].map((e) => `${e.port.x},${e.port.y},${e.port.side}`)));
  const spots: DockingSpot[] = [];
  for (const m of station.modules) {
    for (const port of portsOf(m)) {
      if (port.kind !== "docking" || joined.has(`${port.x},${port.y},${port.side}`)) continue;
      // Turn the spacecraft so its own port faces this one.
      const turns = (SIDES.indexOf(opposite(port.side)) - SIDES.indexOf(own.side) + 4) % 4;
      const spot = { moduleId: m.id, side: port.side, position: facingCell(port), rotation: (turns * 90) as Rotation };
      const placement = { type, position: spot.position, rotation: spot.rotation };
      if (checkPlacement(station, placement).ok && !buriesEquipment(station, placement)) spots.push(spot);
    }
  }
  return spots;
}

/**
 * A cargo ship's supplies, in words, one per kind it carries (#227): "40 kg of food", "2 extinguishers".
 * Only what it has: the news, the dock pop-up and the inspector all read this.
 */
export function cargoSupplies(cargo: Pick<Cargo, "food" | "water" | "spares" | "extinguishers" | "ore">): string[] {
  const kg = (n: number | undefined, what: string) => ((n ?? 0) > 0 ? [`${Math.round(n ?? 0)} kg of ${what}`] : []);
  const units = cargo.extinguishers ?? 0;
  return [
    ...kg(cargo.food, "food"),
    ...kg(cargo.water, "water"),
    ...kg(cargo.spares, "spare parts"),
    ...(units > 0 ? [`${units} ${units === 1 ? "extinguisher" : "extinguishers"}`] : []),
    ...kg(cargo.ore, "ore"),
  ];
}

/** Words as a list: "a", "a and b", "a, b and c". */
export const inWords = (parts: string[]): string => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

const addTo = (hold: Cargo, cargo: Partial<Cargo>): Cargo => {
  const equipment = { ...hold.equipment };
  for (const [id, n] of Object.entries(cargo.equipment ?? {}) as [EquipmentTypeId, number][]) equipment[id] = (equipment[id] ?? 0) + n;
  const spares = (hold.spares ?? 0) + (cargo.spares ?? 0);
  const extinguishers = (hold.extinguishers ?? 0) + (cargo.extinguishers ?? 0);
  const ore = (hold.ore ?? 0) + (cargo.ore ?? 0);
  return {
    food: hold.food + (cargo.food ?? 0),
    water: hold.water + (cargo.water ?? 0),
    ...(spares > 0 ? { spares } : {}),
    ...(extinguishers > 0 ? { extinguishers } : {}),
    ...(ore > 0 ? { ore } : {}),
    equipment,
  };
};

/**
 * What has finished docking this tick. Modules with slots wait for a hook-up
 * spacewalk (queued now); the rest are joined at once. What they carry goes to
 * the hold, except a cargo ship's equipment, which waits for its unload job.
 * Returns the station, news for each, and the kg of water delivered.
 */
export function finishDocking(station: Station): { station: Station; news: string[]; water: number } {
  const news: string[] = [];
  let next = station;
  let water = 0;
  for (const m of station.modules) {
    if (m.attachment?.stage !== "docking" || m.attachment.until > station.tick) continue;
    const type = MODULE_TYPES[m.type];
    const needsHookUp = type.slots > 0;
    next = {
      ...next,
      modules: next.modules.map((x) => {
        if (x.id !== m.id) return x;
        if (needsHookUp) return { ...x, attachment: { stage: "hook-up" as const } };
        const { attachment: _done, ...joined } = x;
        // A Centrifuge ring (#255, R31) joins spinning up: its beds count once it's done.
        return x.type === RING ? { ...joined, spinUntil: station.tick + spinUpTicks() } : joined;
      }),
    };
    if (needsHookUp) next = withHookUp(next, m.id);

    const c = next.campaign;
    const delivery = c?.deliveries.find((d) => d.moduleId === m.id);
    if (c && m.type === "cargo-ship") {
      const cargo = delivery?.cargo ?? { food: 0, water: 0, equipment: {} };
      const unload = equipmentMass(cargo.equipment) > 0;
      water += cargo.water;
      const rest: Delivery = { moduleId: m.id, cargo: { food: 0, water: 0, equipment: cargo.equipment }, ...(unload ? {} : { leavesAt: station.tick + CARGO_SHIP.leaveTicks }) };
      next = {
        ...next,
        campaign: {
          ...c,
          cargo: addTo(c.cargo, { food: cargo.food, water: cargo.water, spares: cargo.spares ?? 0, extinguishers: cargo.extinguishers ?? 0, ore: cargo.ore ?? 0 }),
          deliveries: [...c.deliveries.filter((d) => d !== delivery), { ...rest, ...(delivery?.harvester ? { harvester: true as const } : {}) }],
          // A Harvester delivery counted (#238).
          ...(delivery?.harvester && c.harvester ? { harvester: { ...c.harvester, delivered: c.harvester.delivered + 1 } } : {}),
        },
      };
      if (unload) next = withUnload(next, m.id, unloadTicks(cargo.equipment));
      const aboard = cargoSupplies(cargo);
      const hold = aboard.length > 0 ? `${inWords(aboard)} went to the hold` : "";
      news.push(
        `The ${delivery?.harvester ? "Harvester" : "cargo ship"} has docked: ` +
          (unload ? `${hold ? `${hold}, and ` : ""}its equipment is waiting to be unloaded.` : `${hold ? `${hold}. ` : ""}It will leave shortly.`),
      );
      continue;
    }
    if (m.hostFor !== undefined) {
      const who = touristsFor(next, m.hostFor) ? "tourists" : "visitors";
      news.push(m.visitors ? `The ${who}' spacecraft has docked: ${m.visitors} ${m.visitors === 1 ? "visitor is" : "visitors are"} aboard.` : `The ${type.name.toLowerCase()} has docked and is connected.`);
      continue;
    }
    if (c && m.type === "crew-vehicle" && next.modules.some((x) => x.type === "crew-vehicle" && x.id !== m.id && !x.attachment && x.hostFor === undefined)) {
      const rotation = delivery?.rotation ? { crew: m.crew, handoverUntil: station.tick + HANDOVER_TICKS, leaving: null } : undefined;
      next = {
        ...next,
        campaign: { ...c, decisions: [...c.decisions, { id: c.nextDecisionId, newVehicleId: m.id, ...(rotation ? { rotation } : {}) }], nextDecisionId: c.nextDecisionId + 1 },
      };
    }
    const handover = delivery?.rotation
      ? `The crew rotation's escape vehicle has docked. After a handover of about a quarter orbit, ${m.crew} of the old crew will go home.`
      : null;
    const after = next.campaign;
    if (after && delivery) {
      water += delivery.cargo.water;
      next = { ...next, campaign: { ...after, cargo: addTo(after.cargo, delivery.cargo), deliveries: after.deliveries.filter((d) => d !== delivery) } };
    }
    news.push(
      handover ??
        (needsHookUp
          ? `The ${type.name.toLowerCase()} has docked. A hook-up spacewalk will connect its power, cooling, water and data.`
          : m.type === RING
            ? `The Centrifuge ring has docked and is connected. It spins up over ${CENTRIFUGE.spinUpOrbits} orbits before its beds can be used.`
            : `The ${type.name.toLowerCase()} has docked and is connected.`),
    );
  }
  return { station: next, news, water };
}

/** Unloaded cargo ships whose time has come leave, freeing their docking ports. One with crew aboard waits for them to get out. */
export function departShips(station: Station): { station: Station; news: string[] } {
  const c = station.campaign;
  if (!c) return { station, news: [] };
  const leaving = c.deliveries.filter(
    (d) => d.leavesAt !== undefined && d.leavesAt <= station.tick && (station.modules.find((m) => m.id === d.moduleId)?.crew ?? 0) === 0,
  );
  if (leaving.length === 0) return { station, news: [] };
  const gone = new Set(leaving.map((d) => d.moduleId));
  return {
    station: withoutLeftovers({
      ...station,
      modules: station.modules.filter((m) => !gone.has(m.id)),
      campaign: { ...[...gone].reduce(dropJobsOn, c), deliveries: c.deliveries.filter((d) => !gone.has(d.moduleId)) },
    }),
    news: leaving.map((d) => {
      const m = station.modules.find((x) => x.id === d.moduleId);
      if (m && isPayload(m.type)) return "The visiting payload has left, freeing its docking port.";
      if (m?.hostFor !== undefined) return "The visitors have gone home in their spacecraft, freeing its docking port.";
      return d.harvester ? "The Harvester has left, freeing its docking port. It's back in a few orbits." : "The cargo ship has left, freeing its docking port.";
    }),
  };
}

/** Takes a spacecraft away: its module, anything aboard, and its jobs. */
function withoutSpacecraft(station: Station, moduleId: ModuleId): Station {
  const c = station.campaign;
  return withoutLeftovers({
    ...station,
    modules: station.modules.filter((m) => m.id !== moduleId),
    campaign: c && {
      ...dropJobsOn(c, moduleId),
      deliveries: c.deliveries.filter((d) => d.moduleId !== moduleId),
    },
  });
}

export type SendHomeRejection = "sandbox" | "no-such-module" | "not-a-cargo-ship" | "still-docking" | "crew-aboard" | "no-such-decision" | "not-an-old-vehicle" | "too-few-seats" | "not-a-rotation" | "bad-crew";
type SendHomeResult = { ok: true; station: Station } | { ok: false; reason: SendHomeRejection; message: string };
const refuseHome = (reason: SendHomeRejection, message: string): SendHomeResult => ({ ok: false, reason, message });

const withNews = (station: Station, text: string): Station => {
  const c = station.campaign;
  return c ? { ...station, campaign: { ...c, news: [...c.news, { tick: station.tick, text, change: 0 }] } } : station;
};

/** Sends a docked cargo ship home early, freeing its docking port. Equipment not yet unloaded goes with it, lost. */
export function sendShipHome(station: Station, moduleId: ModuleId): SendHomeResult {
  const c = station.campaign;
  if (!c) return refuseHome("sandbox", "Spacecraft are part of the campaign.");
  const ship = station.modules.find((m) => m.id === moduleId);
  if (!ship) return refuseHome("no-such-module", "There's no such module.");
  if (ship.type !== "cargo-ship") return refuseHome("not-a-cargo-ship", "Only a cargo ship can be sent home.");
  if (ship.attachment) return refuseHome("still-docking", "It's still docking. Send it home once it has docked.");
  if (ship.crew > 0) return refuseHome("crew-aboard", "Move the crew out of the cargo ship first.");
  const left = equipmentCount(c.deliveries.find((d) => d.moduleId === moduleId)?.cargo.equipment ?? {});
  return {
    ok: true,
    station: withNews(
      withoutSpacecraft(station, moduleId),
      left > 0
        ? `The cargo ship was sent home early, with ${left} piece${left === 1 ? "" : "s"} of equipment still aboard. Its docking port is free.`
        : "The cargo ship was sent home, freeing its docking port.",
    ),
  };
}

/**
 * Settles a crew decision: keep every escape vehicle (sendHome null), or send
 * an old one home empty, freeing its docking port. Crew aboard can never
 * outnumber the seats left.
 */
export function decideCrew(station: Station, decisionId: number, sendHome: ModuleId | null): SendHomeResult {
  const c = station.campaign;
  if (!c) return refuseHome("sandbox", "Spacecraft are part of the campaign.");
  const decision = c.decisions.find((d) => d.id === decisionId);
  if (!decision) return refuseHome("no-such-decision", "That has already been decided.");
  const settled = { ...station, campaign: { ...c, decisions: c.decisions.filter((d) => d !== decision) } };
  const vehicle = sendHome === null ? undefined : station.modules.find((m) => m.id === sendHome);
  const old = vehicle && vehicle.type === "crew-vehicle" && vehicle.id !== decision.newVehicleId && !vehicle.attachment && vehicle.hostFor === undefined;
  if (decision.rotation) {
    // A rotation: pick the vehicle the old crew go home in, when the handover is done.
    if (!vehicle || !old) return refuseHome("not-an-old-vehicle", "In a rotation the old crew go home: pick one of the escape vehicles that were already docked.");
    const rotation = { ...decision.rotation, leaving: vehicle.id };
    return { ok: true, station: { ...station, campaign: { ...c, decisions: c.decisions.map((d) => (d === decision ? { ...d, rotation } : d)) } } };
  }
  if (sendHome === null) return { ok: true, station: settled };
  if (!vehicle || !old) {
    return refuseHome("not-an-old-vehicle", "Pick one of the escape vehicles that were already docked.");
  }
  if (vehicle.crew > 0) return refuseHome("crew-aboard", "Move the crew out of that escape vehicle first.");
  const seatsLeft = escapeSeatsOf(station.modules.filter((m) => m.id !== sendHome));
  const crew = station.modules.reduce((sum, m) => sum + m.crew, 0);
  if (crew > seatsLeft) return refuseHome("too-few-seats", `There would be ${seatsLeft} escape seats for ${crew} crew. Keep it.`);
  return { ok: true, station: withNews(withoutSpacecraft(settled, sendHome), "The old escape vehicle has gone home empty, freeing its docking port.") };
}

/**
 * Chooses who goes home in a crew rotation (#235): crew members by record, no more than the rotation sends home,
 * never the newcomers. Whoever isn't chosen is picked as before, when the handover is done.
 */
export function chooseGoingHome(station: Station, decisionId: number, members: number[]): SendHomeResult {
  const c = station.campaign;
  if (!c) return refuseHome("sandbox", "Crew rotations are part of the campaign.");
  const decision = c.decisions.find((d) => d.id === decisionId);
  if (!decision) return refuseHome("no-such-decision", "That has already been decided.");
  if (!decision.rotation) return refuseHome("not-a-rotation", "Only a crew rotation sends crew home.");
  const ids = [...new Set(members)];
  if (ids.length > decision.rotation.crew) return refuseHome("bad-crew", `This rotation sends ${decision.rotation.crew} home.`);
  const known = new Map(c.members.map((p) => [p.id, p]));
  if (ids.some((id) => !known.has(id))) return refuseHome("bad-crew", "Choose from the crew aboard.");
  if (ids.some((id) => known.get(id)?.moduleId === decision.newVehicleId)) return refuseHome("bad-crew", "The new crew have only just arrived: choose from the old crew.");
  const rotation = { ...decision.rotation, goingHome: ids };
  return { ok: true, station: { ...station, campaign: { ...c, decisions: c.decisions.map((d) => (d === decision ? { ...d, rotation } : d)) } } };
}

/** When a docked or docking cargo ship should leave, if crew keep unloading it. */
function expectedDeparture(station: Station, moduleId: ModuleId): number | null {
  const c = station.campaign;
  const delivery = c?.deliveries.find((d) => d.moduleId === moduleId);
  const ship = station.modules.find((m) => m.id === moduleId);
  if (!c || !ship) return null;
  if (delivery?.leavesAt !== undefined) return delivery.leavesAt;
  const job = c.jobs.find((j) => j.kind === "unload" && j.moduleId === moduleId);
  const equipment = delivery?.cargo.equipment ?? {};
  const docked = ship.attachment?.stage === "docking" ? ship.attachment.until : station.tick;
  const unload = job ? job.duration - job.progress : equipmentMass(equipment) > 0 ? unloadTicks(equipment) : 0;
  return docked + unload + CARGO_SHIP.leaveTicks;
}

const TRANSIT_TICKS = LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT;

/** Whether a launch with this manifest arrives as a spacecraft, needing a docking port. */
export const needsDockingPort = (manifest: { module?: ModuleTypeId; crew?: number }) => Boolean(manifest.crew) || !manifest.module;

/** When a Host contract's visitors or payload at a port leave: once their stay is done, or when the contract's time is up (#223). */
function hostedLeaves(station: Station, moduleId: ModuleId): number | null {
  const m = station.modules.find((x) => x.id === moduleId);
  const run = m?.hostFor === undefined ? undefined : station.campaign?.contracts.find((r) => r.id === m.hostFor);
  if (!m || !run?.host || !run.contract.host) return null;
  const docked = m.attachment?.stage === "docking" ? m.attachment.until : station.tick;
  const stayDone = docked + Math.max(0, run.contract.host.stay * TICKS_PER_ORBIT - run.host.stayed);
  return Math.min(stayDone, run.acceptedTick + run.contract.orbits * TICKS_PER_ORBIT);
}

/**
 * Docking ports free at a tick, as best the station can tell now: those free
 * now, plus those that cargo ships, Host contracts' visitors and payloads and old escape
 * vehicles going home after a rotation will have freed by then, less what's
 * already waiting in orbit, Host contracts' visitors and payloads on their way, a Harvester
 * due by then (#315), and the spacecraft on launches arriving before it (#223).
 */
export function dockingPortsFreeAt(station: Station, tick: number, exceptLaunch?: number): number {
  const c = station.campaign;
  if (!c) return 0;
  const now = spotsFor(station, "cargo-ship").length;
  const shipsLeaving = station.modules.filter((m) => m.type === "cargo-ship" && (expectedDeparture(station, m.id) ?? Infinity) <= tick).length;
  const hostedLeaving = station.modules.filter((m) => m.hostFor !== undefined && (hostedLeaves(station, m.id) ?? Infinity) <= tick).length;
  // A rotation's old escape vehicle goes home once the handover is done: for crew docked now, and crew on their way.
  const handedOver = c.decisions.filter((d) => d.rotation && d.rotation.handoverUntil <= tick).length;
  const rotationsDone = c.launches.filter((l) => l.id !== exceptLaunch && l.manifest.rotation && l.window + TRANSIT_TICKS + DOCKING_TICKS + HANDOVER_TICKS <= tick).length;
  const waiting = c.arrivals.filter((a) => isSpacecraft(a.module)).length;
  const hostedComing = c.contracts.filter((r) => r.contract.host && r.host && !r.host.arrived && r.host.arrives <= tick).length;
  const harvester = (c.harvester?.nextAt ?? Infinity) <= tick ? 1 : 0;
  const earlier = c.launches.filter((l) => l.id !== exceptLaunch && l.window + TRANSIT_TICKS <= tick && needsDockingPort(l.manifest)).length;
  return Math.max(0, now + shipsLeaving + hostedLeaving + handedOver + rotationsDone - waiting - hostedComing - harvester - earlier);
}

/**
 * Crew rotations whose handover is done: as many old crew as arrived go home
 * in the old escape vehicle the player picked (the oldest, if they didn't),
 * crew aboard it first, then from the rest of the station; it leaves, freeing
 * its docking port.
 */
export function finishRotations(station: Station): { station: Station; news: string[] } {
  const c = station.campaign;
  if (!c) return { station, news: [] };
  const news: string[] = [];
  let next = station;
  for (const d of c.decisions) {
    if (!d.rotation || d.rotation.handoverUntil > station.tick) continue;
    const olds = next.modules.filter((m) => m.type === "crew-vehicle" && m.id !== d.newVehicleId && !m.attachment && m.hostFor === undefined);
    const vehicle = olds.find((m) => m.id === d.rotation?.leaving) ?? olds[0];
    const campaign = next.campaign as NonNullable<Station["campaign"]>;
    next = { ...next, campaign: { ...campaign, decisions: campaign.decisions.filter((x) => x.id !== d.id) } };
    if (!vehicle) continue;
    // Take the old crew: from the vehicle first, then module by module, never the newcomers' spacecraft.
    let toGo = d.rotation.crew;
    const order = [vehicle, ...next.modules.filter((m) => m.id !== vehicle.id && m.id !== d.newVehicleId)];
    const taken = new Map<ModuleId, number>();
    // Crew roles (#172): engineers go first from each module; move scientists into the old vehicle to send them home.
    const scientistsTaken = new Map<ModuleId, number>();
    const take = (m: (typeof order)[number], n: number, scientists: number) => {
      if (n <= 0) return;
      taken.set(m.id, (taken.get(m.id) ?? 0) + n);
      if (scientists > 0) scientistsTaken.set(m.id, (scientistsTaken.get(m.id) ?? 0) + scientists);
      toGo -= n;
    };
    const left = (m: (typeof order)[number]) => m.crew - (taken.get(m.id) ?? 0);
    const scientistsLeft = (m: (typeof order)[number]) => scientistsIn(m) - (scientistsTaken.get(m.id) ?? 0);
    // Those the player chose (#235), wherever they are, unless they've since left.
    const members = (next.campaign as NonNullable<Station["campaign"]>).members;
    const chosen = members.filter((p) => d.rotation?.goingHome?.includes(p.id) && p.moduleId !== d.newVehicleId);
    const goneHome = new Set<number>();
    for (const p of chosen) {
      const m = order.find((x) => x.id === p.moduleId);
      if (!m || toGo <= 0 || left(m) <= 0) continue;
      const scientist = p.role === "scientist" && scientistsLeft(m) > 0;
      take(m, 1, scientist ? 1 : 0);
      goneHome.add(p.id);
    }
    // Then everyone aboard the old vehicle, engineers first; then engineers from the rest of the station; then scientists.
    const [first, ...rest] = order;
    if (first) {
      const n = Math.min(left(first), toGo);
      take(first, n, Math.max(0, n - (left(first) - scientistsLeft(first))));
    }
    for (const m of rest) take(m, Math.min(left(m) - scientistsLeft(m), toGo), 0);
    for (const m of rest) take(m, Math.min(scientistsLeft(m), toGo), Math.min(scientistsLeft(m), toGo));
    // Anyone left in the old vehicle beyond the rotation moves out before it goes (#218), keeping their role.
    let staying = vehicle.crew - (taken.get(vehicle.id) ?? 0);
    let staySci = Math.max(0, scientistsIn(vehicle) - (scientistsTaken.get(vehicle.id) ?? 0));
    const moved = new Map<ModuleId, { crew: number; scientists: number }>();
    for (const m of next.modules) {
      if (staying <= 0) break;
      if (m.id === vehicle.id || m.attachment || !MODULE_TYPES[m.type].pressurised) continue;
      const n = Math.min(staying, crewRoomOf(m, m.crew - (taken.get(m.id) ?? 0)));
      if (n <= 0) continue;
      const sci = Math.min(staySci, n);
      moved.set(m.id, { crew: n, scientists: sci });
      staying -= n;
      staySci -= sci;
    }
    for (const [id, x] of moved) {
      taken.set(id, (taken.get(id) ?? 0) - x.crew);
      if (x.scientists > 0) scientistsTaken.set(id, (scientistsTaken.get(id) ?? 0) - x.scientists);
    }
    const gone = d.rotation.crew - toGo + Math.max(0, staying);
    // Those who couldn't move out for want of room go home too, and are counted as gone.
    const scientistsGone = [...scientistsTaken.values()].reduce((a, b) => a + b, 0) + Math.max(0, staySci);
    next = {
      ...next,
      modules: next.modules.map((m) =>
        taken.has(m.id) ? { ...m, crew: m.crew - (taken.get(m.id) ?? 0), ...(scientistsTaken.has(m.id) ? { scientists: scientistsIn(m) - (scientistsTaken.get(m.id) ?? 0) } : {}) } : m,
      ),
    };
    const after = next.campaign as NonNullable<Station["campaign"]>;
    if (scientistsGone > 0 && after.roles) next = { ...next, campaign: { ...after, roles: { ...after.roles, scientists: Math.max(0, after.roles.scientists - scientistsGone) } } };
    // The chosen go home by name; tidying the records sends home the longest aboard of the rest.
    const mid = next.campaign as NonNullable<Station["campaign"]>;
    if (goneHome.size > 0) next = { ...next, campaign: { ...mid, members: mid.members.filter((p) => !goneHome.has(p.id)) } };
    next = withoutSpacecraft(next, vehicle.id);
    news.push(`The handover is done: ${gone} crew member${gone === 1 ? " has" : "s have"} gone home in the old escape vehicle, freeing its docking port.`);
  }
  return { station: next, news };
}
