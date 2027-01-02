// Public interface of the simulation core. The view only imports from here.
export { createStation, newModule } from "./station";
export { advance } from "./simulation";
export { readyMadeStation } from "./readyMade";
export { campaignOf, CAMPAIGN_STAGES, interestFade, createCampaign, waitingDecisions } from "./campaign";
export type { CampaignRecord, CampaignReport, CampaignState, CargoHold, CargoShipReport, Decision, LedgerEntry, NewsItem, SponsorReport } from "./campaign";
export { nextRandom } from "./random";
export { labDisturbance, type Disturbance, type DisturbanceCause } from "./disturbance";
export { arrivalTick, cheapestVehicle, launchPrice, launchQuote, vehiclePrice, vehiclePriceReasons, launchWindowOrbits, launchWindowsAfter, manifestMass, vehicleCannotCarry } from "./launches";
export type { Job, JobKind, JobReport } from "./jobs";
export { atLimitWords, BONUS_WORDS, wishBonus, contractById, endContract, runningLimit } from "./contracts";
export { fillBoard } from "./board";
export { offerNeeds, offersNeeds, type Need } from "./needs";
export { foundLeakIn, scientistsTending, spacewalkTicks } from "./jobs";
export type { Arrival, Cargo, DockingSpot } from "./docking";
export { cargoSupplies, dockingPortsFreeAt, dockingSpots, equipmentCount, freeDockingPorts, inWords, needsDockingPort, unloadTicks } from "./docking";
export { equipmentUnlocked, moduleUnlocked } from "./unlocks";
export type { MilestoneProgress } from "./chapters";
export { campaignRecord, supplyOpen } from "./chapters";
export { eraReport, type EraReport, type EraState } from "./eras";
export { ambitionProgress, startLateGame, type AmbitionProgress, type LateGameState } from "./ambitions";
export { ACHIEVEMENTS, achievementsEarned, type Achievement, type PastResults } from "./achievements";
export type { UnlockReport, UnlockStatus, Development } from "./unlocks";
export type { ContractOutcome, ContractProgress, ContractRun, EndedContract, HostProgress } from "./contracts";
export { hostArrival, hostedModule, offerHeld, type HostRun, type LaunchHold } from "./hosting";
export type { BoardFill, Offer } from "./board";
export type { ExperimentProgress, ExperimentRun, RackRef } from "./experiments";
export type { LaunchOrder, LaunchRejection, LaunchReport, Manifest, VehiclePick } from "./launches";
export type { MoneyLine, MoneySource } from "./money";
export { powerOf } from "./power";
export type { PowerReport, ModulePower, NetworkPower, RunningUpTo, ShedReason, ShedTiers, ConnectionFlow } from "./power";
export { lifeSupportOf } from "./lifeSupport";
export type { LifeSupportReport, ModuleAir, WaterNetwork } from "./lifeSupport";
export { dataOf } from "./data";
export type { DataReport, ModuleData, DataNetwork } from "./data";
export { saveStation, loadStation, SAVE_VERSION } from "./save";
export type { LoadResult } from "./save";
export { readSummary, summaryOf, type StationSummary } from "./summary";
export { chaptersAfterDemo, DEMO_CHAPTERS, outsideDemo, type DemoAsks } from "./demo";
export { challengeOf, challengeById, holdKinds, holdLabel, holdReading, holdValueText, tightenHold } from "./challenge";
export type { ChallengeProgress, ChallengeScore, HoldProgress, GoalProgress } from "./challenge";
export { failureOf, offlineAfterTicks, offlineWhy } from "./failure";
export { airLevel, co2Level, smokeLevel, foodLevel, levelAbove, levelBelow, o2Level, powerLevel, pressureLevel, temperatureLevel, waterLevel, worseLevel } from "./levels";
export type { FailureReport, ModuleStatus, Warning, Condition, Level } from "./failure";
export { heatOf, heatHeldBack } from "./heat";
export type { HeatReport, ModuleHeat, HeatNetwork } from "./heat";
export { cutOffFromAirOf, networksOf } from "./networks";
export type { Network } from "./networks";
export { orbitOf, hasEclipse, dayTicks, ORBITS_PER_DAY, TICKS_PER_ORBIT, TICKS_PER_SECOND_AT_1X, SECONDS_PER_TICK } from "./time";
export { keepsOneSave, canExport } from "./singleSave";
export type { OrbitState, OrbitPhase } from "./time";
export { hardpointFree, hardpointsOf } from "./equipment";
export { APPROACH_CELLS, approachHardpoint, moduleOn } from "./approach";
export type { ApproachCell } from "./placement";
export type { HardpointState, MountRef, Displaced } from "./equipment";
export { equipmentName, mountKey, parseMountKey } from "./equipment";
export type { Station, PlacedModule, ModuleId, OrbitType, Air, ChallengeRun, Attachment } from "./station";
export { MISSION_NAME_MAX, PATCH_COLOURS, PATCH_SHAPES, PATCH_SYMBOLS, readyMission, tidyMissionName, withMission, withPatchColour } from "./mission";
export type { MissionPatch, PatchColour, PatchRole, PatchShape, PatchSymbol } from "./mission";
export { applyCommand, crewButtons, type CrewButtons, crewSourceFor, lockedFor, refusalOf } from "./commands";
export type { Command, CommandResult, RejectionReason } from "./commands";
export { approachPreview, checkPlacement, connectionsFor, connectionsOf, cutOffFromAir } from "./placement";
export type { PlacementCheck, Connection, ConnectionEnd } from "./placement";
export { facingCell, footprintOf, opposite, outward, portListOf, portsOf, sizeOf, sizeText } from "./geometry";
export { touristsFor } from "./spaceport";
export type { GridCell, PlacedModulePort, PlacedPort, Placement, Rotation } from "./geometry";
export { MODULE_TYPES, EQUIPMENT_TYPES, LOWEST_PRIORITY, MODULE_SYSTEMS_PRIORITY, BATTERY_FLOORS,
  CREW,
  AIR_LIMITS,
  NOMINAL_O2_KPA,
  COLDEST_TARGET,
  NOMINAL_TEMPERATURE,
  TEMPERATURE_LIMITS,
  OFFLINE_AFTER_TICKS,
  RACKS_PER_CREW,
  CHALLENGES,
  CHALLENGE_LAPSE_TICKS,
  SCORE,
  WATER_LOW_FRACTION,
  DIFFICULTIES,
  CAMPAIGN_START,
  CAMPAIGN_ECONOMY,
  FOOD_LOW_ORBITS,
  LAUNCH_VEHICLES,
  LAUNCH_SITES,
  LAUNCH_WINDOW_ORBITS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_WINDOWS_AHEAD,
  EQUIPMENT_COSTS,
  MODULE_COSTS,
  LAB_PARTNERSHIP_CREDIT,
  SUPPLY_COSTS,
  JOB_TICKS,
  CONTRACTS,
  BOARD,
  STANDING,
  SPONSOR_TIERS,
  LEANING,
  STORY_SPONSORS,
  EXPERIMENT_PASS,
  FLAGSHIP_EXPERIMENT,
  HOSTING,
  TOURISM,
  REWARDS_IN_KIND,
  RETAINER,
  RUSH,
  CONTROVERSIAL,
  controversialShare,
  PROGRAMME,
  PROGRAMMES,
  type ProgrammeId,
  type HostTerms,
  passMarkOf,
  UNLOCKS,
  ROBOTIC_ARM,
  CHAPTERS,
  SPACEWALK,
  CARGO_SHIP,
  DOCKING_TICKS,
  HANDOVER_TICKS,
  isPayload,
  isSpacecraft,
  PUBLIC_INTEREST_EVENTS,
  NOMINAL_PRESSURE_KPA,
  PATCH_SPARES,
  SERVICE_SPARES,
  REFIT_SPARES,
  BURST,
  WEAR,
  FIRE,
  SMOKE,
  EXTINGUISHER,
  RESERVE,
  CREW_ROLES,
  BLOCS,
  PARTNER,
  BREAKTHROUGH,
  BREAKTHROUGHS,
  WORLD,
  ESCALATION,
  RIVALRY,
  type BlocId,
  STAND_DOWN,
  SCRUBS,
  FATIGUE,
  GREENHOUSE,
  HARVESTER,
  WORKSHOP,
  CONTROL_CENTRE,
  PRESSURE_LIMITS,
  LEAKS,
  ATTITUDE,
  DEBRIS,
  REPAIR_SPARES,
  CROSSING,
  ORBITS,
  AMBITIONS,
  ERAS,
  EXERCISE,
  CENTRIFUGE,
} from "./content";
export type {
  ModuleType,
  ModuleTypeId,
  PortDefinition,
  Side,
  EquipmentType,
  EquipmentTypeId,
  Mount,
  Resource,
  Priority,
  Difficulty,
  OrbitLevel,
  Challenge,
  ChallengeId,
  Hold,
  Goal,
  PublicInterestEvent,
  LaunchVehicleId,
  LaunchSite,
  ScrubReason,
  LaunchVehicle,
  PartCost,
  Contract,
  ContractId,
  ContractTerms,
  ContractWork,
  SponsorTier,
  Leaning,
  LeaningReward,
  RewardChoice,
  Complication,
  Experiment,
  Unlock,
  UnlockId,
  Chapter,
  Milestone,
  GuideStep,
  Ambition,
  AmbitionId,
  Era,
  EraId,
} from "./content";
export { moduleWaitsOf, partReadout, timeToShed } from "./readouts";
export type { ModuleWait, PartReadout, ReadoutLine } from "./readouts";
export { CAST_TIERS, CONTRACTOR_VOICE, CONTRACT_TEMPLATES, KIND_TIERS, SPONSOR_VOICES, SPONSOR_WORDS } from "./templates";
export type { ContractTemplate, Demand, SponsorKind } from "./templates";
export { capabilityOf, generateContract, rushContract, sponsorByName, sponsorName, sponsorsFor, tierOpen, type Sponsor } from "./generator";
export type { Capability } from "./generator";
export { knowReadings, stationReadings, type KnownReadings, type Readings } from "./readings";
export { does, makesData, primaryRole, rolesOf, type EquipmentRole } from "./equipmentRoles";
export { afterSteps, expireOffers, programmeStep, programmeWords, type ProgrammeRun } from "./programmes";
export { retainerFree } from "./contracts";

export { hatchAt, hatchesOf, sealedApart, sealedOff, type Hatch, type HatchRejection } from "./hatches";
export { hatchKey } from "./placement";
export { leakAlerts, pressureOf, withLeak, type LeakAlert } from "./leaks";
export type { Leak } from "./station";
export { ATTITUDES, exposureOf, facesOf, facingOf, frontShielding, manoeuvring, type Attitude, type FaceExposure, type Facing, type ModuleExposure } from "./attitude";
export { damageKey, debrisStrike, isDamaged, moduleDamaged, stepDebris, type DebrisState, type LastStrike, type Strike, type StrikeOutcome } from "./debris";
export { fireHeatKw, fireIn, withFire } from "./fire";
export { burstChancePerOrbit, dueForService, failureChancePerOrbit, moduleWear, pieceWear, startWear, wearOf, wearRuns, wornPieces, type FailureState, type PieceWear, type WornPiece } from "./wear";
export { crossingStatus, newCrossing, type CrossingState, type CrossingStatus } from "./crossing";
export { reserveLevel, reserveOf, type Reserve, type ReserveSupply } from "./reserve";
export { grounded, newStandDown, standDownEnd, standDownTicksLeft, type StandDownState } from "./standDown";
export { blocFlagship, breakthroughContract, type BreakthroughState } from "./breakthroughs";
export { escalating, escalationGrounds, escalationWords, escalationTicksLeft, newEscalation, type EscalationState } from "./escalation";
export { launchStorms, scrubRoll, scrubsPossible, stepScrubs, type LaunchStorm } from "./scrubs";
export { newWorld, scrutinyOn, underScrutiny, type WorldReport, type WorldState } from "./world";
export { BLOC_IDS, blocFavoured, blocOf, blocsRun, blocStanding, makerName } from "./blocs";
export { crewMembers, tidyCrew, type CrewMember, type CrewMemberReport } from "./crewRecords";
export { isOffline } from "./station";
export { leavingSoon, type LeavingSoon } from "./leaving";
export { harvesterReading, stepHarvester, type HarvesterReading } from "./harvester";
export { isWorkshop, sparesPerOrbitOf, stepWorkshops, whyNotMaking, workshopReading, type WorkshopReading } from "./workshop";
export { carriesSupplies, resetsRun, runMilestone, runOrbits, runWaitsFor, stepRun } from "./selfSufficient";
export { controlReaches, hasControlled, isControlled, modeOf, modeReading, setMode, whyNotControlled, type ModeReading, type RunMode } from "./controlCentre";
export { crewFed, cropReading, foodPerOrbitOf, stepGreenhouses, whyNotGrowing, type Crop, type CropReading } from "./greenhouse";
export { crewFatigueIn, exerciseNow, fatigueRate, fatigueRuns, fatigueThreshold, goingHomeChoices, isFatigued, type CrewFatigue } from "./fatigue";
export { crewByRole, engineersIn, isUpkeep, rolesRun, scientistsIn, type CrewRole, type RolesState } from "./roles";
export { guideChecks, guideProgress } from "./guide";
export { heldPieces } from "./hold";
export { envelopePreview, hubOf, ringWorking, spinEnvelope, spinningUp, spinUpProgress, workingRings } from "./centrifuge";
export { cellsOfPiece, lengthOnHardpoint, onFlank, pieceProblem, roomFor, type PieceCell, spanPartner, wideIdleReason, wideMountProblem } from "./equipment";
