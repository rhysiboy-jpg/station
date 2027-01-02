// Personal best scores per challenge. A per-player convenience, so it lives
// in this browser's local storage, or for this visit alone if that's blocked.
import { SCORE, type ChallengeId, type ChallengeScore } from "../sim";
import { readRecord, remember } from "./browserStore";

const KEY = "orbitwright.bests";

const read = () => readRecord(KEY) as Partial<Record<ChallengeId, number>>;

export function bestFor(id: ChallengeId): number | undefined {
  const best = read()[id];
  return typeof best === "number" ? best : undefined;
}

/** Every personal best, by challenge: each is a challenge won. */
export const bestScores = (): Partial<Record<ChallengeId, number>> => Object.fromEntries(Object.entries(read()).filter(([, best]) => typeof best === "number"));

/** Records a score. Returns true if it beats the previous best (or is the first). */
export function recordScore(id: ChallengeId, score: ChallengeScore): boolean {
  const bests = read();
  const previous = bests[id];
  if (previous !== undefined && previous >= score.points) return false;
  bests[id] = score.points;
  // Storage blocked: still a best for this visit.
  remember(KEY, JSON.stringify(bests));
  return true;
}

/** "960 = 1,000 − 2 parts × 20", with the time cost for goal challenges. */
export function scoreBreakdown(score: ChallengeScore, timed: boolean): string {
  const parts = `${score.parts} part${score.parts === 1 ? "" : "s"} × ${SCORE.perPart}`;
  const time = timed ? ` − ${score.orbits.toFixed(1)} orbits × ${SCORE.perOrbitForGoals}` : "";
  return `${score.points} points = ${SCORE.base.toLocaleString("en")} − ${parts}${time}${score.points === SCORE.minimum ? ` (the minimum is ${SCORE.minimum})` : ""}`;
}
