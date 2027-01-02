// Keeps the achievements earned (#418) and tells Steam, where there is one. They're kept with the saved games whether or
// not Steam is there, and Steam is told of them all at each start, so one earned without it is given the next time.
import { achievementsEarned, type Station } from "../sim";
import { bestScores } from "./bests";
import { readList, remember } from "./browserStore";
import { campaignsCompleted } from "./campaignComplete";
import { desktop } from "./desktop";

const KEY = "orbitwright.achievements";

/** Gives what has been earned before now, and returns what to call as the station changes. */
export function keepAchievements(): (station: Station) => void {
  const kept = new Set(readList(KEY).filter((id) => typeof id === "string"));
  const look = (station: Station | null): string[] => {
    const fresh = achievementsEarned(station, { scores: bestScores(), campaigns: campaignsCompleted() }).filter((id) => !kept.has(id));
    for (const id of fresh) kept.add(id);
    if (fresh.length > 0) remember(KEY, JSON.stringify([...kept]));
    return fresh;
  };
  const tell = (ids: string[]): void => {
    if (ids.length > 0) desktop()?.achieved(ids);
  };
  look(null);
  tell([...kept]);
  return (station) => tell(look(station));
}
