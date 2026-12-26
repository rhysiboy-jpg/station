// Module types as data (spec: "content as data"), so balancing is editing numbers.

export type Side = "north" | "east" | "south" | "west";

export interface PortDefinition {
  /** Cell within the module, relative to its top-left corner (x right, y down). */
  x: number;
  y: number;
  /** The edge of that cell the port sits on. */
  side: Side;
}

/**
 * A module port joins modules; a docking port is kept for spacecraft (campaign).
 * New parts join only at ports of their own kind. Ports are module ports
 * unless they say otherwise. A Spin port (#255, R31) joins a Spin hub to its
 * Centrifuge ring, and nothing else.
 */
export type PortKind = "module" | "docking" | "spin";

export interface Port extends PortDefinition {
  kind?: PortKind;
}

export interface ModuleType {
  name: string;
  /** Short label drawn on the module. */
  short: string;
  /** What it does, in a few words, for the build menu (#340). */
  does: string;
  /** Size in grid cells before rotation. For a spacecraft, its cell at the docking port: see `length`. */
  width: number;
  height: number;
  /**
   * Spacecraft only (#298): how many cells long it is, out from its docking port. It's placed by its cell at the
   * port, and the rest lie straight out from that, away from the station. One cell wide, so ships fit side by side.
   */
  length?: number;
  /** Holds air and crew. Only pressurised modules join the air network. */
  pressurised: boolean;
  /** Spacewalks start here (campaign). The core node and docking hub serve as basic ones. */
  airlock: boolean;
  /** Seats home, if it's a docked spacecraft (campaign). Crew aboard can never outnumber seats. */
  seats: number;
  /**
   * Whether it's in the sandbox's build palette. The escape vehicle is (placed
   * at a docking port); the cargo ship and the campaign's docking hub aren't.
   */
  buildable: boolean;
  /** Whether it can be ordered on a launch in the campaign. Spacecraft arrive by themselves; the hub is the start. */
  orderable: boolean;
  ports: Port[];
  /** Where its ports were before #351 put them in line: modules placed before then keep these. */
  formerPorts?: readonly Port[];
  /** Number of internal slots for equipment. */
  slots: number;
  /** Built-in equipment (#237, E12): fills its first slots from the start, and can't be taken out. */
  builtIn?: readonly EquipmentTypeId[];
  /** External hardpoints, each on one face of one cell. Never on the same edge as a port. */
  hardpoints: PortDefinition[];
  /** Power the module's own systems draw (lights, fans, avionics), in kW. */
  draw: number;
  /**
   * What each of its ports can carry. A connection carries the lower of its two
   * modules' ratings. Power and heat in kW; air is the fan exchange in m³/s.
   */
  capacity: { power: number; heat: number; air: number };
  /** Pressurised volume, in m³. Zero for unpressurised modules. */
  volume: number;
  /** Built-in water tank, in kg. Tanks on one water network are shared. */
  waterTank: number;
  /** Crew it can sleep. Total beds cap the station's headcount. */
  beds: number;
  /** Crew it has room for at once, working or sheltering. Zero for unpressurised modules. */
  maxCrew: number;
  /**
   * Heat needed to warm it by 1 °C, in kJ. Bigger is slower to heat up. About
   * 300 kJ/°C per cell: far below a real module's (around 10 MJ/°C), so that
   * 1 kW of unshed heat reaches the yellow limit in about an orbit, not a day.
   */
  heatCapacity: number;
}

// Port ratings: truss is the power and cooling trunk, corridors are narrow, and
// the rest sit in between. Fans swap about 0.07 m³/s between ISS modules.
// Sizes follow the design doc (1x1 node, 1x3 corridor, 2x3 habitat). Ports are
// listed for rotation 0; a module rotates as a whole in 90 degree steps.
export const MODULE_TYPES = {
  "core-node": {
    name: "Core node",
    short: "NODE",
    does: "A four-way junction and basic airlock.",
    width: 1,
    height: 1,
    pressurised: true,
    airlock: true,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 0, side: "east" },
      { x: 0, y: 0, side: "south" },
      { x: 0, y: 0, side: "west" },
    ],
    slots: 1,
    hardpoints: [],
    draw: 0.2,
    capacity: { power: 12, heat: 8, air: 0.07 },
    volume: 20,
    waterTank: 0,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 300,
  },
  // The campaign's start: a node whose east and west ports are docking ports,
  // kept for spacecraft, and whose north and south ports take modules. Like the
  // core node, it's a basic airlock. Never ordered.
  "docking-hub": {
    name: "Docking hub",
    short: "HUB",
    does: "The first module: docking ports east and west.",
    width: 1,
    height: 1,
    pressurised: true,
    airlock: true,
    seats: 0,
    buildable: false,
    orderable: false,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 0, side: "east", kind: "docking" },
      { x: 0, y: 0, side: "south" },
      { x: 0, y: 0, side: "west", kind: "docking" },
    ],
    slots: 1,
    hardpoints: [],
    draw: 0.2,
    capacity: { power: 12, heat: 8, air: 0.07 },
    volume: 20,
    waterTank: 0,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 300,
  },
  corridor: {
    name: "Corridor",
    short: "CORR",
    does: "A long way through, to spread modules out.",
    width: 1,
    height: 3,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 2, side: "south" },
    ],
    slots: 0,
    hardpoints: [
      { x: 0, y: 1, side: "east" },
      { x: 0, y: 1, side: "west" },
    ],
    draw: 0.05,
    capacity: { power: 6, heat: 4, air: 0.1 },
    volume: 30,
    waterTank: 0,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 900,
  },
  habitat: {
    name: "Habitat",
    short: "HAB",
    does: "Sleeping bags and food for the crew.",
    width: 2,
    height: 3,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 2, side: "south" },
    ],
    formerPorts: [
      { x: 0, y: 0, side: "north" },
      { x: 1, y: 2, side: "south" },
    ],
    slots: 4,
    hardpoints: [
      { x: 0, y: 1, side: "west" },
      { x: 1, y: 1, side: "east" },
    ],
    draw: 0.6,
    capacity: { power: 8, heat: 6, air: 0.07 },
    volume: 120,
    waterTank: 5,
    beds: 4,
    maxCrew: 6,
    heatCapacity: 1800,
  },
  "life-support": {
    name: "Life support module",
    short: "LSS",
    does: "Holds air and water equipment.",
    width: 1,
    height: 2,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 1, side: "south" },
    ],
    slots: 3,
    hardpoints: [
      { x: 0, y: 0, side: "east" },
      { x: 0, y: 1, side: "west" },
    ],
    draw: 0.3,
    capacity: { power: 8, heat: 6, air: 0.07 },
    volume: 40,
    waterTank: 10,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 600,
  },
  lab: {
    name: "Lab",
    short: "LAB",
    does: "Slots for lab racks, to run experiments.",
    width: 2,
    height: 2,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 1, side: "south" },
    ],
    formerPorts: [
      { x: 0, y: 0, side: "north" },
      { x: 1, y: 1, side: "south" },
    ],
    slots: 4,
    hardpoints: [
      { x: 0, y: 1, side: "west" },
      { x: 1, y: 0, side: "east" },
    ],
    draw: 0.4,
    capacity: { power: 8, heat: 6, air: 0.07 },
    volume: 75,
    waterTank: 0,
    beds: 0,
    maxCrew: 4,
    heatCapacity: 1200,
  },
  // The Greenhouse (#237): racks of plants under grow lights, fed from the water network. Its room is all
  // plants, so it holds no crew (M3's exception); crew reach it to service the lights.
  greenhouse: {
    name: "Greenhouse",
    short: "GRN",
    does: "Grows some of the crew's food.",
    width: 2,
    height: 2,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 1, side: "south" },
    ],
    formerPorts: [
      { x: 0, y: 0, side: "north" },
      { x: 1, y: 1, side: "south" },
    ],
    slots: 1,
    builtIn: ["grow-lights"],
    hardpoints: [],
    draw: 0.4,
    capacity: { power: 8, heat: 6, air: 0.07 },
    volume: 75,
    waterTank: 10,
    beds: 0,
    maxCrew: 0,
    heatCapacity: 1200,
  },
  // The Workshop (#239): a small machine shop around its built-in fabricator, with room for one crew member to run it.
  workshop: {
    name: "Workshop",
    short: "WKS",
    does: "Turns ore into spare parts.",
    width: 2,
    height: 2,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 1, side: "south" },
    ],
    formerPorts: [
      { x: 0, y: 0, side: "north" },
      { x: 1, y: 1, side: "south" },
    ],
    slots: 1,
    builtIn: ["fabricator"],
    hardpoints: [],
    draw: 0.4,
    capacity: { power: 8, heat: 6, air: 0.07 },
    volume: 75,
    waterTank: 0,
    beds: 0,
    maxCrew: 1,
    heatCapacity: 1200,
  },
  // The Control centre (#240): racks of flight computers that run the station's systems harder or gentler. No
  // room for crew: it's worked from anywhere aboard, over the data network.
  "control-centre": {
    name: "Control centre",
    short: "CTRL",
    does: "Sets systems to Boost or Economy.",
    width: 1,
    height: 2,
    pressurised: false,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 1, side: "south" },
    ],
    slots: 0,
    hardpoints: [],
    draw: 0.4,
    capacity: { power: 8, heat: 6, air: 0 },
    volume: 0,
    waterTank: 0,
    beds: 0,
    maxCrew: 0,
    heatCapacity: 600,
  },
  truss: {
    name: "Truss segment",
    short: "TRUSS",
    does: "Holds equipment outside. No crew.",
    width: 1,
    height: 3,
    pressurised: false,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 1, side: "east" },
      { x: 0, y: 2, side: "south" },
      { x: 0, y: 1, side: "west" },
    ],
    slots: 0,
    hardpoints: [
      { x: 0, y: 0, side: "east" },
      { x: 0, y: 0, side: "west" },
      { x: 0, y: 2, side: "east" },
      { x: 0, y: 2, side: "west" },
    ],
    draw: 0,
    capacity: { power: 15, heat: 10, air: 0 },
    volume: 0,
    waterTank: 0,
    beds: 0,
    maxCrew: 0,
    heatCapacity: 900,
  },
  // More docking ports (campaign: developed as an unlock in chapter 2): two
  // docking ports for spacecraft and two module ports, one to join it by.
  "docking-node": {
    name: "Docking node",
    short: "DOCK",
    does: "Two more docking ports for spacecraft.",
    width: 1,
    height: 1,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 0, side: "east", kind: "docking" },
      { x: 0, y: 0, side: "south" },
      { x: 0, y: 0, side: "west", kind: "docking" },
    ],
    slots: 0,
    hardpoints: [],
    draw: 0.1,
    capacity: { power: 8, heat: 6, air: 0.07 },
    volume: 20,
    waterTank: 0,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 300,
  },
  // A small module crew go outside from (campaign: developed as an unlock).
  // Spacewalks start from the nearest airlock, so where it goes matters.
  airlock: {
    name: "Airlock module",
    short: "AIR",
    does: "Spacewalks start here.",
    width: 1,
    height: 1,
    pressurised: true,
    airlock: true,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 0, side: "south" },
    ],
    slots: 0,
    hardpoints: [],
    draw: 0.1,
    capacity: { power: 6, heat: 4, air: 0.07 },
    volume: 15,
    waterTank: 0,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 300,
  },
  // The Centrifuge (#255, R31), Free play's: a zero-g hub that doesn't rotate, joined to the station on its spin
  // axis, with the spin motor (3 kW, M7's exception) and a Spin port at its far end for the ring.
  "spin-hub": {
    name: "Spin hub",
    short: "SPIN",
    does: "Joins a Centrifuge ring to the station.",
    width: 1,
    height: 2,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 1, side: "south", kind: "spin" },
    ],
    slots: 0,
    hardpoints: [],
    draw: 3,
    capacity: { power: 8, heat: 6, air: 0.07 },
    volume: 40,
    waterTank: 0,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 600,
  },
  // The Centrifuge's ring, drawn edge-on as a bar across the hub's far end: beds in partial gravity, and nothing
  // else. It joins only a Spin hub's Spin port, and needs the hub's envelope clear around it (R31).
  "centrifuge-ring": {
    name: "Centrifuge ring",
    short: "RING",
    does: "Beds in partial gravity, for less fatigue.",
    width: 7,
    height: 1,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [{ x: 3, y: 0, side: "north", kind: "spin" }],
    slots: 0,
    hardpoints: [],
    draw: 0.7,
    capacity: { power: 8, heat: 6, air: 0.07 },
    volume: 140,
    waterTank: 0,
    beds: 8,
    maxCrew: 8,
    heatCapacity: 2100,
  },
  // The Spaceport (#257, R33), Free play's: four docking ports for visitors' spacecraft on its flanks, and two module
  // ports, north and south: one to join the station by, one for a module of its own. No beds: its visitors sleep in the modules joined to it.
  spaceport: {
    name: "Spaceport",
    short: "PORT",
    does: "Four docking ports, for many visitors.",
    width: 2,
    height: 2,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: true,
    ports: [
      // Module ports in line, north and south; the docking ports on the flanks, clear of both.
      { x: 0, y: 0, side: "north" },
      { x: 0, y: 1, side: "south" },
      { x: 0, y: 0, side: "west", kind: "docking" },
      { x: 0, y: 1, side: "west", kind: "docking" },
      { x: 1, y: 0, side: "east", kind: "docking" },
      { x: 1, y: 1, side: "east", kind: "docking" },
    ],
    formerPorts: [
      // Module ports at opposite corners, north and south; the docking ports on the flanks, clear of both.
      { x: 0, y: 0, side: "north" },
      { x: 1, y: 1, side: "south" },
      { x: 0, y: 0, side: "west", kind: "docking" },
      { x: 0, y: 1, side: "west", kind: "docking" },
      { x: 1, y: 0, side: "east", kind: "docking" },
      { x: 1, y: 1, side: "east", kind: "docking" },
    ],
    slots: 0,
    hardpoints: [],
    draw: 0.4,
    capacity: { power: 8, heat: 6, air: 0.07 },
    volume: 80,
    waterTank: 0,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 1200,
  },
  // An uncrewed cargo spacecraft, like Cargo Dragon or Cygnus (campaign). It
  // docks at a docking port; its food and water go to the hold at once, crew
  // unload its equipment as a job, and then it leaves. Pressurised so crew can
  // go in to unload it. Never built: it arrives on a cargo launch.
  "cargo-ship": {
    name: "Cargo ship",
    short: "SHIP",
    does: "Brings cargo, and leaves once unloaded.",
    width: 1,
    height: 1,
    length: 2,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: false,
    orderable: false,
    ports: [{ x: 0, y: 0, side: "east", kind: "docking" }],
    slots: 0,
    hardpoints: [],
    draw: 0,
    capacity: { power: 1, heat: 1, air: 0.07 },
    volume: 10,
    waterTank: 0,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 300,
  },
  // A crew spacecraft that stays docked as the crew's ride home (campaign).
  // Never built: it arrives with its crew and docks itself.
  // A demanding payload (#148): more power, more heat. A Prototype may be kept from one.
  "large-payload": {
    name: "Large payload",
    short: "LPAY",
    does: "A sponsor's large payload, here for a contract.",
    width: 1,
    height: 1,
    length: 2,
    pressurised: false,
    airlock: false,
    seats: 0,
    buildable: false,
    orderable: false,
    ports: [{ x: 0, y: 0, side: "east", kind: "docking" }],
    slots: 0,
    hardpoints: [],
    draw: 2,
    capacity: { power: 3, heat: 2.5, air: 0 },
    volume: 0,
    waterTank: 0,
    beds: 0,
    maxCrew: 0,
    heatCapacity: 300,
  },
  // An inflatable module, like the ISS's BEAM: tested as a visiting payload,
  // then kept as storage and re-berthed at a module port by the robotic arm
  // (#148). Never ordered: only the BEAM story contract gives one.
  expandable: {
    name: "Expandable module",
    short: "EXP",
    does: "A small module for storage.",
    width: 1,
    height: 1,
    pressurised: true,
    airlock: false,
    seats: 0,
    buildable: true,
    orderable: false,
    ports: [{ x: 0, y: 0, side: "west" }],
    slots: 2,
    hardpoints: [],
    draw: 0.1,
    capacity: { power: 4, heat: 3, air: 0.07 },
    volume: 16,
    waterTank: 0,
    beds: 0,
    maxCrew: 2,
    heatCapacity: 300,
  },
  // A sponsor's payload, visiting for a Host contract (#147): it docks, draws
  // power, warms up and needs a data link, then leaves. Never built or ordered.
  payload: {
    name: "Visiting payload",
    short: "PAY",
    does: "A sponsor's payload, here for a contract.",
    width: 1,
    height: 1,
    length: 2,
    pressurised: false,
    airlock: false,
    seats: 0,
    buildable: false,
    orderable: false,
    ports: [{ x: 0, y: 0, side: "east", kind: "docking" }],
    slots: 0,
    hardpoints: [],
    draw: 1,
    capacity: { power: 2, heat: 1.5, air: 0 },
    volume: 0,
    waterTank: 0,
    beds: 0,
    maxCrew: 0,
    heatCapacity: 300,
  },
  "crew-vehicle": {
    name: "Escape vehicle",
    short: "EV",
    does: "Seats home for the crew. Docks at a docking port.",
    width: 1,
    height: 1,
    length: 2,
    pressurised: true,
    airlock: false,
    seats: 4,
    buildable: true,
    orderable: false,
    ports: [{ x: 0, y: 0, side: "east", kind: "docking" }],
    slots: 0,
    hardpoints: [],
    draw: 0,
    capacity: { power: 1, heat: 1, air: 0.07 },
    volume: 10,
    waterTank: 0,
    beds: 0,
    maxCrew: 4,
    heatCapacity: 300,
  },
  // Tourists' own ship (#257, R33), longer than any other: it docks only at a Spaceport, and takes them home again.
  "tourist-ship": {
    name: "Tourists' ship",
    short: "TOUR",
    does: "Brings visitors, and takes them home.",
    width: 1,
    height: 1,
    length: 3,
    pressurised: true,
    airlock: false,
    seats: 4,
    buildable: false,
    orderable: false,
    ports: [{ x: 0, y: 0, side: "east", kind: "docking" }],
    slots: 0,
    hardpoints: [],
    draw: 0,
    capacity: { power: 1, heat: 1, air: 0.07 },
    volume: 10,
    waterTank: 0,
    beds: 0,
    maxCrew: 4,
    heatCapacity: 300,
  },
} as const satisfies Record<string, ModuleType>;

export type ModuleTypeId = keyof typeof MODULE_TYPES;

export type Mount = "internal" | "external";

/** Load-shedding tiers, most critical first. */
export type Priority = 1 | 2 | 3 | 4;
export const LOWEST_PRIORITY: Priority = 4;
/** A module's own systems (lights, fans, avionics) are never shed before its equipment. */
export const MODULE_SYSTEMS_PRIORITY: Priority = 1;
/**
 * How far each tier may run batteries down, as a fraction of capacity (ADR 0004).
 * Below its floor a tier is shed, leaving the rest for more critical ones, so
 * priority holds through eclipse too. Like ISS depth-of-discharge limits.
 */
export const BATTERY_FLOORS: Record<Priority, number> = { 1: 0, 2: 0.15, 3: 0.3, 4: 0.5 };

export interface EquipmentType {
  name: string;
  short: string;
  /** What it does, in a few words, for the build menu (#340). */
  does: string;
  /** Internal equipment goes in slots; external equipment goes on hardpoints. */
  mount: Mount;
  /** Power drawn while running, in kW. */
  draw: number;
  /**
   * Load-shedding priority (ADR 0004): in a shortage the highest number stops first.
   * 1 life-critical, 2 life support that can wait, 3 cooling, 4 science and comms.
   */
  priority: Priority;
  /** Power made in sunlight, in kW. */
  solar?: number;
  /** Energy it can store, in kWh. */
  storage?: number;
  /** Oxygen generator / CO2 scrubber: most O2 made and CO2 removed per day, in kg. */
  oxygenPerDay?: number;
  co2PerDay?: number;
  /** Water recycler: share of used water recovered, and most it can treat per day in kg. */
  recovery?: number;
  waterPerDay?: number;
  /** Radiator: heat it can reject, in kW. */
  rejects?: number;
  /** Lab rack: data it makes while powered and tended, in GB per hour. */
  dataPerHour?: number;
  /** Antenna: data it can send to Earth while powered, in GB per hour. */
  downlinkPerHour?: number;
  /** Data storage: GB it holds. */
  dataStorage?: number;
  /** A Prototype (#148): never ordered, only won, and better than the part it's like (E10). */
  prototype?: true;
  /** Shielding (#157): the share of Debris strikes on the face it covers that it stops doing damage. */
  shields?: number;
  /** Open-data antenna (#202): the share of Disinformation's drain on public interest it stops while working, 0 to 1. */
  answersDisinformation?: number;
  /** The chapter it's first orderable in, if not from the start (E11). */
  chapter?: number;
  /** Grow lights (#237): kg of food the crop they grow gives the hold each orbit, once it's grown. */
  foodPerOrbit?: number;
  /** The fabricator (#239): kg of Spare parts it makes from as much Ore each orbit, while staffed. */
  sparesPerOrbit?: number;
  /** The Exercise kit (#254): how many crew one kit keeps fit, while it runs. */
  exercisesCrew?: number;
  /** The Deep-space dish (#256, R32): it takes two hardpoints on one face, the one it's fitted on and the other beside it. */
  spans?: 2;
  /** How many cells long it is, straight out from its hardpoint (E2b, #352). Absent is 1. */
  length?: number;
  /** The Deep-space dish (#256, R32): once the station has an attitude, it fits and runs only on a flank face. */
  flankOnly?: true;
  /** Comes with a module and only with it (E12): never ordered, installed or taken out. */
  builtIn?: true;
  /** How fast it wears against a standard piece (#241): Hardened life support wears at half. Absent is 1. */
  wearRate?: number;
}

// Power figures are first estimates to balance from (design doc: start from
// real-world values, list every deviation). kW and kWh; one tick is 4.6 s.
// Priorities follow ISS-style load-shed lists: keep the crew breathing, then
// water, then cooling, and drop science and comms first.
export const EQUIPMENT_TYPES = {
  // 20 m² of panel x 1,361 W/m² sunlight x 20% efficiency = 5.4 kW.
  "solar-panel": { name: "Solar panel", short: "SOL", does: "Makes power in sunlight.", mount: "external", draw: 0, priority: 1, solar: 5.4, length: 3 },
  // Coolant pumps.
  // Far smaller than an ISS radiator wing (about 14 kW), to suit the prototype's scale.
  radiator: { name: "Radiator", short: "RAD", does: "Sheds the station's heat into space.", mount: "external", draw: 0.2, priority: 3, rejects: 3 },
  // Data rates are stylised round numbers (see balance changes): one antenna keeps up with three racks.
  antenna: { name: "Antenna", short: "ANT", does: "Sends data to Earth.", mount: "external", draw: 0.15, priority: 4, downlinkPerHour: 3 },
  // An Open-data antenna (#202), from chapter 5 once developed: it streams the station's results to the
  // public, so Disinformation drains nothing while it works. It sends no data of the station's own.
  "open-data-antenna": { name: "Open-data antenna", short: "OPEN", does: "Publishes results, to answer disinformation.", mount: "external", draw: 0.3, priority: 4, answersDisinformation: 1, chapter: 5 },
  // Prototypes (#148), kept from a sponsor's payload. A roll-out array like
  // the ISS's iROSA makes half as much again; a deployable radiator sheds more.
  "roll-out-solar": { name: "Roll-out solar array", short: "ROSA", does: "Makes more power than a solar panel.", mount: "external", draw: 0, priority: 1, solar: 8, length: 3, prototype: true },
  "deployable-radiator": { name: "Deployable radiator", short: "DRAD", does: "Sheds more heat than a radiator.", mount: "external", draw: 0.2, priority: 3, rejects: 4.5, prototype: true },
  // A lithium-ion battery pack, roughly the size of one ISS battery unit.
  battery: { name: "Battery", short: "BAT", does: "Stores power for the Eclipse.", mount: "internal", draw: 0, priority: 1, storage: 5 },
  // Enough for 4 crew: 4 x 0.84 kg O2 and 4 x 1 kg CO2 a day, with some headroom.
  "oxygen-generator": {
    name: "Oxygen generator / CO2 scrubber",
   
    short: "O2",
    does: "Makes oxygen and removes CO2.",
    mount: "internal",
    draw: 1.5,
    priority: 1,
    oxygenPerDay: 3.6,
    co2PerDay: 4.4,
  },
  // ISS-class recovery is 93 to 98%; a first recycler sits at 90%. Treats 4 crew's water.
  "water-recycler": {
    name: "Water recycler",
    short: "H2O",
    does: "Cleans used water to drink again.",
    mount: "internal",
    draw: 0.8,
    priority: 2,
    recovery: 0.9,
    waterPerDay: 12,
  },
  // Partner exclusives (#241, R24), developed only while their bloc is Favoured. A closed-loop recycler
  // reaches the top of ISS-class recovery; hardened life support is built to last.
  "closed-loop-recycler": {
    name: "Closed-loop recycler",
   
    short: "LOOP",
    does: "Recovers almost all the water used.",
    mount: "internal",
    draw: 0.9,
    priority: 2,
    recovery: 0.98,
    waterPerDay: 12,
  },
  "hardened-life-support": {
    name: "Hardened life support",
   
    short: "HO2",
    does: "Makes oxygen, removes CO2 and wears slowly.",
    mount: "internal",
    draw: 1.5,
    priority: 1,
    oxygenPerDay: 3.6,
    co2PerDay: 4.4,
    wearRate: 0.5,
  },
  "lab-rack": { name: "Lab rack", short: "LAB", does: "Runs experiments and makes data.", mount: "internal", draw: 1, priority: 4, dataPerHour: 1 },
  "data-storage": { name: "Data storage", short: "DATA", does: "Keeps data until it can be sent.", mount: "internal", draw: 0.05, priority: 4, dataStorage: 20 },
  // A whipple panel set (#157): layered sheets that break up debris before it
  // reaches the hull. Passive, so it draws nothing and never sheds (E4, E11).
  shielding: { name: "Shielding", short: "SHLD", does: "Guards one side from debris strikes.", mount: "external", draw: 0, priority: 1, shields: 0.75, chapter: 3 },
  // A Greenhouse's grow lights (#237), built in: LED arrays over the crop, as on the ISS's Veggie but rack-sized.
  // The heaviest draw aboard. Their crop feeds 2 crew: 2 x 1.8 kg a day is 0.23 kg an orbit.
  "grow-lights": { name: "Grow lights", short: "GROW", does: "Light the Greenhouse's crop.", mount: "internal", draw: 3.5, priority: 2, foodPerOrbit: 0.23, builtIn: true },
  // Built into the Workshop (#239): a 3D printer, mill and recycler for metal parts.
  fabricator: { name: "Fabricator", short: "FAB", does: "Makes spare parts from ore.", mount: "internal", draw: 2, priority: 2, sparesPerOrbit: 5, builtIn: true },
  // An Exercise kit (#254), from Free play once developed: a treadmill, a cycle and a resistance rig, like the
  // ISS's T2, CEVIS and ARED in one rack. Each keeps 3 crew fit; it shakes the module, so it upsets labs nearby.
  "exercise-kit": { name: "Exercise kit", short: "GYM", does: "Keeps crew fit. Disturbs labs nearby.", mount: "internal", draw: 0.6, priority: 4, exercisesCrew: 3 },
  // The Deep-space dish (#256, R32), Free play's: a big high-gain antenna across two hardpoints of a flank face,
  // its 3 kW of heat shed by a radiator on its own module.
  "deep-space-dish": { name: "Deep-space dish", short: "DISH", does: "Sends far more data. Needs a flank face.", mount: "external", draw: 3, priority: 4, downlinkPerHour: 20, spans: 2, flankOnly: true },
} as const satisfies Record<string, EquipmentType>;

export type EquipmentTypeId = keyof typeof EQUIPMENT_TYPES;

/** Things produced, stored and consumed, each moving through its own networks. */
export type Resource = "power" | "heat" | "air" | "water" | "data";

/** Every module carries power, heat and data; only pressurised modules carry air and water. */
export function carries(type: ModuleType, resource: Resource): boolean {
  return resource === "air" || resource === "water" ? type.pressurised : true;
}

/**
 * Per person per day (design doc reference figures). Crew heat is metabolic, about 100 W.
 * Food is the ISS figure including packaging, kept in the cargo hold (campaign only).
 */
export const CREW = { oxygenPerDay: 0.84, co2PerDay: 1, waterPerDay: 3, foodPerDay: 1.8, heatKw: 0.1 };

/** Food for fewer orbits than this, at the current rate, is a yellow warning; none is red. */
export const FOOD_LOW_ORBITS = 10;

/** Electrolysis: kg of water split for each kg of oxygen made. */
export const WATER_PER_KG_OXYGEN = 1.125;

/** Oxygen partial pressure of fresh air at sea level, in kPa. */
export const NOMINAL_O2_KPA = 21;

/**
 * Warning limits on air, in kPa. ISS-style: O2 kept above about 19.5 kPa,
 * CO2 below about 0.5 kPa (4 mmHg). Used by warnings (#10).
 */
export const AIR_LIMITS = {
  o2: { yellow: 19.5, red: 17 },
  co2: { yellow: 0.53, red: 1.0 },
};


/**
 * Attitude (#157): it matters from chapter 3, when debris starts to hit. The
 * first choice is free; turning the station later costs money and an orbit of
 * manoeuvring with no launches or dockings.
 */
export const ATTITUDE = { fromChapter: 3, changePrice: 8, manoeuvreOrbits: 1 } as const;

/**
 * Debris strikes (#158): which side a strike comes from, relative to the
 * attitude (each flank has its own 15%), and what it does to an unshielded
 * face. Paced by the threat budget: one strike every `gapOrbits` (a seeded
 * pick between the two), the gap itself the quiet spell after each.
 */
export const DEBRIS = {
  sides: { front: 0.6, flank: 0.15, rear: 0.1 },
  outcomes: { small: 0.6, large: 0.1, equipment: 0.3 },
  gapOrbits: { min: 4, max: 6 },
} as const;

/**
 * The Debris crossing (#160): forecast when chapter 3 opens, `afterOrbits`
 * ahead, then `passes` passes `gapOrbits` apart, each `passOrbits` long with
 * a seeded `strikes.min` to `strikes.max` strikes. Mission control's news grows
 * more urgent at `newsAtOrbits` left; each pass is warned `warningOrbits`
 * ahead, offering Shelter. The ISS sheltered in its spacecraft for the 2021
 * debris cloud, for a few passes about 1½ hours apart.
 */
export const CROSSING = {
  afterOrbits: 45,
  passes: 3,
  gapOrbits: 2,
  passOrbits: 0.25,
  strikes: { min: 4, max: 6 },
  newsAtOrbits: [20, 10, 5, 1],
  warningOrbits: 0.25,
} as const;

/**
 * kg of Spare parts to repair damaged external equipment (#158): 10 to 30,
 * more for bigger or costlier pieces. Shielding is never damaged (R7).
 */
export const REPAIR_SPARES: Partial<Record<EquipmentTypeId, number>> = {
  antenna: 10,
  radiator: 15,
  "solar-panel": 20,
  "deployable-radiator": 25,
  "open-data-antenna": 15,
  "roll-out-solar": 30,
  // Internal equipment, which wears and fails from chapter 4 (#164, R8).
  "data-storage": 10,
  battery: 15,
  "lab-rack": 20,
  "oxygen-generator": 30,
  "water-recycler": 30,
  // Built into the Greenhouse (#237).
  "grow-lights": 20,
  // Built into the Workshop (#239).
  fabricator: 20,
  // Partner exclusives (#241), as the pieces they improve on.
  "closed-loop-recycler": 30,
  "hardened-life-support": 30,
  // Free play (#254): moving parts, so it wears sooner than a rack.
  "exercise-kit": 20,
  "deep-space-dish": 30,
};

/**
 * Wear (#164, R8), from chapter 4: running equipment goes from none to fully
 * worn in `orbitsToWearOut` orbits. Nothing fails below `safeBelow`; past it,
 * the chance climbs in a straight line to `failuresPerOrbit` an orbit at full
 * wear. When chapter 4 opens, each piece already has a seeded `startingWear`.
 */
export const WEAR = {
  orbitsToWearOut: 60,
  safeBelow: 0.5,
  failuresPerOrbit: 0.25,
  startingWear: { min: 0.2, max: 0.5 },
} as const;

/** kg of Spare parts a Service uses (#164): less than any Repair. */
export const SERVICE_SPARES = 5;

/**
 * Fire (#165, R10): `startChance` of failures of internal equipment that draws
 * power also start one. A fire grows from small to large after `growOrbits`
 * and, large, spreads through open hatches after a further `spreadOrbits`. By
 * size: kg of oxygen burned and smoke made a day, and kW of heat. Fight fire
 * uses `extinguishers` by size. An ISS cabin fire would be fought within
 * minutes; these are bent slower so the player has time to act.
 */
export const FIRE = {
  startChance: 1 / 3,
  growOrbits: 0.25,
  spreadOrbits: 0.25,
  /** Sealed off behind its hatches, a fire starves after this long, leaving its module Burnt out (#166). */
  starveOrbits: 0.25,
  small: { oxygenPerDay: 50, smokePerDay: 4, heatKw: 2 },
  large: { oxygenPerDay: 150, smokePerDay: 12, heatKw: 6 },
  extinguishers: { small: 1, large: 2 },
} as const;

/**
 * Smoke (#165, R10), in g per m³ of air: an air reading like CO2, with yellow
 * and red limits that count towards Offline whether or not crew are aboard.
 * Each running CO2 scrubber clears `scrubPerDay` kg a day: slowly.
 */
export const SMOKE = {
  yellow: 0.25,
  red: 1,
  scrubPerDay: 3,
} as const;

/** kg of Spare parts a Refit uses (#166): a burnt-out module's whole inside, more than any repair. */
export const REFIT_SPARES = 40;

/**
 * Battery Bursts (#166, R10), as chances an orbit: `perOrbit` for a new
 * battery, plus up to `wornPerOrbit` more at full wear, plus `hotPerDegree`
 * for each °C its module is above `hotAbove`. Rare: a well-kept, cool battery
 * almost never bursts.
 */
export const BURST = { perOrbit: 0.001, wornPerOrbit: 0.02, hotAbove: 25, hotPerDegree: 0.01 } as const;

/** An extinguisher (#165, R9): a supply by the unit, $M and kg each. */
export const EXTINGUISHER = { price: 0.5, mass: 10 } as const;

/**
 * The Launch stand-down (#168, R11): without warning, a launch fails at a
 * seeded point `startOrbits` into chapter 4, and every launch is grounded for
 * a seeded `lengthOrbits`. Mission control estimates `estimateOrbits`. A
 * booked cargo launch of the player's that fails pays back `insurance` of its price.
 */
export const STAND_DOWN = { startOrbits: { min: 20, max: 35 }, lengthOrbits: { min: 10, max: 14 }, estimateOrbits: 12, insurance: 0.5 } as const;

/**
 * Scrubbed launches (#234, R18): from `fromChapter`, a launch can be held on the ground at its window by
 * weather or a fault, at odds by difficulty (none on Easy), and flies at the next window.
 */
export interface ScrubReason {
  /** Why, after "for": a weather reason names the launch site where it says {site}. */
  text: string;
  /** Weather, seen from the station as a storm over the launch site (#286), or a technical fault. */
  weather: boolean;
}

export const SCRUBS: {
  fromChapter: number;
  odds: Record<Difficulty, number>;
  reasons: readonly ScrubReason[];
  /** A weather scrub's storm (#286): it builds over this many orbits to the window, and lingers this many after the held launch flies. */
  storm: { buildsOrbits: number; lingersOrbits: number };
} = {
  fromChapter: 2,
  odds: { easy: 0, standard: 0.1, hard: 0.2 },
  reasons: [
    { text: "high winds over {site}", weather: true },
    { text: "lightning over {site}", weather: true },
    { text: "thick cloud and rain at {site}", weather: true },
    { text: "a sensor reading out of limits in the final checks", weather: false },
    { text: "a valve that wouldn't close during fuelling", weather: false },
    { text: "a ground computer fault in the countdown", weather: false },
  ],
  storm: { buildsOrbits: 2, lingersOrbits: 1 },
};

/**
 * Fatigue (#236, R19), from chapter 6: crew aboard at least `orbits` (by difficulty: 60 on Easy, 40 on Standard, 30 on Hard)
 * are fatigued, and a job they work on takes `jobSlowdown` times as long. Counted from chapter 6's opening.
 */
export const FATIGUE: { orbits: Record<Difficulty, number>; jobSlowdown: number } = {
  orbits: { easy: 60, standard: 40, hard: 30 },
  jobSlowdown: 1.5,
};

/**
 * The Greenhouse's crop (#237, rule R20): the first takes this many orbits to grow, then it gives food every orbit.
 * A full orbit without power or water kills it. While it grows it drinks water from the Greenhouse's network,
 * makes a little oxygen and takes in some CO2 (kg a day): plants, not a scrubber, so a fraction of crew needs.
 */
export const GREENHOUSE = { firstCropOrbits: 4, dieAfterOrbits: 1, waterPerDay: 2, oxygenPerDay: 0.4, co2PerDay: 0.5 } as const;

/** The Control centre (#240, R23): what Boost and Economy multiply, for equipment with an output. */
export const CONTROL_CENTRE = {
  boost: { output: 1.25, draw: 1.25, wear: 1.25 },
  economy: { output: 0.75, draw: 0.6, wear: 0.5 },
} as const;

/** The Workshop (#239, R22): Spare parts a "Make an extinguisher" job takes, in kg. Its rate is the fabricator's `sparesPerOrbit`. */
export const WORKSHOP = { extinguisherSpares: 10 } as const;

/**
 * The Harvester (#238, rule R21): from its development, an uncrewed craft from a nearby body every few orbits,
 * docked like any spacecraft, with water (as ice) and Ore for the hold. It waits this long for a port, then leaves.
 */
export const HARVESTER = { everyOrbits: 6, water: 60, ore: 40, waitOrbits: 1 } as const;

/** The Reserve (#168, R11): orbits the station could last with no launches. Yellow below `yellow`, red below `red`. */
export const RESERVE = { yellow: 12, red: 6 } as const;

/** The two rival Blocs (#173, R14), from chapter 5. Fictional: never real countries. */
export type BlocId = "aster" | "talon";
export interface Bloc {
  /** As it reads in a sentence, "the Aster Accord". */
  name: string;
  /** On a card or a tag, "Aster Accord". */
  short: string;
  /** How it speaks: a line for its news. */
  voice: string;
  rival: BlocId;
  /**
   * Partner unlocks (#241, R24): the chapter 6 unlock it discounts at Favoured, and its exclusive; in Free play
   * (#255), its capstone, which it discounts the same way.
   */
  partner: { discounted: UnlockId; exclusive: UnlockId; capstone?: UnlockId };
}
export const BLOCS: Record<BlocId, Bloc> = {
  aster: {
    name: "the Aster Accord",
    short: "Aster Accord",
    voice: "The Accord speaks of open science and shared orbits, and keeps a long memory.",
    rival: "talon",
    partner: { discounted: "greenhouse", exclusive: "closed-loop-recycler", capstone: "deep-space-dish" },
  },
  talon: {
    name: "the Talon Compact",
    short: "Talon Compact",
    voice: "The Compact prizes results, pays on time, and expects loyalty in return.",
    rival: "aster",
    partner: { discounted: "workshop", exclusive: "hardened-life-support", capstone: "centrifuge" },
  },
};

/**
 * Ambitions (#252, R28): Free play's long-term goals, all shown in Mission and met in any order, the same on every
 * difficulty and orbit. Each is judged on one reading: met once it reaches `target` (held for `heldOrbits` orbits,
 * if it has them). Meeting one moves public interest by `publicInterest`, with its `news`, and pays no money.
 */
export type AmbitionReading = "crewAboard" | "labsWorking" | "orbitsWithoutSupplies" | "blocsTrusted" | "debrisSeasonsWeathered" | "crewRested" | "sentIn10Orbits" | "visitorsAboard";
export type AmbitionId = "full-house" | "research-campus" | "cut-the-cord" | "even-hand" | "weathered-it" | "well-rested" | "firehose" | "grand-hotel";
export interface Ambition {
  id: AmbitionId;
  name: string;
  /** What it asks, as Mission lists it. */
  goal: string;
  reading: AmbitionReading;
  target: number;
  /** Orbits the reading must stay at its target, for a held Ambition. */
  heldOrbits?: number;
  publicInterest: number;
  news: string;
}
export const AMBITIONS: readonly Ambition[] = [
  {
    id: "full-house",
    name: "Full house",
    goal: "12 crew aboard at once.",
    reading: "crewAboard",
    target: 12,
    publicInterest: 10,
    news: "Full house: twelve crew aboard at once. The station is a town now, and the public loves it.",
  },
  {
    id: "research-campus",
    name: "Research campus",
    goal: "Lab racks working in 3 labs at once.",
    reading: "labsWorking",
    target: 3,
    publicInterest: 10,
    news: "Research campus: racks working in three labs at once. Universities queue to put their names on the station.",
  },
  {
    id: "cut-the-cord",
    name: "Cut the cord",
    goal: "100 orbits in a row with no supplies from Earth.",
    reading: "orbitsWithoutSupplies",
    target: 100,
    publicInterest: 10,
    news: "Cut the cord: a hundred orbits with no supplies from Earth. The station feeds and mends itself.",
  },
  {
    id: "even-hand",
    name: "Even hand",
    goal: "Both blocs at trusted or better, held for 20 orbits.",
    reading: "blocsTrusted",
    target: 2,
    heldOrbits: 20,
    publicInterest: 10,
    news: "Even hand: both blocs have trusted the station for twenty orbits. Commentators call it neutral ground.",
  },
  {
    id: "weathered-it",
    name: "Weathered it",
    goal: "A whole debris season with no module going offline.",
    reading: "debrisSeasonsWeathered",
    target: 1,
    publicInterest: 10,
    news: "Weathered it: a whole debris season, and not one module went offline. Insurers take note.",
  },
  {
    id: "well-rested",
    name: "Well rested",
    goal: "50 orbits in a row with no crew fatigued.",
    reading: "crewRested",
    target: 1,
    heldOrbits: 50,
    publicInterest: 10,
    news: "Well rested: fifty orbits and nobody aboard worn out. Doctors call it a model for long stays.",
  },
  {
    id: "firehose",
    name: "Firehose",
    goal: "200 GB sent to Earth within 10 orbits.",
    reading: "sentIn10Orbits",
    target: 200,
    publicInterest: 10,
    news: "Firehose: 200 GB sent home in ten orbits. Ground stations are queueing to take the station's data.",
  },
  {
    id: "grand-hotel",
    name: "Grand hotel",
    goal: "8 visitors aboard at once.",
    reading: "visitorsAboard",
    target: 8,
    publicInterest: 10,
    news: "Grand hotel: eight visitors aboard at once. The station's visitors' book is the most exclusive on or off Earth.",
  },
];

/**
 * Eras (#253, R29): in Free play, stretches of `orbits` orbits that each change one thing, announced `warningOrbits`
 * ahead, drawn in a seeded order from the deck with quiet gaps between. They rotate and never stack. Each holds its
 * multipliers against no era (all ones): a launch vehicle's price, one bloc's contract pay, the pace of paced Debris
 * strikes, experiments' pay and other contracts' pay; or a strike on cargo launches part way through. Pay is set when
 * an offer is drawn. `leftOut` names the difficulties that don't draw it.
 */
export type EraId = "launch-boom" | "launch-slump" | "bloc-ascendant" | "debris-season" | "science-rush" | "supply-strike";
export interface Era {
  id: EraId;
  name: string;
  /** What it changes, as Mission says it. `{bloc}` becomes the bloc's name. */
  says: string;
  launchPrice?: number;
  /** One bloc, drawn with the era, has its contracts pay this much. */
  blocPay?: number;
  debris?: number;
  experimentPay?: number;
  otherPay?: number;
  /** No cargo launches (none with crew aboard) fly from this orbit of the era, for this many. */
  cargoStrike?: { fromOrbit: number; orbits: number };
  leftOut?: Difficulty[];
  /** The news as it begins. `{bloc}` becomes the bloc's name. */
  news: string;
}
export const ERAS: { orbits: number; warningOrbits: number; gapOrbits: { min: number; max: number }; deck: readonly Era[] } = {
  orbits: 50,
  warningOrbits: 10,
  gapOrbits: { min: 0, max: 20 },
  deck: [
    { id: "launch-boom", name: "Launch boom", says: "Launches cost 0.7×.", launchPrice: 0.7, news: "A launch boom: new rockets and price wars. Every launch costs less for the next 50 orbits." },
    { id: "launch-slump", name: "Launch slump", says: "Launches cost 1.4×.", launchPrice: 1.4, news: "A launch slump: makers cut back and prices climb. Every launch costs more for the next 50 orbits." },
    { id: "bloc-ascendant", name: "Bloc ascendant", says: "{bloc}'s contracts pay 1.5×.", blocPay: 1.5, news: "{bloc} is in the ascendant: its contracts pay half as much again for the next 50 orbits." },
    { id: "debris-season", name: "Debris season", says: "Debris strikes come twice as often.", debris: 2, leftOut: ["easy"], news: "A debris season: a break-up in a nearby orbit. Strikes come twice as often for the next 50 orbits." },
    { id: "science-rush", name: "Science rush", says: "Experiments pay 2×, other contracts 0.8×.", experimentPay: 2, otherPay: 0.8, news: "A science rush: experiments pay twice as much, other work a little less, for the next 50 orbits." },
    {
      id: "supply-strike",
      name: "Supply strike",
      says: "No cargo launches fly for 8 orbits mid-era.",
      cargoStrike: { fromOrbit: 21, orbits: 8 },
      leftOut: ["easy"],
      news: "A supply strike looms: cargo launch crews walk out mid-era, for 8 orbits. Crew launches still fly. Stock up.",
    },
  ],
};

/** The Exercise kit (#254, R30): Fatigue's rate while kits keep everyone aboard fit. */
export const EXERCISE = { fatigueRate: 0.75 } as const;

/** Partner unlocks (#241, R24): what a Favoured bloc takes off its discounted unlock, as a share of the price. */
export const PARTNER = { discount: 0.5 } as const;

/**
 * Rivalry between the Blocs (#173, R14): meeting a contract for one costs
 * each of the rival's sponsors this many Standing levels; a bloc at Favoured
 * takes this much off its own launch vehicles.
 */
export const RIVALRY = { fromChapter: 5, standingCost: 0.5, favouredDiscount: 0.2 } as const;

/**
 * Breakthrough programmes (#174, R15), from chapter 5: three experiments each,
 * with rising demands, from each bloc's Flagship sponsor. Rack time in orbits
 * of a working rack; a band of ±`band` °C around the nominal 21 °C; the
 * contract runs `orbits`. The Breakthrough itself pays `money` and
 * `publicInterest` on top of the last step's reward.
 */
export const BREAKTHROUGH = {
  fromChapter: 5,
  pass: 0.7,
  publicInterest: 25,
  money: 60,
  restOrbits: 12,
  /** `heatKw` (#200): extra heat the rack gives off while it runs the step, so the lab's cooling layout matters. */
  steps: [
    { rackOrbits: 4, band: 3, orbits: 14, dataGB: 4, heatKw: 0, disturbanceAllowed: true, reward: { money: 10, publicInterest: 5 }, penalty: { money: 0, publicInterest: 4 } },
    { rackOrbits: 8, band: 2, orbits: 22, dataGB: 6, heatKw: 1.5, disturbanceAllowed: false, reward: { money: 15, publicInterest: 6 }, penalty: { money: 0, publicInterest: 5 } },
    { rackOrbits: 16, band: 2, orbits: 34, dataGB: 10, heatKw: 3, disturbanceAllowed: false, reward: { money: 20, publicInterest: 5 }, penalty: { money: 0, publicInterest: 8 } },
  ],
} as const;

/** Each bloc's Breakthrough programme (#174): what it's for, its steps' titles and briefs, and what it does for people on Earth. */
export const BREAKTHROUGHS: Record<BlocId, { name: string; purpose: string; earth: string; steps: { title: string; brief: string }[] }> = {
  aster: {
    name: "Bone Regrowth",
    purpose: "a medicine that regrows bone",
    earth: "Millions with osteoporosis and broken hips could walk again within a decade.",
    steps: [
      { title: "Bone regrowth: cell lines", brief: "Grow bone-forming cell lines in microgravity, to find the ones that respond." },
      { title: "Bone regrowth: protein folding", brief: "Fold the signalling protein those cells answer to, in a lab held steady and quiet." },
      { title: "Bone regrowth: the Long run", brief: "Grow living bone for weeks on end, never letting its rack go dark." },
    ],
  },
  talon: {
    name: "Flawless Alloy",
    purpose: "a material that heals its own cracks",
    earth: "Bridges, aircraft and power lines that mend themselves: fewer failures, and far less steel and concrete.",
    steps: [
      { title: "Flawless alloy: melt trials", brief: "Melt and cool trial alloys without gravity mixing them, to find the ones that set evenly." },
      { title: "Flawless alloy: slow cooling", brief: "Cool the best alloy over many orbits in a lab held steady and quiet." },
      { title: "Flawless alloy: the Long run", brief: "Grow a single flawless crystal over weeks, never letting its rack go dark." },
    ],
  },
};

/**
 * Escalation (#176, R17): once in chapter 5, some orbits after the Long run
 * starts, the bloc the player didn't choose grounds its launch vehicles for a
 * while: a partial Launch stand-down. Commercial vehicles cost more meanwhile.
 */
export const ESCALATION = {
  startOrbits: { min: 2, max: 8 },
  lengthOrbits: { min: 4, max: 8 },
  neutralSurcharge: 0.25,
} as const;

/**
 * World events (#175, R16), from chapter 5, on a generator of their own and
 * never in the chapter's first orbits. Scrutiny falls on a bloc: its running
 * contracts cost public interest, and abandoning one costs no Standing.
 * Disinformation follows a bloc's Standing falling to new: interest drains
 * until it runs out or a research result cuts it short.
 */
export const WORLD = {
  fromChapter: 5,
  quietOrbits: 5,
  scrutiny: {
    firstOrbits: 6,
    gapOrbits: { min: 15, max: 20 },
    lengthOrbits: { min: 6, max: 10 },
    interestPerContract: 1,
    /** An Independent review (#201): what it costs, in $M. Its crew time is `JOB_TICKS.review`, about 2 orbits of one crew member. */
    reviewMoney: 5,
    /** Why a bloc is under scrutiny, as the news says it. */
    why: {
      aster: ["a weapons test over the Pacific", "a border crisis it refuses to talk down", "a crackdown on protests at home", "a cyberattack traced to its agencies"],
      talon: ["a weapons test in orbit", "a blockade of a neighbour's ports", "a crackdown on journalists", "sanctions dodged through shell companies"],
    } as Record<BlocId, string[]>,
  },
  disinformation: { orbits: 8, interestPerOrbit: 1 },
} as const;

/**
 * Crew roles (#172, R13), from chapter 5: a scientist tending a lab rack runs
 * its experiment this much faster; an engineer does these upkeep jobs this
 * much faster. Either role can do any work, at the usual pace.
 */
export const CREW_ROLES = {
  scientistRackBoost: 0.25,
  engineerJobBoost: 0.25,
  engineerJobs: ["service", "repair", "patch", "find-leak", "fight-fire", "refit"],
} as const;

/** Cabin air pressure at sea level, in kPa (#155). */
export const NOMINAL_PRESSURE_KPA = 101.3;

/**
 * Air pressure warning limits, in kPa (#155): about 90% and 73% of nominal,
 * so a leak's yellow comes at a third of the time to red.
 */
export const PRESSURE_LIMITS = { yellow: 91, red: 74 };

/**
 * Leaks (#155): the air a hole lets out, in m³ of cabin air a second at
 * nominal pressure (less as pressure falls, so pressure falls exponentially).
 * A small leak takes a three-module network (about 180 m³) to red in about
 * 1½ orbits; a large one, in about a quarter orbit. A network with no leak
 * fills back up at `refillKpaPerTick`, red to nominal in about half an orbit.
 */
export const LEAKS = {
  small: 0.0069,
  large: 0.041,
  refillKpaPerTick: (101.3 - 74) / 540,
} as const;

/** Comfortable cabin temperature, in °C. Cooling loops pull modules back towards it. */
export const NOMINAL_TEMPERATURE = 21;

/**
 * The coldest a contract may ask a module to be, in °C. Cooling only pulls a
 * module back to the set point, so anything below it can't be met (#117).
 */
export const COLDEST_TARGET = NOMINAL_TEMPERATURE + 1;

/** Temperature limits, in °C. Used by warnings (#10). */
export const TEMPERATURE_LIMITS = { yellow: 27, red: 32 };

/** Heat leaking through each connection between attached modules, in kW per °C of difference. */
export const HEAT_LEAK_KW_PER_C = 0.05;

/** How quickly a loop with spare capacity pulls a warm module back to the set point, in seconds. */
export const HEAT_RECOVERY_SECONDS = 600;

/**
 * A module that stays red this long goes offline: a quarter orbit, about 30 s
 * at 1x, so a red warning leaves time to act. Power alone never counts.
 */
export const OFFLINE_AFTER_TICKS = 300;

/** Water below this share of tank capacity is a yellow warning for crew. */
export const WATER_LOW_FRACTION = 0.25;

export type Difficulty = "easy" | "standard" | "hard";

/**
 * What a difficulty changes ([ADR 0006](../../docs/adr/0006-difficulty-decides-what-offline-modules-cut.md), #244).
 * Every number is a multiplier or setting against Standard, which is all ones and today's values. Easy is
 * played only in the campaign; the sandbox keeps Standard and Hard.
 */
export interface DifficultyLevel {
  name: string;
  /** Whether an offline module cuts every network it sits on, splitting the station. */
  offlineCutsNetworks: boolean;
  /** Ticks a module stays red before it goes offline: the warning grace. */
  offlineAfterTicks: number;
  /** Funding, both its base and its part from public interest. */
  funding: number;
  /** A launch vehicle's price (not the cargo on it). */
  launchPrice: number;
  /** Orbits between launch windows in low Earth orbit. */
  launchWindowOrbits: number;
  /** Paced debris strikes: their gap is divided by this; 0 means none. */
  debris: number;
  /** Strikes in each pass of the Debris crossing. */
  crossingStrikes: { min: number; max: number };
  /** The chance a worn piece fails, and so the fires that start from failures; 0 means nothing fails from wear. */
  failures: number;
  /** The chance a battery bursts. */
  bursts: number;
  /** Whether world events (Scrutiny, Disinformation) happen. */
  worldEvents: boolean;
  /** How fast public interest fades each orbit. */
  interestFade: number;
  /**
   * Whether a campaign keeps a single save (#248), overwritten as it plays: no chapter-start saves or backups,
   * and no Export until Campaign complete.
   */
  singleSave: boolean;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyLevel> = {
  /**
   * The offline module's hull still carries power, heat, air and water through. More funding and cheaper
   * launches; public interest fades slower; no paced or crossing debris and nothing fails from wear (the first leak and first fire, which teach,
   * still come), no bursts, no world events, and a longer grace. Windows can't come oftener than a launch's
   * transit (C rule), so they stay at 2 orbits.
   */
  easy: {
    name: "Easy",
    offlineCutsNetworks: false,
    offlineAfterTicks: 450,
    funding: 1.25,
    launchPrice: 0.8,
    launchWindowOrbits: 2,
    debris: 0,
    crossingStrikes: { min: 0, max: 0 },
    failures: 0,
    bursts: 0,
    worldEvents: false,
    interestFade: 0.7,
    singleSave: false,
  },
  /** An offline module's hull still carries power, heat, air and water through to the modules beyond. */
  standard: {
    name: "Standard",
    offlineCutsNetworks: false,
    offlineAfterTicks: OFFLINE_AFTER_TICKS,
    funding: 1,
    launchPrice: 1,
    launchWindowOrbits: 2,
    debris: 1,
    crossingStrikes: CROSSING.strikes,
    failures: 1,
    bursts: 1,
    worldEvents: true,
    interestFade: 1,
    singleSave: false,
  },
  /** An offline module cuts every network it sits on; less funding, pricier and rarer launches, more damage, shorter grace, one save. */
  hard: {
    name: "Hard",
    offlineCutsNetworks: true,
    offlineAfterTicks: 260,
    funding: 0.9,
    launchPrice: 1.15,
    launchWindowOrbits: 3,
    debris: 1.15,
    crossingStrikes: { min: 4, max: 7 },
    failures: 1.25,
    bursts: 1.25,
    worldEvents: true,
    interestFade: 1,
    singleSave: true,
  },
};

/** Where a campaign flies (#245): low Earth orbit, or geostationary once a campaign is complete. The sandbox is in low Earth orbit. */
export type OrbitType = "LEO" | "GEO";

/**
 * What an orbit type changes (#245, rule R27). Every number is a multiplier or setting against low Earth orbit,
 * which is all ones and today's values, and applies on top of the difficulty's.
 */
export interface OrbitLevel {
  /** In a sentence: "low Earth orbit". */
  name: string;
  /** A launch vehicle's price. */
  launchPrice: number;
  /** Orbits between launch windows. */
  launchWindows: number;
  /** The money a campaign starts with. */
  startingMoney: number;
  /** The share of each orbit in sunlight; 1 means no Eclipse. */
  dayFraction: number;
  /** What a radiator rejects. */
  radiators: number;
  /** How fast Fatigue comes: the orbits aboard before it are divided by this. */
  fatigue: number;
  /** Debris strikes, paced and in the crossing. */
  debris: number;
  /** Whether Relay contracts are drawn. */
  relays: boolean;
  /** What chapter 1's briefing adds, saying what's different; none in low Earth orbit. */
  briefing: string[];
}

export const ORBITS: Record<OrbitType, OrbitLevel> = {
  LEO: { name: "low Earth orbit", launchPrice: 1, launchWindows: 1, startingMoney: 1, dayFraction: 0.6, radiators: 1, fatigue: 1, debris: 1, relays: false, briefing: [] },
  /**
   * Far out, always in sunlight: launches are dearer and rarer, which the starting money pays towards, and the
   * sun never sets, so radiators shed less heat. Crew tire faster so far from home; there's less debris.
   */
  GEO: {
    name: "geostationary orbit",
    launchPrice: 2,
    launchWindows: 4,
    startingMoney: 2,
    dayFraction: 1,
    radiators: 0.8,
    fatigue: 1.5,
    debris: 0.5,
    relays: true,
    briefing: [
      "This station is in geostationary orbit, ten times further out. Launches cost twice as much and come every 8 orbits, so you start with twice the money: plan each one.",
      "There's no eclipse, so you need few batteries, but radiators shed only four fifths of their heat in constant sunlight. Crew tire faster, debris is rarer, and relay contracts pay for antenna downlink kept spare.",
    ],
  },
};

/** Lab racks one crew member can tend. Untended racks idle. */
export const RACKS_PER_CREW = 2;

/** Something that must stay true for a challenge's whole length. */
export type Hold =
  /** At least this many crew aboard. */
  | { kind: "crew"; atLeast: number }
  /** At least this many lab racks working (powered and tended). */
  | { kind: "racks"; atLeast: number }
  /** Every module below this temperature, in °C. */
  | { kind: "coolerThan"; celsius: number }
  /** At least this many of an external equipment fitted on hardpoints and working. */
  | { kind: "fitted"; equipment: EquipmentTypeId; atLeast: number }
  /** A module of this type joined and online (powered, not failed). */
  | { kind: "online"; module: ModuleTypeId }
  /** At least this many docking ports free for a visiting vehicle. */
  | { kind: "portsFree"; atLeast: number }
  /** Every module of this type below a temperature, in °C; the rest may run warmer. */
  | { kind: "moduleCooler"; module: ModuleTypeId; celsius: number }
  /** A Host contract's payload docked and powered (#147). */
  | { kind: "payloadPowered" }
  /** A Host contract's payload below a temperature, in °C. */
  | { kind: "payloadCooler"; celsius: number }
  /** A Host contract's payload linked to a working antenna, to send its data. */
  | { kind: "payloadLinked" }
  /** Everyone aboard, crew and visitors, has a bed. */
  | { kind: "housed" }
  /** At least this much antenna downlink spare, in GB/h: what the antennas could send beyond what they're sending (#245). */
  | { kind: "spareDownlink"; atLeast: number };

/** Something to reach before a challenge's time runs out. */
export type Goal =
  /** GB sent to Earth since the challenge began. */
  { kind: "downlinked"; atLeast: number };

export interface Challenge {
  id: string;
  name: string;
  /** One line for the picker. */
  brief: string;
  /** How long it runs, in orbits. */
  orbits: number;
  holds: Hold[];
  goals: Goal[];
}

/**
 * Challenges as data. A challenge with only holds is won by keeping them for
 * its length; one with goals is won as soon as they are met, or failed when
 * time runs out. Each leans on a different system.
 */
export const CHALLENGES = [
  {
    id: "shakedown",
    name: "Shakedown",
    brief: "Keep 2 crew aboard for 3 orbits.",
    orbits: 3,
    holds: [{ kind: "crew", atLeast: 2 }],
    goals: [],
  },
  {
    id: "night-shift",
    name: "Night shift",
    brief: "Keep 4 lab racks working for 3 orbits, eclipse included. Mind the battery floors.",
    orbits: 3,
    holds: [{ kind: "racks", atLeast: 4 }],
    goals: [],
  },
  {
    id: "cool-running",
    name: "Cool running",
    brief: "Keep 6 lab racks working with every module below 27 °C for 3 orbits.",
    orbits: 3,
    holds: [
      { kind: "racks", atLeast: 6 },
      { kind: "coolerThan", celsius: 27 },
    ],
    goals: [],
  },
  {
    id: "science-return",
    name: "Science return",
    brief: "Send 30 GB of data to Earth within 8 orbits.",
    orbits: 8,
    holds: [],
    goals: [{ kind: "downlinked", atLeast: 30 }],
  },
  {
    id: "long-haul",
    name: "Long haul",
    brief: "Keep 6 crew aboard for 10 orbits. Water will run short without recycling.",
    orbits: 10,
    holds: [{ kind: "crew", atLeast: 6 }],
    goals: [],
  },
  {
    id: "station-keeping",
    name: "Station keeping",
    brief: "Keep 6 crew aboard and 8 lab racks working through 10 orbits.",
    orbits: 10,
    holds: [
      { kind: "crew", atLeast: 6 },
      { kind: "racks", atLeast: 8 },
    ],
    goals: [],
  },
  {
    id: "broadcast",
    name: "Broadcast",
    brief: "Keep 2 antennas working, and the lab online and below 23 °C, for 3 orbits.",
    orbits: 3,
    holds: [
      { kind: "fitted", equipment: "antenna", atLeast: 2 },
      { kind: "online", module: "lab" },
      { kind: "moduleCooler", module: "lab", celsius: 23 },
    ],
    goals: [],
  },
] as const satisfies readonly Challenge[];

export type ChallengeId = (typeof CHALLENGES)[number]["id"];

/**
 * A hold may lapse this long before the challenge fails: a quarter orbit,
 * about 30 s at 1x, the same grace a red module gets. It must stay shorter
 * than eclipse (480 ticks), or a hold could lapse all night and challenges
 * like Night shift would no longer need batteries.
 */
export const CHALLENGE_LAPSE_TICKS = OFFLINE_AFTER_TICKS;

/**
 * Scoring a won challenge: the game is about elegant layouts, so fewer parts
 * (modules plus equipment) score higher; a goal challenge also rewards speed.
 */
export const SCORE = { base: 1000, perPart: 20, perOrbitForGoals: 50, minimum: 100 };

/**
 * How a campaign starts. Money is in millions of dollars ($M). The starting
 * station just holds 2 crew through eclipse: a docking hub (a basic airlock),
 * a habitat, a life support module, and truss with power, storage and cooling.
 */
export const CAMPAIGN_START = {
  money: 100,
  crew: 2,
  /**
   * First supplies, in kg. 15 kg of food lasts 2 crew about 65 orbits; 20 kg of
   * water tops up the tanks for a long while. Enough to learn the game before
   * the first resupply has to arrive.
   */
  cargo: { food: 15, water: 20, spares: 0 },
} as const;

/**
 * The campaign's money ([ADR 0007](../../docs/adr/0007-campaign-economy-money-and-public-interest.md)),
 * in $M per orbit. Starting points to tune by playtest: the starting station
 * clears about $2M an orbit, so a launch is a real saving-up decision.
 */
export const CAMPAIGN_ECONOMY = {
  funding: {
    /** Paid every orbit whatever the public thinks. */
    base: 1.5,
    /** Added for each point of public interest. */
    perPoint: 0.05,
  },
  operatingCost: {
    /** One setting to switch operating cost off if playtests find it adds nothing (ADR 0007). */
    enabled: true,
    perCrew: 0.25,
    /** A specialist, scientist or engineer, from chapter 5 (#203): twice a generalist. */
    perSpecialist: 0.5,
    perModule: 0.1,
  },
  publicInterest: {
    start: 30,
    max: 100,
    /**
     * Points lost each orbit without fresh results (#171, R12): `base`, plus
     * `perPointAbove` for each point above `pivot`, so high interest is hard to hold.
     */
    fade: { base: 0.2, pivot: 50, perPointAbove: 0.05 },
    /**
     * Diminishing gains (#203): a rise lands in full up to `full`, shrinking in
     * a straight line to `floor` of its size at the maximum. Losses don't shrink.
     */
    gains: { full: 70, floor: 0.5 },
  },
  /** Orbits of income and spending the ledger keeps. */
  ledgerOrbits: 5,
  /** News items kept, newest last. */
  newsKept: 30,
} as const;

export type PublicInterestEvent = "module-offline" | "crew-evacuated" | "tourists-evacuated";

/**
 * What moves public interest, by how much, and the news that explains it.
 * `{module}` in the text becomes the module's name in lower case.
 */
export const PUBLIC_INTEREST_EVENTS: Record<PublicInterestEvent, { change: number; text: string }> = {
  "module-offline": {
    change: -5,
    text: "The station's {module} has failed and gone offline. Commentators ask whether the station is safe.",
  },
  "crew-evacuated": {
    change: -5,
    text: "Crew were forced out of the {module} as it failed. Footage of the evacuation leads the evening news.",
  },
  // Tourism (#257, R33): paying visitors caught in an evacuation.
  "tourists-evacuated": {
    change: -10,
    text: "Tourists were caught in an evacuation as the {module} failed. Their holiday videos are everywhere.",
  },
};

// Launches (campaign only). Masses in kg, prices in $M. Real figures where they
// exist, rounded: launch prices are what a cargo service charges per flight;
// part prices are the hardware, not the ride.

export type LaunchVehicleId = "light-cargo" | "medium-cargo" | "module-carrier" | "crew-carrier";

export interface LaunchVehicle {
  name: string;
  /** Most it can carry, in kg. */
  massLimit: number;
  /** Price per flight, in $M. */
  price: number;
  /** Crew it can carry up, who then keep it docked as an escape vehicle (later). */
  seats: number;
  /** Whether it can carry a whole module (later). */
  carriesModule: boolean;
  /** Who builds it (#173): one of the Blocs, or a neutral commercial maker. */
  maker: BlocId | "neutral";
}

export const LAUNCH_VEHICLES: Record<LaunchVehicleId, LaunchVehicle> = {
  /** Like a Cygnus: about 3.5 tonnes up. */
  "light-cargo": { name: "Light cargo vehicle", massLimit: 3000, price: 40, seats: 0, carriesModule: false, maker: "neutral" },
  /** Like a cargo Dragon: about 6 tonnes up. */
  "medium-cargo": { name: "Medium cargo vehicle", massLimit: 6000, price: 70, seats: 0, carriesModule: false, maker: "aster" },
  /** A heavy rocket that delivers one module, which then docks itself. */
  "module-carrier": { name: "Module carrier", massLimit: 16000, price: 110, seats: 0, carriesModule: true, maker: "talon" },
  /** Like Crew Dragon: up to 4 crew and a little cargo. It stays docked as their escape vehicle. */
  "crew-carrier": { name: "Crew vehicle", massLimit: 300, price: 70, seats: 4, carriesModule: false, maker: "neutral" },
};

export interface LaunchSite {
  name: string;
  /** Degrees, north and east positive. */
  latitude: number;
  longitude: number;
}

/** Where each vehicle lifts off (#286): the real site its counterpart uses. */
export const LAUNCH_SITES: Record<LaunchVehicleId, LaunchSite> = {
  /** Like Cygnus: Wallops, Virginia. */
  "light-cargo": { name: "Wallops", latitude: 37.83, longitude: -75.49 },
  /** Kourou, French Guiana. */
  "medium-cargo": { name: "Kourou", latitude: 5.24, longitude: -52.77 },
  /** Baikonur, Kazakhstan. */
  "module-carrier": { name: "Baikonur", latitude: 45.96, longitude: 63.31 },
  /** Like Crew Dragon: Cape Canaveral, Florida. */
  "crew-carrier": { name: "Cape Canaveral", latitude: 28.56, longitude: -80.58 },
};

/** A module flies itself in and docks over about a quarter orbit. */
export const DOCKING_TICKS = 300;

/** A crew rotation's handover: about a quarter orbit before the old crew leave. */
export const HANDOVER_TICKS = 300;

/**
 * A docked cargo ship: crew unload its equipment at this many ticks per kg
 * (6 t takes about half an orbit), but never quicker than the minimum. Once
 * it's unloaded it leaves after a short delay, freeing its docking port.
 */
export const CARGO_SHIP = { unloadTicksPerKg: 0.1, minUnloadTicks: 60, leaveTicks: 60 } as const;

/** A sponsor's Visiting payload, of either size (#223). */
export const isPayload = (type: ModuleTypeId): boolean => type === "payload" || type === "large-payload";

/** A spacecraft (escape vehicle, cargo ship) has only docking ports. */
export function isSpacecraft(type: ModuleTypeId): boolean {
  return MODULE_TYPES[type].ports.every((p: Port) => p.kind === "docking");
}

/**
 * Orbits between launch windows in low Earth orbit: frequent, as low Earth
 * orbit's advantage (higher orbits will have rarer windows). 5 felt like a
 * needless penalty in the first campaign playtest.
 */
export const LAUNCH_WINDOW_ORBITS = 2;
/** Orbits from launch to arrival at the station. */
export const LAUNCH_TRANSIT_ORBITS = 2;
/** How many windows ahead a launch can be ordered. */
export const LAUNCH_WINDOWS_AHEAD = 3;

export interface PartCost {
  /** kg. */
  mass: number;
  /** $M. */
  price: number;
}

export const EQUIPMENT_COSTS: Record<EquipmentTypeId, PartCost> = {
  "solar-panel": { mass: 350, price: 4 },
  radiator: { mass: 250, price: 2 },
  antenna: { mass: 100, price: 1.5 },
  // Prototypes: what they'd cost, though no one sells them yet.
  "roll-out-solar": { mass: 300, price: 12 },
  "deployable-radiator": { mass: 250, price: 8 },
  "open-data-antenna": { mass: 150, price: 4 },
  // About one ISS lithium-ion battery unit.
  battery: { mass: 200, price: 2 },
  // The ISS oxygen generation assembly is about 680 kg.
  "oxygen-generator": { mass: 700, price: 10 },
  "water-recycler": { mass: 800, price: 10 },
  // An ISS standard payload rack, outfitted.
  "lab-rack": { mass: 500, price: 5 },
  "data-storage": { mass: 30, price: 0.5 },
  // ISS micrometeoroid panels run to a few hundred kg a module (E11).
  shielding: { mass: 300, price: 3 },
  // Built into the Greenhouse (#237): what a replacement would cost, though it comes only with the module.
  "grow-lights": { mass: 400, price: 4 },
  // Built into the Workshop (#239), likewise.
  fabricator: { mass: 500, price: 6 },
  "exercise-kit": { mass: 300, price: 2 },
  // A dish a few metres across, with its drive and feed: about a light cargo vehicle's load.
  "deep-space-dish": { mass: 1200, price: 25 },
  // Partner exclusives (#241): dearer than the pieces they improve on.
  "closed-loop-recycler": { mass: 550, price: 8 },
  "hardened-life-support": { mass: 600, price: 8 },
};

/** Modules arrive on vehicles that can carry them (later). */
export const MODULE_COSTS: Record<ModuleTypeId, PartCost> = {
  "core-node": { mass: 9000, price: 40 },
  // Never ordered: the campaign starts with it.
  "docking-hub": { mass: 9000, price: 40 },
  corridor: { mass: 4000, price: 20 },
  habitat: { mass: 15000, price: 90 },
  "life-support": { mass: 8000, price: 50 },
  lab: { mass: 14000, price: 80 },
  // The size of a lab, its racks planted (#237).
  greenhouse: { mass: 14000, price: 70 },
  // A lab-sized machine shop (#239).
  workshop: { mass: 12000, price: 60 },
  // Racks of computers on a short frame (#240).
  "control-centre": { mass: 5000, price: 40 },
  truss: { mass: 6000, price: 25 },
  // Like the ISS's Quest airlock, about 6 tonnes.
  airlock: { mass: 6000, price: 30 },
  // Like the ISS's Harmony docking adapters on a small node.
  "docking-node": { mass: 7000, price: 35 },
  // The Centrifuge (#255): a node with a spin motor and bearing, and a ring as heavy as a module carrier takes.
  "spin-hub": { mass: 8000, price: 60 },
  "centrifuge-ring": { mass: 16000, price: 150 },
  // A docking node grown to four ports (#257).
  spaceport: { mass: 12000, price: 70 },
  // Arrives on a crew launch; its price is the launch's.
  "crew-vehicle": { mass: 7000, price: 70 },
  // The tourists' own (#298): the player never pays for it.
  "tourist-ship": { mass: 9000, price: 90 },
  // Carries a cargo launch's cargo; its price is the launch's.
  "cargo-ship": { mass: 3000, price: 40 },
  // What its sponsor pays to launch it: the player never does.
  payload: { mass: 2000, price: 30 },
  "large-payload": { mass: 4000, price: 60 },
  // BEAM was about 1.4 tonnes.
  expandable: { mass: 1400, price: 20 },
};

/** Supplies by the kg: the goods themselves; the launch price covers the ride. */
export const SUPPLY_COSTS = {
  food: { pricePerKg: 0.002 },
  water: { pricePerKg: 0.001 },
  // Spare parts (#156): machined parts, dearer than bulk goods.
  spares: { pricePerKg: 0.02 },
} as const;

/**
 * Crew time each job takes, in ticks ([ADR 0008](../../docs/adr/0008-crew-time-is-a-job-queue.md)).
 * An install is about 20 minutes of game time; a removal half that.
 */
export const JOB_TICKS = { install: 240, removal: 120, "find-leak": 120, patch: 240, service: 120, repair: 240, "fight-fire": 60, refit: 600, review: 2400, "make-extinguisher": 600 } as const;

/** kg of Spare parts a patch uses (#156): more for a large hole. */
export const PATCH_SPARES = { small: 20, large: 60 } as const;

/** What a contract pays when it's met, or costs when it's missed or abandoned. */
export interface ContractTerms {
  /** $M. */
  money: number;
  /** Points of public interest. */
  publicInterest: number;
}

/**
 * A research contract's experiment: rack-hours of work in a lab rack under
 * conditions. Quality is the share of its run in which the rack was powered,
 * tended and inside the temperature band; it passes at `EXPERIMENT_PASS` and
 * is delivered once its data has reached Earth.
 */
export interface Experiment {
  /** Hours of a working rack it needs. */
  rackHours: number;
  /** The lab's temperature band, in °C. */
  minC: number;
  maxC: number;
  /** GB of results to send to Earth once it's done. */
  dataGB: number;
  /** The quality it needs to pass, if not `EXPERIMENT_PASS`: a Flagship sponsor asks more (#146). */
  pass?: number;
  /** A Disturbance doesn't count against it (#174): a Breakthrough programme's first step. */
  disturbanceAllowed?: true;
  /** The Long run (#174): never paused or moved once started, its rack never shed through eclipse. */
  longRun?: true;
  /** Extra heat its rack gives off while powered (#200), in kW: a Breakthrough programme's later steps run hot. */
  heatKw?: number;
}

/** The quality an experiment needs to pass. */
export const EXPERIMENT_PASS = 0.6;

/** A Flagship sponsor's research (#146): a narrower temperature band, in °C, and a higher pass mark. */
export const FLAGSHIP_EXPERIMENT = { bandWidth: 2, pass: 0.7 } as const;

/** The quality an experiment needs to pass: its own pass mark, or `EXPERIMENT_PASS`. */
export const passMarkOf = (e: Experiment) => e.pass ?? EXPERIMENT_PASS;

/**
 * A reward offered as a choice when a contract is accepted: its money, public
 * interest instead, or money off developing an unlock.
 */
export type RewardChoice =
  | { kind: "money"; money: number }
  | { kind: "interest"; publicInterest: number }
  | { kind: "discount"; unlock: UnlockId; money: number }
  /** Food and water, in kg, to the cargo hold (#148). */
  | { kind: "supplies"; food: number; water: number }
  /** $M off the next launch's vehicle. */
  | { kind: "launch"; credit: number }
  /** A crew member who joins the next crew launch. */
  | { kind: "crew" }
  /** Keep the payload as a Prototype after a clean stay; `money` is paid instead otherwise. */
  | { kind: "prototype"; equipment: EquipmentTypeId; money: number }
  /** Keep the payload, a whole module, after a clean stay; `money` is paid instead otherwise. */
  | { kind: "module"; module: ModuleTypeId; money: number };

/**
 * Rewards in kind (#148): supplies to the hold; a launch credit worth a light
 * cargo vehicle, offered only on contracts paying at least
 * `minMoneyForLaunch`; or a crew member. When a commercial contract offers a
 * choice, it adds one of them, where it makes sense.
 */
export const REWARDS_IN_KIND = { supplies: { food: 40, water: 80 }, launchCredit: 40, minMoneyForLaunch: 15 } as const;

/**
 * A change partway through a contract, offered as a choice: take the new
 * terms, or carry on with the old. An extension runs it longer (a research
 * one, more rack-hours too); a tighter demand raises one hold; an urgent
 * add-on asks for more data sent. Each pays `reward` on top.
 */
export interface Complication {
  kind: "extension" | "tighter" | "addon";
  /** When it comes, as a share of the way through. */
  at: number;
  /** Its notice, in a sentence. */
  text: string;
  /** Orbits added to its length. */
  orbits: number;
  /** A hold that replaces the one of its kind (tighter). */
  hold?: Hold;
  /** GB more to send to Earth (add-on). */
  downlinkGB?: number;
  /** Rack-hours added to its experiment (a research extension). */
  rackHours?: number;
  /** Added to its reward. */
  reward: ContractTerms;
}

/**
 * A contract's kind of work: keep something running for its length (service),
 * have something done by its deadline (build), take a payload or visitors
 * aboard (host), or run an experiment in a lab rack (experiment).
 */
export type ContractWork = "service" | "build" | "host" | "experiment";

/** How big a sponsor is (#145): Local always offers; the bigger tiers once public interest is high enough. */
export type SponsorTier = "local" | "national" | "flagship";

/**
 * Sponsor tiers: the public interest each needs before it offers, how much
 * more it pays, and how much more often it asks a step beyond the station.
 */
export const SPONSOR_TIERS: Record<SponsorTier, { name: string; publicInterest: number; pay: number; extraStep: number }> = {
  local: { name: "Local", publicInterest: 0, pay: 1, extraStep: 0 },
  national: { name: "National", publicInterest: 40, pay: 1.5, extraStep: 0.15 },
  flagship: { name: "Flagship", publicInterest: 65, pay: 2.2, extraStep: 0.3 },
};

/** What a sponsor's leaning rewards: finishing early, a high-quality experiment, or holds that never lapse. */
export type LeaningReward = "speed" | "quality" | "reliability";

/**
 * Leaning bonuses (#145): a share of the reward, for finishing with at least
 * `early` of the time left (speed), an experiment at `quality` or better, or
 * no hold ever lapsing (reliability).
 */
export const LEANING = { bonusShare: 0.15, early: 0.25, quality: 0.8 } as const;

/** A sponsor's leaning: the kinds of work it offers most, and what it rewards. */
export interface Leaning {
  works: ContractWork[];
  rewards: LeaningReward;
}

export interface Contract {
  id: string;
  /** How it pays: commercial work pays money; research pays mostly public interest. */
  kind: "commercial" | "research";
  /** Its kind of work. A Build contract's holds are targets, met the moment they all hold at once. */
  work: ContractWork;
  /** Who is asking: a fictional company or agency. */
  sponsor: string;
  title: string;
  /** What's needed and why, in a sentence or two. */
  brief: string;
  /** How long it runs from acceptance, in orbits: holds must last it; goals must be met within it. */
  orbits: number;
  holds: Hold[];
  goals: Goal[];
  reward: ContractTerms;
  penalty: ContractTerms;
  /** A research contract's experiment, met by passing it rather than by holds or goals. */
  experiment?: Experiment;
  /** A choice of reward, picked when accepting; without one, it pays its reward. */
  rewardChoices?: RewardChoice[];
  /** A change partway through, offered as a choice; at most one. */
  complication?: Complication;
  /** Its sponsor's tier; a story contract's sponsor is in STORY_SPONSORS. */
  tier?: SponsorTier;
  /** A bonus for meeting its sponsor's leaning, paid when it's met. */
  bonus?: { for: LeaningReward; money: number; publicInterest: number };
  /** A line in its sponsor's voice. */
  pitch?: string;
  /** The template it was generated from, if it was; hand-written contracts have none. */
  template?: string;
  /** Always on the first board, so there's something to do straight away. */
  starter?: boolean;
  /** Offered only from this chapter on. */
  fromChapter?: number;
  /** Offered once, on the fresh board that opens this chapter, and never drawn otherwise (#204). */
  opens?: number;
  /** What a Host contract brings: a payload or visitors, and how long they stay (#147). */
  host?: HostTerms;
  /**
   * A Retainer (#149): no end date, paying `perOrbit` each orbit while its
   * holds are met. Its `orbits` are its minimum term, and its penalty the fee
   * for ending it within the term.
   */
  retainer?: { perOrbit: number };
  /** A Rush offer (#149): short, well paid, and withdrawn after an orbit. */
  rush?: true;
  /** A step of a Programme (#149): which programme, and which of its steps (from 0). */
  programme?: { id: ProgrammeId; step: number };
  /** A Controversial contract (#150): the public interest accepting it costs. */
  controversial?: { publicInterest: number };
  /** A step of a Breakthrough programme (#174): whose, and which step (from 0). */
  breakthrough?: { bloc: BlocId; step: number };
}

/**
 * What a Host contract brings aboard, launched free by its sponsor: a
 * Visiting payload, or Visitors in their own spacecraft (with a wish, worth a
 * bonus if it's met at the end of their stay). They stay `stay` orbits once
 * docked; the contract's length adds `HOSTING.slackOrbits` to that.
 */
export type HostTerms = { stay: number } & ({ kind: "payload"; module?: "large-payload" } | { kind: "visitors"; visitors: number; wish?: Hold; tourism?: true });

/**
 * Hosting (#147). A Host contract runs its stay plus `slackOrbits`: time for
 * the sponsor's launch at the next window, its transit, and docking. Visitors
 * pay `visitorPay` times a Service contract's rates; a met wish pays
 * `wishBonus` of the reward more.
 */
export const HOSTING = { slackOrbits: LAUNCH_WINDOW_ORBITS + LAUNCH_TRANSIT_ORBITS + 2, visitorPay: 2.5, wishBonus: 0.25 } as const;

/** Tourism (#257, R33): a Tourism contract brings `fewest` to `most` tourists in one ship. */
export const TOURISM = { fewest: 4, most: 8 } as const;

/**
 * Retainers (#149): a minimum term of `minOrbits`; ending within it costs
 * `feeOrbits` orbits' pay. `lapsesToEnd` holds broken past their grace end it.
 */
export const RETAINER = { minOrbits: 6, feeOrbits: 3, lapsesToEnd: 2 } as const;

/**
 * Rush offers (#149): `share` of an orbit's new offers, `orbits` long, paying
 * `pay` times as much, withdrawn `offerOrbits` after they're offered.
 */
export const RUSH = { share: 1 / 8, orbits: [2, 4] as [number, number], pay: 1.5, offerOrbits: 1 } as const;

/**
 * Controversial contracts (#150): defence and surveillance work, from
 * `fromChapter`. A generated offer is one at `share(publicInterest)`: none
 * below `minInterest`, `atMin` there, rising to `atMax` at `maxInterest`. It
 * pays `pay` times the money and costs `publicInterest` on accepting.
 */
export const CONTROVERSIAL = {
  fromChapter: 3,
  minInterest: 40,
  maxInterest: 80,
  atMin: 0.1,
  atMax: 0.25,
  pay: [2, 3] as [number, number],
  publicInterest: [8, 14] as [number, number],
} as const;

/** The share of generated offers that are controversial at this public interest. */
export const controversialShare = (publicInterest: number): number => {
  const c = CONTROVERSIAL;
  if (publicInterest < c.minInterest) return 0;
  const t = Math.min(1, (publicInterest - c.minInterest) / (c.maxInterest - c.minInterest));
  return c.atMin + t * (c.atMax - c.atMin);
};

/** Programmes (#149): a met step's next waits `waitOrbits` on the board. */
export const PROGRAMME = { waitOrbits: 4 } as const;

/**
 * A Programme (#149): 2 to 4 linked contracts of different kinds of work from
 * one story sponsor, each offered once the last is met. Its steps are
 * template ids; finishing pays `bonus` and raises standing a further level.
 */
export interface Programme {
  name: string;
  sponsor: string;
  fromChapter: number;
  steps: string[];
  bonus: { money: number; publicInterest: number };
}

export const PROGRAMMES = {
  "meridian-link": {
    name: "Meridian Link",
    sponsor: "Meridian Telecom",
    fromChapter: 1,
    steps: ["relay-mast", "ground-relay"],
    bonus: { money: 8, publicInterest: 3 },
  },
  "halden-crew-health": {
    name: "Halden Crew Health",
    sponsor: "Halden Biomedical",
    fromChapter: 1,
    steps: ["crew-expansion", "crew-health"],
    bonus: { money: 8, publicInterest: 3 },
  },
  "aurelian-outpost": {
    name: "Aurelian Outpost",
    sponsor: "Aurelian Space Agency",
    fromChapter: 2,
    steps: ["cooling-upgrade", "sensor-trial", "protein-crystals", "module-certification"],
    bonus: { money: 25, publicInterest: 10 },
  },
  "orrery-deep-survey": {
    name: "Orrery Deep Survey",
    sponsor: "Orrery Foundation",
    fromChapter: 2,
    steps: ["detector-calibration", "combustion", "prototype-trial"],
    bonus: { money: 40, publicInterest: 15 },
  },
} as const satisfies Record<string, Programme>;
export type ProgrammeId = keyof typeof PROGRAMMES;

/**
 * The Lab partnership's credit (#204): 55% of what the lab costs to put up, the module and the module carrier that
 * launches it. A little over half, so the lab comes about 4 orbits sooner; launch credit comes off a vehicle's price,
 * so it's kept under the carrier's.
 */
export const LAB_PARTNERSHIP_CREDIT = (MODULE_COSTS.lab.price + LAUNCH_VEHICLES["module-carrier"].price) * 0.55;

/**
 * Contracts as data. Commercial contracts pay money; missing one costs a fee.
 * Holds and goals are the challenges' own, timed from acceptance.
 */
export const CONTRACTS = [
  {
    id: "sleep-study",
    kind: "commercial",
    work: "service",
    sponsor: "Halden Biomedical",
    title: "Sleep study",
    brief: "Keep 2 crew aboard for 6 orbits while a wearable tracks how they sleep.",
    orbits: 6,
    holds: [{ kind: "crew", atLeast: 2 }],
    goals: [],
    reward: { money: 4, publicInterest: 0 },
    penalty: { money: 1, publicInterest: 0 },
    starter: true,
  },
  {
    id: "thermal-soak",
    kind: "commercial",
    work: "service",
    sponsor: "Corvid Optics",
    title: "Thermal soak",
    brief: "Keep every module below 23 °C for 8 orbits: their mirror coatings are sensitive to heat.",
    orbits: 8,
    holds: [{ kind: "coolerThan", celsius: 23 }],
    goals: [],
    reward: { money: 5, publicInterest: 0 },
    penalty: { money: 2, publicInterest: 0 },
  },
  {
    id: "relay-test",
    kind: "commercial",
    work: "service",
    sponsor: "Meridian Telecom",
    title: "Relay test",
    brief: "Send 5 GB to Earth within 20 orbits to prove a new ground relay.",
    orbits: 20,
    holds: [],
    goals: [{ kind: "downlinked", atLeast: 5 }],
    reward: { money: 25, publicInterest: 0 },
    penalty: { money: 6, publicInterest: 0 },
  },
  {
    id: "furnace-time",
    kind: "commercial",
    work: "service",
    sponsor: "Pell Materials",
    title: "Furnace time",
    brief: "Keep 2 lab racks working for 5 orbits for an alloy furnace run.",
    orbits: 5,
    holds: [{ kind: "racks", atLeast: 2 }],
    goals: [],
    reward: { money: 20, publicInterest: 0 },
    penalty: { money: 5, publicInterest: 0 },
  },
  {
    id: "long-stay",
    kind: "commercial",
    work: "service",
    sponsor: "Halden Biomedical",
    title: "Long-stay study",
    brief: "Keep 2 crew aboard for 15 orbits while bone density is measured.",
    orbits: 15,
    holds: [{ kind: "crew", atLeast: 2 }],
    goals: [],
    reward: { money: 5, publicInterest: 0 },
    penalty: { money: 2, publicInterest: 0 },
  },
  {
    id: "detector-calibration",
    kind: "commercial",
    work: "service",
    sponsor: "Corvid Optics",
    title: "Detector calibration",
    brief: "Keep a lab rack working and every module below 23 °C for 6 orbits.",
    orbits: 6,
    holds: [
      { kind: "racks", atLeast: 1 },
      { kind: "coolerThan", celsius: 23 },
    ],
    goals: [],
    reward: { money: 18, publicInterest: 0 },
    penalty: { money: 5, publicInterest: 0 },
  },
  {
    id: "protein-crystals",
    kind: "research",
    work: "experiment",
    fromChapter: 2,
    sponsor: "Aurelian Space Agency",
    title: "Protein crystals",
    brief: "Grow protein crystals for a new drug: a steady 19 to 23 °C, and a rack that never loses power.",
    orbits: 20,
    holds: [],
    goals: [],
    experiment: { rackHours: 6, minC: 19, maxC: 23, dataGB: 2 },
    reward: { money: 3, publicInterest: 8 },
    penalty: { money: 0, publicInterest: 4 },
  },
  {
    id: "cool-flames",
    kind: "research",
    work: "experiment",
    fromChapter: 2,
    sponsor: "Kestrel University",
    title: "Cool flames",
    brief: "Burn fuel droplets to study cleaner engines, with the lab between 18 and 24 °C.",
    orbits: 18,
    holds: [],
    goals: [],
    experiment: { rackHours: 4, minC: 18, maxC: 24, dataGB: 3 },
    reward: { money: 2, publicInterest: 6 },
    penalty: { money: 0, publicInterest: 3 },
  },
  {
    id: "bone-cells",
    kind: "research",
    work: "experiment",
    fromChapter: 2,
    sponsor: "Aurelian Space Agency",
    title: "Bone cell culture",
    brief: "Culture bone cells to study osteoporosis, held between 20 and 22 °C.",
    orbits: 25,
    holds: [],
    goals: [],
    experiment: { rackHours: 8, minC: 20, maxC: 22, dataGB: 2 },
    reward: { money: 4, publicInterest: 10 },
    penalty: { money: 0, publicInterest: 5 },
  },
  // Like NASA's BEAM on the ISS (#148): an inflatable module tested for its
  // stay, then kept on as storage if the player chooses it.
  {
    id: "beam-test",
    kind: "commercial",
    work: "host",
    fromChapter: 2,
    sponsor: "Aurelian Space Agency",
    title: "Expandable module test",
    brief: "Dock our folded expandable module for 6 orbits and keep it powered and below 26 °C while it's tested.",
    orbits: 6 + HOSTING.slackOrbits,
    holds: [{ kind: "payloadCooler", celsius: 26 }, { kind: "payloadPowered" }],
    goals: [],
    host: { kind: "payload", stay: 6 },
    reward: { money: 10, publicInterest: 0 },
    penalty: { money: 3, publicInterest: 0 },
    rewardChoices: [
      { kind: "money", money: 10 },
      { kind: "module", module: "expandable", money: 10 },
    ],
  },
  // Chapter 2's opener (#204): a university pays a little over half the lab's cost, its module and the module carrier that
  // brings it up, as money off a launch. Without it, a player waited about 50 orbits to save for the lab.
  {
    id: "lab-partnership",
    kind: "commercial",
    work: "service",
    opens: 2,
    sponsor: "Kestrel University",
    title: "Lab partnership",
    brief: "Keep 2 crew aboard for 4 orbits while we plan experiments with you: we pay toward your lab's launch.",
    orbits: 4,
    holds: [{ kind: "crew", atLeast: 2 }],
    goals: [],
    // Its reward is the launch credit; a player who'd rather has a little money instead.
    reward: { money: 5, publicInterest: 0 },
    penalty: { money: 2, publicInterest: 0 },
    rewardChoices: [
      { kind: "launch", credit: LAB_PARTNERSHIP_CREDIT },
      { kind: "money", money: 5 },
    ],
  },
] as const satisfies readonly Contract[];

export type ContractId = (typeof CONTRACTS)[number]["id"];

/** The story contracts' sponsors: their tier and leaning (#145). */
export const STORY_SPONSORS: Record<string, { tier: SponsorTier } & Leaning> = {
  "Halden Biomedical": { tier: "local", works: ["service"], rewards: "reliability" },
  "Corvid Optics": { tier: "local", works: ["service"], rewards: "reliability" },
  "Meridian Telecom": { tier: "local", works: ["service", "build"], rewards: "speed" },
  "Pell Materials": { tier: "local", works: ["service"], rewards: "reliability" },
  "Kestrel University": { tier: "local", works: ["experiment"], rewards: "quality" },
  "Aurelian Space Agency": { tier: "national", works: ["experiment", "service"], rewards: "quality" },
  // A billionaire's foundation with a taste for big science (#149).
  "Orrery Foundation": { tier: "flagship", works: ["experiment", "host"], rewards: "quality" },
};

/**
 * The contract board: min to max offers, redrawn every few orbits and topped
 * up to min every orbit with contracts the station could meet; at most
 * `teasers` it can't meet yet (a research contract before a lab) shown greyed.
 * About `storyShare` of offers are hand-written story contracts; about
 * `rewardChoiceShare` of generated ones offer a choice of reward, and about
 * `complicationShare` carry a complication.
 */
export const BOARD = {
  /** A first board, and a new chapter's, holds min to max offers; max is a full board, teasers aside. */
  min: 3,
  max: 4,
  /** The contract limit: this many, plus one for every `crewPerContract` crew aboard, plus `missionControlContracts` with Mission control. */
  limitBase: 2,
  crewPerContract: 2,
  missionControlContracts: 2,
  restOrbits: 12,
  teasers: 1,
  storyShare: 0.25,
  rewardChoiceShare: 0.25,
  complicationShare: 1 / 3,
} as const;

/**
 * Standing with a sponsor: new, trusted or favoured. Meeting one of their
 * contracts raises it a level; failing or abandoning one lowers it. Each level
 * pays `rewardPerLevel` more, and a trusted sponsor asks a step further more
 * often (`stepChance`); a favoured one can ask two steps beyond what the
 * station meets.
 */
export const STANDING = {
  levels: ["new", "trusted", "favoured"],
  rewardPerLevel: 0.15,
  stepChance: [0.5, 0.7, 0.7],
} as const;

/**
 * Spacewalks (campaign): two crew, as on the ISS, out of an airlock. About a
 * third of an orbit, plus time for each grid cell between the airlock and the
 * hardpoint. Crew outside still count as aboard their module for air: suits
 * are charged from the station's own supplies.
 */
export const SPACEWALK = { crew: 2, baseTicks: 400, perCellTicks: 30 } as const;

/**
 * Unlocks (campaign): made available by a chapter (or from the start), then
 * developed for money over some orbits before they can be ordered or used.
 * One with nothing to develop is ready as soon as it's available.
 */
export interface Unlock {
  name: string;
  /** What it gives, in a sentence. */
  description: string;
  /** The chapter that makes it available; 1 is from the start. */
  chapter: number;
  /** $M to develop it. */
  price: number;
  /** Orbits of development. */
  orbits: number;
  /** The module it lets you order, if any. */
  module?: ModuleTypeId;
  /** A second module it lets you order (#255): the Centrifuge's ring, beside its hub. */
  alsoModule?: ModuleTypeId;
  /** The equipment it lets you order, if any (#202). */
  equipment?: EquipmentTypeId;
  /** A Partner exclusive (#241, R24): developable only while this bloc is Favoured. */
  bloc?: BlocId;
  /** Free play's (#254): available only once the player has carried on in Free play. */
  freePlay?: true;
}

export type UnlockId = "airlock-module" | "robotic-arm" | "lab" | "docking-node" | "mission-control" | "open-data" | "greenhouse" | "harvester" | "workshop" | "control-centre" | "closed-loop-recycler" | "hardened-life-support" | "exercise-kit" | "centrifuge" | "deep-space-dish" | "spaceport";

export const UNLOCKS: Record<UnlockId, Unlock> = {
  "airlock-module": {
    name: "Airlock module",
    description: "A dedicated airlock: spacewalks start from the nearest one, so put it near your external equipment.",
    chapter: 1,
    price: 15,
    orbits: 5,
    module: "airlock",
  },
  "robotic-arm": {
    name: "Robotic arm",
    description: "Fits and removes external equipment with no crew, more slowly than a spacewalk.",
    chapter: 2,
    price: 40,
    orbits: 8,
  },
  "docking-node": {
    name: "Docking node",
    description: "A small node with two more docking ports for visiting spacecraft, joining the station at a module port.",
    chapter: 2,
    price: 20,
    orbits: 4,
    module: "docking-node",
  },
  "open-data": {
    name: "Open-data antenna",
    description: "An antenna that publishes the station's results openly: while it works, Disinformation drains no public interest.",
    chapter: 5,
    price: 30,
    orbits: 4,
    equipment: "open-data-antenna",
  },
  "mission-control": {
    name: "Mission control",
    description: `A bigger team on the ground: ${BOARD.missionControlContracts} more contracts can run at once.`,
    chapter: 2,
    price: 25,
    orbits: 4,
  },
  lab: {
    name: "Lab",
    description: "A laboratory module with slots for lab racks.",
    chapter: 2,
    price: 0,
    orbits: 0,
    module: "lab",
  },
  // Chapter 6 (#237): food grown aboard.
  greenhouse: {
    name: "Greenhouse",
    description: "A module of crops under grow lights: with power and water it feeds about 2 crew, every orbit once the first crop is grown.",
    chapter: 6,
    price: 40,
    orbits: 5,
    module: "greenhouse",
  },
  // Chapter 6 (#238): water and ore from space.
  harvester: {
    name: "Harvester",
    description: `An uncrewed craft that brings ${HARVESTER.water} kg of water (as ice) and ${HARVESTER.ore} kg of ore every ${HARVESTER.everyOrbits} orbits. Keep a docking port free for it.`,
    chapter: 6,
    price: 35,
    orbits: 4,
  },
  // Chapter 6 (#239): spare parts made aboard.
  workshop: {
    name: "Workshop",
    description: "A module with a fabricator that turns the Harvester's ore into spare parts, about 5 kg an orbit, while a crew member works in it. It can make extinguishers too.",
    chapter: 6,
    price: 45,
    orbits: 5,
    module: "workshop",
  },
  // Chapter 6 (#240): systems run harder or gentler.
  "control-centre": {
    name: "Control centre",
    description: "A module that sets each module on its data network to Normal, Boost or Economy. Boost: life support, recyclers, Greenhouses and Workshops make 25% more, drawing and wearing 25% more. Economy: 25% less, drawing 40% less and wearing half as fast.",
    chapter: 6,
    price: 30,
    orbits: 4,
    module: "control-centre",
  },
  // Partner exclusives (#241): the Aster Accord's and the Talon Compact's, for their Favoured partners.
  "closed-loop-recycler": {
    name: "Closed-loop recycler",
    description: "A water recycler that recovers 98% of the water it treats, against 90% for the standard one. The Aster Accord's, for its Favoured partners.",
    chapter: 6,
    price: 25,
    orbits: 4,
    equipment: "closed-loop-recycler",
    bloc: "aster",
  },
  "hardened-life-support": {
    name: "Hardened life support",
    description: "An oxygen generator and CO2 scrubber built to wear half as fast as the standard one. The Talon Compact's, for its Favoured partners.",
    chapter: 6,
    price: 25,
    orbits: 4,
    equipment: "hardened-life-support",
    bloc: "talon",
  },
  // Free play (#254): for the long stays ahead.
  "exercise-kit": {
    name: "Exercise kit",
    description: "Equipment for one slot that keeps 3 crew fit. With enough kits for everyone aboard, Fatigue comes at 0.75×. It shakes its module: labs in it or joined to it are disturbed.",
    chapter: 6,
    price: 20,
    orbits: 3,
    equipment: "exercise-kit",
    freePlay: true,
  },
  centrifuge: {
    name: "Centrifuge",
    description: "A Spin hub and a Centrifuge ring, each on its own module carrier: crew sleeping in the ring tire at half the rate, and fatigued crew there recover. It needs a clear space at an end of the station, and its spin disturbs labs nearby.",
    chapter: 6,
    price: 250,
    orbits: 12,
    module: "spin-hub",
    alsoModule: "centrifuge-ring",
    freePlay: true,
  },
  "deep-space-dish": {
    name: "Deep-space dish",
    description: "A big dish across two hardpoints of a flank face, sending up to 20 GB/h to Earth. It draws 3 kW, and runs only with a radiator on its module to shed the heat.",
    chapter: 6,
    price: 150,
    orbits: 8,
    equipment: "deep-space-dish",
    freePlay: true,
  },
  spaceport: {
    name: "Spaceport",
    description: "A module with four docking ports for visitors' spacecraft. It brings Tourism contracts: 4 to 8 paying visitors, who need beds on the modules joined to it.",
    chapter: 6,
    price: 120,
    orbits: 8,
    module: "spaceport",
    freePlay: true,
  },
};

/**
 * The Centrifuge (#255, R31). The envelope: `across` cells either side of the ring's middle and `along` cells
 * either side of its row, the Spin hub's own cells apart (3×9). The ring spins up over `spinUpOrbits` once
 * joined; crew sleeping in it gain Fatigue at `fatigueRate` (stacking with the Exercise kit), and fatigued crew
 * there are fresh again after `recoveryOrbits`.
 */
export const CENTRIFUGE = { across: 4, along: 1, spinUpOrbits: 4, fatigueRate: 0.5, recoveryOrbits: 10 } as const;

/** The robotic arm: one job at a time, taking this many times as long as a spacewalk to the same hardpoint. */
export const ROBOTIC_ARM = { slowdown: 2 } as const;

/** Something a chapter asks for. Once met, a milestone stays met. */
export type Milestone =
  /** At least this many crew aboard, this many orbits into the chapter. */
  | { kind: "crewSafe"; crew: number; orbits: number; label: string }
  /** At least this many launches have arrived. */
  | { kind: "launchesArrived"; atLeast: number; label: string }
  /** At least this many installs finished. */
  | { kind: "installs"; atLeast: number; label: string }
  /** At least this many contracts of a kind completed. */
  | { kind: "contracts"; contractKind: "commercial" | "research"; atLeast: number; label: string }
  /** A module of this type, fully joined (docked and hooked up). */
  | { kind: "moduleJoined"; module: ModuleTypeId; label: string }
  /** At least this many crew aboard. */
  | { kind: "crew"; atLeast: number; label: string }
  /** The chapter's first leak found and patched (#159). */
  | { kind: "firstLeakPatched"; label: string }
  /** Every open front face that can take shielding has it, at the station's attitude (#159). */
  | { kind: "frontShielded"; label: string }
  /** Funding of at least this many $M an orbit (#159). */
  | { kind: "funding"; atLeast: number; label: string }
  /** Through the Debris crossing's last pass without being Abandoned (#160). */
  | { kind: "throughCrossing"; label: string }
  /** A first piece of equipment serviced (#164). */
  | { kind: "serviced"; label: string }
  /** A first fire put out with extinguishers (#165). */
  | { kind: "fireOut"; label: string }
  /** Public interest of at least this many points (#167). */
  | { kind: "publicInterest"; atLeast: number; label: string }
  /** Through the Launch stand-down without being Abandoned (#168). */
  | { kind: "throughStandDown"; label: string }
  /** At least this many of each crew role aboard (#172). */
  | { kind: "crewRoles"; scientists: number; engineers: number; label: string }
  /** A Bloc at Favoured Standing (#173). */
  | { kind: "blocFavoured"; label: string }
  /** A Breakthrough delivered (#174). */
  | { kind: "breakthrough"; label: string }
  /** A first harvest from a Greenhouse (#237). */
  | { kind: "harvested"; label: string }
  /** A first Harvester delivery (#238). */
  | { kind: "harvesterDelivered"; label: string }
  /** First Spare parts made in a Workshop (#239). */
  | { kind: "partsMade"; label: string }
  /**
   * Public interest held at this many points or more for this many orbits in a row (#176); with
   * `afterBreakthrough`, only once a Breakthrough is delivered (#203), so a chapter's opening rush doesn't count.
   */
  | { kind: "interestHeld"; atLeast: number; orbits: number; afterBreakthrough?: boolean; label: string }
  /**
   * The self-sufficient run (#242, R25): this many orbits in a row with no supplies from Earth, counted once a
   * Greenhouse has harvested, the Harvester has delivered and a Workshop is joined.
   */
  | { kind: "selfSufficient"; orbits: number; label: string };

/** A step of a chapter's guided first steps: shown in turn, ticked off by what the player does. */
export interface GuideStep {
  title: string;
  text: string;
  /** Offers the step points at (#191): pinned to the top of the board and highlighted while it's current. */
  offers?: "breakthrough" | "research";
}

export interface Chapter {
  title: string;
  /** Mission control's briefing: a few short paragraphs saying the goal and why it matters. */
  briefing: string[];
  milestones: Milestone[];
  /** Points of public interest for finishing it. */
  publicInterest: number;
  /** Guided first steps (see the campaign guide in the UI). */
  guide: GuideStep[];
  /**
   * What opening the chapter brings (#159): spare parts into the hold; a
   * first small leak this many orbits in, with paced debris strikes held off
   * until it's patched; the Debris crossing's forecast; and Wear (#164), with
   * every piece starting part worn.
   */
  opening?: { spares: number; grant?: { amount: number; title: string }; firstLeakOrbits?: number; crossing?: true; wear?: true; extinguishers?: number; firstFireOrbits?: number; standDown?: true; roles?: true; breakthroughs?: true; world?: true; fatigue?: true };
}

/** The campaign's chapters, in order. Play carries on after the last. */
export const CHAPTERS: Chapter[] = [
  {
    title: "Seed",
    briefing: [
      "Welcome aboard. Your station is small but working: a docking hub, a habitat, life support, power and cooling, and an escape vehicle for your crew of two at the hub's west docking port. The east docking port is free for visiting spacecraft.",
      "From here on, everything you add is paid for, launched and installed by your crew. Funding comes every orbit, and how much depends on public interest.",
      "Your first job is to prove the station can earn its keep. Keep the crew safe, get a first launch up and its cargo installed, and finish a first contract.",
    ],
    milestones: [
      { kind: "crewSafe", crew: 2, orbits: 3, label: "Keep the 2 crew safe for 3 orbits" },
      { kind: "launchesArrived", atLeast: 1, label: "Get a first launch to the station" },
      { kind: "installs", atLeast: 1, label: "Install something from the cargo hold" },
      { kind: "contracts", contractKind: "commercial", atLeast: 1, label: "Finish a commercial contract" },
    ],
    publicInterest: 10,
    guide: [
      { title: "Take a contract", text: "Open Contracts in the bar at the bottom: it holds work for the station. Select one your crew already meet, such as Sleep study on the first board, and accept it." },
      { title: "Plan a launch", text: "Open Launches and open a group in the planner, such as Power and cooling: add a piece of equipment and order it for the next window. It arrives 2 orbits later." },
      { title: "Install it", text: "It arrives as a cargo ship: pick the free docking port when the game asks. Once crew have unloaded it, open Cargo, press Install, then click a module." },
    ],
  },
  {
    title: "Science station",
    briefing: [
      "Good work: the station pays its way. Now it's time to do science, and that means a lab.",
      "The lab is available to order. Dock it, hook it up, fit lab racks, and run research contracts. A quiet, cool, well-powered lab gets better results, and better results raise public interest.",
      "You'll need more hands, too. Grow the crew to 4: each crew launch brings an escape vehicle with it.",
    ],
    milestones: [
      { kind: "moduleJoined", module: "lab", label: "Dock a lab and hook it up" },
      { kind: "contracts", contractKind: "research", atLeast: 4, label: "Deliver four experiments at 60% or better" },
      { kind: "crew", atLeast: 4, label: "Grow the crew to 4" },
    ],
    publicInterest: 15,
    guide: [
      { title: "Order a lab", text: "Open Launches and choose the lab under Module in the planner: the cheapest vehicle that can carry it is picked for you. Mind the mass and the price." },
      { title: "Dock it", text: "When it arrives, press Dock… on the notice (or in Launches) and pick a free port. A hook-up spacewalk follows." },
      { title: "Run an experiment", text: "Accept a research contract, fit a lab rack in the lab, and choose the rack in the contract. Keep the lab in its temperature band.", offers: "research" },
    ],
  },
  {
    title: "Open for business",
    briefing: [
      "The station works, and people are watching. Now it has to keep working when things go wrong.",
      "Your orbit crosses a lot of debris, and most of it comes from the direction of travel. Choose which side of the station faces forward: shielding on the exposed front faces stops most strikes. Strikes from the flanks and rear are rarer, but they come.",
      "A strike can hole a module. Air pressure falls across everything its open hatches reach, so close hatches to seal off the leak and find it, then patch it with spare parts. You have 50 kg in the hold; order more on launches.",
      "Mission control is tracking a debris cloud your orbit will cross in about 45 orbits. Be ready for it.",
    ],
    milestones: [
      { kind: "firstLeakPatched", label: "Seal off and patch a first leak" },
      { kind: "frontShielded", label: "Shield the exposed front faces that can take it" },
      { kind: "funding", atLeast: 5, label: "Reach $5M an orbit of funding" },
      { kind: "throughCrossing", label: "Come through the debris crossing without being abandoned" },
    ],
    publicInterest: 15,
    guide: [
      { title: "Choose the front", text: "Pick which side of the station faces forward. Red modules would face debris head-on; shielding goes on their exposed faces." },
      { title: "Seal it off", text: "The station is losing air: the alert says how long until it's red. Click a hatch to close it, then watch the pressure gauges: the side that keeps falling has the leak." },
      { title: "Find the leak", text: "Click a module on the falling side and press Find leak in its inspector: crew search it in about a tenth of an orbit." },
      { title: "Patch it", text: "Once it's found, press Patch: crew use 20 kg of spare parts. Open the hatches again once it's patched." },
    ],
    opening: { spares: 50, firstLeakOrbits: 3, crossing: true },
  },
  {
    title: "Keep it running",
    briefing: [
      "The station came through the crossing. Now it has to keep going, day in, day out, and that means looking after it.",
      "Everything aboard wears as it runs. Past half worn, a piece can fail at any time. Service it before then: a little crew time and 5 kg of spare parts each.",
      "A piece that fails inside can start a fire. Put it out with extinguishers: you have 4 in the hold. Or close the hatches around it and let it starve, at the cost of everything inside.",
      "And launchers fail. When one does, every launch stands down while it's investigated, for orbits at a time. Always keep a reserve aboard: food, water, spare parts and extinguishers to see the station through.",
    ],
    milestones: [
      { kind: "serviced", label: "Service a first piece of equipment" },
      { kind: "fireOut", label: "Put out a first fire with extinguishers" },
      { kind: "publicInterest", atLeast: 70, label: "Hold public interest at 70" },
      { kind: "throughStandDown", label: "Come through the launch stand-down without being abandoned" },
    ],
    publicInterest: 15,
    guide: [
      { title: "Put it out", text: "A fire! The game paused. Click the burning module (or its alert) and press Fight fire: crew use an extinguisher. Quick, before it grows large." },
      { title: "Service something", text: "Open Crew: everything past half worn is due for service. Press Service on one, or on any piece in a module's inspector." },
    ],
    opening: { spares: 30, wear: true, extinguishers: 4, firstFireOrbits: 3, standDown: true },
  },
  {
    title: "Breakthroughs",
    briefing: [
      "The station has earned its place among the world's leading labs. The age of the generalist is over: from now on, every seat aboard goes to a specialist.",
      "Make each of your crew a scientist or an engineer. A scientist tending a lab rack runs its experiment a quarter faster; an engineer services, repairs, patches and fights fires a quarter faster. Either can do any work.",
      "Two rival blocs now court the station: the Aster Accord and the Talon Compact. Each wants its name on the next great result, and neither likes to share.",
      "And public interest is harder to hold at the top: the higher it is, the faster it fades, and the less each result lifts it. Only a Breakthrough, and steady results after it, keep it there.",
    ],
    milestones: [
      { kind: "breakthrough", label: "Deliver a Breakthrough" },
      { kind: "blocFavoured", label: "Reach Favoured Standing with a bloc" },
      { kind: "crewRoles", scientists: 2, engineers: 2, label: "Have 2 scientists and 2 engineers aboard" },
      { kind: "interestHeld", atLeast: 80, orbits: 5, afterBreakthrough: true, label: "After a Breakthrough, hold public interest at 80 or more for 5 orbits in a row" },
    ],
    publicInterest: 15,
    guide: [
      { title: "Assign roles", text: "Make each of your crew a scientist or an engineer. Scientists run lab racks faster; engineers do upkeep faster." },
      { title: "Choose a programme", text: "Open Contracts: each bloc's Flagship sponsor offers a Breakthrough programme. Only one can run at a time, and the other bloc will notice.", offers: "breakthrough" },
      { title: "Start its first experiment", text: "Put the programme's first experiment in a lab rack, with a scientist to tend it." },
    ],
    opening: { spares: 0, roles: true, breakthroughs: true, world: true },
  },
  {
    title: "Self-sufficient",
    briefing: [
      "The station has done everything Earth asked of it. Now Earth asks the hardest thing: to stop needing Earth. Every kilogram of food, water and spare parts still comes up on a rocket, and that can't go on forever.",
      "Four new projects are open to develop: a Greenhouse to grow food, a Harvester to bring ice and ore from a nearby body, a Workshop to turn that ore into spare parts, and a Control centre to run the station's systems harder or gentler.",
      "Earth pays $450M once, today, toward them: spend it well. Build them, then run the station for 30 orbits in a row with no supplies from Earth. Crew, modules and equipment can still fly up; food, water, spare parts and extinguishers can't.",
      "Long stays are now part of the job, and they wear people down. From today the station keeps count of how long each of your crew has been aboard: past a point they're fatigued and work slower, until a crew rotation sends them home.",
    ],
    // More milestones arrive with the Harvester and Workshop (#238 onwards) and the run (#242).
    milestones: [
      { kind: "harvested", label: "Harvest a first crop from a Greenhouse" },
      { kind: "harvesterDelivered", label: "Take a first Harvester delivery" },
      { kind: "partsMade", label: "Make a first spare part in a Workshop" },
      { kind: "selfSufficient", orbits: 30, label: "Run 30 orbits without supplies from Earth" },
    ],
    publicInterest: 10,
    guide: [
      { title: "Develop the Greenhouse", text: "Open Research and develop the Greenhouse. Then order one in the Launches planner, dock it and let crew hook it up. Give it power, cooling and water: its first crop takes 4 orbits." },
      { title: "Keep a port free", text: "Open Research and develop the Harvester. Every 6 orbits it brings water and ore: dock it at a free docking port when it asks, or after an orbit it leaves with nothing." },
      { title: "Build a Workshop", text: "Open Research and develop the Workshop, then order, dock and hook it up. Move a crew member into it: with power and the Harvester's ore it makes spare parts, and extinguishers when asked." },
      { title: "Watch for Fatigue", text: "Click a module with crew: the inspector lists who is aboard and for how many orbits. Past the limit they're marked fatigued and their jobs go slower." },
      { title: "Rotate the tired", text: "In the Launches planner, add crew and tick Crew rotation. When they dock, the Crew rotation Decision lists the old crew, most fatigued first: pick who goes home." },
    ],
    // Earth pays once for the projects, so it never has to fly supplies up again (#242): set so the autopilot
    // finishes the chapter in 45 to 60 orbits.
    opening: { spares: 0, fatigue: true, grant: { amount: 450, title: "the self-sufficiency projects" } },
  },
];
