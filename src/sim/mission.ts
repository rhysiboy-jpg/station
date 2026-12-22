// The mission's name and patch (#296): what the player calls their game, and
// the emblem it flies under. Data only: src/view/patchArt.ts draws it, and no
// rule of the simulation reads it.
import { randomStream } from "./random";
import { checked, fail, oneOf, optional, shape, text, type Reader } from "./schema";
import type { Station } from "./station";

/** Each shape a Mission patch can be, and its name. */
export const PATCH_SHAPES = {
  round: "Round",
  shield: "Shield",
  hexagon: "Hexagon",
  diamond: "Diamond",
  arch: "Arch",
  oval: "Oval",
} as const;
export type PatchShape = keyof typeof PATCH_SHAPES;

/** Each symbol on a Mission patch, and its name. All our own: no agency's or company's. */
export const PATCH_SYMBOLS = {
  star: "Star",
  planet: "Ringed planet",
  rocket: "Rocket",
  comet: "Comet",
  sunrise: "Sunrise",
  seedling: "Seedling",
  summit: "Summit",
  wings: "Solar wings",
} as const;
export type PatchSymbol = keyof typeof PATCH_SYMBOLS;

/** Each colour a Mission patch can use, and its name. What they look like is the palette's. */
export const PATCH_COLOURS = {
  navy: "Navy",
  black: "Black",
  forest: "Forest green",
  maroon: "Maroon",
  plum: "Plum",
  teal: "Teal",
  rust: "Rust",
  sand: "Sand",
  sky: "Pale blue",
  white: "White",
} as const;
export type PatchColour = keyof typeof PATCH_COLOURS;

/** Where a patch's colours go: two always, and the trim if there's a third. */
export type PatchRole = "ground" | "symbolColour" | "trim";

export interface MissionPatch {
  /** The mission's name, as the player typed it, tidied. */
  name: string;
  shape: PatchShape;
  symbol: PatchSymbol;
  /** The background. */
  ground: PatchColour;
  symbolColour: PatchColour;
  /** The border and the symbol's details; left out, they take the symbol's colour. */
  trim?: PatchColour;
}

/** The longest a mission's name can be, in characters. */
export const MISSION_NAME_MAX = 32;

/** Names for ready-made missions, a first word with a second. */
const FIRST = ["Quiet", "Northern", "Long", "Bright", "Second", "Patient", "Distant", "Open"] as const;
const SECOND = ["Harbour", "Lantern", "Meadow", "Compass", "Orchard", "Causeway", "Kite", "Ferry"] as const;
/** Ready-made patches put a light symbol and a brighter trim on a dark background, so both always stand out. */
const DARK: readonly PatchColour[] = ["navy", "black", "forest", "maroon", "plum"];
const LIGHT: readonly PatchColour[] = ["white", "sky", "sand"];
const TRIMS: readonly PatchColour[] = [...LIGHT, "teal", "rust"];

const keys = <T extends string>(named: Record<T, string>) => Object.keys(named) as T[];

/** A ready-made mission from any number: the same number always gives the same one. */
export function readyMission(seed: number): MissionPatch {
  const { draw } = randomStream(seed >>> 0);
  const pick = <T>(from: readonly T[]): T => from[Math.floor(draw() * from.length)] as T;
  const name = `${pick(FIRST)} ${pick(SECOND)}`;
  const ground = pick(DARK);
  const symbolColour = pick(LIGHT);
  return {
    name,
    shape: pick(keys(PATCH_SHAPES)),
    symbol: pick(keys(PATCH_SYMBOLS)),
    ground,
    symbolColour,
    trim: pick(TRIMS.filter((c) => c !== symbolColour)),
  };
}

/**
 * A mission's name as the game keeps it: spaces tidied, cut to length, and
 * without angle brackets or control characters, which a save may not hold.
 * Empty if nothing is left.
 */
export function tidyMissionName(name: string): string {
  const plain = name.replace(/\s+/g, " ").replace(/[<>\p{C}]/gu, "").trim();
  return Array.from(plain).slice(0, MISSION_NAME_MAX).join("").trim();
}

/** The patch with one colour changed. No two are ever the same: a role that had the new colour takes the old one. */
export function withPatchColour(patch: MissionPatch, role: PatchRole, colour: PatchColour | undefined): MissionPatch {
  if (colour === undefined) {
    if (role !== "trim") return patch;
    const { trim: _trim, ...rest } = patch;
    return rest;
  }
  const old = patch[role];
  const next: MissionPatch = { ...patch, [role]: colour };
  for (const other of ["ground", "symbolColour", "trim"] as const) {
    if (other === role || patch[other] !== colour) continue;
    if (old !== undefined) next[other] = old;
    // A new trim in a colour already in use has no old colour to swap in.
    else return patch;
  }
  return next;
}

/** The station under this mission's name and patch. Nothing else about it changes. */
export function withMission(station: Station, mission: MissionPatch): Station {
  return { ...station, mission: { ...mission, name: tidyMissionName(mission.name) || station.mission.name } };
}

const colour = oneOf(...keys(PATCH_COLOURS));

/** Reads a mission from a save. */
export const readMission: Reader<MissionPatch> = checked(
  shape<MissionPatch>({
    name: (value, field) => tidyMissionName(text(value, field)) || fail(`Part of the save is broken: ${field} is empty.`),
    shape: oneOf(...keys(PATCH_SHAPES)),
    symbol: oneOf(...keys(PATCH_SYMBOLS)),
    ground: colour,
    symbolColour: colour,
    trim: optional(colour) as Reader<PatchColour>,
  }),
  (m) => (m.ground === m.symbolColour || m.trim === m.ground || m.trim === m.symbolColour ? "uses a colour twice" : null),
);
