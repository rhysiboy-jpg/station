// The campaign: one station grown through chapters, with every part paid for,
// launched and installed. Campaign systems are simulation features the sandbox
// leaves switched off; a station has campaign state, or none.
import {
  CAMPAIGN_ECONOMY,
  CAMPAIGN_START,
  MODULE_TYPES,
  PUBLIC_INTEREST_EVENTS,
  type EquipmentTypeId,
  type PublicInterestEvent,
} from "./content";
import type { Placement } from "./geometry";
import { crewOf, createStation, newModule, type ModuleId, type PlacedModule, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** One orbit's income and spending, settled at its end. */
export interface LedgerEntry {
  /** The orbit just finished, counting from 1. */
  orbit: number;
  /** $M received. */
  funding: number;
  /** $M paid to run the station. */
  operatingCost: number;
  /** Points public interest moved over the orbit, fade and events together. */
  publicInterestChange: number;
}

/** Something that happened, told as news, and what it did to public interest. */
export interface NewsItem {
  tick: number;
  text: string;
  /** Points of public interest it moved (0 for news that moves nothing). */
  change: number;
}

export interface CampaignState {
  /** The seed the campaign was started from. */
  seed: number;
  /** The seeded generator's current state (see random.ts). */
  random: number;
  /** In $M. Below zero is debt. */
  money: number;
  /** 0 to 100. */
  publicInterest: number;
  /** Public interest when the current orbit began, for the ledger. */
  publicInterestAtOrbitStart: number;
  /** The last few orbits, oldest first. */
  ledger: LedgerEntry[];
  /** Recent news, oldest first. */
  news: NewsItem[];
}

export interface CampaignReport {
  seed: number;
  money: number;
  /** Whether purchases and development are allowed: not while in debt. */
  canSpend: boolean;
  publicInterest: number;
  /** What the next orbit's end will pay and cost at the station's current size and public interest, in $M. */
  fundingPerOrbit: number;
  operatingCostPerOrbit: number;
  ledger: LedgerEntry[];
  news: NewsItem[];
}

const { funding, operatingCost, publicInterest: interest } = CAMPAIGN_ECONOMY;

const fundingFor = (campaign: CampaignState) => funding.base + funding.perPoint * campaign.publicInterest;
const operatingCostFor = (station: Station) =>
  operatingCost.enabled ? crewOf(station.modules) * operatingCost.perCrew + station.modules.length * operatingCost.perModule : 0;

/** What the campaign looks like now, or null in the sandbox. */
export function campaignOf(station: Station): CampaignReport | null {
  const c = station.campaign;
  if (!c) return null;
  return {
    seed: c.seed,
    money: c.money,
    canSpend: c.money >= 0,
    publicInterest: c.publicInterest,
    fundingPerOrbit: fundingFor(c),
    operatingCostPerOrbit: operatingCostFor(station),
    ledger: c.ledger,
    news: c.news,
  };
}

type Fitted = Placement & { slots?: EquipmentTypeId[]; hardpoints?: (EquipmentTypeId | null)[]; crew?: number };

/**
 * The starting station: core node (1), truss (2) east with two solar panels and
 * a radiator, habitat (3) south with the crew, life support module (4) south of
 * that with an oxygen generator / CO2 scrubber, a water recycler and a second
 * radiator, and a battery in the core node. One radiator leaves the life
 * support module in yellow every eclipse; two keep everything at 21 °C.
 */
const STARTING_LAYOUT: Fitted[] = [
  { type: "core-node", position: { x: 0, y: 0 }, rotation: 0, slots: ["battery"] },
  { type: "truss", position: { x: 1, y: 0 }, rotation: 90, hardpoints: ["solar-panel", "solar-panel", null, "radiator"] },
  { type: "habitat", position: { x: 0, y: 1 }, rotation: 0, crew: CAMPAIGN_START.crew },
  { type: "life-support", position: { x: 1, y: 4 }, rotation: 0, slots: ["oxygen-generator", "water-recycler"], hardpoints: [null, "radiator"] },
];

/** A new campaign in low Earth orbit on Standard. The same seed always gives the same campaign. */
export function createCampaign(seed: number): Station {
  const modules: PlacedModule[] = STARTING_LAYOUT.map((part, i) => {
    const module = newModule(i + 1, part);
    (part.slots ?? []).forEach((e, s) => (module.slots[s] = e));
    (part.hardpoints ?? []).forEach((e, h) => (module.hardpoints[h] = e));
    module.crew = part.crew ?? 0;
    return module;
  });
  const random = seed >>> 0;
  return {
    ...createStation(),
    modules,
    nextModuleId: modules.length + 1,
    campaign: {
      seed: random,
      random,
      money: CAMPAIGN_START.money,
      publicInterest: interest.start,
      publicInterestAtOrbitStart: interest.start,
      ledger: [],
      news: [],
    },
  };
}

const clampInterest = (points: number) => Math.min(interest.max, Math.max(0, points));

/**
 * The campaign's part of a tick, run after the station's systems so it can see
 * what changed: events that move public interest, and at each orbit's end,
 * funding, operating cost and fade.
 */
export function settleCampaign(before: Station, after: Station): Station {
  const c = after.campaign;
  if (!c) return after;
  let publicInterest = c.publicInterest;
  const news = [...c.news];
  const happen = (event: PublicInterestEvent, moduleId: ModuleId) => {
    const type = before.modules.find((m) => m.id === moduleId)?.type;
    const { change, text } = PUBLIC_INTEREST_EVENTS[event];
    const moved = clampInterest(publicInterest + change) - publicInterest;
    publicInterest += moved;
    news.push({ tick: after.tick, text: text.replace("{module}", type ? MODULE_TYPES[type].name.toLowerCase() : "module"), change: moved });
  };

  for (const id of after.offline) {
    if (before.offline.includes(id)) continue;
    happen("module-offline", id);
    if ((before.modules.find((m) => m.id === id)?.crew ?? 0) > 0) happen("crew-evacuated", id);
  }

  let { money, ledger, publicInterestAtOrbitStart } = c;
  if (after.tick % TICKS_PER_ORBIT === 0) {
    const paid = fundingFor({ ...c, publicInterest });
    const cost = operatingCostFor(after);
    publicInterest = clampInterest(publicInterest - interest.fadePerOrbit);
    money += paid - cost;
    ledger = [
      ...ledger,
      { orbit: after.tick / TICKS_PER_ORBIT, funding: paid, operatingCost: cost, publicInterestChange: publicInterest - publicInterestAtOrbitStart },
    ].slice(-CAMPAIGN_ECONOMY.ledgerOrbits);
    publicInterestAtOrbitStart = publicInterest;
  }

  return {
    ...after,
    campaign: { ...c, money, publicInterest, publicInterestAtOrbitStart, ledger, news: news.slice(-CAMPAIGN_ECONOMY.newsKept) },
  };
}
