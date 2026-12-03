// Standing (#74): how each sponsor regards the station. Campaign only.
import { STANDING } from "./content";

/**
 * Standing with a sponsor moved a level up or down, within new to favoured,
 * and news when it changes.
 */
export function shiftStanding(standing: Record<string, number>, sponsor: string, by: 1 | -1): { standing: Record<string, number>; news: string | null } {
  const was = standing[sponsor] ?? 0;
  const now = Math.min(STANDING.levels.length - 1, Math.max(0, was + by));
  if (now === was) return { standing, news: null };
  return {
    standing: { ...standing, [sponsor]: now },
    news: now > was ? `${sponsor} now counts the station as ${STANDING.levels[now]}: bigger offers, better paid.` : `${sponsor} trusts the station less after that.`,
  };
}
