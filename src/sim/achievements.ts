// Achievements (#418): what the player can be proud of, as agreed on 2027-01-02. Each is read from what a station and
// the player's past results already keep, so a saved game earns on opening what it had earned before there were any.
// The `id` is the name Steam knows it by: once released, never changed or used again.
import { BLOC_IDS } from "./blocs";
import type { CampaignRecord } from "./campaign";
import type { AmbitionId, ChallengeId } from "./content";
import type { Station } from "./station";

/** What outlasts any one saved game: the best score in each challenge won, and the campaigns completed. */
export interface PastResults {
  scores: Partial<Record<ChallengeId, number>>;
  campaigns: Pick<CampaignRecord, "difficulty" | "orbit">[];
}

/** `station` is null with no game open: then only past results count. */
type Earned = (station: Station | null, past: PastResults) => boolean | undefined;

export interface Achievement {
  id: string;
  name: string;
  description: string;
  earned: Earned;
}

/** Night shift in 15 parts or fewer. Read from the score kept at the win, as the station can be changed after it. */
const LEAN_SCORE = 700;

const completed =
  (which: (c: PastResults["campaigns"][number]) => boolean = () => true): Earned =>
  (s, past) =>
    (s?.campaign?.complete && which(s.campaign.complete)) || past.campaigns.some(which);
const afterChapter =
  (chapter: number): Earned =>
  (s, past) =>
    (s?.campaign?.chapter ?? 0) > chapter || past.campaigns.length > 0;
const won =
  (id: ChallengeId): Earned =>
  (s, past) =>
    (s?.challenge?.id === id && s.challenge.outcome === "won") || past.scores[id] !== undefined;
const met =
  (id: AmbitionId): Earned =>
  (s) =>
    s?.campaign?.late?.met.some((m) => m.id === id);

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: "PAYING_ITS_WAY", name: "Paying its way", description: "Finish chapter 1, Seed.", earned: afterChapter(1) },
  { id: "PEER_REVIEWED", name: "Peer reviewed", description: "Finish chapter 2, Science station.", earned: afterChapter(2) },
  { id: "THROUGH_THE_CLOUD", name: "Through the cloud", description: "Finish chapter 3, Open for business.", earned: afterChapter(3) },
  { id: "RUNNING_REPAIRS", name: "Running repairs", description: "Finish chapter 4, Keep it running.", earned: afterChapter(4) },
  { id: "BREAKTHROUGH", name: "Breakthrough", description: "Finish chapter 5, Breakthroughs.", earned: afterChapter(5) },
  { id: "SELF_SUFFICIENT", name: "Self-sufficient", description: "Finish chapter 6 and complete the campaign.", earned: completed() },
  { id: "NO_GOING_BACK", name: "No going back", description: "Complete a campaign on Hard, with its single save.", earned: completed((c) => c.difficulty === "hard") },
  { id: "ALWAYS_IN_SUNLIGHT", name: "Always in sunlight", description: "Complete a campaign in geostationary orbit.", earned: completed((c) => c.orbit === "GEO") },
  { id: "BOTH_SIDES_OF_THE_TABLE", name: "Both sides of the table", description: "Deliver both blocs' Breakthroughs in one campaign.", earned: (s) => BLOC_IDS.every((b) => s?.campaign?.breakthrough?.delivered.includes(b)) },
  { id: "SHAKEDOWN", name: "Shakedown", description: "Win the Shakedown challenge: keep 2 crew aboard for 3 orbits.", earned: won("shakedown") },
  { id: "NIGHT_SHIFT", name: "Night shift", description: "Win the Night shift challenge: keep 4 lab racks working through eclipse.", earned: won("night-shift") },
  { id: "COOL_RUNNING", name: "Cool running", description: "Win the Cool running challenge: 6 lab racks working, every module below 27 °C.", earned: won("cool-running") },
  { id: "SCIENCE_RETURN", name: "Science return", description: "Win the Science return challenge: send 30 GB to Earth within 8 orbits.", earned: won("science-return") },
  { id: "LONG_HAUL", name: "Long haul", description: "Win the Long haul challenge: keep 6 crew aboard for 10 orbits.", earned: won("long-haul") },
  { id: "STATION_KEEPING", name: "Station keeping", description: "Win the Station keeping challenge: 6 crew and 8 lab racks for 10 orbits.", earned: won("station-keeping") },
  { id: "BROADCAST", name: "Broadcast", description: "Win the Broadcast challenge: 2 antennas working and a cool lab for 3 orbits.", earned: won("broadcast") },
  { id: "LESS_IS_MORE", name: "Less is more", description: "Win Night shift with a score of 700 or more.", earned: (_, past) => (past.scores["night-shift"] ?? 0) >= LEAN_SCORE },
  { id: "FULL_HOUSE", name: "Full house", description: "In Free play, have 12 crew aboard at once.", earned: met("full-house") },
  { id: "RESEARCH_CAMPUS", name: "Research campus", description: "In Free play, have lab racks working in 3 labs at once.", earned: met("research-campus") },
  { id: "CUT_THE_CORD", name: "Cut the cord", description: "In Free play, go 100 orbits in a row with no supplies from Earth.", earned: met("cut-the-cord") },
  { id: "EVEN_HAND", name: "Even hand", description: "In Free play, keep both blocs at trusted or better for 20 orbits.", earned: met("even-hand") },
  { id: "WEATHERED_IT", name: "Weathered it", description: "In Free play on Standard or Hard, come through a debris season with no module going offline.", earned: met("weathered-it") },
  { id: "WELL_RESTED", name: "Well rested", description: "In Free play, go 50 orbits with no crew fatigued.", earned: met("well-rested") },
  { id: "FIREHOSE", name: "Firehose", description: "In Free play, send 200 GB to Earth within 10 orbits.", earned: met("firehose") },
  { id: "GRAND_HOTEL", name: "Grand hotel", description: "In Free play, have 8 visitors aboard at once.", earned: met("grand-hotel") },
  { id: "DOWN_IS_OUTWARD", name: "Down is outward", description: "Spin up a Centrifuge ring.", earned: (s) => s?.modules.some((m) => m.type === "centrifuge-ring" && !m.attachment && m.spinUntil === undefined) },
];

/** The achievements earned by this station and the player's past results, by id. */
export const achievementsEarned = (station: Station | null, past: PastResults): string[] => ACHIEVEMENTS.filter((a) => a.earned(station, past)).map((a) => a.id);
