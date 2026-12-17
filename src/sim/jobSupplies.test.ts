// Jobs and the Reserve don't lose or double-count supplies (#221): a review only aboard the station's own
// modules, a removed job's money and spares back, a stale Service refunded, a burnt-out module counted once
// as its Refit, and arm jobs with no airlock.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  blocOf,
  CHAPTERS,
  contractById,
  createCampaign,
  mountKey,
  REFIT_SPARES,
  reserveOf,
  SERVICE_SPARES,
  sponsorName,
  sponsorsFor,
  startWear,
  STORY_SPONSORS,
  TICKS_PER_ORBIT,
  type BlocId,
  type CommandResult,
  type EquipmentTypeId,
  type MountRef,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ok = (r: CommandResult): Station => {
  if (!r.ok) throw new Error(`${r.reason}: ${r.message}`);
  return r.station;
};
const inChapter = (chapter: number, station = createCampaign(1)): Station =>
  stepChapters({ ...station, campaign: { ...campaign(station), chapter: chapter - 1, milestonesMet: CHAPTERS[chapter - 2]?.milestones.map((_, i) => i) ?? [] } });

// The starting campaign: docking hub (1), truss (2), habitat (3), life support (4), escape vehicle (5).
const HUB = 1;
const LSS = 4;
const VEHICLE = 5;
const OXYGEN: MountRef = { kind: "slot", index: 0 };

/** Chapter 5 with the Aster Accord under scrutiny, one of its contracts running, and money in hand. */
function scrutinised(): Station {
  const s = inChapter(5);
  const k = campaign(s);
  const sponsor = sponsorsFor(k.seed)
    .filter((x) => x.kind !== "company" && x.tier !== "local")
    .map((x) => sponsorName(x))
    .find((n) => !(n in STORY_SPONSORS) && blocOf(k, n) === ("aster" as BlocId)) as string;
  const contract = { ...contractById("sleep-study"), id: "k1", sponsor, orbits: 99 };
  const taken = ok(applyCommand({ ...s, campaign: { ...k, board: [{ offerId: 90, contract }] } }, { type: "accept-contract", offerId: 90 }));
  const t = campaign(taken);
  const world = { ...(t.world as NonNullable<typeof t.world>), quietUntil: 0, scrutiny: { bloc: "aster" as const, until: s.tick + 10 * TICKS_PER_ORBIT, why: "a weapons test" } };
  return { ...taken, campaign: { ...t, money: 100, world } };
}

describe("an Independent review", () => {
  it("is worked aboard the station's own modules, never in a spacecraft", () => {
    const s = scrutinised();
    // Most of the crew in the escape vehicle.
    const crowded = { ...s, modules: s.modules.map((m) => (m.id === VEHICLE ? { ...m, crew: 2 } : m.type === "habitat" ? { ...m, crew: 0 } : m)) };
    const queued = ok(applyCommand(crowded, { type: "queue-review" }));
    const job = campaign(queued).jobs.find((j) => j.kind === "review");
    expect(job?.moduleId).not.toBe(VEHICLE);
  });

  it("gives its fee back if the module it's worked in leaves", () => {
    const s = scrutinised();
    const queued = ok(applyCommand(s, { type: "queue-review" }));
    const job = campaign(queued).jobs.find((j) => j.kind === "review");
    if (!job) throw new Error("no review");
    // As if it had been queued in a spacecraft that has since left.
    const gone = { ...queued, modules: queued.modules.filter((m) => m.id !== job.moduleId) };
    const after = advance(gone, 1);
    expect(campaign(after).jobs.some((j) => j.kind === "review")).toBe(false);
    expect(campaign(after).money).toBeCloseTo(campaign(s).money, 1);
  });
});

describe("a Service", () => {
  it("on equipment that has failed since is called off, its spares back in the hold", () => {
    const s = startWear(inChapter(4));
    const worn = { ...s, wear: { [mountKey(LSS, OXYGEN)]: 0.7 }, campaign: { ...campaign(s), cargo: { ...campaign(s).cargo, spares: 20 } } };
    // Crew busy elsewhere first: no one free, so the service waits.
    const queued = ok(applyCommand(worn, { type: "queue-service", moduleId: LSS, mount: OXYGEN }));
    expect(campaign(queued).cargo.spares).toBe(20 - SERVICE_SPARES);
    const failed = { ...queued, damaged: [mountKey(LSS, OXYGEN)] };
    const after = advance(failed, 1);
    expect(campaign(after).jobs.some((j) => j.kind === "service")).toBe(false);
    expect(campaign(after).cargo.spares).toBe(20);
  });
});

describe("the Reserve", () => {
  /** Chapter 4 with life support burnt out, both its slots damaged, and these spares. */
  const burnt = (spares: number): Station => {
    const s = startWear(inChapter(4));
    return { ...s, burntOut: [LSS], offline: [LSS], damaged: [mountKey(LSS, { kind: "slot", index: 0 }), mountKey(LSS, { kind: "slot", index: 1 })], campaign: { ...campaign(s), cargo: { ...campaign(s).cargo, spares, food: 1e6, water: 1e6, extinguishers: 99 } } };
  };

  it("counts a burnt-out module once, as its Refit, and nothing once the Refit is queued", () => {
    // 40 kg more than the refit's: 100 kg to spare either way, owed or already paid for.
    const owing = reserveOf(burnt(100 + REFIT_SPARES));
    const queued = ok(applyCommand(burnt(100 + REFIT_SPARES), { type: "queue-refit", moduleId: LSS }));
    expect(campaign(queued).cargo.spares).toBe(100);
    expect(owing?.shortest).toBe("spares");
    expect(reserveOf(queued)?.orbits).toBeCloseTo(owing?.orbits ?? NaN, 6);
  });
});

describe("the robotic arm", () => {
  it("fits external equipment with every airlock offline: it doesn't need one", () => {
    const s = inChapter(2);
    const c = campaign(s);
    const armed = { ...s, offline: [HUB], campaign: { ...c, developed: ["robotic-arm"], cargo: { ...c.cargo, equipment: { antenna: 1 } } } } as Station;
    const r = applyCommand(armed, { type: "queue-install", moduleId: 3, mount: { kind: "hardpoint", index: 0 }, equipment: "antenna" as EquipmentTypeId, method: "arm" });
    expect(r).toMatchObject({ ok: true });
  });
});
