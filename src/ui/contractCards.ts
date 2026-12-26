// Contract cards as data (#96): how each contract reads in the contracts
// window (its title, sponsor and standing, tags, terms, the lines that track
// it, and the actions it offers, each carrying the exact command it sends),
// decided here from the campaign report, so the window only draws them. The
// contract notices use the same wording. Pure: no DOM, tested directly.
import {
  atLimitWords,
  mountKey,
  BOARD,
  BONUS_WORDS,
  EQUIPMENT_TYPES,
  heatHeldBack,
  holdLabel,
  JOB_TICKS,
  wishBonus,
  RETAINER,
  SPONSOR_TIERS,
  STORY_SPONSORS,
  stationReadings,
  MODULE_TYPES,
  offersNeeds,
  STANDING,
  programmeWords,
  TICKS_PER_ORBIT,
  SECONDS_PER_TICK,
  TICKS_PER_SECOND_AT_1X,
  UNLOCKS,
  type CampaignReport,
  type Command,
  type Complication,
  type Contract,
  type GuideStep,
  type LaunchHold,
  offerHeld,
  type ContractOutcome,
  type ContractProgress,
  type Need,
  type Offer,
  type SponsorReport,
  type RewardChoice,
  type Station,
  BLOCS,
  WORLD,
  RIVALRY,
  type BlocId,
  makesData,
} from "../sim";
import { money, moneyChange, orbitAt } from "./words";

/** A button on a card: what it says, and the command it sends (none: shown disabled). */
export interface CardAction {
  label: string;
  title?: string;
  command: Command | null;
}

/** A line tracking a running contract: a hold's light, a goal's bar, an experiment's state. */
export interface CardLine {
  text: string;
  /** good, bad or warn colours it; a hold shows a light, a goal a bar. */
  tone: "good" | "bad" | "warn" | "";
  kind: "hold" | "goal" | "check" | "info";
  /** For a goal: how far along, 0 to 1. */
  progress?: number;
  /** For a hold about one module: hovering the line points it out. */
  moduleId?: number;
}

/** The rack an experiment runs in, picked from the lab racks fitted. */
export interface RackPicker {
  contractId: number;
  label: string;
  /** "" pauses it. */
  options: { value: string; label: string }[];
  current: string;
  /** Why it can't be changed now (#225): the Long run, once started. */
  locked?: string;
}

/**
 * An offer's face (#144): what a quick choice needs, at a glance. What it
 * pays, and one Needs verdict: ready, or how many needs to sort, naming the
 * first. The title, sponsor and flags are the card's own.
 */
export interface OfferFace {
  pay: string;
  /** In full, and in a word or two for a closed entry (#370). */
  verdict: { text: string; short: string; ready: boolean };
}

/** A Need in an offer's detail, with its payback in words where a known purchase would meet it (#147). */
export interface DetailNeed {
  text: string;
  met: boolean;
  /** e.g. "a habitat: $200.0M · pays back in 4 visits". */
  payback?: string;
}

/** An offer's detail (#144), one step away: the brief, every Need, its length and what's at risk. Its actions are the card's. */
export interface OfferDetail {
  /** A line in its sponsor's voice (#145). */
  pitch?: string;
  brief: string;
  needs: DetailNeed[];
  /** A Host contract's visitors or payload: how they come and how long they stay, and a visitors' wish (#147). */
  host?: string[];
  /** Its length, and the fee or public interest at risk. */
  terms: string;
  /** Its sponsor's leaning bonus, if this contract can earn it (#145). */
  bonus?: string;
  /** When it's withdrawn, for a rush offer or a programme's waiting step (#149). */
  withdraw?: string;
}

export interface ContractCard {
  state: "running" | "offer" | "teaser";
  /** Which entry it is, so the one open stays open while its numbers change (#370). */
  key: string;
  /** What it pays, in a word or two, beside its title. */
  pay: string;
  /** Running only: its time left, and whether that's little for what's still to do. */
  left?: { text: string; short: boolean };
  /** Offers only: what to know before opening it (#370): controversial, a rush, its bloc's rival or scrutiny. */
  warnings: string[];
  /** Offers only: which offer it is, so its detail can follow it. */
  offerId?: number;
  /** Offers only: the face and the detail (#144). */
  face?: OfferFace;
  detail?: OfferDetail;
  title: string;
  sponsor: string;
  /** Offers only: its sponsor's tier, in words (#145). */
  tier?: string;
  /** Its sponsor's bloc, from chapter 5 (#173). */
  bloc?: string;
  /** Offers only: what meeting it costs with the rival bloc (#173). */
  rivalry?: string;
  /** While its bloc is under Scrutiny (#175): what running it costs in interest, and that abandoning costs no Standing. */
  scrutiny?: string;
  standing: { level: number; word: string; title: string };
  /** Small tags beside the title, an offer's flags: its kind, New or Withdrawn, Needs a lab, Story. */
  tags: { text: string; className: string }[];
  /** Running only: its time left and pay. */
  terms?: string;
  /** Offers only: one the current guide step points at (#191), pinned to the top and highlighted. */
  guided?: boolean;
  /** Running only: share of its length used. */
  elapsed?: { share: number; title: string };
  lines: CardLine[];
  rackPicker?: RackPicker;
  complication?: { text: string; actions: CardAction[] };
  /** Several actions are a choice: one button each, in a row. */
  actions: CardAction[];
  /** Offers on a held board only: withdrawn, or new to it, since the window opened (#133). */
  held?: "withdrawn" | "fresh";
}

/** An offer as the board shows it: on a held board, marked if it was withdrawn or is new since the window opened. */
export type ShownOffer = Offer & { held?: "withdrawn" | "fresh" };

/**
 * The board while the Contracts window stays open (#133): the offers shown
 * before keep their places, one withdrawn stays, marked so, and a
 * new one joins at the end, marked new. With nothing held (the window just
 * opened), the board as it is. Feed the result back in as the next `held`.
 */
export function heldBoard(held: readonly ShownOffer[] | null, live: readonly Offer[]): ShownOffer[] {
  const sorted = [...live].sort((a, b) => Number(a.teaser ?? false) - Number(b.teaser ?? false));
  if (!held) return sorted;
  const now = new Map(live.map((o) => [o.offerId, o]));
  const kept = held.map((o): ShownOffer => {
    const current = now.get(o.offerId);
    return current ? { ...current, ...(o.held === "fresh" ? { held: "fresh" as const } : {}) } : { ...o, held: "withdrawn" };
  });
  const shown = new Set(held.map((o) => o.offerId));
  return [...kept, ...sorted.filter((o) => !shown.has(o.offerId)).map((o): ShownOffer => ({ ...o, held: "fresh" }))];
}

const seconds = (ticks: number) => `${Math.ceil(ticks / TICKS_PER_SECOND_AT_1X)}s`;

/** A reward choice in words: "$6.0M", "+3 interest", "$9.0M off the lab". */
export function rewardWords(r: RewardChoice): string {
  if (r.kind === "money") return money(r.money);
  if (r.kind === "interest") return `+${r.publicInterest} interest`;
  if (r.kind === "discount") return `${money(r.money)} off the ${UNLOCKS[r.unlock].name.toLowerCase()}`;
  // Rewards in kind (#148).
  if (r.kind === "supplies") return `${r.food} kg food, ${r.water} kg water`;
  if (r.kind === "launch") return `${money(r.credit)} off a launch`;
  if (r.kind === "crew") return "a crew member";
  if (r.kind === "prototype") return `the ${EQUIPMENT_TYPES[r.equipment].name.toLowerCase()} (prototype)`;
  return `the ${MODULE_TYPES[r.module].name.toLowerCase()}`;
}

/** A complication's new terms in words, with what more they pay. */
export function complicationWords(comp: Complication): string {
  const more = comp.reward.money > 0 ? `+${money(comp.reward.money)}` : `+${comp.reward.publicInterest} interest`;
  return `${comp.text} (${more})`;
}

/** How a contract ended, in words, for its outcome notice. */
export function outcomeWords(o: ContractOutcome): string {
  const cash = moneyChange(o.money);
  const points = o.publicInterest === 0 ? "" : `, ${o.publicInterest > 0 ? "+" : "−"}${Math.abs(o.publicInterest).toFixed(0)} interest`;
  if (o.met) return `✓ ${o.title} met: ${cash}${points}.`;
  if (o.reason === "abandoned") return `✕ ${o.title} abandoned: ${cash}${points}.`;
  return `✕ ${o.title} failed: ${o.reason ?? "it was missed"}. ${cash}${points}.`;
}

/**
 * A sponsor's bloc and, for an offer, what meeting it costs with the rival
 * (#173): half a Standing level with each of the rival's sponsors met.
 */
export function blocWords(report: Pick<CampaignReport, "blocs">, sponsor: string): { bloc?: string; rivalry?: string } {
  const bloc = report.blocs.of[sponsor];
  if (!bloc) return {};
  const rival = BLOCS[BLOCS[bloc].rival];
  const half = RIVALRY.standingCost === 0.5 ? "half a Standing level" : `${RIVALRY.standingCost} of a Standing level`;
  return { bloc: BLOCS[bloc].short, rivalry: `Meeting it costs ${half} with each sponsor of ${rival.name}.` };
}

/** While a sponsor's bloc is under Scrutiny (#175): what its contract costs in interest, and that abandoning it costs no Standing. */
export function scrutinyWords(report: Pick<CampaignReport, "blocs" | "world">, sponsor: string, running: boolean): { scrutiny?: string } {
  const s = report.world.scrutiny;
  if (!s || report.blocs.of[sponsor] !== s.bloc) return {};
  const cost = `costs about ${WORLD.scrutiny.interestPerContract} interest an orbit`;
  // An Independent review (#201) under way or done.
  if (running && s.review === "done") return { scrutiny: `${BLOCS[s.bloc].short} is under scrutiny for ${s.orbitsLeft.toFixed(1)} more orbits, but an independent review has cleared the station's name: this costs no interest.` };
  if (running && s.review === "under way") return { scrutiny: `${BLOCS[s.bloc].short} is under scrutiny: this ${cost} until the independent review under way clears the station's name, or ${s.orbitsLeft.toFixed(1)} more orbits.` };
  return {
    scrutiny: running
      ? `${BLOCS[s.bloc].short} is under scrutiny: this ${cost} for ${s.orbitsLeft.toFixed(1)} more orbits. Abandoning it costs no Standing.`
      : `${BLOCS[s.bloc].short} is under scrutiny: running this ${cost} while it lasts, ${s.orbitsLeft.toFixed(1)} more orbits.`,
  };
}

/** Why a module's heat can't all get out, in words, or null when its cooling keeps up (#200). */
export function heatWhy(station: Station, moduleId: number, what: "lab" | "module" = "lab"): string | null {
  const held = heatHeldBack(stationReadings(station).heat, moduleId);
  if (!held.short) return null;
  const at = held.at;
  if (!at) return "the radiators on its cooling loop can't take it all: fit more radiators";
  const name = (id: number) => {
    const m = station.modules.find((x) => x.id === id);
    return m ? MODULE_TYPES[m.type].name.toLowerCase() : "module";
  };
  return `heat can't get out past the full ${name(at.a)}–${name(at.b)} connection (${at.capacity} kW): put radiators on the ${what}'s side of it, or move the ${what}`;
}

/**
 * The Long run's lines (#174): orbits of rack time left, that it can't be
 * paused or moved, and warnings: its lab near the band's edge, or a
 * spacecraft about to dock.
 */
export function longRunLines(station: Station, e: NonNullable<ContractProgress["experiment"]>): CardLine[] {
  const hoursPerOrbit = (TICKS_PER_ORBIT * SECONDS_PER_TICK) / 3600;
  const left = Math.max(0, (e.rackHours - e.hoursDone) / hoursPerOrbit);
  const lines: CardLine[] = [{ text: `The Long run: ${left.toFixed(1)} orbits of rack time left · it can't be paused or moved once started`, tone: "", kind: "info" }];
  if (!e.rack) return lines;
  const t = e.conditions.temperature;
  if (t.met && (t.value - t.min < 0.5 || t.max - t.value < 0.5)) {
    lines.push({ text: `The lab is near the edge of its band, at ${t.value.toFixed(1)} °C: ${t.max - t.value < 0.5 ? "cool it" : "warm it"} before quality is lost`, tone: "warn", kind: "check" });
  }
  const c = station.campaign;
  if ((c?.arrivals.length ?? 0) > 0 || station.modules.some((m) => m.attachment?.stage === "docking")) {
    lines.push({ text: "A spacecraft is docking or waiting to dock: dock it away from the lab, or it will disturb the Long run", tone: "warn", kind: "check" });
  }
  return lines;
}

function standingOf(sponsor: string, standing: Record<string, number>): ContractCard["standing"] {
  const level = standing[sponsor] ?? 0;
  const title = level === 0 ? "Meet their contracts to be trusted" : level === 1 ? "Trusted: bigger offers, better paid" : "Favoured: their biggest offers, best paid";
  return { level, word: STANDING.levels[level] ?? "new", title };
}


/** A contract's flags beside its kind (#149): a rush offer, a retainer, a programme's step. */
function shapeTags(k: Contract): ContractCard["tags"] {
  const programme = programmeWords(k);
  return [
    ...(k.controversial ? [{ text: "Controversial", className: "controversial" }] : []),
    ...(k.rush ? [{ text: "Rush", className: "rush" }] : []),
    ...(k.retainer ? [{ text: "Retainer", className: "retainer" }] : []),
    ...(programme ? [{ text: programme, className: "programme" }] : []),
  ];
}

/** A contract's kind of work, as the tag on its card. */
const WORK_WORDS: Record<Contract["work"], string> = { service: "Service", build: "Build", host: "Host", experiment: "Experiment" };
const workTag = (k: Contract) => ({ text: WORK_WORDS[k.work], className: `work work-${k.work}` });

/** Why a sponsor's launch is late, in words (#314). */
const HELD_WORDS: Record<LaunchHold, string> = {
  "stand-down": "late: launches were grounded",
  manoeuvre: "late: the station was turning",
  "supply-strike": "late: cargo launch crews were on strike",
};

/** What holds an offer's launch now (#314). */
const OFFER_HELD_WORDS: Record<LaunchHold, string> = {
  "stand-down": "Launches are grounded",
  manoeuvre: "The station is turning",
  "supply-strike": "Cargo launch crews are on strike",
};

/** Where a Host contract's visitors or payload are, their stay so far, and a visitors' wish (#147). */
function hostLines(k: ContractProgress): CardLine[] {
  const h = k.host;
  if (!h) return [];
  const who = h.kind === "visitors" ? "The visitors" : "The payload";
  const at = h.moduleId === undefined ? {} : { moduleId: h.moduleId };
  const state: CardLine =
    h.state === "coming"
      ? { text: `${who} ${h.kind === "visitors" ? "arrive" : "arrives"} in ${h.orbitsToArrival.toFixed(1)} orbits, on the sponsor's launch${h.heldBy ? ` (${HELD_WORDS[h.heldBy]})` : ""}`, tone: "", kind: "info" }
      : h.state === "waiting"
        ? { text: `${who} ${h.kind === "visitors" ? "are" : "is"} waiting to dock: choose a docking port. The clock is running.`, tone: "warn", kind: "info" }
        : h.state === "docking"
          ? { text: `${who} ${h.kind === "visitors" ? "are" : "is"} docking`, tone: "", kind: "info", ...at }
          : { text: `${who} aboard: ${h.stayed.toFixed(1)} of ${h.stay} orbits' stay`, tone: "good", kind: "goal", progress: Math.min(1, h.stayed / h.stay), ...at };
  const wish: CardLine[] = h.wish ? [{ text: `${h.wish.met ? "✓" : "✗"} Their wish: ${h.wish.label.toLowerCase()} (pays more if met at the end)`, tone: h.wish.met ? "good" : "", kind: "check" }] : [];
  return [state, ...wish];
}

/** Time left with something still to finish is short from here, in orbits (#370). */
const SHORT_ORBITS = 2;

function runningCard(station: Station, report: CampaignReport, k: ContractProgress): ContractCard {
  const build = k.contract.work === "build";
  const lines: CardLine[] = [
    // A light per hold: green while held; red with how long it's been broken and how long until it fails.
    // A Build contract's are targets: done or not yet.
    ...k.holds.map(
      (h): CardLine =>
        build
          ? { text: `${h.met ? "✓" : "✗"} ${h.label} · now ${h.now}`, tone: h.met ? "good" : "", kind: "hold", ...(h.moduleId === undefined ? {} : { moduleId: h.moduleId }) }
          : h.met
          ? { text: `${h.label} · now ${h.now}`, tone: "good", kind: "hold", ...(h.moduleId === undefined ? {} : { moduleId: h.moduleId }) }
          : {
              text: `${h.label} · now ${h.now} · broken ${seconds(h.brokenTicks)}${h.ticksToFail !== null ? `, fails in ${seconds(h.ticksToFail)}` : ""}`,
              tone: "bad",
              kind: "hold",
              ...(h.moduleId === undefined ? {} : { moduleId: h.moduleId }),
            },
    ),
    ...k.goals.map((g): CardLine => ({ text: `${g.label}: ${g.value.toFixed(1)} of ${g.target}`, tone: g.met ? "good" : "", kind: "goal", progress: Math.min(1, g.value / g.target) })),
    ...hostLines(k),
  ];
  let rackPicker: RackPicker | undefined;
  const e = k.experiment;
  if (e) {
    const check = (met: boolean, label: string): CardLine => ({ text: `${met ? "✓" : "✗"} ${label}`, tone: met ? "good" : "warn", kind: "check" });
    const quality = e.quality === null ? "–" : `${Math.round(e.quality * 100)}%`;
    const passing = e.quality === null || e.quality >= e.pass;
    if (e.stage === "sending") {
      lines.push({ text: `✓ Passed at ${quality}. Sending results: ${e.dataSent.toFixed(1)} / ${e.dataGB} GB`, tone: "good", kind: "check" });
    } else {
      // Experiments run in lab racks fitted in a lab (#225): a rack anywhere else can't be picked.
      const racks = station.modules
        .filter((m) => m.type === "lab")
        .flatMap((m) => m.slots.flatMap((s, i) => (makesData(s) ? [{ value: mountKey(m.id, { kind: "slot", index: i }), label: `${MODULE_TYPES[m.type].name} · rack in slot ${i + 1}` }] : [])));
      // Quality is measured once it has run at all: then the Long run is under way.
      const started = k.contract.experiment?.longRun === true && e.rack !== null && e.quality !== null;
      rackPicker = {
        contractId: k.id,
        label: `Rack for ${k.contract.title}`,
        options: [{ value: "", label: racks.length === 0 ? "No lab rack yet" : "Not running" }, ...racks],
        current: e.rack ? mountKey(e.rack.moduleId, { kind: "slot", index: e.rack.slot }) : "",
        ...(started ? { locked: "The Long run can't be paused or moved once it has started." } : {}),
      };
      lines.push({ text: `Quality ${quality} (needs ${Math.round(e.pass * 100)}%) · ${e.hoursDone.toFixed(1)} / ${Number.isInteger(e.rackHours) ? e.rackHours : e.rackHours.toFixed(1)} rack-hours`, tone: passing ? "" : "warn", kind: "info" });
      // The Long run (#174): orbits of rack time left, and what threatens it.
      if (k.contract.experiment?.longRun) lines.push(...longRunLines(station, e));
      // A hot experiment (#200): where its lab's heat can't get out.
      if (k.contract.experiment?.heatKw && e.rack) {
        const why = heatWhy(station, e.rack.moduleId);
        if (why) lines.push({ text: `Its rack runs ${k.contract.experiment.heatKw} kW hot, and ${why}`, tone: "warn", kind: "check" });
      }
      if (!e.rack) lines.push({ text: racks.length === 0 ? "Not running: it needs a lab rack in a lab" : "Not running: choose its rack", tone: "warn", kind: "check" });
      if (e.rack) {
        const t = e.conditions.temperature;
        const d = e.conditions.disturbed;
        lines.push(
          check(e.conditions.powered, "Rack powered"),
          check(e.conditions.tended, e.conditions.scientist ? "Rack tended by a scientist: a quarter faster" : "Rack tended by crew"),
          check(t.met, `Lab at ${t.value.toFixed(1)} °C (${t.min} to ${t.max} °C)`),
          // What's disturbing the lab, so the player knows what to fix (#146).
          check(!d || k.contract.experiment?.disturbanceAllowed === true, d ? `Disturbed: ${d.text}${k.contract.experiment?.disturbanceAllowed ? " (allowed)" : ""}` : "Lab undisturbed"),
        );
      }
    }
  }
  const chosen = k.rewardChoice === undefined ? undefined : k.contract.rewardChoices?.[k.rewardChoice];
  const pays =
    k.contract.kind === "research"
      ? `pays up to ${money(k.contract.reward.money)} and +${k.contract.reward.publicInterest} interest`
      : chosen
        ? `pays ${rewardWords(chosen)}`
        : `pays ${money(k.contract.reward.money)}`;
  const left = Math.ceil(k.orbitsLeft);
  const comp = k.contract.complication;
  const r = k.retainer;
  // Little time left is a problem only while there's something still to finish.
  const unfinished = k.goals.some((g) => !g.met) || (build && k.holds.some((h) => !h.met)) || (e !== null && e !== undefined);
  // A Retainer (#149): paid each orbit, free to end once its minimum term is done; 2 lapses end it.
  if (r) {
    lines.push({
      text: `Lapses: ${r.lapses} of ${RETAINER.lapsesToEnd} (a hold broken past its grace; ${RETAINER.lapsesToEnd} end it)`,
      tone: r.lapses > 0 ? "warn" : "",
      kind: "info",
    });
  }
  return {
    state: "running",
    key: `c${k.id}`,
    pay: r ? `${money(r.perOrbit)} an orbit` : k.contract.kind === "research" ? `up to ${money(k.contract.reward.money)}` : chosen ? rewardWords(chosen) : payShort(k.contract),
    left: r ? { text: r.free ? "free to end" : "retainer", short: false } : { text: `${left} orbit${left === 1 ? "" : "s"} left`, short: unfinished && k.orbitsLeft <= SHORT_ORBITS },
    warnings: [],
    title: k.contract.title,
    sponsor: k.contract.sponsor,
    standing: standingOf(k.contract.sponsor, report.standing),
    ...(report.blocs.of[k.contract.sponsor] ? { bloc: BLOCS[report.blocs.of[k.contract.sponsor] as BlocId].short } : {}),
    ...scrutinyWords(report, k.contract.sponsor, true),
    tags: [workTag(k.contract), ...shapeTags(k.contract)],
    terms: r
      ? `${money(r.perOrbit)} each orbit its holds are met · ${r.free ? "free to end now" : `Free to end from orbit ${orbitAt(r.freeFrom)}`}`
      : `${left} orbit${left === 1 ? "" : "s"} left · ${pays}`,
    elapsed: r
      ? { share: k.elapsed, title: `${Math.round(k.elapsed * 100)}% of its ${k.contract.orbits}-orbit minimum term done` }
      : { share: k.elapsed, title: `${Math.round(k.elapsed * 100)}% of its ${k.contract.orbits} orbits used` },
    lines,
    ...(rackPicker ? { rackPicker } : {}),
    ...(comp && k.complication === "pending"
      ? {
          complication: {
            text: complicationWords(comp),
            actions: [
              { label: "Take new terms", command: { type: "decide-complication", contractId: k.id, take: true } },
              { label: "Carry on", command: { type: "decide-complication", contractId: k.id, take: false } },
            ],
          },
        }
      : {}),
    actions: [
      r
        ? {
            label: "End retainer",
            title: r.free ? "Free now: its minimum term is done" : `Costs a ${money(k.contract.penalty.money)} fee until orbit ${orbitAt(r.freeFrom)}`,
            command: { type: "abandon-contract", contractId: k.id },
          }
        : { label: "Abandon", title: "Costs the same as missing it", command: { type: "abandon-contract", contractId: k.id } },
      // Under Scrutiny (#201): an Independent review clears the station's name.
      ...(report.world.scrutiny && !report.world.scrutiny.review && report.blocs.of[k.contract.sponsor] === report.world.scrutiny.bloc
        ? [{ label: "Independent review", title: REVIEW_TITLE, command: { type: "queue-review" } as Command }]
        : []),
    ],
  };
}

/** What an Independent review does and costs (#201). */
export const REVIEW_TITLE = `$${WORLD.scrutiny.reviewMoney}M and about ${Math.round(JOB_TICKS.review / TICKS_PER_ORBIT)} orbits of one crew member's time: once done, the bloc's contracts cost no interest for the rest of the scrutiny`;

/** Why no more can be accepted now, or null: the running limit (#123). */
export function limitReached(report: CampaignReport): string | null {
  const running = report.contracts.length;
  if (running < report.runningLimit) return null;
  return atLimitWords(running, report.unlocks.filter((u) => u.status === "developed").map((u) => u.id));
}

const WITHDRAWN = "Withdrawn by its sponsor while you were looking";

/** What an offer pays, for its face. */
function payWords(k: Contract): string {
  if (k.kind === "research") return `up to ${money(k.reward.money)} and +${k.reward.publicInterest} interest, by quality`;
  if (k.rewardChoices) return `a choice of ${k.rewardChoices.length} rewards`;
  if (k.retainer) return `pays ${money(k.retainer.perOrbit)} each orbit`;
  // A controversial offer's cost is on its face (#150).
  if (k.controversial) return `pays ${money(k.reward.money)} · costs ${k.controversial.publicInterest} interest`;
  return `pays ${money(k.reward.money)}`;
}

/** What a contract pays in a word or two, beside its title (#370). */
function payShort(k: Contract): string {
  if (k.kind === "research") return `up to ${money(k.reward.money)}`;
  if (k.rewardChoices) return `a choice of ${k.rewardChoices.length}`;
  if (k.retainer) return `${money(k.retainer.perOrbit)} an orbit`;
  return k.reward.money > 0 || k.reward.publicInterest === 0 ? money(k.reward.money) : `+${k.reward.publicInterest} interest`;
}

/** What to know about an offer before opening it (#370), each in a few words: the rest is in its detail. */
function offerWarnings(report: Pick<CampaignReport, "blocs" | "world">, offer: ShownOffer, tick: number): string[] {
  const k = offer.contract;
  const bloc = report.blocs.of[k.sponsor];
  const orbits = offer.withdrawAt === undefined ? 0 : Math.max(1, Math.ceil((offer.withdrawAt - tick) / TICKS_PER_ORBIT));
  return [
    ...(k.controversial ? [`Controversial: costs ${k.controversial.publicInterest} interest`] : []),
    ...(k.rush && orbits > 0 ? [`Rush: withdrawn in ${orbits} orbit${orbits === 1 ? "" : "s"}`] : []),
    ...(bloc && report.world.scrutiny?.bloc === bloc ? [`${BLOCS[bloc].short} is under scrutiny`] : []),
    ...(bloc ? [`Costs Standing with the ${BLOCS[BLOCS[bloc].rival].short}`] : []),
  ];
}

/** A leaning's bonus, in words: what it pays, and what for. */
function bonusWords(b: NonNullable<Contract["bonus"]>): string {
  const paid = [b.money > 0 ? money(b.money) : "", b.publicInterest > 0 ? `+${b.publicInterest} interest` : ""].filter((w) => w).join(" and ");
  return `${paid} more for ${BONUS_WORDS[b.for]}`;
}

/** A need's payback in words (#147): "a habitat: $200.0M · pays back in 4 visits". */
export function paybackWords(p: NonNullable<Need["payback"]>, k: Contract): string {
  const unit = k.host?.kind === "visitors" ? "visit" : "contract like this";
  const units = p.contracts === 1 ? unit : k.host?.kind === "visitors" ? "visits" : "contracts like this";
  return `${p.purchase}: ${money(p.price)} · pays back in ${p.contracts} ${units}`;
}

/** A Host offer's visitors or payload in words (#147): what comes, how, and for how long; and a visitors' wish. */
function hostWords(k: Contract, held: ReturnType<typeof offerHeld>): string[] {
  const h = k.host;
  if (!h) return [];
  const who = h.kind === "visitors" ? `${h.visitors} ${h.visitors === 1 ? "visitor" : "visitors"}, in their own spacecraft` : "Their payload";
  const lines = [`${who}: launched free${held ? "" : " at the next window"}, staying ${h.stay} orbits once docked.`];
  // Launches held (#314): the offer says how long its visitors or payload would take, as they'd fill a contract slot until then.
  if (held) lines.push(`${OFFER_HELD_WORDS[held.by]}: ${h.kind === "visitors" ? "they'd arrive" : "it would arrive"} in about ${Math.ceil(held.arrivesInOrbits)} orbits, and the contract runs longer by the wait.`);
  if (h.kind === "visitors" && h.wish) lines.push(`Their wish: ${holdLabel(h.wish).toLowerCase()}, for ${money(wishBonus(k))} more.`);
  return lines;
}

/** One Needs verdict for an offer's face: ready, or how many needs to sort, naming the first. */
export function verdictOf(needs: readonly Need[]): OfferFace["verdict"] {
  const unmet = needs.filter((n) => !n.met);
  const [first] = unmet;
  if (!first) return { text: "✓ Ready", short: "✓ Ready", ready: true };
  return { text: `✗ ${unmet.length} to sort: ${first.text}`, short: `✗ ${unmet.length} to sort`, ready: false };
}

/** An offer's length and what's at risk, in words; a Retainer's terms (#149). */
function termsWords(k: Contract): string {
  if (k.retainer) {
    return `No end date · paid each orbit its holds are met · free to end after ${k.orbits} orbits; ending sooner costs ${money(k.penalty.money)} · ${RETAINER.lapsesToEnd} lapses end it`;
  }
  const terms = `${k.orbits} orbits · ${k.kind === "research" ? `−${k.penalty.publicInterest} interest if it fails` : `fee ${money(k.penalty.money)} if it's missed`}`;
  // Controversial work (#150): what accepting costs, at once.
  if (k.controversial) return `${terms} · accepting costs ${k.controversial.publicInterest} public interest, and a level of standing with every Flagship sponsor`;
  return terms;
}

/** When an offer that runs out is withdrawn (#149): a rush offer, or a programme's waiting step. */
function withdrawWords(offer: Offer, tick: number): string | undefined {
  if (offer.withdrawAt === undefined) return undefined;
  const orbits = Math.max(0, (offer.withdrawAt - tick) / TICKS_PER_ORBIT);
  const when = orbits <= 1 ? "within the orbit" : `in ${Math.ceil(orbits)} orbits`;
  return offer.contract.rush ? `A rush offer: withdrawn ${when} if it isn't taken.` : `Waits for you: withdrawn ${when}, ending the programme, if it isn't taken.`;
}

function offerCard(report: CampaignReport, offer: ShownOffer, needs: Need[], tick: number, held: ReturnType<typeof offerHeld>): ContractCard {
  const k = offer.contract;
  const withdraw = withdrawWords(offer, tick);
  const full = offer.held === "withdrawn" ? WITHDRAWN : limitReached(report);
  // Only one Breakthrough programme at a time (#174).
  const busy = report.breakthroughBusy && k.breakthrough && report.breakthroughBusy.bloc !== k.breakthrough.bloc ? report.breakthroughBusy.why : null;
  // A choice of reward is picked by the button that accepts it.
  const actions: CardAction[] = offer.teaser
    ? [{ label: "Accept", title: "Develop and dock a lab to take research contracts", command: null }]
    : full || busy
      ? (k.rewardChoices ? k.rewardChoices.map((r) => `Take ${rewardWords(r)}`) : ["Accept"]).map((label) => ({ label, title: full ?? busy ?? "", command: null }))
      : k.rewardChoices
      ? k.rewardChoices.map((r, i) => ({ label: `Take ${rewardWords(r)}`, title: `Accept, for ${rewardWords(r)}`, command: { type: "accept-contract", offerId: offer.offerId, reward: i } }))
      : [{ label: "Accept", command: { type: "accept-contract", offerId: offer.offerId } }];
  return {
    state: offer.teaser ? "teaser" : "offer",
    key: `o${offer.offerId}`,
    pay: payShort(k),
    warnings: offerWarnings(report, offer, tick),
    title: k.title,
    sponsor: k.sponsor,
    standing: standingOf(k.sponsor, report.standing),
    offerId: offer.offerId,
    tags: [
      workTag(k),
      ...shapeTags(k),
      ...(offer.held === "withdrawn" ? [{ text: "Withdrawn", className: "withdrawn" }] : offer.held === "fresh" ? [{ text: "New", className: "new" }] : []),
      ...(offer.teaser ? [{ text: "Needs a lab", className: "needs" }] : []),
      ...(k.template === undefined ? [{ text: "Story", className: "story" }] : []),
    ],
    tier: SPONSOR_TIERS[k.tier ?? STORY_SPONSORS[k.sponsor]?.tier ?? "local"].name,
    ...blocWords(report, k.sponsor),
    ...scrutinyWords(report, k.sponsor, false),
    face: { pay: payWords(k), verdict: verdictOf(needs) },
    detail: {
      ...(k.pitch ? { pitch: k.pitch } : {}),
      brief: k.brief,
      needs: needs.map((n) => ({ text: n.text, met: n.met, ...(n.payback ? { payback: paybackWords(n.payback, k) } : {}) })),
      ...(k.host ? { host: hostWords(k, held) } : {}),
      terms: termsWords(k),
      ...(withdraw ? { withdraw } : {}),
      ...(k.bonus ? { bonus: bonusWords(k.bonus) } : {}),
    },
    lines: [],
    actions,
    ...(offer.held ? { held: offer.held } : {}),
  };
}

/**
 * The contracts window as cards: running contracts first, then offers the
 * station can meet, then a teaser it can't meet yet; and its footnotes. With
 * `held` (the offers shown last, while the window stays open), the board
 * holds still (#133); `offers` is what to hold next.
 */
export function contractCards(
  station: Station,
  report: CampaignReport,
  held: readonly ShownOffer[] | null = null,
  guide?: GuideStep["offers"],
): { cards: ContractCard[]; notes: string[]; offers: ShownOffer[] } {
  const offers = heldBoard(held, report.board);
  const needs = offersNeeds(station, offers.map((o) => o.contract));
  const cards = offers.map((o, i) => {
    const card = offerCard(report, o, needs[i] ?? [], station.tick, offerHeld(station, o.contract));
    return guide && !o.teaser && guidedOffer(o.contract, guide) ? { ...card, guided: true } : card;
  });
  return {
    offers,
    // Offers the guide points at go first (#191); the rest keep the board's order.
    cards: [...report.contracts.map((k) => runningCard(station, report, k)), ...cards.filter((c) => c.guided), ...cards.filter((c) => !c.guided)],
    notes: [
      ...(report.board.length === 0 ? ["No offers right now."] : []),
      `Running ${report.contracts.length} of ${report.runningLimit} at most. A new offer each orbit; on a full board of ${BOARD.max}, the oldest is withdrawn.`,
    ],
  };
}

/** Whether an offer is one a guide step points at (#191). */
export function guidedOffer(contract: Contract, guide: NonNullable<GuideStep["offers"]>): boolean {
  return guide === "breakthrough" ? contract.breakthrough !== undefined : contract.kind === "research";
}

/** A sponsor met, for the Sponsors tab (#145): its tier, standing and progress, leaning, and what it offers now. */
export interface SponsorCard {
  name: string;
  tier: string;
  /** Its bloc, from chapter 5 (#173). */
  bloc?: string;
  standing: ContractCard["standing"];
  progress: string;
  leaning: string;
  offers: string;
}

const WORK_PLURAL: Record<Contract["work"], string> = { service: "service", build: "build", host: "hosting", experiment: "experiment" };

/**
 * The Sponsors tab (#145): each sponsor met, and a note of the public
 * interest each tier needs, with which are open now.
 */
export function sponsorsPage(report: Pick<CampaignReport, "sponsors" | "publicInterest">): { tiers: string; cards: SponsorCard[]; empty: string | null } {
  const pi = report.publicInterest;
  const national = SPONSOR_TIERS.national.publicInterest;
  const flagship = SPONSOR_TIERS.flagship.publicInterest;
  const now = pi >= flagship ? "every tier offers" : pi >= national ? "Local and National sponsors offer" : "only Local sponsors offer";
  const tiers = `Local sponsors always offer; National ones from public interest ${national}; Flagship ones from ${flagship}. Public interest is ${Math.round(pi)}, so ${now}.`;
  const cards = report.sponsors.map((s: SponsorReport): SponsorCard => {
    const t = SPONSOR_TIERS[s.tier];
    const top = STANDING.levels.length - 1;
    const next = STANDING.levels[s.standing + 1];
    const better = Math.round(STANDING.rewardPerLevel * s.standing * 100);
    return {
      name: s.name,
      tier: t.name,
      ...(s.bloc ? { bloc: BLOCS[s.bloc].short } : {}),
      standing: standingOf(s.name, { [s.name]: s.standing }),
      progress: `${s.standing >= top ? "The highest standing" : `Meet one more of their contracts to be ${next}`}${s.cooled ? " · Cooled after your controversial work" : ""}${s.strained ? ` · Strained by your work for ${s.bloc ? BLOCS[BLOCS[s.bloc].rival].name : "a rival"}: once more costs a level` : ""}`,
      leaning:
        s.works.length === 0
          ? "No leaning known"
          : `Offers mostly ${s.works.map((w) => WORK_PLURAL[w]).join(" and ")} work · rewards ${BONUS_WORDS[s.rewards]}`,
      offers: `${s.standing === 0 ? "Its usual offers" : s.standing === 1 ? "Bigger offers" : "Its biggest offers"}, paying ${t.pay === 1 ? "Local rates" : `${t.pay}× Local rates`}${better > 0 ? `, ${better}% more for your standing` : ""}`,
    };
  });
  return { tiers, cards, empty: cards.length === 0 ? "No sponsors met yet: accept a contract to meet its sponsor." : null };
}
