// A module's Control centre setting in words (#240), for the inspector.
import { CONTROL_CENTRE, type ModeReading, type RunMode } from "../sim";

const pct = (k: number) => `${k > 1 ? "+" : "−"}${Math.round(Math.abs(k - 1) * 100)}%`;

export const MODE_NAMES: Record<RunMode, string> = { normal: "Normal", boost: "Boost", economy: "Economy" };

/** What each setting does, for its button's title. */
export function modeEffect(mode: RunMode): string {
  if (mode === "normal") return "As built.";
  const m = CONTROL_CENTRE[mode];
  return `Output ${pct(m.output)}, power ${pct(m.draw)}, wear ${pct(m.wear)}.`;
}

/** The line under the buttons: what it runs at, and why it's Normal against its setting. */
export function modeLine(r: ModeReading): { text: string; warn?: boolean } {
  if (r.why && r.set !== "normal") return { text: `Set to ${MODE_NAMES[r.set]}, running at Normal: ${r.why}.`, warn: true };
  if (r.why) return { text: `Can't be set: ${r.why}.`, warn: false };
  return { text: `Running at ${MODE_NAMES[r.running]}. ${modeEffect(r.running)}` };
}
