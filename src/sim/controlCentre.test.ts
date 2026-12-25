// The Control centre (#240, rule R23): modules on its data network run their
// output equipment at Normal, Boost or Economy; elsewhere they fall back to Normal.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CONTROL_CENTRE,
  createCampaign,
  EQUIPMENT_TYPES,
  loadStation,
  modeReading,
  mountKey,
  powerOf,
  saveStation,
  startWear,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";
import { batteryKey } from "./power";
import { newModule } from "./station";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ORBIT = TICKS_PER_ORBIT;

/** Chapter 6 with a Workshop (staffed, with ore) and a Control centre joined, and power for both. */
function withControl(opts: { centre?: boolean } = {}): { station: Station; shop: number; centre: number } {
  const s = createCampaign(1);
  const shop = s.nextModuleId;
  const centre = shop + 1;
  const modules = s.modules.map((m) =>
    m.type === "truss"
      ? { ...m, hardpoints: m.hardpoints.map((e) => e ?? ("solar-panel" as const)) }
      : m.type === "habitat"
        ? { ...m, crew: m.crew - 1, slots: m.slots.map(() => "battery" as const) }
        : m.type === "life-support"
          ? { ...m, hardpoints: m.hardpoints.map((e) => e ?? ("radiator" as const)) }
          : m,
  );
  const added = [{ ...newModule(shop, { type: "workshop", position: { x: 0, y: 6 }, rotation: 0 }), crew: 1 }];
  // The Control centre hangs below the Workshop's south port.
  if (opts.centre !== false) added.push(newModule(centre, { type: "control-centre", position: { x: 0, y: 8 }, rotation: 0 }));
  const batteries = Object.fromEntries(modules.flatMap((m) => m.slots.flatMap((e, i) => (e === "battery" ? [[batteryKey(m.id, i), EQUIPMENT_TYPES.battery.storage]] : []))));
  const c = campaign(s);
  return { shop, centre, station: { ...s, batteries, nextModuleId: centre + 1, modules: [...modules, ...added], campaign: { ...c, chapter: 6, cargo: { ...c.cargo, ore: 40, spares: 0 } } } };
}

const set = (station: Station, moduleId: number, mode: "normal" | "boost" | "economy"): Station => {
  const r = applyCommand(station, { type: "set-mode", moduleId, mode });
  if (!r.ok) throw new Error(r.message);
  return r.station;
};

describe("the Control centre (#240)", () => {
  it("is reachable over the data network, and a module with output equipment can be set", () => {
    const { station, shop } = withControl();
    expect(modeReading(station, shop)).toEqual({ set: "normal", running: "normal" });
    expect(modeReading(set(station, shop, "boost"), shop)).toEqual({ set: "boost", running: "boost" });
  });

  it("Boost makes 25% more spare parts, drawing 25% more power", () => {
    const { station, shop } = withControl();
    const boosted = set(station, shop, "boost");
    const made = (s: Station) => campaign(advance(s, ORBIT)).cargo.spares ?? 0;
    expect(made(boosted)).toBeCloseTo(made(station) * CONTROL_CENTRE.boost.output, 1);
    const draw = (s: Station) => powerOf(s).modules[shop]?.draw ?? 0;
    const fab = EQUIPMENT_TYPES.fabricator.draw;
    expect(draw(boosted) - draw(station)).toBeCloseTo(fab * (CONTROL_CENTRE.boost.draw - 1), 3);
  });

  it("Economy makes 25% less, draws 40% less and wears half as fast", () => {
    const { station, shop } = withControl();
    const eco = set(station, shop, "economy");
    const key = mountKey(shop, { kind: "slot", index: 0 });
    const worn = (s: Station) => {
      const start = startWear(s);
      return (advance(start, ORBIT).wear[key] ?? 0) - (start.wear[key] ?? 0);
    };
    expect(worn(eco)).toBeCloseTo(worn(station) * CONTROL_CENTRE.economy.wear, 6);
    const draw = (s: Station) => powerOf(s).modules[shop]?.draw ?? 0;
    expect(draw(station) - draw(eco)).toBeCloseTo(EQUIPMENT_TYPES.fabricator.draw * (1 - CONTROL_CENTRE.economy.draw), 3);
  });

  it("leaves modules with nothing to tune alone: racks, antennas, power and cooling", () => {
    const { station } = withControl();
    // The truss: solar panels only.
    const core = station.modules.find((m) => m.type === "truss");
    expect(applyCommand(station, { type: "set-mode", moduleId: core?.id ?? 0, mode: "boost" })).toMatchObject({ ok: false, reason: "nothing-to-set" });
    expect(modeReading(station, core?.id ?? 0)).toBeUndefined();
  });

  it("falls back to Normal with the Control centre offline or gone, and says why", () => {
    const { station, shop, centre } = withControl();
    const boosted = set(station, shop, "boost");
    const off = { ...boosted, offline: [...boosted.offline, centre] };
    expect(modeReading(off, shop)).toEqual({ set: "boost", running: "normal", why: "the Control centre is offline" });
    const gone = { ...boosted, modules: boosted.modules.filter((m) => m.id !== centre) };
    expect(modeReading(gone, shop)).toMatchObject({ running: "normal", why: "there's no Control centre aboard" });
    expect(applyCommand(gone, { type: "set-mode", moduleId: shop, mode: "economy" })).toMatchObject({ ok: false, reason: "no-control" });
  });

  it("keeps each module's setting in saves", () => {
    const { station, shop } = withControl();
    const back = loadStation(saveStation(set(station, shop, "economy")));
    if (!back.ok) throw new Error(back.message);
    expect(back.station.modules.find((m) => m.id === shop)?.mode).toBe("economy");
  });
});
