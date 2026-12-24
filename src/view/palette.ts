// Schematic / blueprint colours. One colour per network, used everywhere that
// network appears; yellow and red are kept for warnings and nothing else.
// Keep in step with the matching custom properties in style.css.
import type { Level, PatchColour } from "../sim";

/** One colour per network (overlays, inspector, totals, equipment swatches). */
export const network = {
  power: 0x3fd2ff,
  heat: 0xff9446,
  air: 0x4fe3a1,
  water: 0x5a7dff,
  data: 0xc58cff,
};

export const palette = {
  background: 0x0b1a2e,
  gridMinor: 0x16304f,
  gridMajor: 0x1f4470,
  moduleFill: 0x123a63,
  moduleOutline: 0xcfe3ff,
  trussOutline: 0x8fa9c9,
  label: 0xcfe3ff,
  portFree: 0x7fd4ff,
  portJoined: 0xffffff,
  /** A timed wait on a module (docking, hook-up, unloading, handover) filling it. */
  progressFill: 0x7fd4ff,
  /** Docking ports, kept for spacecraft: hot pink, a hue no network or warning uses (amber sat too close to heat). */
  dockingPort: 0xff5fc3,
  hardpointFree: 0x4f78a8,
  /** Placement previews. */
  valid: 0x8be08b,
  invalid: 0xff4d5e,
  selected: 0xffffff,
  ...network,
  // Warning levels, shared by every overlay and status. Nothing else uses these.
  warning: 0xffe14d,
  danger: 0xff4d5e,
  offline: 0x6f8db3,
  // Power overlay states, in warning terms: shedding is a yellow, dark is a red.
  unpowered: 0xff4d5e,
  shedding: 0xffe14d,
};

/** A warning level's colour; `ok` is whatever the context uses when all is well. */
export function levelColour(level: Level, ok: number): number {
  return level === "red" ? palette.danger : level === "yellow" ? palette.warning : ok;
}

/**
 * The reserved colours (#267): what colour means across the game. Networks,
 * the docking ports' pink, the warning yellow and red, and the placement
 * previews. Nothing drawn for looks may use them or come near them.
 */
export const reserved = {
  networks: Object.values(network),
  docking: [palette.dockingPort],
  warnings: [palette.warning, palette.danger],
  previews: [palette.valid, palette.invalid],
};

/** Every reserved colour in one list. */
export const reservedColours: readonly number[] = [...reserved.networks, ...reserved.docking, ...reserved.warnings, ...reserved.previews];

/**
 * The station as hardware in the Illustrated look (#268): off-white thermal
 * blankets, cool greys and dark steel, glass, and the lights behind it. Kept
 * clear of every reserved colour.
 */
export const hardware = {
  /** Thermal blanket: the hull of a pressurised module. */
  blanket: 0xe2dfd6,
  /** The blanket's seams and shading. */
  blanketShade: 0xb3b0a8,
  /** Fittings: handrails, hatches, tanks, lattice. */
  grey: 0x9aa3ad,
  /** Collars, cabinets, crates and frames. */
  steel: 0x434b55,
  /** Window glass, unlit. */
  glass: 0x26384c,
  /** A window lit from inside: warm white, far from the warning yellow. */
  windowLight: 0xf1ead8,
  /** The glazing of a Greenhouse, lit by its grow lights: a muted violet clear of the docking pink and the data violet. */
  growGlow: 0xb86fb0,
  /** Solar cells (#269): deep navy, darker than the power network's cyan and the water network's blue. */
  solarCell: 0x22365e,
  /** Solar cells in Eclipse: all but black. */
  solarDark: 0x0e1522,
  /** Radiator panels: white, to shed heat. */
  radiatorPanel: 0xeef1f4,
  /** A radiator dumping heat: a soft warm glow, kept clear of the heat network's orange and the warnings. */
  radiatorGlow: 0xf2a98c,
  /** The faces of racks and boxes inside a module. */
  rackFace: 0x2c333c,
  /** The light on a running rack or box: a pale mint, far from the air network's green. */
  rackLight: 0xc8ecdc,
  /** Crew (#270, #336): their tops, a blue-grey that shows on every room's floor, and trousers; and people's skin and hair. */
  crewClothes: 0x9ab0c8,
  crewTrousers: 0x3b4756,
  skins: [0xf0c8a4, 0xd9a57f, 0xc48e62, 0x8d5a3c, 0x5c3a28],
  hairs: [0x2a211d, 0x5a3a28, 0x8a4326, 0xb8893a, 0x8b8f96],
  /** Crew shoulder patches by role: white before roles run, then teal for scientists and rust for engineers. */
  patchGeneral: 0xf4f6f8,
  patchScientist: 0x0f8f8c,
  patchEngineer: 0xb8611f,
  /** Visitors and tourists: khaki, not the crew's blue. */
  civilian: 0xd6c27c,
  civilianTrousers: 0x6a5c42,
  /** A spacesuit, its gold visor, and the stripes on one of each pair: a brick red, clear of the warnings' (#337). */
  spacesuit: 0xf2f3f1,
  visor: 0xa7682c,
  suitStripe: 0xb5483c,
  /** Inside a module cut open (#270): its deck and panel lines, the warm light in its rooms, bunks, and the Greenhouse's leaves. */
  deck: 0x39434f,
  deckLine: 0x4a5663,
  roomLight: 0xffdcb8,
  bunk: 0x6b7f96,
  pillow: 0xd8dee6,
  leaf: 0x3f6b45,
  /** What the rooms are fitted out with (#331, #332): pale panels, cloth and straps, pouches and tools, and glass with a light behind it. */
  panel: 0xd9dcde,
  cloth: 0xd8cfbd,
  strap: 0x4a5663,
  rail: 0x4f7296,
  brick: 0x9c5046,
  ochre: 0xc2a878,
  moss: 0x6f8a5a,
  mauve: 0x8a6a9a,
  leafBright: 0x7f9a58,
  water: 0x8ea0b8,
  fan: 0xb9d6c9,
  screen: 0x1d242d,
  screenText: 0xa9d9cc,
  /** Grime and scuffs on worn hulls and equipment (#272). */
  grime: 0x5e564a,
  /** The dark line round hulls, walls, objects and crew (#326). */
  ink: 0x1b212a,
  /** Each kind of room's floor (#329), told apart at a glance: see `moduleLook`. */
  roomLiving: 0xb88d68,
  roomScience: 0xc3cbce,
  roomPlumbing: 0x64747a,
  roomGrowing: 0x5c7a50,
  roomMaking: 0x8d6257,
  roomArrivals: 0x80568a,
  roomAirlock: 0x474f5a,
  roomFabric: 0xcfc4a4,
  roomPlain: 0x8b8f94,
  /** A Module badge's plate, the same by day and night (#330). */
  badge: 0xf6f3ea,
  /** Label plates. */
  plate: 0x1c242e,
  plateText: 0xd6dde6,
};

/**
 * Damage in the Illustrated look (#272): fire and sparks in the warning
 * colours, and smoke, mist and soot in greys that mean nothing else.
 */
export const damage = {
  flame: palette.danger,
  flameCore: palette.warning,
  spark: palette.warning,
  smoke: 0x8d9094,
  mist: 0xf4f6f8,
  soot: 0x14130f,
};

/** Blends two colours: `t` of the way from a to b. */
export function blend(a: number, b: number, t: number): number {
  const ch = (c: number, k: number) => (c >> k) & 0xff;
  const mix = (k: number) => Math.round(ch(a, k) + (ch(b, k) - ch(a, k)) * t);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

/** The colours a Mission patch can use (#296), by the names in sim/mission.ts: clear of every reserved colour, and told apart from each other. */
export const patchColours: Record<PatchColour, number> = {
  navy: 0x22365e,
  black: 0x0c0f14,
  forest: 0x3f6b45,
  maroon: 0x7a2438,
  plum: 0x6b3f78,
  teal: 0x0f8f8c,
  rust: 0xb8611f,
  sand: 0xd9c7a0,
  sky: 0xa9bdd2,
  white: 0xf6f7f5,
};

/** What's behind the station in the Illustrated look (#267): kept clear of every reserved colour. */
export const backdropColours = {
  space: 0x03070f,
  /** The thin blue air along Earth's limb, and the haze towards it. */
  limb: 0x8aa9cc,
  /** City lights: a pale warm white, far from the warning yellow. */
  city: 0xf4e7cf,
};

/** How close a colour drawn for a look may come to a reserved colour, in RGB distance (#267, #268). */
export const LOOK_DISTANCE = 60;

/** How far apart two colours are, in RGB. */
export function colourDistance(a: number, b: number): number {
  const channel = (c: number, shift: number) => (c >> shift) & 0xff;
  return Math.hypot(channel(a, 16) - channel(b, 16), channel(a, 8) - channel(b, 8), channel(a, 0) - channel(b, 0));
}

