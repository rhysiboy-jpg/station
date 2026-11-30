// The campaign: one station grown through chapters, with every part paid for,
// launched and installed. Campaign systems are simulation features the sandbox
// leaves switched off; a station has campaign state, or none.
import { CAMPAIGN_START, type EquipmentTypeId } from "./content";
import type { Placement } from "./geometry";
import { createStation, newModule, type PlacedModule, type Station } from "./station";

export interface CampaignState {
  /** The seed the campaign was started from. */
  seed: number;
  /** The seeded generator's current state (see random.ts). */
  random: number;
  /** In $M. Below zero is debt. */
  money: number;
}

export interface CampaignReport {
  seed: number;
  money: number;
}

/** What the campaign looks like now, or null in the sandbox. */
export function campaignOf(station: Station): CampaignReport | null {
  if (!station.campaign) return null;
  return { seed: station.campaign.seed, money: station.campaign.money };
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
    campaign: { seed: random, random, money: CAMPAIGN_START.money },
  };
}
