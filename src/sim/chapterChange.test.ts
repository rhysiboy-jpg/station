// A new chapter opens in the right order (#217): the chapter number and public
// interest first, then its opening, then its fresh board.
import { describe, expect, it } from "vitest";
import {
  advance,
  BLOC_IDS,
  blocOf,
  blocStanding,
  capabilityOf,
  CHAPTERS,
  createCampaign,
  PROGRAMMES,
  programmeStep,
  STORY_SPONSORS,
  TICKS_PER_ORBIT,
  type ProgrammeId,
  type Station,
} from "./index";

type Campaign = NonNullable<Station["campaign"]>;
const campaign = (station: Station) => station.campaign as Campaign;
const withCampaign = (station: Station, change: Partial<Campaign>): Station => ({ ...station, campaign: { ...campaign(station), ...change } });

/** A campaign in `chapter` with every milestone met, so the next tick opens the next chapter. */
function finishing(chapter: number, change: Partial<Campaign> = {}): Station {
  const start = createCampaign(1);
  const milestonesMet = (CHAPTERS[chapter - 1]?.milestones ?? []).map((_, i) => i);
  return withCampaign(start, { chapter, milestonesMet, ...change });
}

describe("a new chapter (#217)", () => {
  it.each([1, 2, 3, 4])("keeps a programme's waiting step on the board, going from chapter %i", (chapter) => {
    const start = finishing(chapter);
    const id = Object.keys(PROGRAMMES)[0] as ProgrammeId;
    const c = campaign(start);
    const step = programmeStep(id, 1, capabilityOf(start), c.seed, c.nextOfferId);
    const waiting = { offerId: c.nextOfferId, contract: step, withdrawAt: start.tick + 3 * TICKS_PER_ORBIT };
    const after = advance(withCampaign(start, { board: [...c.board, waiting], nextOfferId: c.nextOfferId + 1 }), 1);

    expect(campaign(after).chapter).toBe(chapter + 1);
    expect(campaign(after).board.some((o) => o.offerId === waiting.offerId)).toBe(true);
  });

  it("opens chapter 5 with the blocs running: the bloc world sees each bloc's Standing", () => {
    const sponsor = Object.keys(STORY_SPONSORS).find((name) => blocOf({ seed: 1, chapter: 5 }, name) !== null) as string;
    const after = advance(finishing(4, { standing: { [sponsor]: 2 } }), 1);
    const c = campaign(after);

    expect(c.chapter).toBe(5);
    const bloc = blocOf(c, sponsor);
    expect(bloc).not.toBeNull();
    expect(c.world?.seen).toEqual(Object.fromEntries(BLOC_IDS.map((b) => [b, blocStanding(c, b)])));
    expect(c.world?.seen[bloc as (typeof BLOC_IDS)[number]]).toBe(2);
  });

  it("opens chapter 5 with each bloc's Breakthrough programme already on the board", () => {
    const c = campaign(advance(finishing(4), 1));

    expect(c.chapter).toBe(5);
    expect(new Set(c.board.flatMap((o) => (o.contract.breakthrough ? [o.contract.breakthrough.bloc] : [])))).toEqual(new Set(BLOC_IDS));
  });
});
