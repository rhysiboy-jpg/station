// A new game before it starts (#358): what its three steps choose, and what each choice means in words. The words come
// from the numbers the simulation runs on, so they can't promise what it doesn't do. Pure: the page's half is
// newGameScreens.ts.
import { createCampaign, createStation, DIFFICULTIES, hasEclipse, launchWindowOrbits, ORBITS, withMission, type Difficulty, type MissionPatch, type OrbitType, type Station } from "../sim";
import { plural, upper } from "./words";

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

/** A word for being over the usual, or under it, or none. */
const against = (value: number, usual: number, over: string, under: string): string[] => (value > usual ? [over] : value < usual ? [under] : []);
const listed = (words: string[]): string => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? ""));

/** What a difficulty changes, a line for each effect, against Standard. */
export function difficultyEffects(mode: Mode, difficulty: Difficulty): string[] {
  const level = DIFFICULTIES[difficulty];
  const usual = DIFFICULTIES.standard;
  const warnings = against(level.offlineAfterTicks, usual.offlineAfterTicks, "Longer", "Shorter").map((w) => `${w} warnings before trouble`);
  const cuts = "Offline modules cut their networks";
  if (mode === "sandbox") return [level.offlineCutsNetworks ? cuts : "Offline modules still pass power, heat, air and water through", ...warnings];
  if (difficulty === "standard") return ["The campaign as designed", "Best for a first game"];
  const launches = [...against(level.launchPrice, usual.launchPrice, "dearer", "cheaper"), ...against(level.launchWindowOrbits, usual.launchWindowOrbits, "rarer", "more frequent")];
  const money = [...against(level.funding, usual.funding, "more funding", "less funding"), ...(launches.length > 0 ? [`${listed(launches)} launches`] : [])];
  const more = [...against(level.debris, usual.debris, "debris", ""), ...against(level.failures, usual.failures, "failures", ""), ...against(level.bursts, usual.bursts, "bursts", "")].filter(Boolean);
  return [
    ...(money.length > 0 ? [upper(money.join(", "))] : []),
    ...against(level.interestFade, usual.interestFade, "Public interest fades faster", "Public interest fades slower"),
    ...warnings,
    ...(level.debris === 0 && level.failures === 0 && level.bursts === 0 ? ["No debris strikes or failures after the first lessons"] : []),
    ...(more.length > 0 ? [`More ${listed(more)}`] : []),
    ...(level.worldEvents ? [] : ["No troubling world events"]),
    ...(level.offlineCutsNetworks ? [cuts] : []),
    ...(level.singleSave ? ["One save: no going back, and no Export until the end"] : []),
  ];
}

const times = (n: number): string => (n === 2 ? "twice" : `${n} times`);

/** What flying there means, on this difficulty. */
export function orbitEffects(orbit: OrbitType, difficulty: Difficulty): string {
  const windows = plural(launchWindowOrbits({ difficulty, orbit }), "orbit");
  if (hasEclipse({ orbit })) return `Launches every ${windows}, and an eclipse every orbit.`;
  const { launchPrice, startingMoney } = ORBITS[orbit];
  return (
    `Always in sunlight. Launches cost ${times(launchPrice)} as much, every ${windows}, with ${times(startingMoney)} the money to start. ` +
    `Less debris, and relay contracts; but crew tire faster and radiators do less.`
  );
}

/** What has been chosen, in a line: "Campaign · Standard · Low Earth orbit". */
export const gameChosen = ({ mode, difficulty, orbit }: NewGame): string =>
  [mode === "campaign" ? "Campaign" : "Sandbox", DIFFICULTIES[difficulty[mode]].name, ...(mode === "campaign" ? [upper(ORBITS[orbit].name)] : [])].join(" · ");

/** The station a new game starts with. What a campaign brings comes from its seed. */
export function started({ mode, difficulty, orbit }: NewGame, mission: MissionPatch, seed: number): Station {
  return withMission(mode === "campaign" ? createCampaign(seed, difficulty.campaign, orbit) : { ...createStation(), difficulty: difficulty.sandbox }, mission);
}
