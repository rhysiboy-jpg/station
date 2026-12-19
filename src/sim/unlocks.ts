// Unlocks (campaign): a chapter makes each one available, then it's developed
// for money over some orbits before it can be ordered or used.
import { moneyMoved } from "./money";
import { BLOC_IDS, blocFavoured } from "./blocs";
import { BLOCS, PARTNER, UNLOCKS, type BlocId, type EquipmentTypeId, type ModuleTypeId, type Unlock, type UnlockId } from "./content";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export type UnlockStatus = "locked" | "available" | "developing" | "developed";

export interface UnlockReport extends Unlock {
  id: UnlockId;
  status: UnlockStatus;
  /** The tick development finishes, while developing. */
  readyAt: number | null;
  /** $M off developing it, won from contracts. */
  discount: number;
  /** $M off from a Favoured partner bloc (#241): half its price. */
  partnerDiscount: number;
  /** The partner bloc giving that discount, if any. */
  partner?: BlocId;
}

/** Something in development. */
export interface Development {
  id: UnlockId;
  readyAt: number;
}

const instant = (u: Unlock) => u.price === 0 && u.orbits === 0;

export function unlockStatus(station: Station, id: UnlockId): UnlockStatus {
  const c = station.campaign;
  if (!c) return "locked";
  const u = UNLOCKS[id];
  if (c.developed.includes(id)) return "developed";
  if (c.developing.some((d) => d.id === id)) return "developing";
  if (c.chapter < u.chapter) return "locked";
  // Free play's unlocks (#254) wait for the player to carry on.
  if (u.freePlay && !c.late) return "locked";
  // A Partner exclusive (#241) waits for its bloc at Favoured.
  if (u.bloc && !blocFavoured(c, u.bloc)) return "locked";
  return instant(u) ? "developed" : "available";
}

export function unlockReports(station: Station): UnlockReport[] {
  return (Object.keys(UNLOCKS) as UnlockId[]).map((id) => ({
    ...UNLOCKS[id],
    id,
    status: unlockStatus(station, id),
    readyAt: station.campaign?.developing.find((d) => d.id === id)?.readyAt ?? null,
    discount: discountOn(station, id),
    partnerDiscount: partnerDiscountOn(station, id),
    ...(partnerOf(station, id) ? { partner: partnerOf(station, id) } : {}),
  }));
}

/** The Favoured bloc that discounts an unlock (#241), if any. */
function partnerOf(station: Station, id: UnlockId): BlocId | undefined {
  const c = station.campaign;
  return c ? BLOC_IDS.find((b) => (BLOCS[b].partner.discounted === id || BLOCS[b].partner.capstone === id) && blocFavoured(c, b)) : undefined;
}

/** $M a Favoured partner bloc takes off developing an unlock (#241, R24). */
export function partnerDiscountOn(station: Station, id: UnlockId): number {
  return partnerOf(station, id) ? UNLOCKS[id].price * PARTNER.discount : 0;
}

/** $M off developing an unlock, won from contracts. */
export function discountOn(station: Station, id: UnlockId): number {
  return (station.campaign?.discounts ?? []).filter((d) => d.unlock === id).reduce((sum, d) => sum + d.money, 0);
}

/** Whether a module can be ordered: always, unless an unlock gates it and isn't developed yet. */
export function moduleUnlocked(station: Station, module: ModuleTypeId): boolean {
  const gate = (Object.keys(UNLOCKS) as UnlockId[]).find((id) => UNLOCKS[id].module === module || UNLOCKS[id].alsoModule === module);
  return gate === undefined || unlockStatus(station, gate) === "developed";
}

export type UnlockRejection = "sandbox" | "locked" | "already-developing" | "already-developed" | "in-debt" | "no-money";
type Result = { ok: true; station: Station } | { ok: false; reason: UnlockRejection; message: string };
const refuse = (reason: UnlockRejection, message: string): Result => ({ ok: false, reason, message });

/** Whether a piece of equipment can be ordered: always, unless an unlock gates it and isn't developed yet (#202). */
export function equipmentUnlocked(station: Station, equipment: EquipmentTypeId): boolean {
  const gate = (Object.keys(UNLOCKS) as UnlockId[]).find((id) => UNLOCKS[id].equipment === equipment);
  return gate === undefined || unlockStatus(station, gate) === "developed";
}

/** Starts developing an available unlock, paying for it now. */
export function developUnlock(station: Station, id: UnlockId): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Unlocks are part of the campaign.");
  const u = UNLOCKS[id];
  const status = unlockStatus(station, id);
  if (status === "locked" && u.bloc && c.chapter >= u.chapter) {
    return refuse("locked", `The ${u.name.toLowerCase()} is ${BLOCS[u.bloc].name}'s, for its Favoured partners: reach Favoured with it first.`);
  }
  if (status === "locked") return refuse("locked", `The ${u.name.toLowerCase()} isn't available yet: it comes in chapter ${u.chapter}.`);
  if (status === "developing") return refuse("already-developing", `The ${u.name.toLowerCase()} is already being developed.`);
  if (status === "developed") return refuse("already-developed", `The ${u.name.toLowerCase()} is already developed.`);
  if (c.money < 0) return refuse("in-debt", "You're in debt: nothing can be developed until money is back above zero.");
  // Money off won from contracts is spent here.
  // A Favoured partner's half off comes first (#241).
  const price = Math.max(0, u.price - partnerDiscountOn(station, id) - discountOn(station, id));
  if (price > c.money) return refuse("no-money", `Developing it costs $${price.toFixed(1)}M, and you have $${c.money.toFixed(1)}M.`);
  return {
    ok: true,
    station: {
      ...station,
      campaign: {
        ...moneyMoved(c, { source: "development", amount: -price, title: u.name }),
        discounts: c.discounts.filter((d) => d.unlock !== id),
        developing: [...c.developing, { id, readyAt: station.tick + u.orbits * TICKS_PER_ORBIT }],
      },
    },
  };
}

/** Development that finishes on this tick, and the news for it. */
export function finishDevelopment(station: Station): { developing: Development[]; developed: UnlockId[]; news: string[] } {
  const c = station.campaign;
  if (!c) return { developing: [], developed: [], news: [] };
  const done = c.developing.filter((d) => d.readyAt <= station.tick);
  return {
    developing: c.developing.filter((d) => d.readyAt > station.tick),
    developed: [...c.developed, ...done.map((d) => d.id)],
    news: done.map((d) => {
      const u = UNLOCKS[d.id];
      return `Development is finished: the ${u.name.toLowerCase()} is ready${u.module || u.equipment ? " to order" : ""}.`;
    }),
  };
}
