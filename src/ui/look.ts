// The Look settings (#267): how the game is drawn, Illustrated or Schematic,
// whether every module's name always shows (#330), and how much detail Earth is drawn with (#288). Per-browser conveniences like Show hints,
// so they live in local storage, never in saves.
import type { EarthDetail } from "../view/earthPictures";
import { readStored, writeStored } from "./browserStore";

export type Look = "illustrated" | "schematic";

const LOOK_KEY = "orbitwright.look";
const NAMES_KEY = "orbitwright.names";
const EARTH_KEY = "orbitwright.earthDetail";

/** High: Earth at the screen's full pixel density. Low: at half size, for slower graphics. */
export type { EarthDetail };

/** The look chosen in this browser: Illustrated unless Schematic was picked. */
export function lookSetting(): Look {
  return readStored(LOOK_KEY) === "schematic" ? "schematic" : "illustrated";
}

export function setLookSetting(look: Look): void {
  writeStored(LOOK_KEY, look);
}

/** Whether every module's name always shows (when the zoom allows it), rather than only when it's pointed at or selected: off unless turned on. */
export function namesSetting(): boolean {
  return readStored(NAMES_KEY) === "on";
}

export function setNamesSetting(on: boolean): void {
  writeStored(NAMES_KEY, on ? "on" : "off");
}

/** How much detail Earth is drawn with: High unless Low was picked. */
export function earthDetailSetting(): EarthDetail {
  return readStored(EARTH_KEY) === "low" ? "low" : "high";
}

export function setEarthDetailSetting(detail: EarthDetail): void {
  writeStored(EARTH_KEY, detail);
}
