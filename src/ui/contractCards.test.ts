// Contract cards as data (#96): how the contracts window reads, and what each
// button sends, checked without a browser.
import { describe, expect, it } from "vitest";
import {
  advance,
  breakthroughContract,
  applyCommand,
  campaignOf,
  contractById,
  createCampaign,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Contract,
  type Station,
} from "../sim";
import { REVIEW_TITLE, scrutinyWords, blocWords, complicationWords, contractCards, heldBoard, outcomeWords, rewardWords, sponsorsPage, verdictOf } from "./contractCards";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const cardsOf = (station: Station) => {
  const report = campaignOf(station);
  if (!report) throw new Error("not a campaign");
  return contractCards(station, report);
};
const offering = (...board: { offerId: number; contract: Contract; teaser?: true; withdrawAt?: number }[]): Station => {
  const base = createCampaign(1);
  return { ...base, campaign: { ...campaign(base), board, standing: { "Halden Biomedical": 1 } } };
};

describe("contract cards", () => {
  it("an offer's face: its title, sponsor and standing, its flags, its pay and a Needs verdict, and Accept sending accept-contract", () => {
    const [card] = cardsOf(offering({ offerId: 5, contract: contractById("sleep-study") })).cards;
    expect(card).toMatchObject({
      state: "offer",
      title: "Sleep study",
      sponsor: "Halden Biomedical",
      standing: { level: 1, word: "trusted" },
      tags: [
        { text: "Service", className: "work work-service" },
        { text: "Story", className: "story" },
      ],
      offerId: 5,
      face: { pay: "pays $4.0M", verdict: { text: "✓ Ready", short: "✓ Ready", ready: true } },
      actions: [{ label: "Accept", command: { type: "accept-contract", offerId: 5 } }],
    });
  });

  it("a choice of reward: one button per reward, each accepting with its own", () => {
    const contract: Contract = { ...contractById("sleep-study"), rewardChoices: [{ kind: "money", money: 6 }, { kind: "interest", publicInterest: 3 }] };
    const [card] = cardsOf(offering({ offerId: 5, contract })).cards;
    expect(card?.face?.pay).toBe("a choice of 2 rewards");
    expect(card?.detail?.terms).toBe("6 orbits · fee $1.0M if it's missed");
    expect(card?.actions).toEqual([
      { label: "Take $6.0M", title: "Accept, for $6.0M", command: { type: "accept-contract", offerId: 5, reward: 0 } },
      { label: "Take +3 interest", title: "Accept, for +3 interest", command: { type: "accept-contract", offerId: 5, reward: 1 } },
    ]);
  });

  it("a teaser comes last, tagged Needs a lab, with Accept disabled", () => {
    const { cards } = cardsOf(offering({ offerId: 7, contract: contractById("cool-flames"), teaser: true }, { offerId: 5, contract: contractById("sleep-study") }));
    expect(cards.map((c) => c.state)).toEqual(["offer", "teaser"]);
    expect(cards[1]).toMatchObject({ tags: [{ text: "Experiment" }, { text: "Needs a lab" }, { text: "Story" }], actions: [{ label: "Accept", command: null }] });
  });

  it("a running contract: time left and what it pays, a light per hold, and Abandon", () => {
    const s = ok(applyCommand(offering({ offerId: 5, contract: contractById("sleep-study") }), { type: "accept-contract", offerId: 5 }));
    const [card] = cardsOf(advance(s, TICKS_PER_ORBIT)).cards;
    const id = campaign(s).contracts[0]?.id ?? 0;
    expect(card).toMatchObject({
      state: "running",
      terms: "5 orbits left · pays $4.0M",
      lines: [{ text: "2 crew aboard · now 2", tone: "good", kind: "hold" }],
      actions: [{ label: "Abandon", command: { type: "abandon-contract", contractId: id } }],
    });
    expect(card?.elapsed?.title).toMatch(/of its 6 orbits used/);
  });

  it("a closed entry says what it pays and how long is left, short once something's still to finish (#370)", () => {
    const withGoal: Contract = { ...contractById("sleep-study"), goals: [{ kind: "downlinked", atLeast: 50 }] };
    const left = (contract: Contract, orbits: number) => {
      const s = ok(applyCommand(offering({ offerId: 5, contract }), { type: "accept-contract", offerId: 5 }));
      const c = campaign(s);
      const later = { ...s, campaign: { ...c, contracts: c.contracts.map((k) => ({ ...k, acceptedTick: s.tick - (contract.orbits - orbits) * TICKS_PER_ORBIT })) } };
      return cardsOf(later).cards[0];
    };
    expect(left(contractById("sleep-study"), 5)).toMatchObject({ pay: "$4.0M", left: { text: "5 orbits left", short: false } });
    // Nothing left to do but hold on: the end is no worry.
    expect(left(contractById("sleep-study"), 1)?.left).toEqual({ text: "1 orbit left", short: false });
    expect(left(withGoal, 5)?.left?.short).toBe(false);
    expect(left(withGoal, 1)?.left?.short).toBe(true);
  });

  it("a closed offer warns of what it costs besides work (#370)", () => {
    const plain = contractById("sleep-study");
    const [quiet, loud] = cardsOf(
      offering({ offerId: 5, contract: plain }, { offerId: 6, contract: { ...plain, controversial: { publicInterest: 6 }, rush: true }, withdrawAt: 2 * TICKS_PER_ORBIT }),
    ).cards;
    expect(quiet?.warnings).toEqual([]);
    expect(loud?.warnings).toEqual(["Controversial: costs 6 interest", "Rush: withdrawn in 2 orbits"]);
  });

  it("a waiting complication: its new terms, and both answers", () => {
    const contract: Contract = {
      ...contractById("sleep-study"),
      complication: { kind: "extension", at: 0.5, text: "Keep the crew aboard 3 orbits longer, for more pay.", orbits: 3, reward: { money: 2, publicInterest: 0 } },
    };
    const s = advance(ok(applyCommand(offering({ offerId: 5, contract }), { type: "accept-contract", offerId: 5 })), 3 * TICKS_PER_ORBIT + 1);
    const id = campaign(s).contracts[0]?.id ?? 0;
    expect(cardsOf(s).cards[0]?.complication).toEqual({
      text: "Keep the crew aboard 3 orbits longer, for more pay. (+$2.0M)",
      actions: [
        { label: "Take new terms", command: { type: "decide-complication", contractId: id, take: true } },
        { label: "Carry on", command: { type: "decide-complication", contractId: id, take: false } },
      ],
    });
  });

  it("says when the board is empty, how many are running of the limit, and how offers come", () => {
    expect(cardsOf(offering()).notes).toEqual([
      "No offers right now.",
      "Running 0 of 3 at most. A new offer each orbit; on a full board of 4, the oldest is withdrawn.",
    ]);
  });

  it("an offer and a teaser each have a Needs line, ticked or crossed against the station (#124)", () => {
    const research = { ...contractById("sleep-study"), id: "r", title: "Research", holds: [{ kind: "crew" as const, atLeast: 2 }], experiment: { rackHours: 6, minC: 19, maxC: 23, dataGB: 2 } };
    const crewy = { ...contractById("sleep-study"), id: "c", title: "Crewy", holds: [{ kind: "crew" as const, atLeast: 4 }] };
    const cards = cardsOf(offering({ offerId: 1, contract: crewy }, { offerId: 2, contract: research, teaser: true })).cards;
    expect(cards.find((c) => c.title === "Crewy")?.detail?.needs).toEqual([{ text: "4 crew", met: false }]);
    expect(cards.find((c) => c.state === "teaser")?.detail?.needs).toEqual([
      { text: "a lab", met: false },
      { text: "a lab rack in it", met: false },
      { text: "the lab at 19–23 °C", met: false },
      { text: "2 crew", met: true },
    ]);
  });

  it("an offer's verdict: ready, or how many needs to sort, naming the first (#144)", () => {
    const crewy = { ...contractById("sleep-study"), id: "c", title: "Crewy", holds: [{ kind: "crew" as const, atLeast: 4 }] };
    const teaser = { ...contractById("cool-flames"), holds: [{ kind: "crew" as const, atLeast: 2 }] };
    const cards = cardsOf(offering({ offerId: 1, contract: crewy }, { offerId: 2, contract: teaser, teaser: true })).cards;
    expect(cards[0]?.face?.verdict).toEqual({ text: "✗ 1 to sort: 4 crew", short: "✗ 1 to sort", ready: false });
    expect(cards[1]?.face?.verdict).toEqual({ text: "✗ 3 to sort: a lab", short: "✗ 3 to sort", ready: false });
    expect(verdictOf([])).toEqual({ text: "✓ Ready", short: "✓ Ready", ready: true });
  });

  it("an offer's detail: its brief, every Need, its length and what's at risk (#144)", () => {
    const [service, research] = cardsOf(offering({ offerId: 5, contract: contractById("sleep-study") }, { offerId: 6, contract: contractById("cool-flames") })).cards;
    expect(service?.detail).toEqual({
      brief: contractById("sleep-study").brief,
      needs: [{ text: "2 crew", met: true }],
      terms: "6 orbits · fee $1.0M if it's missed",
    });
    expect(research?.face?.pay).toBe("up to $2.0M and +6 interest, by quality");
    expect(research?.detail?.terms).toBe("18 orbits · −3 interest if it fails");
  });

  it("a running card has no face or detail: its lights and bars stay on it", () => {
    const station = ok(applyCommand(offering({ offerId: 5, contract: contractById("sleep-study") }), { type: "accept-contract", offerId: 5 }));
    const [card] = cardsOf(station).cards;
    expect(card?.state).toBe("running");
    expect(card?.face).toBeUndefined();
    expect(card?.detail).toBeUndefined();
    expect(card?.terms).toMatch(/orbits left/);
  });

  it("at the running limit, an offer's Accept is disabled, saying why (#123)", () => {
    const studies = Array.from({ length: 4 }, (_, i) => ({ offerId: 10 + i, contract: { ...contractById("sleep-study"), id: `s${i}`, title: `Study ${i}`, orbits: 20 } }));
    const full = [10, 11, 12].reduce((s, offerId) => ok(applyCommand(s, { type: "accept-contract", offerId })), offering(...studies));
    const offer = cardsOf(full).cards.find((c) => c.state === "offer");
    expect(offer?.actions).toEqual([{ label: "Accept", title: "3 contracts are running, the most at once. Every 2 crew aboard raise the limit by one. Mission control adds 2.", command: null }]);
    expect(cardsOf(full).notes).toContain("Running 3 of 3 at most. A new offer each orbit; on a full board of 4, the oldest is withdrawn.");
  });
});

describe("sponsors (#145)", () => {
  it("an offer shows its sponsor's tier, and its detail the pitch and the leaning's bonus", () => {
    const contract: Contract = { ...contractById("sleep-study"), tier: "national", pitch: "Please quote the reference number in all correspondence.", bonus: { for: "reliability", money: 1, publicInterest: 0 } };
    const [card] = cardsOf(offering({ offerId: 5, contract })).cards;
    expect(card?.tier).toBe("National");
    expect(card?.detail).toMatchObject({ pitch: "Please quote the reference number in all correspondence.", bonus: "$1.0M more for no lapses" });
    // A story sponsor's tier is its own.
    const [story] = cardsOf(offering({ offerId: 6, contract: contractById("bone-cells") })).cards;
    expect(story?.tier).toBe("National");
  });

  it("the Sponsors tab: each sponsor met with tier, standing and progress, leaning and what it offers, and the tiers' thresholds", () => {
    const page = sponsorsPage({
      publicInterest: 45,
      sponsors: [
        { name: "Nordvik Space Agency", tier: "national", works: ["build", "service"], rewards: "speed", standing: 1, cooled: false },
        { name: "Linmouth College", tier: "local", works: ["experiment", "host"], rewards: "quality", standing: 0, cooled: false },
        { name: "Varga Telecom Global", tier: "flagship", works: ["service", "build"], rewards: "reliability", standing: 2, cooled: false },
      ],
    });
    expect(page.cards[0]).toEqual({
      name: "Nordvik Space Agency",
      tier: "National",
      standing: { level: 1, word: "trusted", title: "Trusted: bigger offers, better paid" },
      progress: "Meet one more of their contracts to be favoured",
      leaning: "Offers mostly build and service work · rewards finishing early",
      offers: "Bigger offers, paying 1.5× Local rates, 15% more for your standing",
    });
    expect(page.cards[1]).toMatchObject({ progress: "Meet one more of their contracts to be trusted", leaning: "Offers mostly experiment and hosting work · rewards 80% quality or better", offers: "Its usual offers, paying Local rates" });
    expect(page.cards[2]).toMatchObject({ progress: "The highest standing", offers: "Its biggest offers, paying 2.2× Local rates, 30% more for your standing" });
    expect(page.tiers).toBe("Local sponsors always offer; National ones from public interest 40; Flagship ones from 65. Public interest is 45, so Local and National sponsors offer.");
    expect(page.empty).toBeNull();
    expect(sponsorsPage({ publicInterest: 30, sponsors: [] }).empty).toMatch(/No sponsors met yet/);
  });

  it("from chapter 5 (#173): a sponsor's bloc, a strain, and what an offer costs with the rival bloc", () => {
    const page = sponsorsPage({
      publicInterest: 80,
      sponsors: [{ name: "Nordvik Space Agency", tier: "national", works: ["build"], rewards: "speed", standing: 1, cooled: false, bloc: "talon", strained: true }],
    });
    expect(page.cards[0]?.bloc).toBe("Talon Compact");
    expect(page.cards[0]?.progress).toMatch(/Strained by your work for the Aster Accord: once more costs a level/);
    expect(blocWords({ blocs: { of: { "Nordvik Space Agency": "talon" }, strained: [] } }, "Nordvik Space Agency")).toEqual({
      bloc: "Talon Compact",
      rivalry: "Meeting it costs half a Standing level with each sponsor of the Aster Accord.",
    });
    expect(blocWords({ blocs: { of: {}, strained: [] } }, "Halden Biomedical")).toEqual({});
  });
});

describe("Breakthrough programmes (#174)", () => {
  const programmes = () => {
    const s = offering({ offerId: 20, contract: breakthroughContract(1, "aster", 0) }, { offerId: 21, contract: breakthroughContract(1, "talon", 0) });
    return { ...s, campaign: { ...campaign(s), chapter: 5, breakthrough: { rest: {}, delivered: [] } } };
  };

  it("while one runs, the other bloc's offer can't be accepted, saying why", () => {
    const taken = ok(applyCommand(programmes(), { type: "accept-contract", offerId: 20 }));
    const offer = cardsOf(taken).cards.find((c) => c.offerId === 21);
    expect(offer?.actions).toEqual([{ label: "Accept", title: "Only one Breakthrough programme can run at a time: “Bone Regrowth” for the Aster Accord is under way.", command: null }]);
  });

  it("the Long run's card counts down its rack time and says it can't be paused or moved", () => {
    const s = programmes();
    const long = { ...s, campaign: { ...campaign(s), board: [{ offerId: 22, contract: breakthroughContract(1, "aster", 2) }], breakthrough: { rest: {}, delivered: [], running: { bloc: "aster" as const, step: 2 } } } };
    const taken = ok(applyCommand(long, { type: "accept-contract", offerId: 22 }));
    const card = cardsOf(taken).cards.find((c) => c.state === "running");
    expect(card?.lines.map((l) => l.text).join("\n")).toMatch(/The Long run: 16\.0 orbits of rack time left · it can't be paused or moved once started/);
  });
});

describe("a hot Breakthrough step (#200)", () => {
  /** Chapter 5 with a lab of two racks, both crew in it, and no radiator of its own. */
  const withLab = (contract: Contract) => {
    const base = offering({ offerId: 30, contract });
    const lab = { id: 6, type: "lab" as const, position: { x: 0, y: 6 }, rotation: 0 as const, slots: ["lab-rack", "lab-rack", null, null] as Station["modules"][number]["slots"], hardpoints: [null, null], crew: 2 };
    const modules = [...base.modules.map((m) => (m.id === 3 ? { ...m, crew: 0 } : m)), lab];
    return { ...base, modules, nextModuleId: 7, campaign: { ...campaign(base), chapter: 5, breakthrough: { rest: {}, delivered: [], running: { bloc: "aster" as const, step: 2 } } } };
  };

  it("its offer asks for the extra cooling, unmet when the lab's cooling can't carry it", () => {
    const [card] = cardsOf(withLab(breakthroughContract(1, "aster", 2))).cards;
    expect(card?.detail?.needs).toContainEqual({ text: "cooling for 3 kW more at the lab: its rack runs hot", met: false });
  });

  it("running, its card says why the lab's heat can't get out", () => {
    const taken = ok(applyCommand(withLab(breakthroughContract(1, "aster", 2)), { type: "accept-contract", offerId: 30 }));
    const id = campaign(taken).contracts[0]?.id ?? -1;
    const placed = ok(applyCommand(taken, { type: "assign-experiment", contractId: id, rack: { moduleId: 6, slot: 0 } }));
    const card = cardsOf(placed).cards.find((c) => c.state === "running");
    expect(card?.lines.map((l) => l.text).join("\n")).toMatch(/Its rack runs 3 kW hot, and the radiators on its cooling loop can't take it all: fit more radiators/);
  });
});

describe("the rack picker (#225)", () => {
  it("lists only racks in a lab, and locks once the Long run has started", () => {
    const base = offering({ offerId: 30, contract: breakthroughContract(1, "aster", 2) });
    const lab = { id: 6, type: "lab" as const, position: { x: 0, y: 6 }, rotation: 0 as const, slots: ["lab-rack", null, null, null] as Station["modules"][number]["slots"], hardpoints: [null, null], crew: 2 };
    // A lab rack in the habitat's slot can't run an experiment: the sim refuses it.
    const modules = [...base.modules.map((m) => (m.id === 3 ? { ...m, crew: 0, slots: m.slots.map((x, i) => (i === 0 ? "lab-rack" : x)) } : m)), lab];
    const ready = { ...base, modules, nextModuleId: 7, campaign: { ...campaign(base), chapter: 5, breakthrough: { rest: {}, delivered: [], running: { bloc: "aster" as const, step: 2 } } } } as Station;
    const taken = ok(applyCommand(ready, { type: "accept-contract", offerId: 30 }));
    const picker = (s: Station) => cardsOf(s).cards.find((c) => c.state === "running")?.rackPicker;
    expect(picker(taken)?.options.map((o) => o.value)).toEqual(["", "6:s0"]);
    expect(picker(taken)?.locked).toBeUndefined();
    const id = campaign(taken).contracts[0]?.id ?? -1;
    const placed = ok(applyCommand(taken, { type: "assign-experiment", contractId: id, rack: { moduleId: 6, slot: 0 } }));
    const started = { ...placed, campaign: { ...campaign(placed), contracts: campaign(placed).contracts.map((r) => (r.experiment ? { ...r, experiment: { ...r.experiment, runTicks: 10 } } : r)) } };
    expect(picker(started)?.locked).toBe("The Long run can't be paused or moved once it has started.");
  });
});

describe("Scrutiny (#175)", () => {
  const report = { blocs: { of: { "Nordvik Space Agency": "talon" as const }, strained: [] }, world: { scrutiny: { bloc: "talon" as const, name: "the Talon Compact", why: "a weapons test in orbit", orbitsLeft: 7.5 }, disinformation: [] } };
  it("an offer of the bloc under scrutiny shows what running it costs; a running one that abandoning costs no Standing", () => {
    expect(scrutinyWords(report, "Nordvik Space Agency", false)).toEqual({ scrutiny: "Talon Compact is under scrutiny: running this costs about 1 interest an orbit while it lasts, 7.5 more orbits." });
    expect(scrutinyWords(report, "Nordvik Space Agency", true).scrutiny).toMatch(/Abandoning it costs no Standing\.$/);
    expect(scrutinyWords(report, "Halden Biomedical", false)).toEqual({});
    expect(scrutinyWords({ ...report, world: { scrutiny: null, disinformation: [] } }, "Nordvik Space Agency", false)).toEqual({});
  });

  it("an Independent review (#201) under way, then done, changes what a running card says", () => {
    const under = { ...report, world: { ...report.world, scrutiny: { ...report.world.scrutiny, review: "under way" as const } } };
    expect(scrutinyWords(under, "Nordvik Space Agency", true).scrutiny).toMatch(/until the independent review under way clears the station's name/);
    const done = { ...report, world: { ...report.world, scrutiny: { ...report.world.scrutiny, review: "done" as const } } };
    expect(scrutinyWords(done, "Nordvik Space Agency", true).scrutiny).toMatch(/an independent review has cleared the station's name: this costs no interest\.$/);
  });

  it("a running contract of the bloc under scrutiny offers an Independent review (#201), sending queue-review", () => {
    const base = offering({ offerId: 40, contract: contractById("sleep-study") });
    const taken = ok(applyCommand(base, { type: "accept-contract", offerId: 40 }));
    const r = campaignOf(taken);
    if (!r) throw new Error("not a campaign");
    const sponsor = r.contracts[0]?.contract.sponsor ?? "";
    const scrutinised = { ...r, blocs: { ...r.blocs, of: { ...r.blocs.of, [sponsor]: "talon" as const } }, world: report.world };
    const card = contractCards(taken, scrutinised).cards.find((c) => c.state === "running");
    expect(card?.actions).toContainEqual({ label: "Independent review", title: REVIEW_TITLE, command: { type: "queue-review" } });
    // Once one is under way, it isn't offered again.
    const under = { ...scrutinised, world: { ...report.world, scrutiny: { ...report.world.scrutiny, review: "under way" as const } } };
    expect(contractCards(taken, under).cards.find((c) => c.state === "running")?.actions.some((a) => a.label === "Independent review")).toBe(false);
  });
});

describe("contract wording, shared with the notices", () => {
  it("rewards, complications and outcomes", () => {
    expect(rewardWords({ kind: "discount", unlock: "airlock-module", money: 9 })).toBe("$9.0M off the airlock module");
    expect(complicationWords({ kind: "extension", at: 0.5, text: "More time.", orbits: 2, reward: { money: 0, publicInterest: 3 } })).toBe("More time. (+3 interest)");
    const base = { id: 1, tick: 0, title: "Sleep study", sponsor: "Halden Biomedical", publicInterest: 0 };
    expect(outcomeWords({ ...base, met: true, reason: null, money: 4 })).toBe("✓ Sleep study met: +$4.0M.");
    expect(outcomeWords({ ...base, met: false, reason: "abandoned", money: -1 })).toBe("✕ Sleep study abandoned: −$1.0M.");
    expect(outcomeWords({ ...base, met: false, reason: "time ran out", money: -1, publicInterest: -2 })).toBe("✕ Sleep study failed: time ran out. −$1.0M, −2 interest.");
  });
});

describe("the board held while the Contracts window is open (#133)", () => {
  const study = (offerId: number, teaser?: true) => ({ offerId, contract: { ...contractById("sleep-study"), id: `study-${offerId}`, title: `Study ${offerId}` }, ...(teaser ? { teaser } : {}) });
  const ids = (offers: { offerId: number; held?: string }[]) => offers.map((o) => `${o.offerId}${o.held ? ` ${o.held}` : ""}`);

  it("just opened, shows the board as it is, teasers last", () => {
    expect(ids(heldBoard(null, [study(1, true), study(2), study(3)]))).toEqual(["2", "3", "1"]);
  });

  it("keeps each offer in its place, marks one withdrawn as such and a new one as new, at the end", () => {
    const opened = heldBoard(null, [study(1), study(2), study(3)]);
    // An orbit passes: offer 1 is withdrawn and offer 4 arrives.
    const later = heldBoard(opened, [study(2), study(3), study(4)]);
    expect(ids(later)).toEqual(["1 withdrawn", "2", "3", "4 fresh"]);
    // Held again, it stays that way.
    expect(ids(heldBoard(later, [study(2), study(3), study(4)]))).toEqual(["1 withdrawn", "2", "3", "4 fresh"]);
  });

  it("a withdrawn offer says so and can't be accepted", () => {
    const station = offering(study(2));
    const report = campaignOf(station);
    if (!report) throw new Error("not a campaign");
    const shown = contractCards(station, report).offers;
    const { cards } = contractCards({ ...station, campaign: { ...campaign(station), board: [] } }, { ...report, board: [] }, [...shown, ...heldBoard(null, [study(9)])]);
    const withdrawn = cards.find((c) => c.title === "Study 2");
    expect(withdrawn).toMatchObject({ held: "withdrawn", tags: expect.arrayContaining([expect.objectContaining({ text: "Withdrawn" })]) });
    expect(withdrawn?.actions.every((a) => a.command === null)).toBe(true);
  });

  it("shown again after closing, the board is as it is", () => {
    const station = offering(study(2), study(3));
    const report = campaignOf(station);
    if (!report) throw new Error("not a campaign");
    expect(contractCards(station, report, null).offers.every((o) => o.held === undefined)).toBe(true);
  });
});
