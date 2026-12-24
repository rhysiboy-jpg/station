// The Look settings (#267): how the game is drawn, Illustrated or Schematic,
// whether module labels show, and how much detail Earth is drawn with (#288). Per-browser conveniences like Show hints,
// so they live in local storage, never in saves.
import type { EarthDetail } from "../view/backdropView";

export type Look = "illustrated" | "schematic";

const LOOK_KEY = "orbitwright.look";
const LABELS_KEY = "orbitwright.labels";
const EARTH_KEY = "orbitwright.earthDetail";

/** High: Earth at the screen's full pixel density. Low: at half size, for slower graphics. */
export type { EarthDetail };

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the setting lasts for this visit only.
  }
}

/** The look chosen in this browser: Illustrated unless Schematic was picked. */
export function lookSetting(): Look {
  return read(LOOK_KEY) === "schematic" ? "schematic" : "illustrated";
}

export function setLookSetting(look: Look): void {
  write(LOOK_KEY, look);
}

/** Whether module labels show (when the zoom allows them): on unless turned off. */
export function labelsSetting(): boolean {
  return read(LABELS_KEY) !== "off";
}

export function setLabelsSetting(on: boolean): void {
  write(LABELS_KEY, on ? "on" : "off");
}

/** How much detail Earth is drawn with: High unless Low was picked. */
export function earthDetailSetting(): EarthDetail {
  return read(EARTH_KEY) === "low" ? "low" : "high";
}

export function setEarthDetailSetting(detail: EarthDetail): void {
  write(EARTH_KEY, detail);
}
