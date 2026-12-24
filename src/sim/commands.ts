import { setMode, type ModeRejection, type RunMode } from "./controlCentre";
import { pressureLevel, pressureOf } from "./leaks";
import { sealedApart, toggleHatch, type HatchRejection } from "./hatches";
import { shelterCrew, type ShelterRejection } from "./crossing";
import { manoeuvring, setAttitude, type Attitude, type AttitudeRejection } from "./attitude";
import { startChallenge } from "./challenge";
import { carryOn } from "./chapters";
import { MODULE_TYPES, type ChallengeId, type Difficulty, type EquipmentTypeId, type LaunchVehicleId, type ModuleTypeId, type UnlockId } from "./content";
import {
  clearBlockedHardpoints,
  fitEquipment,
  unfitEquipment,
  type Displaced,
  type MountRef,
  type MountRejection,
} from "./equipment";
import type { GridCell, Rotation } from "./geometry";
import { chooseGoingHome, decideCrew, dockModule, sendShipHome, type DockRejection, type SendHomeRejection } from "./docking";
import { developUnlock, type UnlockRejection } from "./unlocks";
import { abandonContract, acceptContract } from "./contracts";
import { decideComplication } from "./complications";
import type { ContractRejection } from "./contractResult";
import { assignExperiment, type RackRef } from "./experiments";
import { cancelJob, moveJob, queueFindLeak, queueInstall, queuePatch, queueRemoval, queueFightFire, queueRefit, queueRepair, queueReview, queueMakeExtinguisher, queueService, queueHeldService, type JobRejection } from "./jobs";
import { bookLaunch, cancelLaunch, type LaunchRejection, type Manifest } from "./launches";
import { checkPlacement, connectedToCore } from "./placement";
import { networksOf } from "./networks";
import { chooseRoles, engineersIn, rolesRun, scientistsIn, tidyRoles, type CrewRole, type RolesRejection } from "./roles";
import { tidyCrew } from "./crewRecords";
import { bedsOf, crewOf, crewRoomOf, isOffline, newModule, type ModuleId, type PlacedModule, type Station } from "./station";
import { withoutLeftovers } from "./leftovers";

export type Command =
  | { type: "place"; module: ModuleTypeId; position: GridCell; rotation: Rotation }
  | { type: "remove"; moduleId: ModuleId }
  | { type: "fit"; moduleId: ModuleId; mount: MountRef; equipment: EquipmentTypeId }
  | { type: "unfit"; moduleId: ModuleId; mount: MountRef }
  /** Assign this many crew to a module. */
  | { type: "crew"; moduleId: ModuleId; headcount: number }
  /** Move one crew member from one module to another; the total stays the same, so beds never block it. */
  | { type: "move-crew"; from: ModuleId; to: ModuleId; role?: CrewRole }
  /** Campaign, chapter 5 (#172): how many of the crew aboard are scientists; the rest are engineers. Once. */
  | { type: "set-roles"; scientists: number }
  /** A station setting, not a build change: it isn't undone by undo. */
  | { type: "difficulty"; difficulty: Difficulty }
  /** Start a challenge on the station as it stands, or null to return to free play. Not undone by undo. */
  | { type: "challenge"; challenge: ChallengeId | null }
  /** Campaign: book a launch for a window, paying now. */
  | { type: "order-launch"; vehicle: LaunchVehicleId; window: number; manifest: Manifest }
  /** Campaign: change an order before its window; only the difference is paid. */
  | { type: "change-launch"; launchId: number; vehicle: LaunchVehicleId; window: number; manifest: Manifest }
  /** Campaign: cancel an order before its window, for a full refund. */
  | { type: "cancel-launch"; launchId: number }
  /** Campaign: queue a job to install equipment from the cargo hold. */
  | { type: "queue-install"; moduleId: ModuleId; mount: MountRef; equipment: EquipmentTypeId; method?: "arm" }
  /** Campaign: queue a job to take equipment out, back to the cargo hold. */
  | { type: "queue-removal"; moduleId: ModuleId; mount: MountRef; method?: "arm" }
  /** Campaign: start developing an available unlock, paying for it now. */
  | { type: "develop"; unlock: UnlockId }
  | { type: "cancel-job"; jobId: number }
  /** Move a job to this place in the queue (0 is first). */
  | { type: "move-job"; jobId: number; to: number }
  /** Campaign: dock a module that has arrived at a free port. */
  | { type: "dock"; arrivalId: number; position: GridCell; rotation: Rotation }
  /** Campaign: sends a docked cargo ship home early; what isn't unloaded goes with it. */
  | { type: "send-home"; moduleId: ModuleId }
  /** Campaign: after a crew spacecraft docks, keep the old escape vehicles (null) or send one home empty. */
  | { type: "decide-crew"; decisionId: number; sendHome: ModuleId | null }
  /** Who goes home in a crew rotation (#235), by crew record. */
  | { type: "choose-going-home"; decisionId: number; members: number[] }
  /** Campaign complete (#243): close the screen and carry on in Free play. */
  | { type: "carry-on" }
  /** Campaign: take an offer from the contract board. */
  /** `reward` picks one of the offer's reward choices, by index; without it, the first. */
  | { type: "accept-contract"; offerId: number; reward?: number }
  /** Campaign: run a research contract's experiment in a lab rack, move it, or pause it (null). */
  | { type: "assign-experiment"; contractId: number; rack: RackRef | null }
  /** Campaign: give up a running contract, on the same terms as missing it. */
  | { type: "abandon-contract"; contractId: number }
  /** Campaign: answer a contract's complication, taking the new terms or carrying on with the old. */
  | { type: "decide-complication"; contractId: number; take: boolean }
  /** Send crew to search a module for a hidden leak (#156). */
  | { type: "queue-find-leak"; moduleId: ModuleId }
  /** Send crew to patch a found leak, with Spare parts (#156). */
  | { type: "queue-patch"; moduleId: ModuleId }
  /** Queue repairing damaged external equipment on a hardpoint (#158). */
  | { type: "queue-repair"; moduleId: ModuleId; hardpoint: number }
  /** Repair damaged internal equipment in a slot (#164). */
  | { type: "queue-repair"; moduleId: ModuleId; slot: number }
  /** Service a worn piece of equipment, clearing its Wear (#164). */
  | { type: "queue-service"; moduleId: ModuleId; mount: MountRef }
  /** Service the most worn piece of a type in the cargo hold, before it's refitted (#230). */
  | { type: "queue-held-service"; equipment: EquipmentTypeId }
  /** Fight a fire with extinguishers (#165). */
  | { type: "queue-fight-fire"; moduleId: ModuleId }
  /** Refit a burnt-out module (#166). */
  | { type: "queue-refit"; moduleId: ModuleId }
  /** An Independent review while a bloc is under Scrutiny (#201). */
  | { type: "queue-review" }
  /** Make an extinguisher in a Workshop from Spare parts (#239). */
  | { type: "queue-make-extinguisher"; moduleId: ModuleId }
  /** Close an open Hatch or open a closed one, by its connection's name (#154). */
  | { type: "toggle-hatch"; hatch: string; seal?: ModuleId }
  /** Choose which side of the station faces forward (#157): free the first time, a paid manoeuvre after. */
  | { type: "set-attitude"; attitude: Attitude }
  /** Run a module's output equipment at Normal, Boost or Economy, through a Control centre (#240). */
  | { type: "set-mode"; moduleId: ModuleId; mode: RunMode }
  /** Shelter crew in the escape vehicles for a pass of the debris crossing (#160). */
  | { type: "shelter" }
  | { type: "undo" };

export type RejectionReason =
  | "overlaps"
  | "not-connected"
  | "would-split"
  | "core-node"
  | "no-such-module"
  | "nothing-to-undo"
  | "crew-aboard"
  | "no-beds"
  | "unpressurised"
  | "bad-headcount"
  | "offline"
  | "no-room"
  | "challenge-running"
  | "no-crew"
  | "abandoned"
  | "campaign"
  | LaunchRejection
  | JobRejection
  | ContractRejection
  | DockRejection
  | SendHomeRejection
  | UnlockRejection
  | "docking"
  | MountRejection
  | HatchRejection
  | AttitudeRejection
  | ModeRejection
  | "not-complete"
  | ShelterRejection
  | "sealed"
  | "no-way"
  | "depressurised"
  | RolesRejection
  | "no-such-role";

export type CommandResult =
  | {
      ok: true;
      station: Station;
      /** Equipment knocked off hardpoints that this command blocked. */
      displaced: Displaced[];
    }
  | { ok: false; reason: RejectionReason; message: string };

/** Applies a player command. Returns the new station, or why the command was rejected. Never mutates. */
/** Commands that change the design, locked while a challenge runs. Crew and the challenge itself stay free. */
const BUILD_COMMANDS: ReadonlySet<Command["type"]> = new Set(["place", "remove", "fit", "unfit", "undo", "difficulty"]);

/**
 * Commands the campaign doesn't allow, and why: parts are bought, launched and
 * installed there, money and time can't be taken back, and it keeps the difficulty it was started on (#244).
 */
const NOT_IN_CAMPAIGN: Partial<Record<Command["type"], string>> = {
  place: "In the campaign, modules arrive by launch and dock at a port you choose.",
  remove: "Modules can't be removed in the campaign.",
  fit: "In the campaign, equipment arrives by launch and crew install it.",
  unfit: "In the campaign, crew take equipment off as a job.",
  undo: "There's no undo in the campaign: money and time, once spent, are spent.",
  crew: "In the campaign, crew arrive and leave by launch. Use + on another module to move someone there.",
  difficulty: "A campaign keeps the difficulty it was started on.",
  challenge: "Challenges are for the sandbox.",
};

/**
 * Whether a kind of command is locked for this station whatever its details:
 * not part of the campaign, the campaign over, or building during a challenge.
 * The UI asks this before offering a tool, so the rule lives only here.
 */
export function lockedFor(station: Station, type: Command["type"]): { reason: RejectionReason; message: string } | null {
  const notInCampaign = station.campaign ? NOT_IN_CAMPAIGN[type] : undefined;
  if (notInCampaign) return { reason: "campaign", message: notInCampaign };
  if (station.campaign && station.abandoned) {
    return { reason: "campaign-over", message: "The crew have left in their escape vehicles: this campaign is over. Load an earlier save, or start a new game." };
  }
  if (station.challenge?.outcome === "running" && BUILD_COMMANDS.has(type)) {
    return { reason: "challenge-running", message: "Building is locked while a challenge runs. You can still move crew, or give up the challenge to build." };
  }
  return null;
}

/** Why this command would be refused now, or null if it would go through: what a greyed-out button says (#321). */
export function refusalOf(station: Station, command: Command): string | null {
  const result = applyOne(station, command);
  return result.ok ? null : result.message;
}

export function applyCommand(station: Station, command: Command): CommandResult {
  const result = applyOne(station, command);
  // Whatever moved crew, each module's scientists stay among its crew (#218).
  // And the crew records follow the counts (#235).
  return result.ok ? { ...result, station: tidyCrew(tidyRoles(result.station)) } : result;
}

function applyOne(station: Station, command: Command): CommandResult {
  const locked = lockedFor(station, command.type);
  if (locked) return { ok: false, ...locked };
  switch (command.type) {
    case "place":
      return place(station, command);
    case "remove":
      return remove(station, command.moduleId);
    case "fit":
    case "unfit":
      return changeEquipment(station, command);
    case "crew":
      return assignCrew(station, command);
    case "move-crew":
      return moveCrew(station, command);
    case "set-roles":
      return withNothingDisplaced(chooseRoles(station, command.scientists));
    case "order-launch":
      return withNothingDisplaced(bookLaunch(station, command.vehicle, command.window, command.manifest));
    case "change-launch":
      return withNothingDisplaced(bookLaunch(station, command.vehicle, command.window, command.manifest, command.launchId));
    case "cancel-launch":
      return withNothingDisplaced(cancelLaunch(station, command.launchId));
    case "queue-install":
      return withNothingDisplaced(queueInstall(station, command.moduleId, command.mount, command.equipment, command.method));
    case "queue-removal":
      return withNothingDisplaced(queueRemoval(station, command.moduleId, command.mount, command.method));
    case "develop":
      return withNothingDisplaced(developUnlock(station, command.unlock));
    case "cancel-job":
      return withNothingDisplaced(cancelJob(station, command.jobId));
    case "move-job":
      return withNothingDisplaced(moveJob(station, command.jobId, command.to));
    case "dock":
      if (manoeuvring(station)) return { ok: false, reason: "manoeuvring", message: "The station is turning: nothing can dock until it's done." };
      return withNothingDisplaced(dockModule(station, command.arrivalId, command.position, command.rotation));
    case "send-home":
      return withNothingDisplaced(sendShipHome(station, command.moduleId));
    case "decide-crew":
      return withNothingDisplaced(decideCrew(station, command.decisionId, command.sendHome));
    case "carry-on":
      return withNothingDisplaced(carryOn(station));
    case "choose-going-home":
      return withNothingDisplaced(chooseGoingHome(station, command.decisionId, command.members));
    case "accept-contract":
      return withNothingDisplaced(acceptContract(station, command.offerId, command.reward));
    case "assign-experiment":
      return withNothingDisplaced(assignExperiment(station, command.contractId, command.rack));
    case "decide-complication":
      return withNothingDisplaced(decideComplication(station, command.contractId, command.take));
    case "abandon-contract":
      return withNothingDisplaced(abandonContract(station, command.contractId));
    case "challenge":
      if (command.challenge !== null && station.abandoned) {
        return { ok: false, reason: "abandoned", message: "This station has been abandoned. Start a new one first." };
      }
      return {
        ok: true,
        station: { ...station, challenge: command.challenge === null ? null : startChallenge(station, command.challenge) },
        displaced: [],
      };
    case "difficulty":
      return { ok: true, station: { ...station, difficulty: command.difficulty }, displaced: [] };
    case "queue-find-leak":
      return withNothingDisplaced(queueFindLeak(station, command.moduleId));
    case "queue-patch":
      return withNothingDisplaced(queuePatch(station, command.moduleId));
    case "queue-repair":
      return withNothingDisplaced(queueRepair(station, command.moduleId, "slot" in command ? { kind: "slot", index: command.slot } : command.hardpoint));
    case "queue-service":
      return withNothingDisplaced(queueService(station, command.moduleId, command.mount));
    case "queue-held-service":
      return withNothingDisplaced(queueHeldService(station, command.equipment));
    case "queue-fight-fire":
      return withNothingDisplaced(queueFightFire(station, command.moduleId));
    case "queue-refit":
      return withNothingDisplaced(queueRefit(station, command.moduleId));
    case "queue-review":
      return withNothingDisplaced(queueReview(station));
    case "queue-make-extinguisher":
      return withNothingDisplaced(queueMakeExtinguisher(station, command.moduleId));
    case "toggle-hatch":
      return withNothingDisplaced(toggleHatch(station, command.hatch, command.seal));
    case "set-attitude":
      return withNothingDisplaced(setAttitude(station, command.attitude));
    case "set-mode":
      return withNothingDisplaced(setMode(station, command.moduleId, command.mode));
    case "shelter":
      return withNothingDisplaced(shelterCrew(station));
    case "undo":
      return undo(station);
  }
}

function place(station: Station, command: Extract<Command, { type: "place" }>): CommandResult {
  const placement = { type: command.module, position: command.position, rotation: command.rotation };
  const check = checkPlacement(station, placement);
  if (!check.ok) return check;

  const placed = newModule(station.nextModuleId, placement);
  const { modules, displaced } = clearBlockedHardpoints([...station.modules, placed]);
  return {
    ok: true,
    station: withBuildChange(station, modules, station.nextModuleId + 1),
    displaced,
  };
}

function remove(station: Station, moduleId: ModuleId): CommandResult {
  const index = station.modules.findIndex((m) => m.id === moduleId);
  if (index === -1) {
    return { ok: false, reason: "no-such-module", message: "There is no module there." };
  }
  if (index === 0) {
    const seed = MODULE_TYPES[station.modules[0]?.type ?? "core-node"].name.toLowerCase();
    return { ok: false, reason: "core-node", message: `The ${seed} is the seed of the station and can't be removed.` };
  }

  if ((station.modules[index]?.crew ?? 0) > 0) {
    return { ok: false, reason: "crew-aboard", message: "Move its crew out before removing it." };
  }
  const remaining = station.modules.filter((m) => m.id !== moduleId);
  if (crewOf(remaining) > bedsOf(remaining)) {
    return { ok: false, reason: "no-beds", message: "The crew would have nowhere to sleep. Reduce the headcount first." };
  }
  if (connectedToCore(remaining).size !== remaining.length) {
    return {
      ok: false,
      reason: "would-split",
      message: "Removing it would cut other modules off from the station.",
    };
  }
  return { ok: true, station: withoutLeftovers(withBuildChange(station, remaining, station.nextModuleId)), displaced: [] };
}

function undo(station: Station): CommandResult {
  const previous = station.history.at(-1);
  if (!previous) {
    return { ok: false, reason: "nothing-to-undo", message: "Nothing to undo." };
  }
  // Undo rewinds the layout, not time: it can't bring crew back after the
  // station is abandoned, or put them back into a module that has since failed.
  if (station.abandoned) {
    return { ok: false, reason: "abandoned", message: "The station has been abandoned. Undo can't bring the crew back." };
  }
  const intoOffline = previous.find((m) => m.crew > 0 && isOffline(station, m.id));
  if (intoOffline) {
    return {
      ok: false,
      reason: "offline",
      message: `Undoing that would put crew back into the ${MODULE_TYPES[intoOffline.type].name.toLowerCase()}, which is offline.`,
    };
  }
  return {
    ok: true,
    station: withoutLeftovers({ ...station, modules: previous, history: station.history.slice(0, -1) }),
    displaced: [],
  };
}

function changeEquipment(
  station: Station,
  command: Extract<Command, { type: "fit" | "unfit" }>,
): CommandResult {
  const module = station.modules.find((m) => m.id === command.moduleId);
  if (!module) {
    return { ok: false, reason: "no-such-module", message: "There is no module there." };
  }
  const result =
    command.type === "fit"
      ? fitEquipment(station, module, command.mount, command.equipment)
      : unfitEquipment(module, command.mount);
  if (!result.ok) return result;

  const modules = station.modules.map((m) => (m.id === module.id ? result.module : m));
  return { ok: true, station: withBuildChange(station, modules, station.nextModuleId), displaced: [] };
}

const noRoom = (type: ModuleTypeId) => `No room: a ${MODULE_TYPES[type].name.toLowerCase()} holds ${MODULE_TYPES[type].maxCrew} crew. Use another module, or move someone out first.`;

function assignCrew(station: Station, command: Extract<Command, { type: "crew" }>): CommandResult {
  const module = station.modules.find((m) => m.id === command.moduleId);
  if (!module) {
    return { ok: false, reason: "no-such-module", message: "There is no module there." };
  }
  if (!Number.isInteger(command.headcount) || command.headcount < 0) {
    return { ok: false, reason: "bad-headcount", message: "Headcount must be a whole number, zero or more." };
  }
  if (command.headcount > module.crew && isOffline(station, module.id)) {
    return { ok: false, reason: "offline", message: "It's offline. Crew can't go back in until it recovers." };
  }
  if (command.headcount > 0 && !MODULE_TYPES[module.type].pressurised) {
    return { ok: false, reason: "unpressurised", message: "Crew can only work in pressurised modules." };
  }
  if (command.headcount > module.crew && module.spinUntil !== undefined) {
    return { ok: false, reason: "no-room", message: "The Centrifuge ring is still spinning up. Crew can move in once it's done." };
  }
  const room = MODULE_TYPES[module.type].maxCrew;
  if (command.headcount > room) {
    return { ok: false, reason: "no-room", message: noRoom(module.type) };
  }
  const modules = station.modules.map((m) => (m.id === module.id ? { ...m, crew: command.headcount } : m));
  if (crewOf(modules) > bedsOf(modules)) {
    const beds = bedsOf(modules);
    return {
      ok: false,
      reason: "no-beds",
      message: beds === 0 ? `Crew need somewhere to sleep: build a habitat first. Each habitat sleeps ${MODULE_TYPES.habitat.beds}.` : "All beds are taken. Build another habitat to add crew.",
    };
  }
  // With an escape vehicle placed, crew can't outnumber its seats, as in the campaign.
  const seats = modules.reduce((sum, m) => sum + MODULE_TYPES[m.type].seats, 0);
  if (modules.some((m) => MODULE_TYPES[m.type].seats > 0) && crewOf(modules) > seats) {
    return { ok: false, reason: "no-seats", message: `The escape vehicles seat ${seats}: crew can never outnumber them.` };
  }
  return { ok: true, station: withBuildChange(station, modules, station.nextModuleId), displaced: [] };
}

function moveCrew(station: Station, command: Extract<Command, { type: "move-crew" }>): CommandResult {
  const from = station.modules.find((m) => m.id === command.from);
  const to = station.modules.find((m) => m.id === command.to);
  if (!from || !to) return { ok: false, reason: "no-such-module", message: "There is no module there." };
  if (from.id === to.id) return { ok: false, reason: "bad-headcount", message: "They're already there." };
  if (from.crew === 0) return { ok: false, reason: "no-crew", message: `There's no one in the ${MODULE_TYPES[from.type].name.toLowerCase()} to move.` };
  if (from.attachment?.stage === "docking") {
    return { ok: false, reason: "docking", message: "It's still docking. Crew can come out once it has docked." };
  }
  if (to.hostFor !== undefined) {
    return { ok: false, reason: "no-room", message: `The ${MODULE_TYPES[to.type].name.toLowerCase()} is the visitors': crew don't go aboard.` };
  }
  const type = MODULE_TYPES[to.type];
  if (!type.pressurised) return { ok: false, reason: "unpressurised", message: "Crew can only work in pressurised modules." };
  if (isOffline(station, to.id)) {
    return { ok: false, reason: "offline", message: "It's offline. Crew can't go back in until it recovers." };
  }
  if (to.attachment?.stage === "docking") {
    return { ok: false, reason: "docking", message: "It's still docking. Crew can go aboard once it has docked." };
  }
  if (pressureLevel(pressureOf(station, to.id)) === "red") {
    return { ok: false, reason: "depressurised", message: "Its air pressure is too low. Crew won't go in until it's back up." };
  }
  if (sealedApart(station, from.id, to.id)) {
    return { ok: false, reason: "sealed", message: "A closed hatch is in the way. Open it to let crew through." };
  }
  // Crew walk through pressurised modules on one air network (#218): not across a truss, nor, on Hard, through an offline module.
  if (!networksOf(station, "air").some((n) => n.moduleIds.includes(from.id) && n.moduleIds.includes(to.id))) {
    return { ok: false, reason: "no-way", message: "There's no way through for crew: it isn't joined to them through pressurised modules." };
  }
  if (to.spinUntil !== undefined) {
    return { ok: false, reason: "no-room", message: "The Centrifuge ring is still spinning up. Crew can move in once it's done." };
  }
  if (crewRoomOf(to) < 1) {
    return { ok: false, reason: "no-room", message: noRoom(to.type) };
  }
  // Crew roles (#172): an engineer moves unless a scientist is asked for, or there's no engineer here.
  const roles = rolesRun(station);
  const role: CrewRole = !roles ? "engineer" : (command.role ?? (engineersIn(from) > 0 ? "engineer" : "scientist"));
  if (roles && (role === "scientist" ? scientistsIn(from) : engineersIn(from)) === 0) {
    return { ok: false, reason: "no-such-role", message: `There's no ${role} in the ${MODULE_TYPES[from.type].name.toLowerCase()} to move.` };
  }
  const scientist = roles && role === "scientist";
  const modules = station.modules.map((m) =>
    m.id === from.id
      ? { ...m, crew: m.crew - 1, ...(scientist ? { scientists: scientistsIn(m) - 1 } : {}) }
      : m.id === to.id
        ? { ...m, crew: m.crew + 1, ...(scientist ? { scientists: scientistsIn(m) + 1 } : {}) }
        : m,
  );
  return { ok: true, station: withBuildChange(station, modules, station.nextModuleId), displaced: [] };
}

/**
 * Where a crew member moving into `to` would come from: the other module with
 * the most crew (earliest built on a tie), or undefined if there is no one.
 */
export function crewSourceFor(station: Station, to: ModuleId): ModuleId | undefined {
  let best: PlacedModule | undefined;
  for (const m of station.modules) {
    if (m.id !== to && m.crew > 0 && (!best || m.crew > best.crew)) best = m;
  }
  return best?.id;
}

/** What + and − do for a module's crew now, or why they can't (#321). */
export interface CrewButtons {
  plus: { does: "add"; bedsFree: number } | { does: "move"; from: ModuleId } | { does: "nothing"; why: string };
  minus: { does: "remove" } | { does: "nothing"; why: string };
}

/** + adds someone new if it can (the sandbox), or else moves someone in from the fullest other module. */
export function crewButtons(station: Station, module: PlacedModule): CrewButtons {
  const change = (by: number) => refusalOf(station, { type: "crew", moduleId: module.id, headcount: module.crew + by });
  const plus = (): CrewButtons["plus"] => {
    const why = change(1);
    if (why === null) return { does: "add", bedsFree: bedsOf(station.modules) - crewOf(station.modules) };
    const from = crewSourceFor(station, module.id);
    if (from === undefined) return { does: "nothing", why: station.campaign ? "Everyone aboard is here already. In the campaign, new crew arrive by launch." : why };
    const refused = refusalOf(station, { type: "move-crew", from, to: module.id });
    return refused === null ? { does: "move", from } : { does: "nothing", why: refused };
  };
  const minus = module.crew === 0 ? "There's no one here to remove." : change(-1);
  return { plus: plus(), minus: minus === null ? { does: "remove" } : { does: "nothing", why: minus } };
}

function withBuildChange(station: Station, modules: PlacedModule[], nextModuleId: ModuleId): Station {
  // The campaign has no undo, so it keeps no history: crew moves there would only grow it (#228).
  return { ...station, modules, nextModuleId, history: station.campaign ? station.history : [...station.history, station.modules] };
}

/** Campaign commands never knock equipment off. */
function withNothingDisplaced(result: { ok: true; station: Station } | { ok: false; reason: RejectionReason; message: string }): CommandResult {
  return result.ok ? { ...result, displaced: [] } : result;
}
