// The game's settings (#359), each declared once: what it does, what it can be, and what it is until the player
// chooses. They're for every game, so this browser keeps them, never a save. The Settings screen shows them all
// (settingsScreen.ts).
import type { EarthDetail } from "../view/earthPictures";
import { readStored, writeStored } from "./browserStore";

export interface Setting<T extends string = string> {
  /** What this browser keeps it under. */
  key: string;
  name: string;
  /** What it does, in a line or two. */
  what: string;
  choices: Record<T, string>;
  /** What it is until the player chooses. */
  usual: T;
}

export type OnOff = "on" | "off";
const ON_OFF: Record<OnOff, string> = { on: "On", off: "Off" };

/** How the game is drawn (#267). */
export type Look = "illustrated" | "schematic";
export const LOOK: Setting<Look> = {
  key: "orbitwright.look",
  name: "Look",
  what: "Illustrated: Earth behind the station, and the grid only while building. Schematic: the plain grid, always.",
  choices: { illustrated: "Illustrated", schematic: "Schematic" },
  usual: "illustrated",
};
/** How much detail Earth is drawn with (#288). */
export const EARTH_DETAIL: Setting<EarthDetail> = {
  key: "orbitwright.earthDetail",
  name: "Earth detail",
  what: "High: Earth at your screen's full sharpness. Low: at half size, for slower graphics.",
  choices: { high: "High", low: "Low" },
  usual: "high",
};
/** Whether every module's name shows, when the zoom allows it, or only those pointed at or selected (#330). */
export const NAMES: Setting<OnOff> = {
  key: "orbitwright.names",
  name: "Always show names",
  what: "Every module's name on the station, once zoomed in far enough to read it. Off: only the one you point at or select.",
  choices: ON_OFF,
  usual: "off",
};
export const HINTS: Setting<OnOff> = {
  key: "orbitwright.hints",
  name: "Hints",
  what: "A note beside what you tried when it can't be done, saying why and what to try, and mission control's guided steps.",
  choices: ON_OFF,
  usual: "on",
};
/** Whether Decisions pause the clock (#91). */
export const PAUSE_FOR_DECISIONS: Setting<OnOff> = {
  key: "orbitwright.pauseDecisions",
  name: "Pause for decisions",
  what: "The Campaign waits when something needs your choice, such as a docking or new crew, then goes on at its earlier speed.",
  choices: ON_OFF,
  usual: "on",
};

/** The groups on the Settings screen. */
export const SETTINGS: Record<string, readonly Setting[]> = {
  Display: [LOOK, EARTH_DETAIL, NAMES],
  Play: [HINTS, PAUSE_FOR_DECISIONS],
};

/** What was chosen this visit: it holds even if the browser won't keep it. */
const chosen = new Map<string, string>();

export function settingNow<T extends string>({ key, choices, usual }: Setting<T>): T {
  const value = chosen.get(key) ?? readStored(key);
  return value !== null && Object.hasOwn(choices, value) ? (value as T) : usual;
}

export const isOn = (setting: Setting<OnOff>): boolean => settingNow(setting) === "on";

export function choose<T extends string>({ key }: Setting<T>, value: T): void {
  chosen.set(key, value);
  writeStored(key, value);
}
