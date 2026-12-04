// When something goes wrong at speed (#164): equipment failing, a leak
// opening or debris damaging something drops the game to 1×. Only ever
// slower: it never unpauses and never speeds up.
import type { Station } from "../sim";

export type Alarm = "slow";

/** What changed between two moments that should slow the game: new damage, or a new leak. */
export function alarmBetween(before: Station, after: Station): Alarm | null {
  if (after.damaged.some((key) => !before.damaged.includes(key))) return "slow";
  if (after.leaks.some((l) => !before.leaks.some((b) => b.moduleId === l.moduleId))) return "slow";
  return null;
}

/** The speed to play at after an alarm: 1× if faster, otherwise as it was (paused stays paused). */
export function speedAfter(alarm: Alarm | null, speed: number): number {
  return alarm === "slow" && speed > 1 ? 1 : speed;
}
