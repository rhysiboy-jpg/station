// Equipment longer than a cell (rule E2b, #352): solar panels take three cells, straight out from their hardpoint.
import { describe, expect, it } from "vitest";
import { advance, applyCommand, createCampaign, createStation, loadStation, partReadout, saveStation, TICKS_PER_ORBIT, type Command, type Station } from "./index";
import { cellsOfPiece, hardpointsOf, lengthOnHardpoint, roomFor } from "./equipment";
import { capabilityOf } from "./generator";

const run = (station: Station, ...commands: Command[]): Station =>
  commands.reduce((s, c) => {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(`${r.reason}: ${r.message}`);
    return r.station;
  }, station);
const fit = (moduleId: number, index: number, equipment: "solar-panel" | "radiator" | "roll-out-solar"): Command => ({ type: "fit", moduleId, mount: { kind: "hardpoint", index }, equipment });
/** Core (1), and a truss (2) lying east of it: its hardpoint 1 faces north at x 3, its hardpoint 3 north at x 1. */
const base = (): Station => run(createStation(), { type: "place", module: "truss", position: { x: 1, y: 0 }, rotation: 90 });
const module = (s: Station, id: number) => s.modules.find((m) => m.id === id)!;
const cells = (s: Station, id: number, index: number) => cellsOfPiece(module(s, id), index, module(s, id).hardpoints[index]!);

describe("a solar panel (E2b)", () => {
  it("takes three cells straight out from its hardpoint, and a radiator one", () => {
    const s = run(base(), fit(2, 1, "solar-panel"), fit(2, 3, "radiator"));
    expect(cells(s, 2, 1)).toEqual([{ x: 3, y: -1 }, { x: 3, y: -2 }, { x: 3, y: -3 }]);
    expect(cells(s, 2, 3)).toEqual([{ x: 1, y: -1 }]);
    // Pointing anywhere along it says what it is.
    for (const c of cells(s, 2, 1)) expect(partReadout(s, c)).toMatchObject({ kind: "equipment", title: "Solar panel" });
  });

  it("can't go where a module is in any of its cells, and says which; a radiator can", () => {
    // Its far end, not the cell it faces.
    const s = run(base(), { type: "place", module: "truss", position: { x: 0, y: -3 }, rotation: 0 }, { type: "place", module: "corridor", position: { x: 1, y: -2 }, rotation: 90 });
    const refused = applyCommand(s, fit(2, 1, "solar-panel"));
    expect(refused).toMatchObject({ ok: false, reason: "no-space", message: "The solar panel needs 3 clear cells straight out from its hardpoint: the corridor is in the way." });
    expect(roomFor(s, module(s, 2), 1, "solar-panel").map((c) => c.inTheWay)).toEqual([null, "the corridor", null]);
    expect(applyCommand(s, fit(2, 1, "radiator")).ok).toBe(true);
  });

  it("knocks nothing off, but a module placed over any of its cells knocks it off in the sandbox", () => {
    const s = run(base(), fit(2, 1, "solar-panel"), { type: "place", module: "truss", position: { x: 0, y: -3 }, rotation: 0 });
    const placed = applyCommand(s, { type: "place", module: "corridor", position: { x: 1, y: -2 }, rotation: 90 });
    expect(placed).toMatchObject({ ok: true, displaced: [{ moduleId: 2, equipment: "solar-panel" }] });
  });

  it("keeps its cells from other equipment", () => {
    // A truss standing north of the core's: its hardpoint facing east looks into the panel's second cell.
    const s = run(base(), { type: "place", module: "truss", position: { x: 0, y: -3 }, rotation: 0 });
    const near = hardpointsOf(s, module(s, 3)).find((h) => h.side === "east" && h.y === -3)!;
    const panel = run(s, fit(3, near.index, "solar-panel"));
    // Now it reaches (3, -3), where the first truss's panel would end.
    expect(applyCommand(panel, fit(2, 1, "solar-panel"))).toMatchObject({ ok: false, reason: "no-space", message: expect.stringContaining("the solar panel there is in the way") });
    expect(applyCommand(panel, fit(2, 1, "radiator")).ok).toBe(true);
  });

  it("can't reach into a docking port's approach", () => {
    // The campaign's start: the hub's east approach runs out along y 0, past the truss above it.
    const s = createCampaign(1);
    // A truss lying down, so two of its hardpoints face south over the approach.
    const lying = { ...module(s, 2), id: 9, hardpoints: [null, null, null, null], rotation: 90 as const, position: { x: 1, y: -2 } };
    const above: Station = { ...s, modules: [...s.modules.map((m) => (m.id === 2 ? { ...m, hardpoints: [null, null, null, null] } : m)), lying], nextModuleId: 10 };
    const south = hardpointsOf(above, lying).filter((h) => h.side === "south");
    expect(south).toHaveLength(2);
    for (const h of south) expect(roomFor(above, lying, h.index, "solar-panel").map((c) => c.inTheWay).slice(0, 2)).toEqual([null, "the approach to the docking hub's east docking port"]);
  });
});

describe("in the campaign", () => {
  const stocked = (): Station => {
    const s = createCampaign(1);
    const bare = s.modules.map((m) => (m.id === 2 ? { ...m, hardpoints: [null, "solar-panel" as const, null, null] } : m));
    return { ...s, modules: bare, campaign: { ...s.campaign!, cargo: { ...s.campaign!.cargo, equipment: { "solar-panel": 2, radiator: 1 } } } };
  };
  const queue = (moduleId: number, index: number, equipment: "solar-panel" | "radiator"): Command => ({ type: "queue-install", moduleId, mount: { kind: "hardpoint", index }, equipment });

  it("an install queued keeps all its cells, from modules and from other installs", () => {
    const s = stocked();
    const second = { ...module(s, 2), id: 9, position: { x: 4, y: -3 }, hardpoints: [null, null, null, null] };
    const twin: Station = { ...s, modules: [...s.modules, second], nextModuleId: 10 };
    const west = hardpointsOf(twin, second).find((h) => h.side === "west" && h.y === -3)!;
    const queued = run(twin, queue(2, 0, "solar-panel"));
    // The first truss's panel will reach (3, -3), the cell the second's hardpoint faces.
    expect(applyCommand(queued, queue(9, west.index, "radiator"))).toMatchObject({ ok: false, reason: "blocked" });
    expect(applyCommand(queued, queue(9, west.index, "solar-panel"))).toMatchObject({ ok: false });
  });

  it("goes back to the hold if something took its room while it was queued", () => {
    const queued = run(stocked(), queue(2, 0, "solar-panel"));
    const crate = { ...module(queued, 2), id: 9, position: { x: 3, y: -3 }, hardpoints: [null, null, null, null] };
    const filled: Station = { ...queued, modules: [...queued.modules, crate], nextModuleId: 10 };
    const done = advance(filled, 2 * TICKS_PER_ORBIT);
    expect(module(done, 2).hardpoints[0]).toBeNull();
    expect(done.campaign?.cargo.equipment["solar-panel"]).toBe(2);
    expect(done.campaign?.news.some((n) => /back in the hold/.test(n.text))).toBe(true);
  });

  it("contracts ask for no more panels than there's room for", () => {
    const s = createCampaign(1);
    const crowd = { ...module(s, 2), id: 9, position: { x: 3, y: -3 }, hardpoints: ["radiator" as const, "radiator" as const, "radiator" as const, "radiator" as const] };
    const open = capabilityOf(s);
    const crowded = capabilityOf({ ...s, modules: [...s.modules, crowd], nextModuleId: 10 });
    expect(open.room!["solar-panel"]).toBeLessThanOrEqual(open.freeHardpoints!);
    expect(crowded.room!["solar-panel"]).toBeLessThan(open.room!["solar-panel"]!);
  });
});

describe("a station saved before panels were long (version 5)", () => {
  /** Two trusses side by side, three cells apart, with panels facing each other: no room for both to grow. */
  const older = (): string => {
    const s = createCampaign(1);
    const second = { ...module(s, 2), id: 9, position: { x: 4, y: -3 }, hardpoints: ["solar-panel" as const, "solar-panel" as const, null, null] };
    const joining = { ...module(s, 2), id: 10, type: "truss" as const, rotation: 90 as const, position: { x: 1, y: -2 }, hardpoints: [null, null, null, null] };
    const file = JSON.parse(saveStation({ ...s, modules: [...s.modules, second, joining], nextModuleId: 11 })) as { version: number };
    return JSON.stringify({ ...file, version: 5 });
  };
  const load = (text: string): Station => {
    const r = loadStation(text);
    if (!r.ok) throw new Error(r.message);
    return r.station;
  };

  it("loads with panels as long as there's room for, and the rest as short as they were", () => {
    const s = load(older());
    const lengths = [2, 9].flatMap((id) => module(s, id).hardpoints.flatMap((e, i) => (e === "solar-panel" ? [lengthOnHardpoint(module(s, id), i, e)] : [])));
    expect(lengths).toHaveLength(4);
    // The two facing each other stay short, as either one growing would cover the other.
    expect(lengths.sort()).toEqual([1, 1, 3, 3]);
    const taken = [2, 9].flatMap((id) => module(s, id).hardpoints.flatMap((e, i) => (e ? cells(s, id, i).map((c) => `${c.x},${c.y}`) : [])));
    expect(new Set(taken).size).toBe(taken.length);
    // Saved again, they're as they were.
    expect(load(saveStation(s))).toEqual(s);
  });

  it("a short panel works as well as before, and once off, what goes there is full length", () => {
    const s = load(older());
    const short = s.modules.find((m) => m.shortened)!;
    const index = short.shortened![0]!;
    const off = { ...s, campaign: null };
    const bare = run(off, { type: "unfit", moduleId: short.id, mount: { kind: "hardpoint", index } });
    expect(module(bare, short.id).shortened).toBeUndefined();
    expect(applyCommand(bare, fit(short.id, index, "solar-panel"))).toMatchObject({ ok: false, reason: "no-space" });
    expect(applyCommand(bare, fit(short.id, index, "radiator")).ok).toBe(true);
  });
});
