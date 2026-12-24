// The Workshop (#239, rule R22): its fabricator turns ore into Spare parts while
// someone works in it, and crew can make extinguishers there from Spare parts.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  createCampaign,
  EQUIPMENT_TYPES,
  JOB_TICKS,
  loadStation,
  mountKey,
  saveStation,
  startWear,
  TICKS_PER_ORBIT,
  WORKSHOP,
  workshopReading,
  type Station,
} from "./index";
import { batteryKey } from "./power";
import { newModule } from "./station";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ORBIT = TICKS_PER_ORBIT;
const RATE = EQUIPMENT_TYPES.fabricator.sparesPerOrbit;

/** Chapter 6, a Workshop joined below the life support module with power for it, a crew member moved in from the habitat, and ore in the hold. */
function withWorkshop(opts: { ore?: number; crew?: number; spares?: number } = {}): { station: Station; id: number } {
  const s = createCampaign(1);
  const id = s.nextModuleId;
  const crew = opts.crew ?? 1;
  const shop = { ...newModule(id, { type: "workshop", position: { x: 1, y: 6 }, rotation: 0 }), crew };
  const modules = s.modules.map((m) =>
    m.type === "truss"
      ? { ...m, hardpoints: m.hardpoints.map((e) => e ?? ("solar-panel" as const)) }
      : m.type === "habitat"
        ? { ...m, crew: m.crew - crew, slots: m.slots.map(() => "battery" as const) }
        : m.type === "life-support"
          ? { ...m, hardpoints: m.hardpoints.map((e) => e ?? ("radiator" as const)) }
          : m,
  );
  const batteries = Object.fromEntries(modules.flatMap((m) => m.slots.flatMap((e, i) => (e === "battery" ? [[batteryKey(m.id, i), EQUIPMENT_TYPES.battery.storage]] : []))));
  const c = campaign(s);
  return {
    id,
    station: { ...s, batteries, nextModuleId: id + 1, modules: [...modules, shop], campaign: { ...c, chapter: 6, cargo: { ...c.cargo, ore: opts.ore ?? 40, spares: opts.spares ?? 0 } } },
  };
}

describe("the Workshop (#239)", () => {
  it("comes with its fabricator fitted, which can't be taken out", () => {
    const { station, id } = withWorkshop();
    expect(station.modules.find((m) => m.id === id)?.slots).toEqual(["fabricator"]);
    expect(applyCommand(station, { type: "queue-removal", moduleId: id, mount: { kind: "slot", index: 0 } })).toMatchObject({ ok: false, reason: "built-in" });
  });

  it("turns ore into as many kg of spare parts, 5 kg an orbit, while staffed, meeting chapter 6's third milestone", () => {
    const { station, id } = withWorkshop();
    expect(workshopReading(station, id)).toMatchObject({ making: true, sparesPerOrbit: RATE, ore: 40 });
    const s = advance(station, ORBIT);
    expect(campaign(s).cargo.ore).toBeCloseTo(40 - RATE, 1);
    expect(campaign(s).cargo.spares).toBeCloseTo(RATE, 1);
    expect(campaign(s).partsMade).toBeCloseTo(RATE, 1);
    expect(campaign(s).milestonesMet).toContain(2);
    expect(campaign(s).news.filter((n) => /first spare parts/.test(n.text))).toHaveLength(1);
  });

  it("stops when it runs out of ore, never making more than it had", () => {
    const { station, id } = withWorkshop({ ore: 2 });
    const s = advance(station, ORBIT);
    expect(campaign(s).cargo.ore).toBeCloseTo(0, 5);
    expect(campaign(s).cargo.spares).toBeCloseTo(2, 5);
    expect(workshopReading(s, id)).toMatchObject({ making: false, why: "there's no ore in the hold: the Harvester brings it" });
  });

  it("makes nothing with nobody in it, and says why", () => {
    const { station, id } = withWorkshop({ crew: 0 });
    expect(workshopReading(station, id)).toMatchObject({ making: false, why: "nobody is in it: move a crew member in" });
    expect(campaign(advance(station, ORBIT)).cargo.ore).toBe(40);
  });

  it("makes nothing without power", () => {
    const { station, id } = withWorkshop();
    const dark: Station = { ...station, batteries: {}, modules: station.modules.map((m) => ({ ...m, hardpoints: m.hardpoints.map((e) => (e === "solar-panel" ? null : e)), slots: m.slots.map((e) => (e === "battery" ? null : e)) })) };
    expect(workshopReading(dark, id)?.why).toMatch(/fabricator is off/);
  });

  it("makes an extinguisher from 10 kg of spare parts, taken when queued and given back if cancelled", () => {
    const { station, id } = withWorkshop({ ore: 0, spares: 15 });
    const queued = applyCommand(station, { type: "queue-make-extinguisher", moduleId: id });
    if (!queued.ok) throw new Error(queued.message);
    expect(campaign(queued.station).cargo.spares).toBe(15 - WORKSHOP.extinguisherSpares);
    const job = campaign(queued.station).jobs.at(-1);
    const cancelled = applyCommand(queued.station, { type: "cancel-job", jobId: job?.id ?? 0 });
    if (!cancelled.ok) throw new Error(cancelled.message);
    expect(campaign(cancelled.station).cargo.spares).toBe(15);
    // Half an orbit of crew time (#315).
    expect(job?.duration).toBe(TICKS_PER_ORBIT / 2);
    const before = campaign(queued.station).cargo.extinguishers ?? 0;
    const done = advance(queued.station, JOB_TICKS["make-extinguisher"] * 2);
    expect(campaign(done).cargo.extinguishers).toBe(before + 1);
    expect(campaign(done).jobs.some((j) => j.kind === "make-extinguisher")).toBe(false);
  });

  it("keeps an extinguisher being made, and the spare parts it took, through a save", () => {
    const { station, id } = withWorkshop({ ore: 0, spares: 15 });
    const queued = applyCommand(station, { type: "queue-make-extinguisher", moduleId: id });
    if (!queued.ok) throw new Error(queued.message);
    const started = advance(queued.station, 5);
    const loaded = loadStation(saveStation(started));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).jobs).toEqual(campaign(started).jobs);
    expect(campaign(loaded.station).jobs.at(-1)).toMatchObject({ kind: "make-extinguisher", spares: WORKSHOP.extinguisherSpares });
  });

  it("refuses an extinguisher without the spare parts, or outside a Workshop", () => {
    const { station, id } = withWorkshop({ spares: 5 });
    expect(applyCommand(station, { type: "queue-make-extinguisher", moduleId: id })).toMatchObject({ ok: false, reason: "no-spares" });
    expect(applyCommand(station, { type: "queue-make-extinguisher", moduleId: 1 })).toMatchObject({ ok: false, reason: "no-such-module" });
  });

  it("keeps the parts made in saves", () => {
    const { station } = withWorkshop();
    const s = advance(station, ORBIT);
    const back = loadStation(saveStation(s));
    if (!back.ok) throw new Error(back.message);
    expect(campaign(back.station).partsMade).toBeCloseTo(campaign(s).partsMade ?? 0, 6);
  });

  it("has a fabricator that wears like any other equipment", () => {
    const { station, id } = withWorkshop();
    const worn = advance(startWear(station), ORBIT);
    expect(worn.wear[mountKey(id, { kind: "slot", index: 0 })] ?? 0).toBeGreaterThan(0);
  });
});
