// Escalation (#176, rule R17): once in chapter 5, some orbits after the Long
// run is taken on, the bloc the player didn't choose grounds its launch
// vehicles for a while: a partial Launch stand-down. Booked launches on them
// that haven't flown are cancelled and refunded; ordering them is refused;
// commercial vehicles cost more meanwhile; launches in flight still arrive.
// Campaign only.
import { BLOCS, CAMPAIGN_ECONOMY, ESCALATION, LAUNCH_VEHICLES, type BlocId, type LaunchVehicleId } from "./content";
import type { CampaignState } from "./campaign";
import { moneyMoved } from "./money";
import { nextRandom } from "./random";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export interface EscalationState {
  /** The bloc whose launch vehicles are grounded. */
  bloc: BlocId;
  /** The tick they're grounded. */
  at: number;
  /** How long, in ticks. */
  length: number;
  /** Set once they're grounded. */
  began?: boolean;
  /** Set once they fly again. */
  through?: boolean;
}

const between = (r: { min: number; max: number }, v: number) => Math.round((r.min + (r.max - r.min) * v) * TICKS_PER_ORBIT);
const capital = (s: string) => `${s[0]?.toUpperCase() ?? ""}${s.slice(1)}`;

/** The Escalation, seeded, some orbits after the Long run is taken on at `tick`, on the bloc not chosen. */
export function newEscalation(seed: number, tick: number, chosen: BlocId): EscalationState {
  const a = nextRandom((seed ^ 0x1b873593) >>> 0);
  const b = nextRandom(a.state);
  return { bloc: BLOCS[chosen].rival, at: tick + between(ESCALATION.startOrbits, a.value), length: between(ESCALATION.lengthOrbits, b.value) };
}

/** Taking on the Long run brings the Escalation, once. */
export function escalationAfter(c: CampaignState, chosen: BlocId, tick: number): CampaignState {
  return c.escalation ? c : { ...c, escalation: newEscalation(c.seed, tick, chosen) };
}

/** Whether the Escalation is under way. */
export const escalating = (c: Pick<CampaignState, "escalation"> | null | undefined): boolean => c?.escalation?.began === true && !c.escalation.through;

/** Whether this vehicle is grounded by the Escalation. */
export const escalationGrounds = (c: Pick<CampaignState, "escalation"> | null | undefined, vehicle: LaunchVehicleId): boolean =>
  escalating(c) && LAUNCH_VEHICLES[vehicle].maker === c?.escalation?.bloc;

/** What the Escalation adds to a commercial vehicle's price, as a share. */
export const escalationSurcharge = (c: Pick<CampaignState, "escalation"> | null | undefined, vehicle: LaunchVehicleId): number =>
  escalating(c) && LAUNCH_VEHICLES[vehicle].maker === "neutral" ? ESCALATION.neutralSurcharge : 0;

/** The ticks until the grounded vehicles fly again, or null when none are. */
export function escalationTicksLeft(station: Station): number | null {
  const e = station.campaign?.escalation;
  return e && escalating(station.campaign) ? Math.max(0, e.at + e.length - station.tick) : null;
}

/** Why a grounded vehicle can't be ordered. */
export function escalationWords(station: Station): string {
  const e = station.campaign?.escalation;
  const left = escalationTicksLeft(station) ?? 0;
  if (!e) return "";
  return `${capital(BLOCS[e.bloc].name)} has grounded its launch vehicles as tensions escalate: about ${Math.max(1, Math.ceil(left / TICKS_PER_ORBIT))} more orbits. Commercial vehicles still fly, at a ${Math.round(ESCALATION.neutralSurcharge * 100)}% premium.`;
}

/** One tick of the Escalation: the grounding and refunds when due, and flying again. */
export function stepEscalation(station: Station): Station {
  let c = station.campaign;
  const e = c?.escalation;
  if (!c || !e || e.through) return station;
  const news: string[] = [];
  const name = BLOCS[e.bloc].name;
  if (!e.began) {
    if (station.tick < e.at) return station;
    // Launches booked on its vehicles that haven't flown are cancelled and refunded.
    const cancelled = c.launches.filter((l) => station.tick < l.window && LAUNCH_VEHICLES[l.vehicle].maker === e.bloc);
    for (const l of cancelled) {
      c = moneyMoved(c, { source: "launches", amount: l.paid, title: `${LAUNCH_VEHICLES[l.vehicle].name}, grounded` });
      c = { ...c, launchCredit: c.launchCredit + (l.credit ?? 0) };
    }
    news.push(
      `Escalation! Tensions boil over, and ${name} grounds its launch vehicles for about ${Math.round(e.length / TICKS_PER_ORBIT)} orbits. ` +
        `Commercial vehicles still fly, at a ${Math.round(ESCALATION.neutralSurcharge * 100)}% premium; launches already in flight will still arrive.`,
    );
    if (cancelled.length > 0) news.push(`${cancelled.length === 1 ? "A launch" : `${cancelled.length} launches`} you'd booked on ${name}'s vehicles ${cancelled.length === 1 ? "is" : "are"} cancelled and refunded.`);
    const gone = new Set(cancelled.map((l) => l.id));
    c = { ...c, launches: c.launches.filter((l) => !gone.has(l.id)), escalation: { ...e, began: true } };
  } else {
    if (station.tick < e.at + e.length) return station;
    news.push(`Tensions ease: ${name}'s launch vehicles fly again, and commercial prices fall back.`);
    c = { ...c, escalation: { ...e, through: true } };
  }
  return { ...station, campaign: { ...c, news: [...c.news, ...news.map((text) => ({ tick: station.tick, text, change: 0 }))].slice(-CAMPAIGN_ECONOMY.newsKept) } };
}
