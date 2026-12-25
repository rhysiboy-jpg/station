import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  BATTERY_FLOORS,
  createCampaign,
  DOCKING_TICKS,
  hardpointsOf,
  hatchAt,
  HANDOVER_TICKS,
  moduleWaitsOf,
  orbitOf,
  partReadout,
  powerOf,
  timeToShed,
  type CommandResult,
  type Station,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
/** The starting campaign with this arrival waiting for a port. */
const waiting = (module: "lab" | "cargo-ship", extra: object = {}): Station => {
  const s = createCampaign(1);
  return { ...s, campaign: { ...campaign(s), arrivals: [{ id: 1, module, ...extra }], nextArrivalId: 2 } };
};

describe("time to shed", () => {
  it("is none while the batteries charge, and counts down to the next floor while they drain", () => {
    const day = createCampaign(1);
    expect(orbitOf(day).phase).toBe("day");
    expect(timeToShed(powerOf(day))).toBeNull();

    // Into eclipse: the batteries drain.
    let night = day;
    while (orbitOf(night).phase === "day") night = advance(night, 20);
    const power = powerOf(night);
    const shed = timeToShed(power);
    expect(power.balance).toBeLessThan(0);
    expect(shed).not.toBeNull();
    const floor = BATTERY_FLOORS[shed?.priority ?? 1];
    expect(floor).toBeLessThan(power.stored / power.capacity);
    // About right: the charge reaches that floor after that many ticks at this rate.
    const later = advance(night, Math.max(1, (shed?.ticks ?? 0) - 1));
    expect(powerOf(later).stored / powerOf(later).capacity).toBeGreaterThan(floor - 0.05);
  });
});

describe("module waits", () => {
  it("reports docking, then the hook-up, as progress from 0 to 1", () => {
    const docking = accepted(applyCommand(waiting("lab"), { type: "dock", arrivalId: 1, position: { x: 0, y: 6 }, rotation: 0 }));
    const half = advance(docking, DOCKING_TICKS / 2);
    const lab = half.modules.find((m) => m.type === "lab")?.id;

    expect(moduleWaitsOf(half)).toEqual([{ moduleId: lab, kind: "docking", progress: 0.5, ticksLeft: DOCKING_TICKS / 2 }]);
    const hooking = advance(half, DOCKING_TICKS / 2 + 10);
    expect(moduleWaitsOf(hooking)).toEqual([expect.objectContaining({ moduleId: lab, kind: "hook-up" })]);
    expect(moduleWaitsOf(hooking)[0]?.progress).toBeGreaterThan(0);
  });

  it("reports a cargo ship's unloading", () => {
    const ship = waiting("cargo-ship", { cargo: { food: 0, water: 0, equipment: { "lab-rack": 2 } } });
    const docked = advance(accepted(applyCommand(ship, { type: "dock", arrivalId: 1, position: { x: 1, y: 0 }, rotation: 180 })), DOCKING_TICKS + 5);

    expect(moduleWaitsOf(docked)).toEqual([expect.objectContaining({ kind: "unloading" })]);
  });

  it("reports a rotation's handover", () => {
    const s = createCampaign(1);
    const spacecraft = { id: 9, type: "crew-vehicle" as const, position: { x: 1, y: 0 }, rotation: 180 as const, slots: [], hardpoints: [], crew: 2 };
    const station: Station = {
      ...s,
      modules: [...s.modules, spacecraft],
      nextModuleId: 10,
      campaign: { ...campaign(s), decisions: [{ id: 1, newVehicleId: 9, rotation: { crew: 2, handoverUntil: s.tick + HANDOVER_TICKS / 4, leaving: null } }], nextDecisionId: 2 },
    };

    expect(moduleWaitsOf(station)).toEqual([{ moduleId: 9, kind: "handover", progress: 0.75, ticksLeft: HANDOVER_TICKS / 4 }]);
  });
});

describe("the part readout", () => {
  const station = createCampaign(1);

  it("names a module and its figures", () => {
    const hub = partReadout(station, { x: 0, y: 0 });
    expect(hub).toMatchObject({ kind: "module", title: "Docking hub" });
    expect(hub?.lines.map((l) => l.text).join(" ")).toMatch(/°C.*Uses .* kW.*Crew 0 \/ 2/);
    expect(hub?.lines.find((l) => l.net === "heat")).toBeDefined();
  });

  it("names a hatch, a truss joint and docking ports, and what they carry or join", () => {
    expect(partReadout(station, { x: 0, y: 0 }, "south")).toMatchObject({ kind: "port", title: "Hatch" });
    expect(partReadout(station, { x: 0, y: 0 }, "south")?.lines[1]?.text).toMatch(/crew, air/);
    expect(partReadout(station, { x: 0, y: 0 }, "north")).toMatchObject({ kind: "port", title: "Truss joint" });
    expect(partReadout(station, { x: 0, y: 0 }, "north")?.lines[1]?.text).toMatch(/no crew or air/);
    expect(partReadout(station, { x: 0, y: 0 }, "east")).toMatchObject({ title: "Docking port · free" });
    expect(partReadout(station, { x: 0, y: 0 }, "west")?.lines[0]?.text).toMatch(/escape vehicle/);
  });

  it("says when a hatch is closed, a docking port's too (#225)", () => {
    let closed = station;
    for (const side of ["south", "west"]) {
      const hatch = hatchAt(closed, { x: 0, y: 0 }, side);
      if (!hatch) throw new Error(`no hatch ${side}`);
      closed = { ...closed, closedHatches: [...closed.closedHatches, hatch.key] };
    }
    expect(partReadout(closed, { x: 0, y: 0 }, "south")).toMatchObject({ title: "Hatch · closed" });
    expect(partReadout(closed, { x: 0, y: 0 }, "south")?.lines[1]?.text).toMatch(/Closed: no crew or air pass/);
    expect(partReadout(closed, { x: 0, y: 0 }, "west")).toMatchObject({ title: "Docking port · hatch closed" });
    expect(partReadout(station, { x: 0, y: 0 }, "west")).toMatchObject({ title: "Docking port" });
  });

  it("names external equipment in the cell it hangs in", () => {
    const truss = station.modules.find((m) => m.type === "truss");
    const panel = truss && hardpointsOf(station, truss).find((h) => h.equipment === "solar-panel");
    if (!panel) throw new Error("no panel");
    const step = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[panel.side];
    const cell = { x: panel.x + (step[0] ?? 0), y: panel.y + (step[1] ?? 0) };

    expect(partReadout(station, cell)).toMatchObject({ kind: "equipment", title: "Solar panel" });
    expect(partReadout(station, cell)?.lines.some((l) => l.net === "power")).toBe(true);
  });

  describe("says what a piece of external equipment does and why it's off (#227)", () => {
    // The truss's solar panel swapped for an Open-data antenna, which draws power.
    const truss = station.modules.find((m) => m.type === "truss") as Station["modules"][number];
    const index = truss.hardpoints.findIndex((h) => h === "solar-panel");
    const swapped = (s: Station, change: (m: Station["modules"][number]) => Station["modules"][number] = (m) => m): Station => ({
      ...s,
      modules: s.modules.map((m) => (m.id === truss.id ? change({ ...m, hardpoints: m.hardpoints.map((h, i) => (i === index ? "open-data-antenna" : h)) }) : m)),
    });
    const at = (s: Station) => {
      const h = hardpointsOf(s, s.modules.find((m) => m.id === truss.id) as Station["modules"][number])[index];
      if (!h) throw new Error("no hardpoint");
      const step = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[h.side];
      return partReadout(s, { x: h.x + (step[0] ?? 0), y: h.y + (step[1] ?? 0) });
    };
    const texts = (s: Station) => at(s)?.lines.map((l) => l.text) ?? [];

    it("the Open-data antenna says what it answers", () => {
      expect(at(swapped(station))?.title).toBe("Open-data antenna");
      expect(texts(swapped(station))).toContain("Answers Disinformation: while it works, Disinformation drains no public interest.");
    });

    it("damage isn't blamed on debris: a failure damages too", () => {
      const damaged = { ...swapped(station), damaged: [`${truss.id}:${index}`] };
      expect(texts(damaged).some((t) => /^Damaged: does nothing until crew repair it/.test(t))).toBe(true);
      expect(texts(damaged).some((t) => /debris/i.test(t))).toBe(false);
    });

    it("equipment on an offline module, or one waiting for its hook-up, is off, not Shed", () => {
      expect(texts({ ...swapped(station), offline: [truss.id] })).toContain("Off: its module is offline.");
      expect(texts(swapped(station, (m) => ({ ...m, attachment: { stage: "hook-up" } })))).toContain("Off: its module is waiting for its hook-up.");
    });
  });

  it("says a module joined only through truss is cut off from air, and finds nothing in empty space", () => {
    // The truss's west radiator hangs where the lab goes: it's off first (Rule E2a, #213).
    const bare = { ...waiting("lab"), modules: waiting("lab").modules.map((m) => (m.type === "truss" ? { ...m, hardpoints: m.hardpoints.map((h, i) => (i === 3 ? null : h)) } : m)) };
    const docked = advance(accepted(applyCommand(bare, { type: "dock", arrivalId: 1, position: { x: -2, y: -2 }, rotation: 90 })), DOCKING_TICKS);
    expect(partReadout(docked, { x: -2, y: -2 })?.lines.some((l) => /Cut off/.test(l.text))).toBe(true);
    expect(partReadout(station, { x: 9, y: 9 })).toBeNull();
  });
});
