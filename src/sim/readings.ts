// The station read once (#101): everything the panels and the view show about
// a station value, each part worked out the first time it's asked for and then
// kept, so a frame computes each figure once however many panels show it, and
// a panel that's hidden costs nothing. A station is never changed in place, so
// the same station value always gives the same readings.
import { campaignOf, type CampaignReport } from "./campaign";
import { challengeOf, type ChallengeProgress } from "./challenge";
import { dataFlows, type DataReport } from "./data";
import { failureOf, type FailureReport } from "./failure";
import { heatFlows, type HeatReport } from "./heat";
import { lifeSupportOf, type LifeSupportReport } from "./lifeSupport";
import { remembered } from "./memo";
import { powerOf, type PowerReport } from "./power";
import type { Station } from "./station";

export interface Readings {
  readonly station: Station;
  /** Power on every network, module and connection, with bottlenecks found. */
  readonly power: PowerReport;
  readonly heat: HeatReport;
  readonly data: DataReport;
  readonly lifeSupport: LifeSupportReport;
  /** Warnings and offline modules. */
  readonly failure: FailureReport;
  /** The campaign's report; null in the sandbox. */
  readonly campaign: CampaignReport | null;
  /** The running challenge's progress; null without one. */
  readonly challenge: ChallengeProgress | null;
}

/** Readings worked out already on the simulation's thread, sent with the station (#318). */
export type KnownReadings = Pick<Readings, "power" | "failure">;

class LazyReadings implements Readings {
  private kept = new Map<string, unknown>();
  constructor(readonly station: Station) {}
  know(name: string, value: unknown): void {
    this.kept.set(name, value);
  }
  private once<T>(name: string, compute: () => T): T {
    if (!this.kept.has(name)) this.kept.set(name, compute());
    return this.kept.get(name) as T;
  }
  get power() {
    return this.once("power", () => powerOf(this.station));
  }
  get heat() {
    return this.once("heat", () => heatFlows(this.station, this.power));
  }
  get data() {
    return this.once("data", () => dataFlows(this.station, this.power));
  }
  get lifeSupport() {
    return this.once("lifeSupport", () => lifeSupportOf(this.station));
  }
  get failure() {
    return this.once("failure", () => failureOf(this.station, this.power));
  }
  // Without a campaign or a challenge there's nothing to work out, power included (#318).
  get campaign() {
    return this.once("campaign", () => (this.station.campaign ? campaignOf(this.station, this.power) : null));
  }
  get challenge() {
    return this.once("challenge", () => (this.station.challenge ? challengeOf(this.station, this.power) : null));
  }
}

/** The station's readings: one set per station value, each part worked out when first asked for. */
export const stationReadings = (station: Station): Readings => readingsFor(station);
const readingsFor = remembered((station: Station) => new LazyReadings(station));

/** Hands over what another thread has worked out about this very station, so it isn't worked out again here. */
export function knowReadings(station: Station, known: KnownReadings): void {
  powerOf.know(station, known.power);
  readingsFor(station).know("failure", known.failure);
}
