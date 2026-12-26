// The game's settings (#359), each declared once: what it does, what it can be, and what it is until the player
// chooses. They're for every game, so this browser keeps them, never a save. The Settings screen shows them all
// (settingsScreen.ts).
import type { EarthDetail } from "../view/earthPictures";
import { remember, remembered } from "./browserStore";

export interface Setting<T extends string = string> {
  /** What this browser keeps it under. */
  key: string;
  name: string;
  /** What it does, in a line or two. */
  what: string;
  choices: Record<T, string>;
  /** What it is until the player chooses. */
  usual: T;
  /** Set on a slider, whose choices run evenly from the least to the most, instead of side by side. */
  slides?: true;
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

/** How big the words are in the menus and panels (#361). */
export const TEXT_SIZE: Setting<"normal" | "large" | "larger"> = {
  key: "orbitwright.textSize",
  name: "Text size",
  what: "How big the words are, in the menus and in the panels round the station.",
  choices: { normal: "Normal", large: "Large", larger: "Larger" },
  usual: "normal",
};
/** How much moves by itself: what the device asks for, or as little as there can be (#361). */
export const MOTION: Setting<"device" | "reduced"> = {
  key: "orbitwright.motion",
  name: "Motion",
  what: "Reduced: lights don't blink or flash, crew and spacecraft don't drift or glide, and Earth holds still behind the title.",
  choices: { device: "Same as device", reduced: "Reduced" },
  usual: "device",
};

/** How loud a kind of sound is (#374), in per cent. */
const LOUDNESS: Record<string, string> = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [String(i * 10), i === 0 ? "Off" : `${i * 10}%`]));
const volume = (id: string, name: string, what: string, usual: string): Setting => ({ key: `orbitwright.volume${id}`, name, what, choices: LOUDNESS, usual, slides: true });
export const VOLUMES = {
  everything: volume("Everything", "Everything", "How loud the whole game is.", "80"),
  music: volume("Music", "Music", "Music in the game and at the title.", "60"),
  station: volume("Station", "Station", "The rooms on screen when you zoom in, docking, and debris hitting the hull.", "60"),
  signals: volume("Signals", "Alarms and buttons", "The chimes for danger, warnings and news, and the sounds of buttons and building.", "80"),
};
export const MUTE: Setting<OnOff> = {
  key: "orbitwright.mute",
  name: "Mute",
  what: "On: no sound at all. M turns it on and off at any time.",
  choices: ON_OFF,
  usual: "off",
};
export const QUIET_AWAY: Setting<OnOff> = {
  key: "orbitwright.quietAway",
  name: "Silent in the background",
  what: "No sound while you're in another window or tab.",
  choices: ON_OFF,
  usual: "on",
};

/** The groups on the Settings screen. */
export const SETTINGS: Record<string, readonly Setting[]> = {
  Display: [LOOK, EARTH_DETAIL, NAMES],
  Play: [HINTS, PAUSE_FOR_DECISIONS],
  Sound: [VOLUMES.everything, VOLUMES.music, VOLUMES.station, VOLUMES.signals, MUTE, QUIET_AWAY],
  Accessibility: [TEXT_SIZE, MOTION],
};

export function settingNow<T extends string>({ key, choices, usual }: Setting<T>): T {
  const value = remembered(key);
  return value !== null && Object.hasOwn(choices, value) ? (value as T) : usual;
}

export const isOn = (setting: Setting<OnOff>): boolean => settingNow(setting) === "on";

export const choose = <T extends string>({ key }: Setting<T>, value: T): void => remember(key, value);
