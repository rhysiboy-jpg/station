// Kinds of contract (#143): Service, Build, Host and Experiment; a Build
// contract is met the moment it's done.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  capabilityOf,
  contractById,
  CONTRACT_TEMPLATES,
  createCampaign,
  fillBoard,
  generateContract,
  loadStation,
  saveStation,
  sponsorsFor,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Contract,
  type Station,
} from "./index";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};

/** A Build contract: one antenna fitted and working within 6 orbits. */
const antenna: Contract = {
  ...contractById("sleep-study"),
  id: "antenna-build",
  work: "build",
  title: "Relay mast",
  brief: "Have 1 antenna fitted and working within 6 orbits.",
  orbits: 6,
  holds: [{ kind: "fitted", equipment: "antenna", atLeast: 1 }],
  reward: { money: 8, publicInterest: 0 },
  penalty: { money: 2, publicInterest: 0 },
};

/** The starting campaign running the antenna Build contract. */
function building(): Station {
  const base = createCampaign(1);
  const offered = { ...base, campaign: { ...campaign(base), board: [{ offerId: 99, contract: antenna }] } };
  return ok(applyCommand(offered, { type: "accept-contract", offerId: 99 }));
}

/** Fits an antenna on the truss's free hardpoint. */
const fitAntenna = (station: Station): Station => ({
  ...station,
  modules: station.modules.map((m) => (m.type === "truss" ? { ...m, hardpoints: m.hardpoints.map((e) => e ?? "antenna") } : m)),
});

describe("a Build contract", () => {
  it("is met the moment it's done, paying at once and keeping what was built", () => {
    const running = advance(building(), TICKS_PER_ORBIT);
    expect(campaign(running).contracts).toHaveLength(1);
    const money = campaign(running).money;

    const done = advance(fitAntenna(running), 2);
    expect(campaign(done).contracts).toHaveLength(0);
    expect(campaign(done).outcomes.at(-1)).toMatchObject({ title: "Relay mast", met: true, money: 8 });
    expect(campaign(done).money).toBeGreaterThan(money + 7);
    expect(done.modules.some((m) => m.hardpoints.includes("antenna"))).toBe(true);
  });

  it("isn't broken while not done, and fails only at its deadline", () => {
    const station = building();
    const nearly = advance(station, 6 * TICKS_PER_ORBIT - 2);
    expect(campaign(nearly).contracts).toHaveLength(1);

    const late = advance(nearly, 3);
    expect(campaign(late).contracts).toHaveLength(0);
    expect(campaign(late).outcomes.at(-1)).toMatchObject({ met: false, money: -2, reason: '"1 antenna fitted and working" wasn\'t done in time' });
  });

  it("shows its targets as done or not yet, never broken", () => {
    const k = campaignOf(building())?.contracts[0];
    expect(k?.holds[0]).toMatchObject({ met: false, ticksToFail: null, brokenTicks: 0 });
  });
});

describe("Build templates", () => {
  const base = createCampaign(1);
  const cap = capabilityOf(base);
  const builds = CONTRACT_TEMPLATES.filter((t) => t.work === "build");

  it("always ask for something the station doesn't have yet", () => {
    for (const t of builds) {
      for (let i = 0; i < 20; i++) {
        let n = i;
        const k = generateContract(t, cap, sponsorsFor(1), () => ((n = (n * 7919 + 13) % 1000) / 1000), i);
        expect(k.work).toBe("build");
        const station = { ...base, campaign: { ...campaign(base), board: [{ offerId: 1, contract: k }] } };
        const after = advance(ok(applyCommand(station, { type: "accept-contract", offerId: 1 })), 2);
        expect(campaign(after).contracts, `${t.id}: ${k.brief}`).toHaveLength(1);
      }
    }
  });

  it("are offered from the first chapter", () => {
    const seen = new Set(
      Array.from({ length: 40 }, (_, seed) => fillBoard({ ...base, campaign: { ...campaign(base), board: [], random: seed + 1 } }, "fresh").board.map((o) => o.contract.work)).flat(),
    );
    expect(seen).toContain("build");
    expect(seen).toContain("service");
  });

  it("aren't offered for equipment when there's no hardpoint free to fit it", () => {
    const full = { ...base, modules: base.modules.map((m) => ({ ...m, hardpoints: m.hardpoints.map((e) => e ?? "radiator") })) };
    const templates = Array.from({ length: 40 }, (_, seed) =>
      fillBoard({ ...full, campaign: { ...campaign(full), board: [], random: seed + 1 } }, "fresh").board.map((o) => o.contract.template),
    ).flat();
    for (const id of ["relay-mast", "power-upgrade", "cooling-upgrade"]) expect(templates).not.toContain(id);
  });
});

describe("kinds of work in saves", () => {
  it("are saved, and an older save works them out: an experiment makes it Experiment, otherwise Service", () => {
    const station = building();
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).contracts[0]?.contract.work).toBe("build");

    const saved = JSON.parse(saveStation(station));
    const research = { ...contractById("cool-flames"), id: "research-1" } as Record<string, unknown>;
    const service = { ...antenna, holds: [{ kind: "crew", atLeast: 2 }] } as Record<string, unknown>;
    delete research.work;
    delete service.work;
    saved.station.campaign.board = [
      { offerId: 50, contract: research },
      { offerId: 51, contract: service },
    ];
    const older = loadStation(JSON.stringify(saved));
    if (!older.ok) throw new Error(older.message);
    expect(campaign(older.station).board.map((o) => o.contract.work)).toEqual(["experiment", "service"]);
  });
});
