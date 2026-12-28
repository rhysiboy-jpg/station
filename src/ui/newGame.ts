// A new game before it starts (#358): what its three steps choose, and what each choice means in words. The words come
// from the numbers the simulation runs on, so they can't promise what it doesn't do. Pure: the page's half is
// newGameScreens.ts.
import { createCampaign, createStation, DIFFICULTIES, hasEclipse, launchWindowOrbits, ORBITS, withMission, type Difficulty, type MissionPatch, type OrbitType, type Station } from "../sim";
import { lower, plural, upper } from "./words";

export type Mode = "campaign" | "sandbox";

export interface NewGame {
  mode: Mode;
  /** Each mode keeps its own, so trying the other and coming back loses nothing. */
  difficulty: Record<Mode, Difficulty>;
  /** Where a campaign flies. The Sandbox is always in low Earth orbit. */
  orbit: OrbitType;
}

/** What's chosen before the player changes anything. The mission's name and patch come ready-made too (missionPatch.ts). */
export const READY_MADE: NewGame = { mode: "campaign", difficulty: { campaign: "standard", sandbox: "standard" }, orbit: "LEO" };

/** The difficulties each mode offers. Easy is all about money and debris, which the Sandbox hasn't got. */
export const DIFFICULTIES_IN: Record<Mode, readonly Difficulty[]> = { campaign: ["easy", "standard", "hard"], sandbox: ["standard", "hard"] };

/** Words for being over the usual, or under it, or none. */
const against = (value: number, usual: number, over: string, under: string): string[] => (value > usual ? [over] : value < usual ? [under] : []);
/** A sentence of a few things that are each true. */
const sentence = (parts: string[]): string => (parts.length === 0 ? "" : `${upper(parts.length > 2 ? `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}` : parts.join(" and "))}.`);

/** What a difficulty changes, against Standard. */
export function difficultyEffects(mode: Mode, difficulty: Difficulty): string {
  const level = DIFFICULTIES[difficulty];
  const usual = DIFFICULTIES.standard;
  const time = against(level.offlineAfterTicks, usual.offlineAfterTicks, "you have more time to fix a failing module", "you have less time to fix a failing module");
  if (mode === "sandbox") return `An offline module ${level.offlineCutsNetworks ? "cuts" : "doesn't cut"} the power, heat, air and water running through it. ${sentence(time)}`.trim();
  if (difficulty === "standard") return "The game as it was designed. Pick this for your first station.";
  const launches = [...against(level.launchPrice, usual.launchPrice, "cost more", "cost less"), ...against(level.launchWindowOrbits, usual.launchWindowOrbits, "come less often", "come more often")];
  const money = [
    ...against(level.funding, usual.funding, "you earn more", "you earn less"),
    ...(launches.length > 0 ? [`launches ${launches.join(" and ")}`] : []),
    ...against(level.interestFade, usual.interestFade, "public interest fades sooner", "public interest lasts longer"),
    ...time,
  ];
  const damage = [level.debris, level.failures, level.bursts];
  const spared = [...(damage.every((d) => d === 0) ? ["debris never hits", "equipment never fails"] : []), ...(level.worldEvents ? [] : ["no world events happen"])];
  const worse = [...(damage.every((d) => d > 1) ? ["damage is more common"] : []), ...(level.offlineCutsNetworks ? ["an offline module cuts the power, air and water running through it"] : [])];
  return [
    sentence(money),
    spared.length > 0 ? `After the first lessons, ${lower(sentence(spared))}` : "",
    worse.length > 0 ? `${upper(worse.join(", and "))}.` : "",
    level.singleSave ? "You get one save, so you can't go back, and you can't export it until you finish." : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const times = (n: number): string => (n === 2 ? "twice" : `${n} times`);

/** What flying there means, on this difficulty. */
export function orbitEffects(orbit: OrbitType, difficulty: Difficulty): string {
  const windows = plural(launchWindowOrbits({ difficulty, orbit }), "orbit");
  if (hasEclipse({ orbit })) return `You pass through Earth's shadow on every orbit, so you'll need batteries. You can launch every ${windows}.`;
  const { launchPrice, startingMoney } = ORBITS[orbit];
  return (
    `Your station is always in sunlight. Launches cost ${times(launchPrice)} as much and come every ${windows}, but you start with ${times(startingMoney)} the money. ` +
    `Crew tire sooner and radiators shed less heat. There's less debris, and you can win relay contracts.`
  );
}

/** What has been chosen, in a line: "Campaign · Standard · Low Earth orbit". */
export const gameChosen = ({ mode, difficulty, orbit }: NewGame): string =>
  [mode === "campaign" ? "Campaign" : "Sandbox", DIFFICULTIES[difficulty[mode]].name, ...(mode === "campaign" ? [upper(ORBITS[orbit].name)] : [])].join(" · ");

/** The station a new game starts with. What a campaign brings comes from its seed. */
export function started({ mode, difficulty, orbit }: NewGame, mission: MissionPatch, seed: number): Station {
  return withMission(mode === "campaign" ? createCampaign(seed, difficulty.campaign, orbit) : { ...createStation(), difficulty: difficulty.sandbox }, mission);
}
