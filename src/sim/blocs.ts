// Blocs and rivalry (#173, rule R14): from chapter 5 the campaign's National
// and Flagship sponsors belong to one of two rival Blocs, split by the seed;
// Local sponsors stay neutral. Meeting a contract for one bloc costs each of
// the rival's sponsors half a Standing level: the first time strains it, the
// second drops it a level. A bloc at Favoured takes 20% off its own launch
// vehicles. Campaign only.
import { BLOCS, LAUNCH_VEHICLES, RIVALRY, STANDING, STORY_SPONSORS, type BlocId, type LaunchVehicleId } from "./content";
import { sponsorName, sponsorsFor, type Sponsor } from "./generator";
import { randomStream } from "./random";
import { shiftStanding } from "./standing";
import type { CampaignState } from "./campaign";
import { rememberedBySeed } from "./memo";

export const BLOC_IDS = Object.keys(BLOCS) as BlocId[];

type Campaignish = Pick<CampaignState, "seed" | "chapter" | "standing"> & { strained?: string[] };

/** Whether the blocs are in play: from chapter 5. */
export const blocsRun = (c: Pick<CampaignState, "chapter"> | null | undefined): boolean => (c?.chapter ?? 0) >= RIVALRY.fromChapter;

/** A cast sponsor by a contract's sponsor name (a company's name carries its trade). */
function castMember(cast: readonly Sponsor[], name: string): Sponsor | undefined {
  return (
    cast.find((s) => s.kind !== "company" && sponsorName(s) === name) ??
    cast.find((s) => s.kind === "company" && name.startsWith(`${s.first} `) && (s.last === "" ? name.split(" ").length === 2 : name.endsWith(` ${s.last}`)))
  );
}

const keyOf = (s: Sponsor) => `${s.kind}:${s.first}`;
/** Each sponsor name's bloc, per seed: looked up every tick from chapter 5 (#182). Kept for a few seeds only (#228). */
const blocsByName = rememberedBySeed(() => new Map<string, BlocId | null>());

/** How many seeds the blocs' caches hold, for tests (#228). */
export const blocCachesSize = (): number => split.size() + blocsByName.size();

/**
 * Who belongs to which bloc, by the seed: the National and Flagship sponsors
 * of the cast and of the story contracts, keyed by cast member (kind and first
 * word) or story sponsor's name. Each bloc gets half the Flagships, and half the Nationals.
 */
export function blocSplit(seed: number): Map<string, BlocId> {
  return split(seed);
}

const split = rememberedBySeed((seed: number): Map<string, BlocId> => {
  const { draw } = randomStream((seed ^ 0x2545f491) >>> 0);
  const members: { key: string; tier: string }[] = [
    ...sponsorsFor(seed).filter((s) => s.tier !== "local").map((s) => ({ key: keyOf(s), tier: s.tier })),
    ...Object.entries(STORY_SPONSORS).filter(([, s]) => s.tier !== "local").map(([name, s]) => ({ key: name, tier: s.tier })),
  ];
  const out = new Map<string, BlocId>();
  for (const tier of ["flagship", "national"]) {
    const pool = members.filter((m) => m.tier === tier).map((m) => m.key);
    // Shuffled, then dealt alternately, starting with a bloc the seed picks.
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(draw() * (i + 1));
      [pool[i], pool[j]] = [pool[j] as string, pool[i] as string];
    }
    const first = draw() < 0.5 ? 0 : 1;
    pool.forEach((key, i) => out.set(key, BLOC_IDS[(i + first) % 2] as BlocId));
  }
  return out;
});

/** A sponsor's bloc, by its name; null if it's neutral or the blocs aren't in play yet. */
export function blocOf(c: Pick<CampaignState, "seed" | "chapter"> | null | undefined, name: string): BlocId | null {
  if (!c || !blocsRun(c)) return null;
  const members = blocSplit(c.seed);
  if (STORY_SPONSORS[name]) return members.get(name) ?? null;
  const names = blocsByName(c.seed);
  const known = names.get(name);
  if (known !== undefined) return known;
  const s = castMember(sponsorsFor(c.seed), name);
  const bloc = s ? (members.get(keyOf(s)) ?? null) : null;
  names.set(name, bloc);
  return bloc;
}

/** A bloc's Standing: the best among its sponsors met, 0 (new) if none. */
export function blocStanding(c: Campaignish, bloc: BlocId): number {
  return Object.entries(c.standing).reduce((best, [name, level]) => (blocOf(c, name) === bloc ? Math.max(best, level) : best), 0);
}

export const favouredLevel = STANDING.levels.length - 1;

/** Whether a bloc is at Favoured with the station. */
export const blocFavoured = (c: Campaignish, bloc: BlocId): boolean => blocsRun(c) && blocStanding(c, bloc) >= favouredLevel;

/**
 * What meeting a contract for this sponsor costs its bloc's rival (#173): each
 * rival sponsor met is strained, or, if already strained, drops a level. The
 * sponsor's own strain clears. Nothing for a neutral sponsor.
 */
export function rivalry(c: Campaignish, sponsor: string): { standing: Record<string, number>; strained: string[]; news: string[] } {
  const strained = (c.strained ?? []).filter((n) => n !== sponsor);
  const bloc = blocOf(c, sponsor);
  if (!bloc) return { standing: c.standing, strained, news: [] };
  const rival = BLOCS[bloc].rival;
  let standing = c.standing;
  const nowStrained = [...strained];
  const hurt: string[] = [];
  for (const name of Object.keys(c.standing)) {
    // A sponsor at new has nothing to lose.
    if (blocOf(c, name) !== rival || (standing[name] ?? 0) === 0) continue;
    if (nowStrained.includes(name)) {
      nowStrained.splice(nowStrained.indexOf(name), 1);
      standing = shiftStanding(standing, name, -1).standing;
      hurt.push(name);
    } else nowStrained.push(name);
  }
  const news = hurt.length > 0 ? [`${BLOCS[rival].name[0]?.toUpperCase()}${BLOCS[rival].name.slice(1)} resents the station's work for ${BLOCS[bloc].name}: ${hurt.join(", ")} ${hurt.length === 1 ? "trusts" : "trust"} it less.`] : [];
  return { standing, strained: nowStrained, news };
}

/** How much comes off a vehicle's price (#173): its maker's discount, when that bloc is Favoured. */
export function vehicleDiscount(c: Campaignish | null | undefined, vehicle: LaunchVehicleId): number {
  const maker = LAUNCH_VEHICLES[vehicle].maker;
  if (!c || maker === "neutral") return 0;
  return blocFavoured(c, maker) ? RIVALRY.favouredDiscount : 0;
}

/** Who makes a vehicle, for the planner: a bloc's short name, or "commercial". */
export const makerName = (vehicle: LaunchVehicleId): string => {
  const maker = LAUNCH_VEHICLES[vehicle].maker;
  return maker === "neutral" ? "commercial" : BLOCS[maker].short;
};
