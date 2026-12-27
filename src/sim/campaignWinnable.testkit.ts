// The first campaign build is winnable: chapters 1 to 3 played through on
// Standard from a fresh campaign, using only commands and ticks, the way each
// challenge has a winnable test. A small autopilot makes the decisions a
// player would: take contracts it can meet, order what it needs as money
// allows, dock arrivals, install what arrives, and run experiments (pausing
// them through eclipse, when lab racks are shed to save the batteries). In
// chapter 3 it also chooses the front, shields it, seals off and patches
// leaks, repairs damage, and shelters the crew for each pass of the crossing.
// In chapter 4 it services anything past half worn, fights fires (or seals
// them off when it has no extinguishers), refits what burns out, keeps spare
// parts and extinguishers stocked, and comes through the Launch stand-down.
// In chapter 5 it assigns roles, takes on a Breakthrough programme and runs
// its experiments (the Long run through eclipse too), keeps a reserve, and
// comes through the Escalation. In chapter 6 it builds a Greenhouse, the Harvester and a Workshop, cools them,
// rotates its fatigued crew home, and runs 30 orbits with no supplies from Earth.
//
// It's played on seeds 1, 2 and 3 (#210), one file each (campaignWinnable.seed1.slow.test.ts and so on) so
// they run side by side: one seed passing shows little, as small changes reshuffle everything after them.
// The balance notes below are seed 1's.
import { describe, expect, it } from "vitest";
import {
  advance,
  connectionsOf,
  EQUIPMENT_TYPES,
  loadStation,
  saveStation,
  ATTITUDES,
  BOARD,
  applyCommand,
  campaignOf,
  CHAPTERS,
  DIFFICULTIES,
  ORBITS,
  carriesSupplies,
  checkPlacement,
  createCampaign,
  crewSourceFor,
  crossingStatus,
  dueForService,
  escalating,
  grounded,
  reserveOf,
  runWaitsFor,
  facesOf,
  failureOf,
  goingHomeChoices,
  isFatigued,
  frontShielding,
  holdReading,
  powerOf,
  PRESSURE_LIMITS,
  pressureOf,
  dockingPortsFreeAt,
  dockingSpots,
  hardpointsOf,
  stationReadings,
  hatchesOf,
  isSpacecraft,
  LAUNCH_VEHICLES,
  MODULE_COSTS,
  MODULE_TYPES,
  offerNeeds,
  orbitOf,
  offlineWhy,
  portsOf,
  TICKS_PER_ORBIT,
  UNLOCKS,
  type Command,
  type Attitude,
  type Contract,
  type EquipmentTypeId,
  type ModuleTypeId,
  type Placement,
  type Rotation,
  type Difficulty,
  type OrbitType,
  type Station,
} from "./index";
import { pieceProblem } from "./equipment";
import { BLOC_IDS, blocOf, blocStanding } from "./blocs";

const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
/** A vehicle's list price in this orbit type (#245): what the autopilot budgets for, as in low Earth orbit. */
const priceOf = (vehicle: keyof typeof LAUNCH_VEHICLES, s: Station) => LAUNCH_VEHICLES[vehicle].price * ORBITS[s.orbit].launchPrice;
const crewAboard = (s: Station) => s.modules.reduce((sum, m) => sum + m.crew, 0);
const has = (s: Station, type: ModuleTypeId) => s.modules.some((m) => m.type === type);

/**
 * Pacing (#204): the orbits in which the autopilot made a real decision, and
 * the orbit each chapter began, for the campaign played chapter by chapter.
 * Re-placing an experiment and toggling a hatch are routine, not decisions.
 */
const pace = { decisions: new Set<number>(), chapterStarts: new Map<number, number>() };
const ROUTINE: Command["type"][] = ["assign-experiment", "toggle-hatch"];
/** Whether play() is recording into `pace` now. */
let pacing = false;

/** Free play's floor of spare parts (#258): a large patch's worth. */
const FREE_PLAY_SPARES = 60;

/** Applies a command if the game accepts it; a refused one changes nothing. */
function tryRun(station: Station, command: Command): Station {
  // In Free play (#258) the run is only an Ambition: spare parts running short come from Earth, before a leak can't be patched.
  const shortOfSpares = station.campaign?.complete?.freePlay === true && (station.campaign.cargo.spares ?? 0) < FREE_PLAY_SPARES;
  if (noSupplies && !shortOfSpares && command.type === "order-launch" && carriesSupplies(command.manifest)) {
    watch6.suppliesRefused += 1;
    return station;
  }
  // While chapter 6's modules are still to dock, no other module is launched: it would take their money, and the
  // pressurised port they need.
  // On Hard the cooling truss goes up between them (#244).
  const allowed = ["greenhouse", "workshop", ...(station.difficulty === "hard" ? ["truss"] : [])];
  if (building6 && command.type === "order-launch" && command.manifest.module && !allowed.includes(command.manifest.module)) return station;
  const result = applyCommand(station, command);
  if (pacing && result.ok && !ROUTINE.includes(command.type)) pace.decisions.add(Math.floor(station.tick / TICKS_PER_ORBIT));
  return result.ok ? result.station : station;
}

/** A chapter's pace: its orbits, those with no decision, and the longest run of them in a row. */
function paceOf(chapter: number): { orbits: number; idle: number; longestGap: number } {
  const from = pace.chapterStarts.get(chapter) ?? 0;
  const to = pace.chapterStarts.get(chapter + 1) ?? from;
  let idle = 0;
  let gap = 0;
  let longestGap = 0;
  for (let orbit = from; orbit < to; orbit++) {
    if (pace.decisions.has(orbit)) gap = 0;
    else {
      idle += 1;
      gap += 1;
      longestGap = Math.max(longestGap, gap);
    }
  }
  return { orbits: to - from, idle, longestGap };
}

const STEP = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] } as const;

/** Whether a placement would join a pressurised module: a pressurised module joined only through truss gets no air. */
function joinsPressurised(station: Station, placement: Placement): boolean {
  return portsOf(placement).some((p) =>
    station.modules.some(
      (m) =>
        MODULE_TYPES[m.type].pressurised &&
        portsOf(m).some((q) => q.x === p.x + STEP[p.side][0] && q.y === p.y + STEP[p.side][1] && q.x + STEP[q.side][0] === p.x && q.y + STEP[q.side][1] === p.y),
    ),
  );
}

/** The first free port a module fits, scanning outward from the hub: a pressurised module at a pressurised module's port. */
function findPort(station: Station, module: ModuleTypeId): { position: { x: number; y: number }; rotation: Rotation } | null {
  // Chapter 6's modules go on the end of the chain (#242): further out.
  const reach = (station.campaign?.chapter ?? 1) >= 6 ? 14 : 8;
  for (let r = 1; r <= reach; r++) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        for (const rotation of [0, 90, 180, 270] as Rotation[]) {
          const placement = { type: module, position: { x, y }, rotation };
          if (!checkPlacement(station, placement).ok) continue;
          if (MODULE_TYPES[module].pressurised && !joinsPressurised(station, placement)) continue;
          return { position: { x, y }, rotation };
        }
      }
    }
  }
  return null;
}

/**
 * A truss of external equipment (#200, #202) docks where most of its hardpoints are free: the first port that fits
 * otherwise faces some of them into the station.
 */
function trussPort(station: Station, reach = (station.campaign?.chapter ?? 1) >= 6 ? 14 : 8): { position: { x: number; y: number }; rotation: Rotation } | null {
  let best: { position: { x: number; y: number }; rotation: Rotation } | null = null;
  let most = -1;
  // On Hard, beyond the Workshop once it's in (#244).
  const nearType = station.difficulty === "hard" && station.modules.some((m) => m.type === "workshop") ? "workshop" : "greenhouse";
  const near = (station.campaign?.chapter ?? 1) >= 6 ? station.modules.find((m) => m.type === nearType)?.position : undefined;
  // A truss mustn't take the last port the Greenhouse could join at, nor on Hard (#244), where the cooling truss can
  // dock before it, the Workshop's.
  const has = (type: ModuleTypeId) => station.modules.some((m) => m.type === type);
  const keepFor = !has("greenhouse") ? ("greenhouse" as const) : station.difficulty === "hard" && (station.campaign?.chapter ?? 1) >= 6 && !has("workshop") ? ("workshop" as const) : undefined;
  for (let r = 1; r <= reach; r++) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        for (const rotation of [0, 90, 180, 270] as Rotation[]) {
          const placement = { type: "truss" as const, position: { x, y }, rotation };
          if (!checkPlacement(station, placement).ok) continue;
          const trial = { ...placement, id: -1, slots: [], hardpoints: MODULE_TYPES.truss.hardpoints.map(() => null), crew: 0 };
          const free = hardpointsOf({ ...station, modules: [...station.modules, trial] }, trial).filter((h) => !h.blocked && !h.taken && !h.approach).length;
          if (keepFor && !findPort({ ...station, modules: [...station.modules, trial] }, keepFor)) continue;
          // In chapter 6, as near the Greenhouse as it can, to carry its heat away (#242).
          const score = near ? free * 100 - Math.abs(x - near.x) - Math.abs(y - near.y) : free;
          if (score > most) {
            most = score;
            best = { position: { x, y }, rotation };
          }
        }
      }
    }
    if (!near && most === MODULE_TYPES.truss.hardpoints.length) break;
  }
  // Nowhere near: further out, on the end of another truss.
  return best ?? (reach < 14 ? trussPort(station, 14) : null);
}

/** From chapter 5, the index of a reward choice that pays in public interest, if the contract offers one. */
function interestChoice(station: Station, k: Contract): number | undefined {
  if (report(station).chapter < 5) return undefined;
  const i = k.rewardChoices?.findIndex((r) => r.kind === "interest") ?? -1;
  return i < 0 ? undefined : i;
}

/**
 * In Free play (#258) the player goes for Even hand, both blocs trusting the station for 20 orbits: every contract met
 * for one bloc strains the other's sponsors, so it works for whichever trusts it less, and once both do, only for
 * sponsors in neither. Outside Free play, and once it's met, the board as it stands.
 */
function evenHanded<T extends { contract: Contract }>(station: Station, board: T[]): T[] {
  const c = station.campaign;
  if (!c?.complete?.freePlay || ambitionsMet(station).some((a) => a.id === "even-hand")) return board;
  const trust = BLOC_IDS.map((bloc) => blocStanding(c, bloc));
  // 1 is Trusted.
  const least = Math.min(...trust);
  return board.filter((o) => {
    const bloc = blocOf(c, o.contract.sponsor);
    return bloc === null || (least < 1 && blocStanding(c, bloc) === least);
  });
}

/** Whether a contract's holds are met right now, and its goals reachable. */
function canMeet(station: Station, k: Contract): boolean {
  // Breakthrough programmes are the chapter 5 autopilot's to choose.
  if (k.breakthrough) return false;
  // In geostationary (#245) visitors wait up to 8 orbits for a window, while the crew grows into their beds: none.
  if (station.orbit === "GEO" && k.host?.kind === "visitors") return false;
  // In chapter 6 a docking port is kept free for the Harvester (#242): no visitors or payloads.
  if (k.host && report(station).chapter >= 6) return false;
  // While launches are held, a sponsor's waits too (#314): its contract would fill a slot for orbits, and every one
  // taken would arrive in the same window, wanting the same docking port.
  if (k.host && grounded(station)) return false;
  // Once interest is a milestone (chapter 4 on), work the news would be unkind about isn't worth its pay.
  if (k.controversial && report(station).chapter >= 4) return false;
  if (k.kind === "research") {
    // Experiments run in lab racks fitted in a lab.
    const racks = station.modules.filter((m) => m.type === "lab" && !m.attachment).flatMap((m) => m.slots).filter((e) => e === "lab-rack").length;
    return racks > 0 && report(station).contracts.filter((r) => r.contract.kind === "research" && !r.contract.breakthrough).length < 2;
  }
  // From chapter 5, where interest is hard to hold (#203), other work takes one slot at most: the rest are kept for
  // research, and for work that pays in interest.
  if (report(station).chapter === 5 && interestChoice(station, k) === undefined && report(station).contracts.filter((r) => r.contract.kind !== "research").length >= 1) return false;
  const power = powerOf(station);
  const antenna = station.modules.some((m) => m.hardpoints.includes("antenna"));
  return (
    k.holds.every((h) => {
      // Layout-based holds it takes on once they're met, and hosts payloads (it docks them at the first port that
      // fits), as a player filling a wait would: from chapter 2's waits for the lab and its racks (#204). In chapter 3
      // only work for something already fitted, such as the antenna, until the crossing is through: leaks and debris
      // break the rest, and the penalties sank seeds 1 and 3 (#210). Fitted work needs something bought first.
      const layout = h.kind !== "crew" && h.kind !== "racks" && h.kind !== "coolerThan";
      // A payload only asking for power and a link is safe enough to host while the crossing is still to come (#222).
      const hostable = h.kind === "fitted" || h.kind === "payloadPowered" || h.kind === "payloadLinked";
      if (layout && (report(station).chapter < 2 || (report(station).chapter === 3 && !hostable && crossingStatus(station)?.phase !== "through"))) return false;
      const reading = holdReading(station, h, power);
      // A little margin on cooling, so a warm moment doesn't break it straight away.
      return h.kind === "coolerThan" ? reading.value < h.celsius - 0.5 : reading.met;
    }    ) && k.goals.every(() => antenna)
  );
}

/** What the autopilot has done, to check it really docked and decided. */
const tally = { cargoShipsDocked: 0, crewDecisions: 0, shelters: 0, services: 0, firesFought: 0, lowestReserve: Infinity, lowestReserveOf: "" };
/** Hatches the chapter 3 autopilot closed to seal off a leak, to open again for the patch. */
const sealed = new Set<string>();

/** What the autopilot does this step. */
function decide(station: Station, options = { launches: true }): Station {
  let s = station;
  const c = report(s);

  // A retainer past its minimum term is ended, freeing its slot (#149), as a player chasing bigger work would.
  for (const k of c.contracts) if (k.retainer?.free) s = tryRun(s, { type: "abandon-contract", contractId: k.id });

  // Contracts it can meet.
  // From chapter 5, where interest is the goal and money piles up, it takes public interest where a reward offers the choice.
  for (const offer of evenHanded(s, report(s).board)) if (canMeet(s, offer.contract)) s = tryRun(s, { type: "accept-contract", offerId: offer.offerId, reward: interestChoice(s, offer.contract) });

  // One launch at a time, for the soonest window.
  const window = report(s).windows[0] ?? 0;
  const money = report(s).money;
  const lab = has(s, "lab") || c.arrivals.some((a) => a.module === "lab") || c.launches.some((l) => l.manifest.module === "lab");
  const racks = s.modules.flatMap((m) => m.slots).filter((e) => e === "lab-rack").length + (c.cargo.equipment["lab-rack"] ?? 0);
  const coming = c.launches.reduce((sum, l) => sum + (l.manifest.crew ?? 0), 0) + c.arrivals.reduce((sum, a) => sum + (a.crew ?? 0), 0);
  if (options.launches && c.launches.length === 0) {
    const order = (vehicle: keyof typeof LAUNCH_VEHICLES, manifest: Parameters<typeof launch>[1]) => launch(vehicle, manifest);
    const launch = (vehicle: keyof typeof LAUNCH_VEHICLES, manifest: { equipment: Partial<Record<EquipmentTypeId, number>>; food: number; water: number; module?: ModuleTypeId; crew?: number }) =>
      tryRun(s, { type: "order-launch", vehicle, window, manifest });
    // Geostationary (#245): radiators shed four fifths, so cooling comes first whenever a loop runs near its
    // capacity: radiators for free hardpoints, or a truss of them when there are none.
    const hot = runningHot(s);
    const free = s.modules.filter((m) => !m.attachment).reduce((n, m) => n + hardpointsOf(s, m).filter((h) => !h.equipment && !h.blocked && !h.taken).length, 0);
    const radiatorsWaiting = (c.cargo.equipment.radiator ?? 0) > 0 || c.jobs.some((j) => j.equipment === "radiator") || c.arrivals.some((a) => a.module === "truss");
    // An antenna lost to shielding (chapter 3 takes the front faces) comes back up, or experiments' results never reach Earth.
    // With every hardpoint taken (radiators and shields), it comes up on a truss of its own, with radiators beside it.
    const noAntenna = s.orbit === "GEO" && c.chapter >= 3 && !s.modules.some((m) => m.hardpoints.includes("antenna")) && !c.jobs.some((j) => j.equipment === "antenna");
    const trussComing = c.arrivals.some((a) => a.module === "truss");
    if (noAntenna && free === 0 && !trussComing && money > priceOf("module-carrier", s) + MODULE_COSTS.truss.price + 20) {
      s = orderTruss(s, { antenna: (c.cargo.equipment.antenna ?? 0) > 0 ? 0 : 1, radiator: 3 });
    } else if (noAntenna && !(c.cargo.equipment.antenna ?? 0) && money > priceOf("light-cargo", s) + 10) {
      s = order("light-cargo", { equipment: { antenna: 1, ...(hot && !radiatorsWaiting ? { radiator: 1 } : {}) }, food: 40, water: 20 });
    } else if (hot && !radiatorsWaiting && free > 0 && money > priceOf("light-cargo", s) + 10) {
      s = order("light-cargo", { equipment: { radiator: Math.min(2, free) }, food: 40, water: 20 });
    } else if (hot && free === 0 && !trussComing && money > priceOf("module-carrier", s) + MODULE_COSTS.truss.price + 20) {
      // Radiators waiting in the hold with nowhere to go count toward the truss's.
      s = orderTruss(s, { radiator: Math.max(1, 3 - (c.cargo.equipment.radiator ?? 0)) });
    } else if (c.chapter === 1 && c.cargo.equipment["data-storage"] === undefined && !s.modules.some((m) => m.slots.includes("data-storage"))) {
      // In geostationary (#245) radiators shed only four fifths: two more come up with it.
      s = order("light-cargo", { equipment: { "data-storage": 1, antenna: 1, ...(s.orbit === "GEO" ? { radiator: 2 } : {}) }, food: 30, water: 0 });
    } else if (c.chapter >= 2 && !lab) {
      // Save up for the lab first: experiments need one. The Lab partnership's launch credit pays toward it (#204).
      if (money + (s.campaign?.launchCredit ?? 0) > priceOf("module-carrier", s) + MODULE_COSTS.lab.price + 5) s = order("module-carrier", { equipment: {}, food: 0, water: 0, module: "lab" });
    } else if (c.chapter >= 2 && racks === 0 && money > 60) {
      // Lab racks for experiments, an antenna to send results, a radiator for their heat, batteries for the night.
      s = order("medium-cargo", { equipment: { "lab-rack": 2, antenna: 1, radiator: 1, ...(s.orbit === "GEO" ? {} : { battery: 2 }) }, food: 60, water: 20 });
    } else if (c.chapter >= 2 && lab && crewAboard(s) + coming < 4 && money > priceOf("crew-carrier", s) + 5) {
      s = order("crew-carrier", { equipment: {}, food: 0, water: 0, crew: 2 });
    } else if (((report(s).foodOrbitsLeft ?? Infinity) < 30 || (s.orbit === "GEO" && (report(s).waterOrbitsLeft ?? Infinity) < 30)) && money > 45) {
      s = order("light-cargo", { equipment: {}, food: 150, water: 50 });
    }
  }

  // Dock arrivals: a spacecraft at the first free docking port the pop-up offers, a module at the first port that fits.
  for (const arrival of report(s).arrivals) {
    // On Hard (#244), chapter 6's cooling truss waits for the Workshop flying in with it, to dock beyond it.
    if (s.difficulty === "hard" && arrival.module === "truss" && report(s).chapter >= 6 && report(s).arrivals.some((a) => a.module === "workshop")) continue;
    const port = isSpacecraft(arrival.module) ? dockingSpots(s, arrival.id)[0] : arrival.module === "truss" ? trussPort(s) : findPort(s, arrival.module);
    const docked = port ? tryRun(s, { type: "dock", arrivalId: arrival.id, position: port.position, rotation: port.rotation }) : s;
    if (docked !== s && arrival.module === "cargo-ship") tally.cargoShipsDocked += 1;
    s = docked;
  }

  // New crew docked beside the old escape vehicle: send it home empty if its seats aren't needed, freeing its
  // docking port for cargo ships; otherwise keep it.
  for (const d of report(s).decisions) {
    const next = d.oldVehicles.map((id) => tryRun(s, { type: "decide-crew", decisionId: d.id, sendHome: id })).find((x) => x !== s);
    s = next ?? tryRun(s, { type: "decide-crew", decisionId: d.id, sendHome: null });
    tally.crewDecisions += 1;
  }

  // Install what's in the hold: racks and storage in the habitat, external equipment on free hardpoints.
  const held = Object.entries(report(s).cargo.equipment) as [EquipmentTypeId, number][];
  // Power and cooling first, so a free hardpoint goes to what the station can least do without (#207). In
  // geostationary a station without an antenna fits one first (#245).
  const linkFirst = s.orbit === "GEO" && !s.modules.some((m) => m.hardpoints.includes("antenna"));
  // In geostationary a loop running hot fits radiators before anything else.
  const coolFirst = runningHot(s);
  // A second antenna goes up only once no power or cooling waits: makeRoomForPower takes it off for them, and it would
  // come straight back.
  const spareLink = !linkFirst && ((report(s).cargo.equipment["solar-panel"] ?? 0) > 0 || (report(s).cargo.equipment.radiator ?? 0) > 0);
  const installRank = (id: EquipmentTypeId) => (id === "antenna" && linkFirst ? -2 : id === "antenna" && spareLink ? 9 : coolFirst && id === "radiator" ? -1 : keepRank(id, s));
  for (const [id, n] of held.sort(([a], [b]) => installRank(a) - installRank(b))) {
    // Shielding goes on the front, by the chapter 3 autopilot; exercise kits away from the labs, by Free play's.
    if (id === "shielding" || id === "exercise-kit") continue;
    for (let i = 0; i < n; i++) {
      const queued = (moduleId: number, kind: "slot" | "hardpoint", index: number) =>
        report(s).jobs.some((j) => j.moduleId === moduleId && j.mount?.kind === kind && j.mount.index === index);
      let placed = false;
      // Lab racks go in the lab; everything else in the habitat first.
      const home = id === "lab-rack" ? "lab" : "habitat";
      for (const m of [...s.modules].filter((x) => id !== "lab-rack" || x.type === "lab").sort((a, b) => (a.type === home ? -1 : b.type === home ? 1 : 0))) {
        if (placed || m.attachment) continue;
        if (MODULE_TYPES[m.type].slots > 0) {
          const slot = m.slots.findIndex((e, index) => e === null && !queued(m.id, "slot", index));
          if (slot !== -1) {
            const next = tryRun(s, { type: "queue-install", moduleId: m.id, mount: { kind: "slot", index: slot }, equipment: id });
            if (next !== s) {
              s = next;
              placed = true;
              continue;
            }
          }
        }
        const free = hardpointsOf(s, m).find((h) => !h.equipment && !h.blocked && !h.taken && !queued(m.id, "hardpoint", h.index) && (EQUIPMENT_TYPES[id].mount === "internal" || pieceProblem(s, m, h.index, id, true) === null));
        if (free) {
          const next = tryRun(s, { type: "queue-install", moduleId: m.id, mount: { kind: "hardpoint", index: free.index }, equipment: id });
          if (next !== s) {
            s = next;
            placed = true;
          }
        }
      }
    }
  }

  // Crew to the lab to tend its racks: one from the habitat, or from wherever they are if it's gone offline;
  // and any newly arrived.
  const labModule = s.modules.find((m) => m.type === "lab" && !m.attachment);
  if (labModule && labModule.crew === 0) {
    const from =
      s.modules.find((m) => m.type === "habitat" && m.crew > 0) ??
      s.modules.find((m) => m.id !== labModule.id && !m.attachment && m.type !== "crew-vehicle" && m.crew > 0);
    if (from) s = tryRun(s, { type: "move-crew", from: from.id, to: labModule.id });
  }

  // Experiments: run them by day in the lab's racks; pause them through eclipse.
  const night = orbitOf(s).phase === "eclipse";
  const racksIn = s.modules.filter((m) => m.type === "lab").flatMap((m) => m.slots.flatMap((e, slot) => (e === "lab-rack" ? [{ moduleId: m.id, slot }] : [])));
  for (const k of report(s).contracts) {
    if (!k.experiment || k.experiment.stage === "sending") continue;
    if (night && k.experiment.rack) s = tryRun(s, { type: "assign-experiment", contractId: k.id, rack: null });
    if (!night && !k.experiment.rack) {
      for (const rack of racksIn) {
        const next = tryRun(s, { type: "assign-experiment", contractId: k.id, rack });
        if (next !== s) {
          s = next;
          break;
        }
      }
    }
  }

  // New crew wait in their escape vehicle: bring them aboard properly, into the lab or habitat.
  for (const ev of s.modules.filter((m) => m.type === "crew-vehicle" && m.crew > 0 && !m.attachment)) {
    const to = s.modules.find((m) => m.type === "lab" && !m.attachment && m.crew < MODULE_TYPES.lab.maxCrew);
    if (to && crewSourceFor(s, to.id) !== undefined) s = tryRun(s, { type: "move-crew", from: ev.id, to: to.id });
  }
  return s;
}

/** How much the station needs a piece of equipment, lowest first: power and cooling before the rest (#207). */
function keepRank(id: EquipmentTypeId, station?: Station): number {
  // In geostationary (#245) the sun never sets: batteries go first, then radiators; the antenna and solar
  // panels are kept, since the lab's results and power have nowhere else to come from.
  const order: EquipmentTypeId[] = station?.orbit === "GEO" ? ["antenna", "solar-panel", "radiator", "open-data-antenna", "battery"] : ["solar-panel", "radiator", "battery", "open-data-antenna", "antenna"];
  const i = order.indexOf(id);
  return i === -1 ? order.length : i;
}

/**
 * Power or cooling waiting in the hold with no hardpoint free: a second antenna comes off to make room, as a
 * player would rather lose some downlink than the lab's power (#207). The antenna waits in the hold.
 */
function makeRoomForPower(station: Station): Station {
  const r = report(station);
  const waiting = (r.cargo.equipment["solar-panel"] ?? 0) + (r.cargo.equipment.radiator ?? 0);
  if (waiting === 0 || r.jobs.some((j) => j.kind === "removal" || j.kind === "install")) return station;
  const free = station.modules.some((m) => !m.attachment && hardpointsOf(station, m).some((h) => !h.equipment && !h.blocked && !h.taken));
  if (free) return station;
  const antennas = station.modules.flatMap((m) => hardpointsOf(station, m).filter((h) => h.equipment === "antenna").map((h) => ({ moduleId: m.id, index: h.index })));
  const spare = antennas.length >= 2 ? antennas[antennas.length - 1] : undefined;
  return spare ? tryRun(station, { type: "queue-removal", moduleId: spare.moduleId, mount: { kind: "hardpoint", index: spare.index } }) : station;
}

/** In geostationary (#245), a loop within a tenth of its capacity: anything more, and the lab is too hot to work in. */
const runningHot = (station: Station): boolean => station.orbit === "GEO" && stationReadings(station).heat.networks.some((n) => n.load > n.capacity * 0.9);

/**
 * Once the crossing is through, a hot station with radiators in the hold and no hardpoint free takes one shield off
 * for a radiator, as a player whose experiments keep failing for the heat would, rather than wait orbits to afford a truss.
 */
function shieldForRadiator(station: Station): Station {
  const r = report(station);
  if (r.chapter < 4 || !runningHot(station) || !(r.cargo.equipment.radiator ?? 0) || station.leaks.length > 0) return station;
  if (r.jobs.some((j) => j.kind === "removal" || j.kind === "install") || r.arrivals.some((a) => a.module === "truss")) return station;
  const spots = station.modules.filter((m) => !m.attachment).flatMap((m) => hardpointsOf(station, m).map((h) => ({ ...h, moduleId: m.id })));
  if (spots.some((h) => !h.equipment && !h.blocked && !h.taken)) return station;
  // The truss's first: nobody lives there, so a hole in it costs least.
  const shields = spots.filter((h) => h.equipment === "shielding").sort((a, b) => Number(isPressurised(station, a.moduleId)) - Number(isPressurised(station, b.moduleId)));
  return shields[0] ? tryRun(station, { type: "queue-removal", moduleId: shields[0].moduleId, mount: { kind: "hardpoint", index: shields[0].index } }) : station;
}

const isPressurised = (station: Station, id: number): boolean => MODULE_TYPES[station.modules.find((m) => m.id === id)?.type ?? "truss"].pressurised;

/** A hardpoint on each open front face still unshielded: where shielding goes, once anything there is taken off. */
function frontHardpoints(station: Station): { moduleId: number; index: number; occupied: boolean }[] {
  const attitude = station.campaign?.attitude;
  if (!attitude) return [];
  const queued = (moduleId: number, index: number) => report(station).jobs.some((j) => j.moduleId === moduleId && j.mount?.kind === "hardpoint" && j.mount.index === index);
  return facesOf(station, attitude)
    .filter((f) => f.facing === "front" && f.open && f.shieldable && !f.shielded)
    .flatMap((f): { moduleId: number; index: number; occupied: boolean }[] => {
      const m = station.modules.find((x) => x.id === f.moduleId);
      if (!m) return [];
      if (report(station).jobs.some((j) => j.moduleId === m.id && j.equipment === "shielding")) return [];
      const onFace = hardpointsOf(station, m).filter((h) => h.side === f.side && !h.blocked && !h.taken);
      const free = onFace.find((h) => !h.equipment && !queued(m.id, h.index));
      if (free) return [{ moduleId: m.id, index: free.index, occupied: false }];
      // What the station can best spare goes: a second antenna before a radiator, a solar panel last (#207).
      const fitted = onFace.filter((h) => h.equipment).sort((a, b) => keepRank(b.equipment as EquipmentTypeId, station) - keepRank(a.equipment as EquipmentTypeId, station))[0];
      return fitted ? [{ moduleId: m.id, index: fitted.index, occupied: true }] : [];
    });
}

/** Whether any crew are breathing air with CO2 in yellow or worse. */
function shortOfAir(station: Station): boolean {
  return Object.values(failureOf(station).modules).some((m) => m.warnings.some((w) => w.condition === "co2"));
}

/** What a chapter 3 player does on top: chooses the front, deals with leaks and damage, shields the front, shelters for each pass. */
function decide3(station: Station): Station {
  let s = station;
  if (report(s).chapter < 3) return decide(s);
  // The front with the fewest open faces.
  if (!s.campaign?.attitude) {
    // The front with the fewest open faces that can't be shielded, then the fewest open faces.
    const cost = (a: Attitude) => {
      const front = facesOf(s, a).filter((f) => f.facing === "front" && f.open);
      return front.filter((f) => !f.shieldable).length * 10 + front.length;
    };
    const best = [...ATTITUDES].sort((a, b) => cost(a) - cost(b))[0] as Attitude;
    s = tryRun(s, { type: "set-attitude", attitude: best });
  }
  // Shelter for each pass of the crossing.
  if (crossingStatus(s)?.canShelter) {
    const next = tryRun(s, { type: "shelter" });
    if (next !== s) tally.shelters += 1;
    s = next;
  }
  // Leaks: a player closes hatches to find the side; the autopilot peeks. It seals each leaking module off
  // behind its hatches, so the rest keeps its air, searches and patches it from outside, then opens it again.
  // On Hard (#244) a sealed module bleeds to red alone and, offline, cuts its networks: a small leak is patched
  // with the hatches open, the whole station's air buying the time.
  const sealing = (id: number) => s.difficulty !== "hard" || s.leaks.some((l) => l.moduleId === id && l.size === "large");
  for (const id of new Set(s.leaks.map((l) => l.moduleId).filter(sealing))) {
    for (const h of hatchesOf(s).filter(({ closed, connection: { a, b } }) => !closed && (a.moduleId === id || b.moduleId === id))) {
      const next = tryRun(s, { type: "toggle-hatch", hatch: h.key, seal: id });
      if (next !== s) sealed.add(h.key);
      s = next;
    }
  }
  // Small leaks first: they're quick to patch, and the modules the crew live in shouldn't bleed out while a
  // big hole elsewhere takes its time.
  for (const leak of [...s.leaks].sort((x, y) => (x.size === "small" ? 0 : 1) - (y.size === "small" ? 0 : 1))) {
    s = leak.found ? tryRun(s, { type: "queue-patch", moduleId: leak.moduleId }) : tryRun(s, { type: "queue-find-leak", moduleId: leak.moduleId });
  }
  const leaking = new Set(s.leaks.map((l) => l.moduleId));
  for (const h of hatchesOf(s)) {
    const { a, b } = h.connection;
    if (!h.closed || !sealed.has(h.key) || leaking.has(a.moduleId) || leaking.has(b.moduleId)) continue;
    // Once the patched module has filled back up, so opening it doesn't drag the rest down; sooner if crew
    // cut off from life support behind it are short of air.
    if (Math.min(pressureOf(s, a.moduleId), pressureOf(s, b.moduleId)) < PRESSURE_LIMITS.yellow && !shortOfAir(s)) continue;
    s = tryRun(s, { type: "toggle-hatch", hatch: h.key });
    sealed.delete(h.key);
  }
  // Damaged equipment: repaired, inside or on a spacewalk.
  for (const key of s.damaged) {
    const [module, at] = key.split(":") as [string, string];
    const moduleId = Number(module);
    const kind = at.startsWith("s") ? "slot" : "hardpoint";
    const index = Number(at.replace("s", ""));
    if (s.burntOut.includes(moduleId)) continue;
    if (!report(s).jobs.some((j) => j.kind === "repair" && j.moduleId === moduleId && j.mount?.kind === kind && j.mount.index === index)) {
      s = tryRun(s, kind === "slot" ? { type: "queue-repair", moduleId, slot: index } : { type: "queue-repair", moduleId, hardpoint: index });
    }
  }
  // Shielding in the hold goes on the front, taking off whatever's on a face with no hardpoint free.
  // In geostationary, from chapter 4, only on faces with a hardpoint free that no radiator waits for (see shieldForRadiator).
  const shielding = report(s).cargo.equipment.shielding ?? 0;
  const cooler = s.orbit === "GEO" && report(s).chapter >= 4;
  const radiatorFirst = cooler && runningHot(s) && (report(s).cargo.equipment.radiator ?? 0) > 0;
  for (const spot of frontHardpoints(s).filter((f) => !cooler || (!f.occupied && !radiatorFirst)).slice(0, shielding)) {
    s = spot.occupied
      ? tryRun(s, { type: "queue-removal", moduleId: spot.moduleId, mount: { kind: "hardpoint", index: spot.index } })
      : tryRun(s, { type: "queue-install", moduleId: spot.moduleId, mount: { kind: "hardpoint", index: spot.index }, equipment: "shielding" });
  }
  s = makeRoomForPower(s);
  s = shieldForRadiator(s);
  // Spare parts and shielding on the next launch, as money allows.
  const r = report(s);
  if (r.launches.length === 0) {
    const shields = Math.max(0, Math.min(4, (s.orbit === "GEO" && r.chapter >= 4 ? 0 : frontHardpoints(s).length) - (r.cargo.equipment.shielding ?? 0)));
    // Enough in hand for a large leak and two small ones at once, as a debris pass can leave (#204); until the
    // crossing is through, enough for two large and a small one, as a player who's read the forecast would (#207).
    const crossing = crossingStatus(s);
    const want = crossing && crossing.phase !== "through" ? 160 : 100;
    const spares = (r.cargo.spares ?? 0) < want ? want : 0;
    const vehicle = shields > 0 && r.money > priceOf("medium-cargo", s) + 10 ? "medium-cargo" : "light-cargo";
    if ((spares > 0 || vehicle === "medium-cargo") && r.money > priceOf(vehicle, s) + 5) {
      s = tryRun(s, { type: "order-launch", vehicle, window: r.windows[0] ?? 0, manifest: { equipment: vehicle === "medium-cargo" ? { shielding: shields } : {}, food: 60, water: 20, spares } });
    }
  }
  return decide(s);
}

/** What a chapter 4 player does on top: fights fires, refits, services what's due, and keeps a reserve. */
function decide4(station: Station): Station {
  let s = station;
  if (report(s).chapter < 4) return decide3(s);
  const queued = (kind: string, moduleId: number) => report(s).jobs.some((j) => j.kind === kind && j.moduleId === moduleId);
  // Fires: extinguishers if the hold has them; otherwise seal the module off and let it starve. One that has grown
  // large with nobody free to fight it yet is sealed off too, before it spreads through the open hatches.
  for (const fire of s.fires) {
    const fight = report(s).jobs.find((j) => j.kind === "fight-fire" && j.moduleId === fire.moduleId);
    if (fight && (fire.size === "small" || fight.state === "working")) continue;
    const next = fight ? s : tryRun(s, { type: "queue-fight-fire", moduleId: fire.moduleId });
    if (next !== s) {
      tally.firesFought += 1;
      s = next;
      continue;
    }
    for (const h of hatchesOf(s).filter(({ closed, connection: { a, b } }) => !closed && (a.moduleId === fire.moduleId || b.moduleId === fire.moduleId))) {
      const sealing = tryRun(s, { type: "toggle-hatch", hatch: h.key, seal: fire.moduleId });
      if (sealing !== s) sealed.add(h.key);
      s = sealing;
    }
  }
  // A fire nobody has reached yet comes first: everything else is dropped until crew are on it, and queued again later.
  if (report(s).jobs.some((j) => j.kind === "fight-fire" && j.state === "waiting" && !j.behindHatch)) {
    for (const j of report(s).jobs) if (j.kind !== "fight-fire" && j.kind !== "patch" && j.kind !== "find-leak") s = tryRun(s, { type: "cancel-job", jobId: j.id });
  }
  // Burnt out: refit it.
  for (const id of s.burntOut) if (!queued("refit", id)) s = tryRun(s, { type: "queue-refit", moduleId: id });
  // Service what's due, most worn first, a few at a time. In Free play (#258), not below the floor of spare parts:
  // they're kept for patching a leak.
  const keepSpares = s.campaign?.complete?.freePlay === true && (s.campaign.cargo.spares ?? 0) < FREE_PLAY_SPARES;
  for (const p of keepSpares ? [] : dueForService(s).slice(0, 3)) {
    const already = report(s).jobs.some((j) => j.kind === "service" && j.moduleId === p.moduleId && j.mount?.kind === p.mount.kind && j.mount.index === p.mount.index);
    if (!already) {
      const next = tryRun(s, { type: "queue-service", moduleId: p.moduleId, mount: p.mount });
      if (next !== s) tally.services += 1;
      s = next;
    }
  }
  // Keep a reserve: extinguishers and spare parts on the next launch, when the reserve or the stock runs low.
  const r = report(s);
  const reserve = reserveOf(s);
  const low = (r.cargo.extinguishers ?? 0) < 4 || (r.cargo.spares ?? 0) < 80 || (reserve !== null && reserve.orbits < 20);
  // In Free play a launch already booked doesn't hold back spare parts running short (#258).
  const booked = keepSpares ? r.launches.some((l) => carriesSupplies(l.manifest)) : r.launches.length > 0;
  if (low && !grounded(s) && !booked && r.money > priceOf("light-cargo", s) + 10) {
    const extinguishers = Math.max(0, 6 - (r.cargo.extinguishers ?? 0));
    s = tryRun(s, { type: "order-launch", vehicle: "light-cargo", window: r.windows[0] ?? 0, manifest: { equipment: {}, food: 80, water: 20, spares: 120, extinguishers } });
  }
  if (reserve && reserve.orbits < tally.lowestReserve) {
    tally.lowestReserve = reserve.orbits;
    tally.lowestReserveOf = reserve.shortest + " at orbit " + orbitOf(s).orbit;
  }
  return decide3(s);
}

/** Chapter 5's interest and the Breakthrough, watched as the autopilot plays. */
const watch5 = { escalated: false, refusedGrounded: 0, steps: [] as string[], peakInterest: 0, hotWaits: 0, rebuilt: [] as string[], reviews: 0, disinformation: false, openData: "", fitted: "", sun: null as null | { tick: number; panels: number }, sunFitted: "", longRunSeen: undefined as number | undefined, highSince: undefined as number | undefined, longestHighBefore: 0 };

/** A module carrier with a truss and this equipment, in the soonest window that will take it. */
function orderTruss(s: Station, equipment: Partial<Record<EquipmentTypeId, number>>, after = -1): Station {
  for (const window of report(s).windows.filter((w) => w > after)) {
    const next = tryRun(s, { type: "order-launch", vehicle: "module-carrier", window, manifest: { module: "truss", equipment, food: 0, water: 0 } });
    if (next !== s) return next;
  }
  return s;
}

/** What a chapter 5 player does on top: assigns roles, runs a Breakthrough programme, and keeps the Long run lit. */
export function decide5(station: Station): Station {
  let s = station;
  if (report(s).chapter < 5) return decide4(s);
  const c = s.campaign as NonNullable<Station["campaign"]>;
  // Roles: half the crew scientists.
  if (c.roles && !c.roles.chosen) s = tryRun(s, { type: "set-roles", scientists: Math.ceil(crewAboard(s) / 2) });
  // The scientists work in the lab, tending its racks; engineers move out if it would be crowded.
  for (let i = 0; i < 4; i++) {
    const lab = s.modules.find((m) => m.type === "lab" && !m.attachment);
    if (!lab) break;
    const room = MODULE_TYPES.lab.maxCrew;
    const engineers = lab.crew - (lab.scientists ?? 0);
    if (lab.crew >= room && engineers > 0) {
      const to = s.modules.find((m) => m.id !== lab.id && !m.attachment && MODULE_TYPES[m.type].maxCrew > m.crew && m.type !== "crew-vehicle");
      if (to) s = tryRun(s, { type: "move-crew", from: lab.id, to: to.id, role: "engineer" });
      continue;
    }
    const from = s.modules.find((m) => m.id !== lab.id && !m.attachment && (m.scientists ?? 0) > 0);
    if (!from || lab.crew + 1 >= room) break;
    const next = tryRun(s, { type: "move-crew", from: from.id, to: lab.id, role: "scientist" });
    if (next === s) break;
    s = next;
  }
  // The Aster Accord's programme, step by step.
  const offer = report(s).board.find((o) => o.contract.breakthrough?.bloc === "aster");
  // A step that runs hotter than the station's cooling could carry (#200) waits for more radiators: a truss
  // of them, docked wherever it fits on the lab's cooling loop.
  const hot = offer ? offerNeeds(s, offer.contract).some((n) => !n.met && n.text.includes("runs hot")) : false;
  if (hot) {
    watch5.hotWaits += 1;
    const c = report(s);
    const coming = c.launches.some((l) => l.manifest.module === "truss") || c.arrivals.some((a) => a.module === "truss") || (c.cargo.equipment.radiator ?? 0) > 0;
    const installing = c.jobs.some((j) => j.equipment === "radiator");
    if (!coming && !installing && !c.launches.some((l) => l.manifest.module)) {
      const next = orderTruss(s, { radiator: 3 });
      if (next !== s) watch5.rebuilt.push(`a truss of radiators ordered at orbit ${orbitOf(s).orbit}`);
      s = next;
    }
  }
  // The Long run runs through every eclipse: before taking it on, a truss of solar panels, once, so its rack
  // isn't shed in the dark. It waits up to 12 orbits for them to be fitted.
  const panels = s.modules.reduce((n, m) => n + m.hardpoints.filter((h) => h === "solar-panel").length, 0);
  const longRun = offer?.contract.experiment?.longRun === true;
  if ((offer || report(s).contracts.some((k) => k.contract.breakthrough)) && !hot && !watch5.sun && !report(s).launches.some((l) => l.manifest.module)) {
    const next = orderTruss(s, { "solar-panel": 2, radiator: 2 });
    if (next !== s) {
      watch5.sun = { tick: s.tick, panels };
      watch5.rebuilt.push(`a truss of solar panels and radiators ordered at orbit ${orbitOf(s).orbit}`);
    }
    s = next;
  }
  if (longRun) watch5.longRunSeen ??= s.tick;
  const sunWaits = longRun && (watch5.sun ? panels < watch5.sun.panels + 2 && s.tick < watch5.sun.tick + 12 * TICKS_PER_ORBIT : s.tick < (watch5.longRunSeen ?? s.tick) + 12 * TICKS_PER_ORBIT);
  if (watch5.sun && !watch5.sunFitted && panels >= watch5.sun.panels + 2) watch5.sunFitted = `solar panels fitted by orbit ${orbitOf(s).orbit}`;
  if (offer && !hot && !sunWaits && !report(s).contracts.some((k) => k.contract.breakthrough)) {
    const next = tryRun(s, { type: "accept-contract", offerId: offer.offerId });
    if (next !== s) watch5.steps.push(`${offer.contract.title} at orbit ${orbitOf(s).orbit}`);
    s = next;
  }
  // After the Breakthrough, with interest still to hold at 80, another programme's steps, up to its Long run, are
  // research that pays interest, as a player chasing the last milestone would take, though it strains Aster's sponsors (#220).
  if (s.campaign?.breakthrough?.delivered.length && !report(s).milestones.every((m) => m.met) && !report(s).contracts.some((k) => k.contract.breakthrough)) {
    const next = report(s).board.find((o) => o.contract.breakthrough && !o.contract.experiment?.longRun && offerNeeds(s, o.contract).every((n) => n.met));
    if (next) s = tryRun(s, { type: "accept-contract", offerId: next.offerId });
  }
  // The programme's step goes in a rack first, and the Long run is never paused: it runs through eclipse.
  const step = report(s).contracts.find((k) => k.contract.breakthrough && k.experiment && !k.experiment.rack && k.experiment.stage !== "sending");
  if (step) {
    const racks = s.modules.filter((m) => m.type === "lab" && !m.attachment).flatMap((m) => m.slots.flatMap((e, slot) => (e === "lab-rack" ? [{ moduleId: m.id, slot }] : [])));
    for (const k of report(s).contracts) {
      // Clear a rack for it.
      if (k !== step && k.experiment?.rack && !k.contract.breakthrough) {
        s = tryRun(s, { type: "assign-experiment", contractId: k.id, rack: null });
        break;
      }
    }
    if (orbitOf(s).phase !== "eclipse" || step.contract.experiment?.longRun) {
      for (const rack of racks) {
        const next = tryRun(s, { type: "assign-experiment", contractId: step.id, rack });
        if (next !== s) {
          s = next;
          break;
        }
      }
    }
  }
  // Disinformation (#202): develop the Open-data antenna, launch one and fit it (the installer puts it on a free hardpoint).
  if (Object.keys(s.campaign?.world?.disinformation ?? {}).length > 0) {
    watch5.disinformation = true;
    s = tryRun(s, { type: "develop", unlock: "open-data" });
    const c = report(s);
    const has = s.modules.some((m) => m.hardpoints.includes("open-data-antenna")) || (c.cargo.equipment["open-data-antenna"] ?? 0) > 0 || c.launches.some((l) => (l.manifest.equipment["open-data-antenna"] ?? 0) > 0) || c.jobs.some((j) => j.equipment === "open-data-antenna");
    if (!has && !watch5.openData && s.campaign?.developed.includes("open-data") && !c.launches.some((l) => l.manifest.module)) {
      // On a truss of its own, with two solar panels: the station's hardpoints are full, and its draw
      // would otherwise shed the Long run's rack through eclipse.
      const next = orderTruss(s, { "open-data-antenna": 1, "solar-panel": 1 });
      if (next !== s) watch5.openData = `ordered at orbit ${orbitOf(s).orbit}`;
      s = next;
    }
  }
  if (!watch5.fitted && s.modules.some((m) => m.hardpoints.includes("open-data-antenna"))) watch5.fitted = `fitted by orbit ${orbitOf(s).orbit}`;
  // Under Scrutiny with the bloc's work running (#201): an Independent review clears the station's name.
  const reviewed = tryRun(s, { type: "queue-review" });
  if (reviewed !== s) watch5.reviews += 1;
  s = reviewed;
  if (escalating(s.campaign)) {
    watch5.escalated = true;
    if (!tryRun(s, { type: "order-launch", vehicle: "module-carrier", window: report(s).windows[0] ?? 0, manifest: { equipment: {}, food: 10, water: 0 } }).campaign?.launches.some((l) => l.vehicle === "module-carrier")) watch5.refusedGrounded += 1;
  }
  watch5.peakInterest = Math.max(watch5.peakInterest, report(s).publicInterest);
  // The longest spell at 80 or more before the Breakthrough (#203): it shouldn't reach the milestone's 5 orbits.
  if (!s.campaign?.breakthrough?.delivered.length) {
    watch5.highSince = report(s).publicInterest >= 80 ? (watch5.highSince ?? s.tick) : undefined;
    if (watch5.highSince !== undefined) watch5.longestHighBefore = Math.max(watch5.longestHighBefore, (s.tick - watch5.highSince) / TICKS_PER_ORBIT);
  }
  return decide4(s);
}

/** Money every 5 orbits of chapter 6, for the difficulty runs' log (#244). */
const money6: string[] = [];
const seenOffline = new Set<number>();
/** What the chapter 6 autopilot has done (#242). */
const watch6 = { cooled: "", steps: [] as string[], suppliesRefused: 0, rotations: 0, runStarts: [] as number[] };
/** From chapter 6, the autopilot books no launch carrying supplies: the self-sufficient run counts (#242). */
let noSupplies = false;
/** In chapter 6, until its Greenhouse and Workshop are docked (#242). */
let building6 = false;

/** A module carrier with this module, in the soonest window that will take it. */
function orderModule(s: Station, module: ModuleTypeId): Station {
  for (const window of report(s).windows) {
    const next = tryRun(s, { type: "order-launch", vehicle: "module-carrier", window, manifest: { module, equipment: {}, food: 0, water: 0 } });
    if (next !== s) return next;
  }
  return s;
}

/**
 * What a chapter 6 player does on top (#242): develops the Greenhouse, Workshop and Harvester, then docks a
 * Greenhouse at the end of the chain and a Workshop beyond it, and a truss of radiators beside them for their heat,
 * as money allows (the chapter's grant pays for most of it); keeps a docking port free for the Harvester (it hosts
 * no visitors or payloads); moves an engineer into the Workshop; books no supplies from Earth once the run can start; and rotates
 * its most fatigued crew home.
 */
function decide6(station: Station): Station {
  let s = station;
  if (report(s).chapter < 6) return decide5(s);
  const at = () => `orbit ${orbitOf(s).orbit}`;
  for (const id of s.offline) {
    if (seenOffline.has(id)) continue;
    seenOffline.add(id);
    const m = s.modules.find((x) => x.id === id);
    if (m) money6.push(`[${m.type} offline at ${(s.tick / TICKS_PER_ORBIT).toFixed(1)}: ${offlineWhy(s, m)} ${JSON.stringify(s.temperature[id]?.toFixed(0))}C]`);
  }
  for (const id of seenOffline) if (!s.offline.includes(id)) seenOffline.delete(id);
  if (s.tick % (5 * TICKS_PER_ORBIT) < TICKS_PER_ORBIT / 10) money6.push(`${orbitOf(s).orbit}:${report(s).money.toFixed(0)}/${report(s).publicInterest.toFixed(0)}`);
  const c = () => s.campaign as NonNullable<Station["campaign"]>;
  const ready = (u: "greenhouse" | "harvester" | "workshop") => c().developed.includes(u);
  const started = (u: "greenhouse" | "harvester" | "workshop") => ready(u) || c().developing.some((d) => d.id === u);
  const built = (module: ModuleTypeId) =>
    s.modules.some((m) => m.type === module) || c().arrivals.some((a) => a.module === module) || c().launches.some((l) => l.manifest.module === module);
  // One step at a time, in order, saving for each.
  const develop = (u: "greenhouse" | "harvester" | "workshop") => ({ done: () => started(u), cost: UNLOCKS[u].price, run: () => tryRun(s, { type: "develop", unlock: u }), what: `${UNLOCKS[u].name} developing` });
  const order = (u: "greenhouse" | "workshop") => ({
    done: () => built(u),
    cost: LAUNCH_VEHICLES["module-carrier"].price * DIFFICULTIES[s.difficulty].launchPrice * ORBITS[s.orbit].launchPrice + MODULE_COSTS[u].price,
    // The Workshop goes on after the Greenhouse, which needs the water network through the chain.
    run: () => (ready(u) && (u === "greenhouse" || s.modules.some((m) => m.type === "greenhouse")) ? orderModule(s, u) : s),
    what: `${UNLOCKS[u].name} ordered`,
  });
  // The grow lights and the fabricator draw 5.5 kW between them, and the heat would take the chain offline: a
  // truss of radiators and solar panels, once both modules are docked. On Hard (#244), with launch windows 3 orbits
  // apart and an offline module cutting its networks, the Workshop's heat can't flow back up the chain past life
  // support: the truss flies in the Workshop's own window and docks beyond it as soon as it's in.
  const cooling = {
    done: () => watch6.cooled !== "",
    cost: LAUNCH_VEHICLES["module-carrier"].price * DIFFICULTIES[s.difficulty].launchPrice * ORBITS[s.orbit].launchPrice + MODULE_COSTS.truss.price + 20,
    run: () => {
      const workshopLaunch = c().launches.find((l) => l.manifest.module === "workshop");
      const early = s.difficulty === "hard" && workshopLaunch !== undefined;
      if (!early && s.modules.filter((m) => m.type === "greenhouse" || m.type === "workshop").length < 2) return s;
      const next = orderTruss(s, { radiator: 3, "solar-panel": 2 }, workshopLaunch ? workshopLaunch.window - 1 : -1);
      if (next !== s) watch6.cooled = at();
      return next;
    },
    what: "a truss of radiators and solar panels ordered",
  };
  const plan =
    s.difficulty === "hard"
      ? [develop("greenhouse"), develop("workshop"), develop("harvester"), order("greenhouse"), order("workshop"), cooling]
      : [develop("greenhouse"), develop("workshop"), develop("harvester"), order("greenhouse"), order("workshop"), cooling];
  building6 = !(s.modules.some((m) => m.type === "greenhouse") && s.modules.some((m) => m.type === "workshop"));
  const step = plan.find((p) => !p.done());
  if (step && report(s).money >= step.cost) {
    const next = step.run();
    if (next !== s) watch6.steps.push(`${step.what} at ${at()}`);
    s = next;
  }
  // Fatigued crew go home in a crew rotation: two new crew, a scientist and an engineer, once the building is paid for.
  const tired = c().members.filter((p) => isFatigued(s, p));
  const rotating = c().launches.some((l) => l.manifest.rotation) || c().arrivals.some((a) => a.rotation) || c().decisions.some((d) => d.rotation);
  if (!step && tired.length > 0 && !rotating) {
    for (const window of report(s).windows) {
      const next = tryRun(s, { type: "order-launch", vehicle: "crew-carrier", window, manifest: { equipment: {}, food: 0, water: 0, crew: 2, scientists: 1, rotation: true } });
      if (next !== s) {
        watch6.steps.push(`a crew rotation ordered at ${at()}, ${tired.length} fatigued`);
        s = next;
        break;
      }
    }
  }
  // The most fatigued go home.
  for (const d of c().decisions.filter((x) => x.rotation && !x.rotation.goingHome)) {
    const members = goingHomeChoices(s, d.id).slice(0, d.rotation!.crew).map((p) => p.id);
    const next = tryRun(s, { type: "choose-going-home", decisionId: d.id, members });
    if (next !== s) watch6.rotations += 1;
    s = next;
  }
  // An engineer runs the Workshop.
  const workshop = s.modules.find((m) => m.type === "workshop" && !m.attachment);
  if (workshop && workshop.crew === 0) {
    const from = s.modules.find((m) => m.id !== workshop.id && !m.attachment && m.type !== "crew-vehicle" && m.crew > (m.scientists ?? 0));
    if (from) s = tryRun(s, { type: "move-crew", from: from.id, to: workshop.id, role: "engineer" });
  }
  // Once everything is in place the run counts: no more supplies from Earth.
  noSupplies = s.campaign?.runSince !== undefined || runWaitsFor(s).length === 0;
  if (s.campaign?.runSince !== undefined && watch6.runStarts.at(-1) !== s.campaign.runSince) watch6.runStarts.push(s.campaign.runSince);
  return decide5(s);
}

/** What the Free play autopilot has seen (#258): the first era, when the next began, and the steps it took. */
const watchFree = { firstEra: undefined as number | undefined, changedAt: undefined as number | undefined, steps: [] as string[] };

/** Whether one era has ended and another begun since Free play started (#258). */
const eraChanged = (s: Station) => {
  const current = s.campaign?.late?.eras?.current;
  if (current && watchFree.firstEra === undefined) watchFree.firstEra = current.at;
  if (current && watchFree.firstEra !== undefined && current.at !== watchFree.firstEra && watchFree.changedAt === undefined) watchFree.changedAt = Math.floor(s.tick / TICKS_PER_ORBIT);
  return watchFree.changedAt !== undefined;
};

/** The Ambitions met so far, with the orbit each was met. */
const ambitionsMet = (s: Station) => s.campaign?.complete?.ambitions ?? [];

/**
 * What a Free play player does on top of chapter 6's (#258): keeps the self-sufficient run going, buying spare parts
 * from Earth only when they run short; develops the Exercise kit once money allows; and launches kits for everyone
 * aboard, as many as there are homes for: free slots in modules with no lab in or joined to them, where their shaking
 * disturbs no experiment.
 */
export function decideFree(station: Station): Station {
  let s = station;
  const c = () => s.campaign as NonNullable<Station["campaign"]>;
  const at = () => `orbit ${orbitOf(s).orbit}`;
  const kit = UNLOCKS["exercise-kit"];
  if (!c().developed.includes("exercise-kit") && !c().developing.some((d) => d.id === "exercise-kit") && report(s).money >= kit.price + 10) {
    const next = tryRun(s, { type: "develop", unlock: "exercise-kit" });
    if (next !== s) watchFree.steps.push(`Exercise kit developing at ${at()}`);
    s = next;
  }
  if (c().developed.includes("exercise-kit")) {
    // A kit's home: a free slot in a module with no lab in or joined to it.
    const labs = new Set(s.modules.filter((m) => m.type === "lab").map((m) => m.id));
    const byLab = new Set<number>();
    for (const { a, b } of connectionsOf(s)) {
      if (labs.has(a.moduleId)) byLab.add(b.moduleId);
      if (labs.has(b.moduleId)) byLab.add(a.moduleId);
    }
    const queued = (moduleId: number, index: number) => report(s).jobs.some((j) => j.moduleId === moduleId && j.mount?.kind === "slot" && j.mount.index === index);
    const homes = s.modules.flatMap((m) =>
      m.attachment || labs.has(m.id) || byLab.has(m.id) ? [] : m.slots.flatMap((e, index) => (e === null && !queued(m.id, index) ? [{ moduleId: m.id, type: m.type, index }] : [])),
    );
    const crew = s.modules.reduce((sum, m) => sum + m.crew, 0);
    const wanted = Math.ceil(crew / (EQUIPMENT_TYPES["exercise-kit"].exercisesCrew ?? 3));
    const held = report(s).cargo.equipment["exercise-kit"] ?? 0;
    const kits =
      s.modules.reduce((sum, m) => sum + m.slots.filter((e) => e === "exercise-kit").length, 0) +
      held +
      report(s).jobs.filter((j) => j.equipment === "exercise-kit").length +
      c().launches.reduce((sum, l) => sum + (l.manifest.equipment["exercise-kit"] ?? 0), 0) +
      c().deliveries.reduce((sum, d) => sum + (d.cargo.equipment["exercise-kit"] ?? 0), 0);
    const room = Math.min(wanted - kits, homes.length - held);
    if (room > 0) {
      for (const window of report(s).windows) {
        const next = tryRun(s, { type: "order-launch", vehicle: "light-cargo", window, manifest: { equipment: { "exercise-kit": room }, food: 0, water: 0 } });
        if (next !== s) {
          watchFree.steps.push(`${room} exercise kit(s) ordered at ${at()}`);
          s = next;
          break;
        }
      }
    } else if (kits < wanted && !watchFree.steps.some((x) => x.startsWith("no home"))) {
      watchFree.steps.push(`no home for an exercise kit away from the lab at ${at()}`);
    }
    // Fit those in the hold.
    const home = homes[0];
    if (held > 0 && home) {
      const next = tryRun(s, { type: "queue-install", moduleId: home.moduleId, mount: { kind: "slot", index: home.index }, equipment: "exercise-kit" });
      if (next !== s) watchFree.steps.push(`an exercise kit fitted in the ${home.type} at ${at()}`);
      s = next;
    }
  }
  return decide6(s);
}

/**
 * Plays from a fresh campaign, deciding every tenth of an orbit, until `done`
 * or the orbit budget runs out. Yields every orbit: a long synchronous run
 * starves the test worker, which then can't report back to the runner.
 */
async function play(seed: number, done: (s: Station) => boolean, orbits: number, autopilot = decide, from?: Station, record = false): Promise<Station> {
  let s = from ?? createCampaign(seed, difficulty, orbitType);
  const step = TICKS_PER_ORBIT / 10;
  for (let i = 0; i < orbits * 10 && !done(s) && !s.abandoned; i++) {
    if (record && !pace.chapterStarts.has(report(s).chapter)) pace.chapterStarts.set(report(s).chapter, Math.floor(s.tick / TICKS_PER_ORBIT));
    pacing = record;
    s = advance(autopilot(s), step);
    pacing = false;
    if (i % 10 === 9) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (record && !pace.chapterStarts.has(report(s).chapter)) pace.chapterStarts.set(report(s).chapter, Math.floor(s.tick / TICKS_PER_ORBIT));
  return s;
}

/** The seed this file's campaign is played on: each test file plays one (#210). */
let seed = 1;
/** The difficulty it's played on (#244): Standard unless the file chooses another. */
let difficulty: Difficulty = "standard";
/** The orbit type played (#245). */
let orbitType: OrbitType = "LEO";

/** Chapters 1 and 2, played once and shared; then chapter 3. */
let chapters12: Promise<Station> | undefined;
const throughChapter2 = () => (chapters12 ??= play(seed, (s) => report(s).chapter > 2, 400, decide, undefined, true));
let chapter3: Promise<Station> | undefined;
const throughChapter3 = () => (chapter3 ??= throughChapter2().then((start) => play(1, (s) => report(s).chapter > 3, 150, decide3, start, true)));
let chapter4: Promise<Station> | undefined;
const throughChapter4 = () => (chapter4 ??= throughChapter3().then((start) => play(1, (s) => report(s).chapter > 4, 200, decide4, start, true)));
let chapter5: Promise<Station> | undefined;
const throughChapter5 = () => (chapter5 ??= throughChapter4().then((start) => play(1, (s) => report(s).chapter > 5, 300, decide5, start, true)));
/** Chapter 6, the last: done at Campaign complete (#243). Its end is noted for the pace, as if chapter 7 began. */
let chapter6: Promise<Station> | undefined;
const throughChapter6 = () =>
  (chapter6 ??= throughChapter5()
    .then((start) => play(1, (s) => s.campaign?.complete !== undefined, 150, decide6, start, true))
    .then((end) => {
      pace.chapterStarts.set(7, Math.floor(end.tick / TICKS_PER_ORBIT));
      return end;
    }));

/** Free play (#258): carried on from Campaign complete until one era has ended and another begun, and an Ambition is met. */
let freePlay: Promise<Station> | undefined;
const FREE_PLAY_ORBITS = 140;
const throughFreePlay = (needsAmbition = true) =>
  (freePlay ??= throughChapter6().then((end) => {
    if (end.campaign?.complete === undefined || end.abandoned) return end;
    const carried = applyCommand(end, { type: "carry-on" });
    if (!carried.ok) throw new Error(carried.message);
    return play(1, (s) => eraChanged(s) && (!needsAmbition || ambitionsMet(s).length > 0), FREE_PLAY_ORBITS, decideFree, carried.station);
  }));

/** A save made anywhere in the campaign loads again (#189: every sponsor it names is one the game knows). */
const reloads = (s: Station) => {
  const loaded = loadStation(saveStation(s));
  expect(loaded.ok ? "loads" : loaded.message).toBe("loads");
};

/** The campaign played through on one seed: chapter by chapter, then its pace. */
export function playthrough(chosen: number): void {
  seed = chosen;
  describe(`the first campaign build, seed ${chosen}`, { timeout: 300_000 }, () => {
    it("is winnable: chapters 1 and 2 played through on Standard", async () => {
      const end = await throughChapter2();

      expect(end.abandoned).toBe(false);
      expect(report(end).chapter).toBe(3);
      // How long it took, for balancing: the design aims at 30 to 60 minutes a chapter.
      // Orbit 99 with $42M to spare on 2026-11-30, with launch windows every 2 orbits; orbit 115 with
      // $28.7M on 2026-12-01, once supplies came by cargo ship and waited to dock and be unloaded; orbit
      // 112 with $30.2M once the board offered only contracts the station could meet, topped up every orbit;
      // orbit 131 with $47.6M once contracts were generated from templates; orbit 113 with $60.9M once
      // story contracts came back to the board beside them; orbit 116 with $123.0M with complications
      // (the reshuffled draws: the autopilot never answers them); orbit 111 with $74.2M with sponsor standing;
      // orbit 119 with $85.5M once layout-based contracts joined the board (the autopilot leaves those).
      // Orbit 127 with $38.7M on 2026-12-03 with contracts, take two: the contract limit, Host work, retainers
      // (the autopilot ends them after their term), rush offers, programmes and a board that mixes kinds.
      // Orbit 119 with $19.9M later on 2026-12-03, with chapter 3 (#154 to #160) in the build.
      // Orbit 119 with $19.8M on 2026-12-04, once public interest fades faster the higher it is (#171).
      // Orbit 63 with $40.5M on 2026-12-04 with chapter 2 pacing (#204): the Lab partnership's credit, a limit of
      // 3 contracts for 2 crew, met layout work and hosted payloads to fill the waits, and four experiments to deliver.
      // Orbit 80 with $79.1M on 2026-12-04 with an antenna on chapter 1's first cargo (#207): more work taken on in chapter 2.
      // Unchanged on 2026-12-17 with seeds 2 and 3 (#210): seed 2 orbit 70 with $133.2M, seed 3 orbit 79 with $62.5M.
      console.log(`Chapters 1 and 2 done by orbit ${orbitOf(end).orbit}, with $${report(end).money.toFixed(1)}M and ${report(end).publicInterest.toFixed(0)} interest.`);
      expect(tally.cargoShipsDocked).toBeGreaterThanOrEqual(1);
      reloads(end);

      // Playing on: the new crew's spacecraft is decided (the old escape vehicle goes home), so a
      // docking port is free again for the next cargo ship.
      const later = await play(1, () => false, 30, decide, end);
      expect(later.abandoned).toBe(false);
      expect(tally.crewDecisions).toBeGreaterThanOrEqual(1);
      expect(report(later).decisions).toEqual([]);
      expect(later.modules.filter((m) => m.type === "crew-vehicle")).toHaveLength(1);
      expect(dockingPortsFreeAt(later, later.tick)).toBeGreaterThanOrEqual(1);
    });

    it("is winnable through chapter 3: the first leak patched, the front shielded, $5M an orbit, and through the crossing", async () => {
      const end = await throughChapter3();
      // How long it took, for balancing: 45 orbits to the crossing, and three passes 2 orbits apart.
      // Orbit 168 with $190.2M on 2026-12-03, 49 orbits after chapter 2: the front with fewest faces that can't
      // be shielded, every leak sealed off and patched through its hatches, and the crew sheltered for each pass.
      // Orbit 168 with $115.7M and 77 interest on 2026-12-04, with the steeper fade (#171): the chapter's
      // pace holds, but high interest no longer piles up money.
      console.log(`Chapter 3 done by orbit ${orbitOf(end).orbit}, with $${report(end).money.toFixed(1)}M and ${report(end).publicInterest.toFixed(0)} interest.`);
      expect(end.abandoned).toBe(false);
      reloads(end);
      expect(report(end).chapter).toBe(4);
      expect(frontShielding(end)).toMatchObject({ all: true, shielded: expect.any(Number) });
      expect(frontShielding(end)?.shielded).toBeGreaterThan(0);
      expect(tally.shelters).toBe(3);
    });

    it("is winnable through chapter 4: services, fires put out, interest at 70, and through the launch stand-down", async () => {
      const start = await throughChapter3();
      const end = await throughChapter4();
      const orbits = orbitOf(end).orbit - orbitOf(start).orbit;
      console.log(
        "Chapter 4 done by orbit " + orbitOf(end).orbit + ", " + orbits + " orbits after chapter 3, with $" + report(end).money.toFixed(1) + "M and " +
          report(end).publicInterest.toFixed(0) + " interest; " + tally.services + " services, " + tally.firesFought + " fires fought, lowest reserve " +
          tally.lowestReserve.toFixed(1) + " orbits (" + tally.lowestReserveOf + ").",
      );
      expect(end.abandoned).toBe(false);
      reloads(end);
      expect(report(end).chapter).toBe(5);
      expect(tally.services).toBeGreaterThanOrEqual(1);
      expect(tally.firesFought).toBeGreaterThanOrEqual(1);
      expect(end.campaign?.standDown?.through).toBe(true);
    });

    it("is winnable through chapter 5: roles, a Breakthrough, a bloc Favoured, through the Escalation, and interest held at 80", async () => {
      const start = await throughChapter4();
      const end = await throughChapter5();
      const orbits = orbitOf(end).orbit - orbitOf(start).orbit;
      // How long it took, for balancing: orbit 251, 42 orbits after chapter 4, with $514.8M and 94 interest on
      // 2026-12-04: the Aster Accord's programme met step by step, the Long run lit through every eclipse, and
      // interest held at 85 from the Breakthrough on. Before its scientists moved into the lab, the racks went
      // untended while engineers left for upkeep, and the chapter took 154 orbits. Orbit 255, 46 orbits after chapter 4,
      // with $417.5M on 2026-12-04 once hot steps (#200) made it wait about 5 orbits for a truss of radiators.
      // Orbit 257, 48 orbits after chapter 4, with $260.0M on 2026-12-04 with late pressure (#203): rises shrink
      // above 70, specialists cost twice as much, and it buys a truss of solar panels and radiators as the programme starts.
      // Orbit 199, 45 orbits after chapter 4, with $206.5M on 2026-12-04 with chapter 2 pacing (#204): about 60 orbits
      // sooner, and the hold after the Breakthrough at 80 (at 85 the Breakthrough landed it at 82 to 86, then it faded).
      // Orbit 217, 47 orbits after chapter 4, with $272.8M on 2026-12-04 with the early antenna, power kept when
      // shielding goes on, and spares for the crossing (#207).
      // Orbit 219, 49 orbits after chapter 4, with $61.5M on 2026-12-17 with met layout work taken on from chapter 4 and
      // experiments beside the Breakthrough (#210). Seed 2: orbit 204 with $164.0M; seed 3: orbit 218 with $78.2M.
      console.log(
        // Its money before chapter 6's grant (#242).
        "Chapter 5 done by orbit " + orbitOf(end).orbit + ", " + orbits + " orbits after chapter 4, with $" + (report(end).money - (CHAPTERS[5]?.opening?.grant?.amount ?? 0)).toFixed(1) + "M and " +
          report(end).publicInterest.toFixed(0) + " interest (peak " + watch5.peakInterest.toFixed(0) + ", " + watch5.longestHighBefore.toFixed(1) + " orbits at 80 before the Breakthrough); steps: " + watch5.steps.join("; ") +
          "; Escalation " + (watch5.escalated ? "came" : "never came") + "; " + watch5.reviews + " independent reviews; Disinformation " + (watch5.disinformation ? `came, an open-data antenna ${watch5.openData || "never ordered"}, ${watch5.fitted || "never fitted"}` : "never came") + "; rebuilt for the heat: " + (watch5.rebuilt.join("; ") || "never") + "; " + (watch5.sunFitted || "no solar truss fitted") + ".",
      );
      expect(end.abandoned).toBe(false);
      reloads(end);
      expect(report(end).chapter).toBe(6);
      expect(end.campaign?.breakthrough?.delivered).toEqual(["aster"]);
      expect(end.campaign?.escalation?.through).toBe(true);
      expect(watch5.refusedGrounded).toBeGreaterThan(0);
      // The chapter 4 station couldn't carry a hot step's heat (#200), nor light the Long run through eclipse:
      // the layout had to change first, with a truss of radiators and solar panels.
      expect(watch5.rebuilt.length).toBeGreaterThan(0);
      // Late pressure (#203): the chapter ends with less than three launches' worth of money (its trusses go up on
      // module carriers), and the hold at 80 only counts after the Breakthrough.
      // Chapter 6's opening grant (#242) is in by now: it doesn't count.
      expect(report(end).money - (CHAPTERS[5]?.opening?.grant?.amount ?? 0)).toBeLessThan(3 * priceOf("module-carrier", end));
      // Scrutiny came, and was answered (#201).
      expect(watch5.reviews).toBeGreaterThan(0);
    });

    it("is winnable through chapter 6: a harvest, a Harvester delivery, spare parts made, and 30 orbits without supplies", async () => {
      const start = await throughChapter5();
      const end = await throughChapter6();
      const orbits = orbitOf(end).orbit - orbitOf(start).orbit;
      // How long it took, for balancing (the design aims at 45 to 60 orbits): orbit 244, 44 orbits after chapter 5, on
      // 2026-12-18 with the chapter's $450M grant. Seed 2: 45 orbits; seed 3: 44. Without the grant the station couldn't
      // pay for both modules and the cooling they need, and fell apart for want of spare parts (#242).
      console.log(
        "Chapter 6 done by orbit " + orbitOf(end).orbit + ", " + orbits + " orbits after chapter 5, with $" + report(end).money.toFixed(1) + "M and " +
          report(end).publicInterest.toFixed(0) + " interest; " + watch6.steps.join("; ") + "; " + watch6.rotations + " crew rotations; " +
          watch6.suppliesRefused + " supplies launches not booked; the run started " + watch6.runStarts.length + " time(s).",
      );
      expect(end.abandoned).toBe(false);
      reloads(end);
      expect(report(end).chapter).toBe(6);
      // Campaign complete (#243), with the run's record.
      expect(end.campaign?.complete).toMatchObject({ difficulty: "standard", seed: chosen });
      expect(Math.floor(end.tick / TICKS_PER_ORBIT) - (end.campaign?.complete?.orbits ?? 0)).toBeLessThanOrEqual(1);
      expect(end.campaign?.complete?.breakthroughs).toEqual(["aster"]);
      expect(end.modules.some((m) => m.type === "greenhouse")).toBe(true);
      expect(end.modules.some((m) => m.type === "workshop" && m.crew > 0)).toBe(true);
      expect(watch6.cooled).not.toBe("");
      // Fatigue came, and a rotation was booked for it.
      expect(watch6.steps.some((x) => x.startsWith("a crew rotation"))).toBe(true);

      // Free play (#243): carrying on, the station runs with no milestones.
      const carried = applyCommand(end, { type: "carry-on" });
      if (!carried.ok) throw new Error(carried.message);
      const later = await play(1, () => false, 10, decide6, carried.station);
      expect(later.abandoned).toBe(false);
      expect(report(later).milestones).toEqual([]);
      expect(later.campaign?.complete?.freePlay).toBe(true);
      reloads(later);
    });

    it("carries on into Free play (#258): an Ambition met, the Exercise kit developed, and one era ended and another begun", async () => {
      const start = await throughChapter6();
      const end = await throughFreePlay();
      const met = ambitionsMet(end);
      const progress = campaignOf(end)?.ambitions.filter((a) => a.progress).map((a) => `${a.name}: ${a.progress}`) ?? [];
      // How it went, for design.md's results table.
      console.log(
        `Free play, seed ${chosen}: from orbit ${start.campaign?.complete?.orbits} to orbit ${orbitOf(end).orbit}, with $${report(end).money.toFixed(1)}M and ` +
          `${report(end).publicInterest.toFixed(0)} interest; met ${met.map((a) => `${a.id} at orbit ${a.orbit}`).join(", ") || "none"}; the next era began at orbit ${watchFree.changedAt}; ` +
          `${watchFree.steps.join("; ")}; still to go: ${progress.join("; ")}.` +
          (end.abandoned ? ` Abandoned (${JSON.stringify(end.abandonedBecause)}) after: ${report(end).news.slice(-15).map((n) => `[${(n.tick / TICKS_PER_ORBIT).toFixed(1)}] ${n.text}`).join(" | ")}` : ""),
      );
      expect(end.abandoned).toBe(false);
      reloads(end);
      expect(met.length).toBeGreaterThanOrEqual(1);
      expect(end.campaign?.developed).toContain("exercise-kit");
      expect(watchFree.changedAt).toBeDefined();
    });

    // Pacing (#204, #207). Chapter 2's early wait, saving for the lab once the Lab partnership's credit is in, is filled
    // by data work: chapter 1's first cargo brings an antenna as well as data storage, so relay and imaging contracts fit.
    it("keeps a decision about every orbit (#204, #207): no chapter waits more than 5 orbits in a row", async () => {
      await throughChapter6();
      const paces = [1, 2, 3, 4, 5, 6].map((chapter) => ({ chapter, ...paceOf(chapter) }));
      console.log("Pace: " + paces.map((p) => `chapter ${p.chapter} ${p.orbits} orbits, ${p.idle} with no decision, longest gap ${p.longestGap}`).join("; ") + ".");
      for (const p of paces) expect(p.longestGap, `chapter ${p.chapter}`).toBeLessThanOrEqual(5);
    });

    it.runIf(chosen === 1)("offers variety (#150): 3 kinds of work in every 10 orbits; no template back within its rest; 12 sponsors", async () => {
      const kinds: Set<string>[] = [];
      const sponsors = new Set<string>();
      const metAt = new Map<string, number>();
      const repeats: string[] = [];
      let running = new Map<string, string>();
      const watch = (s: Station): Station => {
        const c = report(s);
        const orbit = Math.floor(s.tick / TICKS_PER_ORBIT);
        const seen = (kinds[orbit] ??= new Set());
        for (const o of c.board) {
          if (o.teaser) continue;
          seen.add(o.contract.work);
          sponsors.add(o.contract.sponsor);
          const key = o.contract.template ?? o.contract.id;
          const met = metAt.get(key);
          if (met !== undefined && s.tick < met + BOARD.restOrbits * TICKS_PER_ORBIT) repeats.push(`${key} at orbit ${orbit}`);
        }
        // Contracts met since the last look start their rest.
        const now = new Map(c.contracts.map((k) => [k.contract.title, k.contract.template ?? k.contract.id]));
        for (const [title, key] of running) {
          if (!now.has(title) && c.outcomes.some((x) => x.title === title && x.met && x.tick <= s.tick)) metAt.set(key, s.tick);
        }
        running = now;
        return decide(s);
      };
      await play(1, () => false, 100, watch);
      const windows = Array.from({ length: kinds.length - 9 }, (_, i) => new Set(kinds.slice(i, i + 10).flatMap((k) => [...(k ?? [])])).size);
      console.log(`Variety: kinds per 10 orbits ${Math.min(...windows)} to ${Math.max(...windows)}; ${sponsors.size} sponsors; repeats ${repeats.length}.`);
      expect(Math.min(...windows)).toBeGreaterThanOrEqual(3);
      expect(repeats).toEqual([]);
      expect(sponsors.size).toBeGreaterThanOrEqual(12);
    });

    it.runIf(chosen === 1)("chapter 1 can't be finished without ordering a launch", async () => {
      // The same player, who never orders a launch.
      const end = await play(1, () => false, 20, (s) => decide(s, { launches: false }));

      expect(report(end).chapter).toBe(1);
      expect(report(end).milestones.find((m) => /launch/.test(m.label))?.met).toBe(false);
      expect(report(end).milestones.filter((m) => m.met).length).toBeGreaterThanOrEqual(2);
    });
  });
}


/** What a run on another difficulty reached (#244): each chapter's end orbit and money, and where it stopped. */
interface DifficultyRun {
  chapters: { chapter: number; orbit: number; money: number; interest: number }[];
  complete: boolean;
  abandoned: boolean;
  stoppedIn: number;
}

/**
 * The same autopilot on Easy or Hard (#244): chapter by chapter while it keeps going, then each chapter's pace
 * and money, for design.md. The Standard playthrough's own checks (shelters, reviews, the Escalation) are left
 * out: Easy has no world events, and Hard may not get that far. `wins` says whether this seed reaches Campaign complete;
 * a won seed then carries on into Free play (#258), through one era change.
 */
export function playthroughOn(chosen: number, level: Difficulty, wins: boolean, orbit: OrbitType = "LEO"): void {
  seed = chosen;
  difficulty = level;
  orbitType = orbit;
  const where = orbit === "LEO" ? "" : ` in ${ORBITS[orbit].name}`;
  describe(`the campaign on ${DIFFICULTIES[level].name}${where}, seed ${chosen}`, { timeout: 600_000 }, () => {
    it(wins ? "is won" : "is played as far as it goes", async () => {
      const run: DifficultyRun = { chapters: [], complete: false, abandoned: false, stoppedIn: 1 };
      const steps: [number, () => Promise<Station>][] = [
        [2, throughChapter2],
        [3, throughChapter3],
        [4, throughChapter4],
        [5, throughChapter5],
        [6, throughChapter6],
      ];
      let end = createCampaign(chosen, level, orbit);
      for (const [last, through] of steps) {
        end = await through();
        run.stoppedIn = report(end).chapter;
        if (end.abandoned || (last < 6 && report(end).chapter <= last) || (last === 6 && end.campaign?.complete === undefined)) break;
        run.chapters.push({ chapter: last, orbit: orbitOf(end).orbit, money: report(end).money, interest: report(end).publicInterest });
      }
      run.complete = end.campaign?.complete !== undefined;
      run.abandoned = end.abandoned;
      const paces = [1, 2, 3, 4, 5, 6].filter((c) => pace.chapterStarts.has(c + 1)).map((chapter) => ({ chapter, ...paceOf(chapter) }));
      const chapters = run.chapters.map((c) => `chapter${c.chapter === 2 ? "s 1 and 2" : " " + c.chapter} by orbit ${c.orbit} with $${c.money.toFixed(1)}M and ${c.interest.toFixed(0)} interest`);
      console.log(
        `${DIFFICULTIES[level].name}${where}, seed ${chosen}: ` +
          (run.complete ? `Campaign complete by orbit ${orbitOf(end).orbit}` : `stopped in chapter ${run.stoppedIn}${run.abandoned ? " (abandoned)" : ""} at orbit ${orbitOf(end).orbit}`) +
          (run.complete ? "" : `; interest ${report(end).publicInterest.toFixed(0)}, peak ${watch5.peakInterest.toFixed(0)}, steps ${watch5.steps.join(", ")}, running ${report(end).contracts.map((k) => k.contract.title).join(", ")}, board ${report(end).board.map((o) => o.contract.title).join(", ")}, breakthroughs ${JSON.stringify(end.campaign?.breakthrough)}, money $${report(end).money.toFixed(1)}M, chapter 6 steps ${watch6.steps.join(", ")}, modules ${end.modules.map((m) => `${m.type}${m.crew ? `(${m.crew})` : ""}${end.offline.includes(m.id) ? "[off]" : ""}`).join(" ")}, arrivals ${report(end).arrivals.map((a) => a.module).join(" ")}, money by chapter 6 orbit: ${money6.join(" ")}`) +
          (run.complete ? "" : `; unmet: ${report(end).milestones.filter((m) => !m.met).map((m) => m.label).join(", ") || "none"}${end.abandoned ? `; abandoned (${JSON.stringify(end.abandonedBecause)}) after: ${report(end).news.slice(-12).map((n) => `[${(n.tick / TICKS_PER_ORBIT).toFixed(1)}] ${n.text}`).join(" | ")}` : ""}`) +
          `. Done: ${chapters.join("; ") || "nothing"}. Pace: ${paces.map((p) => `chapter ${p.chapter} ${p.orbits} orbits, longest gap ${p.longestGap}`).join("; ")}.`,
      );
      reloads(end);
      if (wins) {
        expect(run.abandoned).toBe(false);
        expect(end.campaign?.complete).toMatchObject({ difficulty: level, orbit, seed: chosen });
        // Free play (#258): carried on through one era change without being abandoned.
        const later = await throughFreePlay(false);
        const met = ambitionsMet(later);
        console.log(
          `${DIFFICULTIES[level].name}${where}, seed ${chosen}, Free play: to orbit ${orbitOf(later).orbit}${later.abandoned ? ` (abandoned: ${JSON.stringify(later.abandonedBecause)}, after: ${report(later).news.slice(-15).map((n) => `[${(n.tick / TICKS_PER_ORBIT).toFixed(1)}] ${n.text}`).join(" | ")}; spares ${later.campaign?.cargo.spares?.toFixed(0)}; money by orbit ${money6.slice(-12).join(" ")})` : ""}; ` +
            `met ${met.map((a) => `${a.id} at orbit ${a.orbit}`).join(", ") || "none"}; the next era began at orbit ${watchFree.changedAt}; ${watchFree.steps.join("; ")}.`,
        );
        expect(later.abandoned).toBe(false);
        expect(watchFree.changedAt).toBeDefined();
        reloads(later);
      }
    });
  });
}
