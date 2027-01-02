// The game's settings (#359), each declared once: what it does, what it can be, and what it is until the player
// chooses. They're for every game, so this browser keeps them, never a save. The Settings screen shows them all
// (settingsScreen.ts).
import type { EarthDetail } from "../view/earthPictures";
import { remember, remembered } from "./browserStore";
import { desktop } from "./desktop";

export interface Setting<T extends string = string> {
  /** What this browser keeps it under. */
  key: string;
  name: string;
  /** What it does in the game, in a line or two: for each choice, or for the whole of a slider. */
  what: string | Readonly<Record<T, string>>;
  choices: Record<T, string>;
  /** What it is until the player chooses. */
  usual: T;
  /** Set on a slider, whose choices run evenly from the least to the most, instead of side by side. */
  slides?: true;
}

export type OnOff = "on" | "off";
const ON_OFF: Record<OnOff, string> = { on: "On", off: "Off" };

/** Whether the desktop version fills the screen (#406). desktop/window.ts reads it too, to open the same way. */
export const SCREEN: Setting<"window" | "fullscreen"> = {
  key: "orbitwright.screen",
  name: "Screen",
  what: {
    window: "The game is in a window you can move and resize. Alt+Enter switches to fullscreen.",
    fullscreen: "The game fills the screen. Alt+Enter switches to a window.",
  },
  choices: { window: "Window", fullscreen: "Fullscreen" },
  usual: "window",
};
/** How the game is drawn (#267). */
export type Look = "illustrated" | "schematic";
export const LOOK: Setting<Look> = {
  key: "orbitwright.look",
  name: "Look",
  what: {
    illustrated: "Shows your station above Earth. The grid appears while you build.",
    schematic: "Shows your station as a blueprint on a plain grid. This runs faster on older computers.",
  },
  choices: { illustrated: "Illustrated", schematic: "Schematic" },
  usual: "illustrated",
};
/** How much detail Earth is drawn with (#288). */
export const EARTH_DETAIL: Setting<EarthDetail> = {
  key: "orbitwright.earthDetail",
  name: "Earth detail",
  what: {
    high: "Earth is as sharp as your screen allows.",
    low: "Earth looks softer. Try this if the game runs slowly.",
  },
  choices: { high: "High", low: "Low" },
  usual: "high",
};
/** Whether every module's name shows, when the zoom allows it, or only those pointed at or selected (#330). */
export const NAMES: Setting<OnOff> = {
  key: "orbitwright.names",
  name: "Always show names",
  what: {
    on: "Names stay on every module when you zoom in.",
    off: "A module's name appears when you point at it or select it.",
  },
  choices: ON_OFF,
  usual: "off",
};
export const HINTS: Setting<OnOff> = {
  key: "orbitwright.hints",
  name: "Hints",
  what: {
    on: "Mission control guides you step by step. If you can't do something, a note tells you why.",
    off: "No step-by-step guide and no notes.",
  },
  choices: ON_OFF,
  usual: "on",
};
/** Whether Decisions pause the clock (#91). */
export const PAUSE_FOR_DECISIONS: Setting<OnOff> = {
  key: "orbitwright.pauseDecisions",
  name: "Pause for decisions",
  what: {
    on: "The campaign pauses until you decide, for example when a spacecraft is ready to dock.",
    off: "The clock keeps running while a decision waits for you.",
  },
  choices: ON_OFF,
  usual: "on",
};

/** How big the words are in the menus and panels (#361). */
export const TEXT_SIZE: Setting<"normal" | "large" | "larger"> = {
  key: "orbitwright.textSize",
  name: "Text size",
  what: {
    normal: "Standard text in the menus and during play.",
    large: "Text is 15% larger, in the menus and during play.",
    larger: "Text is 30% larger, in the menus and during play.",
  },
  choices: { normal: "Normal", large: "Large", larger: "Larger" },
  usual: "normal",
};
/** How much moves by itself: what the device asks for, or as little as there can be (#361). */
export const MOTION: Setting<"device" | "reduced"> = {
  key: "orbitwright.motion",
  name: "Motion",
  what: {
    device: "Follows the motion setting on your computer.",
    reduced: "Lights don't blink, crew and spacecraft don't glide, and Earth stays still on the title screen.",
  },
  choices: { device: "Same as device", reduced: "Reduced" },
  usual: "device",
};

/** How loud a kind of sound is (#374), in per cent. */
const LOUDNESS: Record<string, string> = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [String(i * 10), i === 0 ? "Off" : `${i * 10}%`]));
const volume = (id: string, name: string, what: string, usual: string): Setting => ({ key: `orbitwright.volume${id}`, name, what, choices: LOUDNESS, usual, slides: true });
export const VOLUMES = {
  everything: volume("Everything", "Everything", "Volume of the whole game.", "80"),
  music: volume("Music", "Music", "Volume of the music, on the title screen and during play.", "60"),
  station: volume("Station", "Station", "Volume of the station itself: its rooms when you zoom in, spacecraft docking, and debris hitting the hull.", "60"),
  signals: volume("Signals", "Alarms and buttons", "Volume of alarms, news chimes, buttons and building.", "80"),
};
export const MUTE: Setting<OnOff> = {
  key: "orbitwright.mute",
  name: "Mute",
  what: {
    on: "All sound is off. You can also press M.",
    off: "Sound is on. Press M to mute it.",
  },
  choices: ON_OFF,
  usual: "off",
};
export const QUIET_AWAY: Setting<OnOff> = {
  key: "orbitwright.quietAway",
  name: "Silent in the background",
  what: {
    on: "Sound stops when you switch to another window or tab.",
    off: "Sound carries on when you switch to another window or tab.",
  },
  choices: ON_OFF,
  usual: "on",
};

/** The groups on the Settings screen. A browser has its own way to fill the screen, so only the desktop version asks. */
export const SETTINGS: Readonly<Record<"Display" | "Play" | "Accessibility" | "Sound", readonly Setting[]>> = {
  Display: [...(desktop() ? [SCREEN] : []), LOOK, EARTH_DETAIL, NAMES],
  Play: [HINTS, PAUSE_FOR_DECISIONS],
  Accessibility: [TEXT_SIZE, MOTION],
  Sound: [VOLUMES.everything, VOLUMES.music, VOLUMES.station, VOLUMES.signals, MUTE, QUIET_AWAY],
};
/** How the groups stand side by side: as even as they can be, so they all show at once on a small screen. */
export const SETTINGS_COLUMNS: readonly (readonly (keyof typeof SETTINGS)[])[] = desktop() ? [["Display", "Play"], ["Accessibility", "Sound"]] : [["Display", "Play", "Accessibility"], ["Sound"]];

export function settingNow<T extends string>({ key, choices, usual }: Setting<T>): T {
  const value = remembered(key);
  return value !== null && Object.hasOwn(choices, value) ? (value as T) : usual;
}

export const isOn = (setting: Setting<OnOff>): boolean => settingNow(setting) === "on";

export const choose = <T extends string>({ key }: Setting<T>, value: T): void => remember(key, value);
