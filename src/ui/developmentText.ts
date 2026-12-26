// An unlock in the Development window, in words (#241): its cost with any money
// off, and what it waits for while locked.
import { BLOCS, type UnlockReport } from "../sim";
import { money } from "./words";

/** Whether the window lists it: anything open, the next chapter's as a preview, and Partner exclusives once their chapter comes. */
export function listed(u: UnlockReport, chapter: number): boolean {
  // Free play's unlocks (#254) are listed only once Free play has begun.
  if (u.freePlay) return u.status !== "locked";
  return u.status !== "locked" || u.chapter === chapter + 1 || (u.bloc !== undefined && u.chapter <= chapter);
}

/** What a locked unlock waits for. */
export function lockedText(u: UnlockReport, chapter: number): string {
  if (u.bloc && u.chapter <= chapter) return `needs ${BLOCS[u.bloc].name} at Favoured`;
  return `chapter ${u.chapter}`;
}

/** Its cost line: price after money off, the money off and why, and its orbits. Empty for a free unlock. */
export function costText(u: UnlockReport): string {
  if (u.price <= 0) return "";
  const open = u.status === "available" || u.status === "locked";
  const partner = open && u.partner ? u.partnerDiscount : 0;
  const won = u.status === "available" ? Math.min(u.price - partner, u.discount) : 0;
  const offs = [
    ...(partner > 0 && u.partner ? [`half price: ${BLOCS[u.partner].name} is Favoured`] : []),
    ...(won > 0 ? [`${money(won)} off, won from a contract`] : []),
  ];
  return `${money(Math.max(0, u.price - partner - won))}${offs.length > 0 ? ` (${offs.join("; ")})` : ""}, ${u.orbits} orbits`;
}

/** Research's lists, in order (#373): what can be developed now first, then what's on its way and what's locked; finished ones apart. */
export function researchLists(unlocks: readonly UnlockReport[], chapter: number): { lists: { title: string; unlocks: UnlockReport[] }[]; finished: UnlockReport[] } {
  const seen = unlocks.filter((u) => listed(u, chapter));
  const of = (status: UnlockReport["status"]) => seen.filter((u) => u.status === status);
  return {
    lists: [
      { title: "Can be developed", unlocks: of("available") },
      { title: "Being developed", unlocks: of("developing") },
      { title: "Later", unlocks: of("locked") },
    ].filter((l) => l.unlocks.length > 0),
    finished: of("developed"),
  };
}
