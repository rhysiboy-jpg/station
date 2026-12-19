// The contract board (#123): offers drawn from the campaign's seed, a new one
// each orbit, the oldest untaken withdrawn from a full board, and a teaser of
// what the station can't meet yet. Campaign only.
import { BOARD, CONTROVERSIAL, controversialShare, PROGRAMMES, RUSH, type Contract, type ProgrammeId } from "./content";
import { eraPaid } from "./eras";
import { buildable, capabilityOf, generateContract, needsLab, openersFor, rushContract, sponsorByName, sponsorsFor, starters, storiesFor, templateOf, templatesFor, tierOpen } from "./generator";
import { programmeStep, programmesOpen, stepTemplate } from "./programmes";
import { TICKS_PER_ORBIT } from "./time";
import { randomStream } from "./random";
import type { ContractTemplate } from "./templates";
import type { CampaignState } from "./campaign";
import type { Station } from "./station";

export interface Offer {
  offerId: number;
  /** The contract itself, carried in full (not an id into a fixed list), so contracts can be generated. */
  contract: Contract;
  /** A contract the station can't meet yet, shown greyed to say what it opens up. It can't be accepted. */
  teaser?: boolean;
  /** The tick it's withdrawn at: a rush offer's, or a programme's waiting step (#149). */
  withdrawAt?: number;
}

/** A programme's later step waits its time out: never withdrawn as the oldest (#149). */
const waiting = (o: Offer) => (o.contract.programme?.step ?? 0) > 0 || o.contract.breakthrough !== undefined;

/**
 * Whether the station could meet a contract with what it has or can order:
 * an experiment needs a lab, joined, docking, waiting to dock or on a launch.
 * Everything else can be ordered.
 */
export function canMeet(station: Station, contract: Contract): boolean {
  if (!contract.experiment) return true;
  const c = station.campaign;
  return (
    station.modules.some((m) => m.type === "lab") ||
    (c?.arrivals.some((a) => a.module === "lab") ?? false) ||
    (c?.launches.some((l) => l.manifest.module === "lab") ?? false)
  );
}

/** What a contract still needs before it can be met, in words, for a teaser. */
export const needsOf = (contract: Contract): string => (contract.experiment ? "Needs a lab" : "");

/**
 * How a board is filled: the campaign's first (with the starters), a fresh
 * board for a new chapter, or an orbit's one new offer, keeping what's there.
 */
export type BoardFill = "first" | "fresh" | "orbit";

/**
 * Fills the contract board for the station as it is, by one set of rules: no
 * two offers of one kind of work or one title; nothing running or resting;
 * about one offer in four a story contract; the rest generated from templates
 * the station could meet. A fresh board fills to 3 to 4 and adds a teaser it
 * can't meet yet. An orbit keeps the board, makes a teaser it can now meet a
 * full offer, adds one new offer, withdraws the oldest untaken one past a full
 * board of 4, and adds a teaser if none is showing (#123). `chapter` is the
 * campaign's, unless a new chapter is starting.
 */
export function fillBoard(station: Station, how: BoardFill, chapter?: number): Pick<CampaignState, "board" | "random" | "nextOfferId"> {
  const c = station.campaign as CampaignState;
  const ch = chapter ?? c.chapter;
  const random = randomStream(c.random);
  const draw = random.draw;
  const cap = capabilityOf(station);
  const cast = sponsorsFor(c.seed);
  // Running or resting: left off the board.
  const away = new Set([...c.contracts.map((r) => templateOf(r.contract)), ...c.resting.map((r) => r.contract)]);
  let serial = c.nextOfferId;
  const board: Offer[] =
    how === "orbit"
      ? c.board.map((o) => {
          if (!o.teaser || !canMeet(station, o.contract)) return o;
          const { teaser: _no, ...offer } = o;
          return offer;
        })
      : // A fresh board keeps a programme's waiting step: board turnover never withdraws them (#217).
        c.board.filter((o) => (o.contract.programme?.step ?? 0) > 0);
  const offer = (drawn: Contract, teaser = false, withdrawAt?: number) => {
    // An era's pay (#253), set as it's drawn.
    const contract = eraPaid(c, drawn);
    board.push({ offerId: serial, contract, ...(teaser ? { teaser: true } : {}), ...(withdrawAt === undefined ? {} : { withdrawAt }) });
    serial += 1;
  };
  if (how === "first") for (const k of starters()) if (!away.has(k.id)) offer(k);
  // A chapter's opener (#204), on its fresh board, if the station could take it on.
  if (how === "fresh") for (const k of openersFor(ch)) if (!away.has(k.id) && canMeet(station, k)) offer(k);

  const offers = () => board.filter((o) => !o.teaser && !waiting(o)).length;
  const upTo = how === "orbit" ? offers() + 1 : BOARD.min + Math.floor(draw() * (BOARD.max - BOARD.min + 1));
  const open = templatesFor(ch, station.orbit).filter((t) => !away.has(t.id));
  // Tourism (#257, R33): Free play's, while a Spaceport is joined.
  const tourism = c.late !== undefined && (cap.modules?.spaceport ?? 0) > 0;
  const fits = open.filter((t) => (!needsLab(t) || cap.lab) && buildable(t, cap) && (!t.tourism || tourism));
  // Controversial work is drawn apart, at its share (#150).
  const templates = fits.filter((t) => !t.controversial);
  const contentious = ch >= CONTROVERSIAL.fromChapter ? fits.filter((t) => t.controversial) : [];
  // A story contract's sponsor, like any other, offers once public interest has opened its tier (#145).
  const opened = (k: Contract) => tierOpen(sponsorByName(cast, k.sponsor)?.tier ?? "local", c.publicInterest);
  const stories: (Contract | ProgrammeId)[] = storiesFor(ch).filter((k) => !away.has(k.id) && canMeet(station, k) && opened(k));
  // A programme's first step is offered like a story contract (#149), if the station could take it on.
  const sponsorOpen = (name: string) => tierOpen(sponsorByName(cast, name)?.tier ?? "local", c.publicInterest);
  for (const id of programmesOpen(c, ch, sponsorOpen)) {
    const t = stepTemplate(id, 0);
    if (!away.has(t.id) && (!needsLab(t) || cap.lab) && buildable(t, cap)) stories.push(id);
  }
  takeOut(board, templates, stories, contentious);
  // About one orbit in eight, the new offer is a rush offer (#149): short, well paid, gone in an orbit.
  if (how === "orbit" && draw() < RUSH.share) {
    const quick = templates.filter((t) => t.work === "service" && !t.retainer);
    const t = quick[Math.floor(draw() * quick.length)];
    if (t) {
      templates.splice(templates.indexOf(t), 1);
      offer(retitled(rushContract(t, cap, cast, draw, serial), t, board), false, station.tick + RUSH.offerOrbits * TICKS_PER_ORBIT);
      takeOut(board, templates, stories, contentious);
    }
  }
  while (offers() < upTo && (templates.length > 0 || stories.length > 0)) {
    // About one offer in four is a hand-written story contract.
    if (stories.length > 0 && (draw() < BOARD.storyShare || templates.length === 0)) {
      const [k] = stories.splice(Math.floor(draw() * stories.length), 1);
      if (typeof k === "string") offer(programmeStep(k, 0, cap, c.seed, serial));
      else if (k) offer(k);
    } else {
      const share = contentious.length > 0 ? controversialShare(c.publicInterest) : 0;
      const pool = share > 0 && draw() < share ? contentious : templates;
      // A new offer prefers a kind of work the board isn't showing (#150).
      const shown = new Set(board.filter((o) => !o.teaser).map((o) => o.contract.work));
      const missing = pool.filter((x) => !shown.has(x.work));
      const from = missing.length > 0 ? missing : pool;
      const t = from[Math.floor(draw() * from.length)];
      if (t) pool.splice(pool.indexOf(t), 1);
      if (t) offer(retitled(generateContract(t, cap, cast, draw, serial), t, board));
    }
    takeOut(board, templates, stories, contentious);
  }
  // Past a full board, the oldest offer not taken is withdrawn; teasers aren't counted.
  while (offers() > BOARD.max) {
    const oldest = board.reduce<Offer | undefined>((a, o) => (o.teaser || waiting(o) || (a && a.offerId < o.offerId) ? a : o), undefined);
    board.splice(board.indexOf(oldest as Offer), 1);
  }
  // The board shows one it can't meet yet, as a teaser of what's to come.
  if (!board.some((o) => o.teaser)) {
    const out = open.filter((t) => needsLab(t) && !cap.lab && !board.some((o) => templateOf(o.contract) === t.id));
    for (let n = 0; n < BOARD.teasers && out.length > 0; n++) {
      const [t] = out.splice(Math.floor(draw() * out.length), 1);
      if (t) offer(retitled(generateContract(t, { ...cap, lab: true }, cast, draw, serial), t, board), true);
    }
  }
  return { board, random: random.state(), nextOfferId: serial };
}

/**
 * A generated contract whose title is already on the board (a story contract
 * can share one with a template) takes another of its template's titles.
 */
function retitled(contract: Contract, template: ContractTemplate, board: Offer[]): Contract {
  const taken = new Set(board.map((o) => o.contract.title));
  if (!taken.has(contract.title)) return contract;
  const title = template.titles.find((t) => !taken.has(t));
  return title ? { ...contract, title } : contract;
}

/**
 * Leaves out of the pools what the board already has: a story contract and a
 * template can be the same kind of work, sharing a key; nor a story contract
 * whose title is already there.
 */
function takeOut(board: Offer[], templates: { id: string }[], stories: (Contract | ProgrammeId)[], contentious: { id: string }[] = []): void {
  const keys = new Set(board.map((o) => templateOf(o.contract)));
  const titles = new Set(board.map((o) => o.contract.title));
  // A programme's key is its first step's template; one already offered or under way isn't offered twice.
  const programmes = new Set(board.flatMap((o) => (o.contract.programme ? [o.contract.programme.id] : [])));
  const keyOf = (k: Contract | ProgrammeId) => (typeof k === "string" ? (PROGRAMMES[k].steps[0] as string) : k.id);
  for (const list of [templates, contentious]) for (let i = list.length - 1; i >= 0; i--) if (keys.has((list[i] as { id: string }).id)) list.splice(i, 1);
  for (let i = stories.length - 1; i >= 0; i--) {
    const k = stories[i] as Contract | ProgrammeId;
    if (keys.has(keyOf(k)) || (typeof k === "string" ? programmes.has(k) : titles.has(k.title))) stories.splice(i, 1);
  }
}
