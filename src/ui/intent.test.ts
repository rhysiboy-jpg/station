// What pointing and clicking mean (#102), without a browser: the command a
// click sends, its preview and hint, and why not, with the rules asked of the sim.
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  createCampaign,
  createStation,
  facingCell,
  footprintOf,
  hardpointsOf,
  type CommandResult,
  type EquipmentTypeId,
  type Station,
} from "../sim";
import { spacewalkerCells } from "../view/spacewalkers";
import { freeHardpointFacing, intentAt, toolHint, toolLocked } from "./intent";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const cellOf = (station: Station, id: number) => {
  const m = station.modules.find((x) => x.id === id);
  if (!m) throw new Error(`no module ${id}`);
  return footprintOf(m)[0] as { x: number; y: number };
};
/** The starting campaign with equipment in the hold. Habitat is module 3, with 4 slots. */
const stocked = (equipment: Partial<Record<EquipmentTypeId, number>>): Station => {
  const s = createCampaign(1);
  return { ...s, campaign: { ...campaign(s), cargo: { ...campaign(s).cargo, equipment } } };
};

describe("pointing with no tool", () => {
  it("a click selects the module under it, or nothing", () => {
    const s = createStation();
    expect(intentAt(s, null, cellOf(s, 1), 0, undefined)).toEqual({ select: 1 });
    expect(intentAt(s, null, { x: 40, y: 40 }, 0, undefined)).toEqual({ select: null });
    expect(intentAt(s, null, null, 0, undefined)).toEqual({});
  });
});

describe("placing and docking", () => {
  it("previews the module and says whether it fits; a click places it", () => {
    const s = createStation();
    const fits = intentAt(s, { kind: "place", module: "habitat" }, { x: 0, y: 2 }, 0, undefined);
    expect(fits.ghost).toMatchObject({ kind: "module", ok: true });
    expect(fits.hint).toEqual({ text: "Habitat: click to place, R to rotate." });
    expect(fits.click?.command).toMatchObject({ type: "place", module: "habitat" });
    const clash = intentAt(s, { kind: "place", module: "habitat" }, { x: 0, y: 0 }, 0, undefined);
    expect(clash.ghost).toMatchObject({ ok: false });
    expect(clash.hint?.bad).toBe(true);
  });

  it("the Centrifuge (#255): the ring fits only across a Spin hub's far end, and nothing else goes in its envelope, saying why", () => {
    // A Spin hub below the core node: its Spin port faces (0,3), the ring's middle.
    const s = ok(applyCommand(createStation(), { type: "place", module: "spin-hub", position: { x: 0, y: 1 }, rotation: 0 }));
    const ring = intentAt(s, { kind: "place", module: "centrifuge-ring" }, { x: 0, y: 3 }, 0, undefined);
    expect(ring.hint).toEqual({ text: "Centrifuge ring: click to place, R to rotate." });
    const inside = intentAt(s, { kind: "place", module: "core-node" }, { x: 3, y: 3 }, 0, undefined);
    expect(inside.hint).toEqual({ text: "It's in a Spin hub's spin envelope: the Centrifuge ring needs that space clear around it.", bad: true });
    const elsewhere = intentAt(s, { kind: "place", module: "centrifuge-ring" }, { x: 4, y: 0 }, 0, undefined);
    expect(elsewhere.hint?.text).toMatch(/joins only a Spin hub's Spin port/);
  });

  it("a docking port's approach (#298) refuses modules and equipment before the click, saying whose it is", () => {
    // A docking node below the core node: its docking ports face east and west along row 1.
    const s = ok(applyCommand(createStation(), { type: "place", module: "docking-node", position: { x: 0, y: 1 }, rotation: 0 }));
    const beside = ok(applyCommand(s, { type: "place", module: "corridor", position: { x: 1, y: 0 }, rotation: 90 }));
    // The corridor along row 0 has a hardpoint facing down into row 1.
    const panel = intentAt(beside, { kind: "equip", equipment: "solar-panel" }, { x: 2, y: 1 }, 0, undefined);
    expect(panel.click).toBeUndefined();
    expect(panel.hint).toEqual({ text: panel.refusal, bad: true });
    expect(panel.refusal).toMatch(/approach to the docking node's east docking port/);
    // A corridor hanging down from its far end just clears the 3 cells.
    const node = ok(applyCommand(beside, { type: "place", module: "core-node", position: { x: 4, y: 0 }, rotation: 0 }));
    expect(intentAt(node, { kind: "place", module: "corridor" }, { x: 4, y: 2 }, 0, undefined).ghost).toMatchObject({ ok: true });
  });

  it("docking sends dock, then says it's docking and puts the tool down", () => {
    const s = createCampaign(1);
    const i = intentAt(s, { kind: "dock", module: "corridor", arrivalId: 7 }, { x: 0, y: 3 }, 0, undefined);
    expect(i.click?.command).toMatchObject({ type: "dock", arrivalId: 7 });
    expect(i.click?.after).toEqual({ say: "The corridor is docking. It will take about a quarter orbit.", endTool: true });
  });
});

describe("removing", () => {
  it("a click removes the module under it", () => {
    const s = createStation();
    expect(intentAt(s, { kind: "remove" }, cellOf(s, 1), 0, undefined).click?.command).toEqual({ type: "remove", moduleId: 1 });
  });
});

describe("fitting equipment", () => {
  it("in the sandbox, a slot item goes in the first free slot, and a full module says so", () => {
    const s = createStation();
    const i = intentAt(s, { kind: "equip", equipment: "battery" }, cellOf(s, 1), 0, undefined);
    expect(i.click?.command).toMatchObject({ type: "fit", moduleId: 1, mount: { kind: "slot", index: 0 } });
    let full = s;
    for (let n = 0; n < (s.modules[0]?.slots.length ?? 0); n++) full = ok(applyCommand(full, { type: "fit", moduleId: 1, mount: { kind: "slot", index: n }, equipment: "battery" }));
    expect(intentAt(full, { kind: "equip", equipment: "battery" }, cellOf(full, 1), 0, undefined).refusal).toBe("This module's slots are full.");
  });

  it("in the campaign, crew install into a slot no job is waiting on, as the sim says", () => {
    const s = stocked({ "lab-rack": 2 });
    const first = intentAt(s, { kind: "equip", equipment: "lab-rack" }, cellOf(s, 3), 0, undefined);
    expect(first.click?.command).toMatchObject({ type: "queue-install", moduleId: 3, mount: { kind: "slot", index: 0 } });
    expect(first.click?.after).toEqual({ say: "Queued: crew will install the lab rack.", endTool: true });
    const queued = ok(applyCommand(s, first.click?.command ?? { type: "undo" }));
    expect(intentAt(queued, { kind: "equip", equipment: "lab-rack" }, cellOf(s, 3), 0, undefined).click?.command).toMatchObject({ mount: { index: 1 } });
  });

  it("a cell two hardpoints face goes to the module on the edge pointed at (#225)", () => {
    let s = createStation();
    for (const c of [
      { module: "corridor", position: { x: 0, y: 1 }, rotation: 0 },
      { module: "truss", position: { x: 1, y: 0 }, rotation: 90 },
      { module: "corridor", position: { x: 2, y: 1 }, rotation: 0 },
    ] as const) s = ok(applyCommand(s, { type: "place", ...c }));
    const [left, right] = s.modules.filter((m) => m.type === "corridor").map((m) => m.id);
    const cell = { x: 1, y: 2 };
    expect(freeHardpointFacing(s, cell, "west")?.module.id).toBe(left);
    expect(freeHardpointFacing(s, cell, "east")?.module.id).toBe(right);
    const fit = (side: "east" | "west") => intentAt(s, { kind: "equip", equipment: "radiator" }, cell, 0, undefined, side).click?.command;
    expect(fit("east")).toMatchObject({ type: "fit", moduleId: right });
    expect(fit("west")).toMatchObject({ type: "fit", moduleId: left });
  });

  it("outside, it needs the cell beside a free hardpoint; there it previews and fits", () => {
    const s = ok(applyCommand(createStation(), { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 }));
    expect(intentAt(s, { kind: "equip", equipment: "radiator" }, { x: 30, y: 30 }, 0, undefined).refusal).toBe("Point at the empty cell beside a free hardpoint.");
    const habitat = s.modules.find((m) => m.type === "habitat");
    const free = habitat && hardpointsOf(s, habitat).find((h) => !h.equipment && !h.blocked && !h.taken);
    if (!free) throw new Error("no free hardpoint");
    const cell = facingCell(free);
    expect(freeHardpointFacing(s, cell)?.hardpoint.index).toBe(free.index);
    const i = intentAt(s, { kind: "equip", equipment: "radiator" }, cell, 0, undefined);
    expect(i.ghost).toMatchObject({ kind: "equipment", equipment: "radiator" });
    expect(i.click?.command).toMatchObject({ type: "fit", mount: { kind: "hardpoint", index: free.index } });
  });

  it("shows the three cells a solar panel needs, and says what's in the way before the click (#352)", () => {
    const place = (module: "truss" | "corridor", x: number, y: number, rotation: 0 | 90) => ({ type: "place" as const, module, position: { x, y }, rotation });
    const open = [place("truss", 1, 0, 90), place("truss", 0, -3, 0)].reduce((s, c) => ok(applyCommand(s, c)), createStation());
    const at = (s: Station) => intentAt(s, { kind: "equip", equipment: "solar-panel" }, { x: 3, y: -1 }, 0, undefined);
    expect(at(open).ghost).toMatchObject({ kind: "equipment", cells: [{ x: 3, y: -1, inTheWay: null }, { x: 3, y: -2, inTheWay: null }, { x: 3, y: -3, inTheWay: null }] });
    expect(at(open).click?.command).toMatchObject({ type: "fit", moduleId: 2 });
    const tight = at(ok(applyCommand(open, place("corridor", 1, -2, 90))));
    expect(tight.ghost).toMatchObject({ kind: "equipment", cells: [{ inTheWay: null }, { inTheWay: "the corridor" }, { inTheWay: null }] });
    expect(tight.hint).toEqual({ text: "The solar panel needs 3 clear cells straight out from its hardpoint: the corridor is in the way.", bad: true });
    expect(tight.click).toBeUndefined();
  });

  it("outside in the campaign, it queues a spacewalk, or the arm, and says how long", () => {
    const s = stocked({ antenna: 1 });
    const habitat = s.modules.find((m) => m.id === 3);
    const free = habitat && hardpointsOf(s, habitat).find((h) => !h.equipment && !h.blocked && !h.taken);
    if (!free) throw new Error("no free hardpoint on the habitat");
    const walk = intentAt(s, { kind: "equip", equipment: "antenna" }, facingCell(free), 0, undefined);
    expect(walk.click?.command).toMatchObject({ type: "queue-install", mount: { kind: "hardpoint" } });
    expect(walk.hint?.text).toMatch(/^Spacewalk: about \d+ minutes for two crew/);
    const arm = intentAt(s, { kind: "equip", equipment: "antenna" }, facingCell(free), 0, "arm");
    expect(arm.click?.command).toMatchObject({ method: "arm" });
    expect(arm.hint?.text).toMatch(/^Robotic arm/);
  });
});

describe("picking up a tool", () => {
  it("is refused with the sim's reason: placing by hand in the campaign, building during a challenge", () => {
    expect(toolLocked(createCampaign(1), { kind: "place", module: "habitat" })).toMatch(/In the campaign/);
    expect(toolLocked(createCampaign(1), { kind: "equip", equipment: "antenna" })).toBeNull();
    const challenged = ok(applyCommand(createStation(), { type: "challenge", challenge: "shakedown" }));
    expect(toolLocked(challenged, { kind: "remove" })).toMatch(/^Building is locked while a challenge runs/);
    expect(toolLocked(createStation(), { kind: "remove" })).toBeNull();
  });

  it("says what to do with it", () => {
    expect(toolHint({ kind: "remove" })).toBe("Click a module to remove it.");
    expect(toolHint({ kind: "equip", equipment: "battery" })).toBe("Click a module with a free slot.");
    expect(toolHint(null)).toBe("");
  });
});

describe("spacewalkers", () => {
  it("are drawn beside the hardpoint they're working on", () => {
    const s = stocked({ antenna: 1 });
    const habitat = s.modules.find((m) => m.id === 3);
    const free = habitat && hardpointsOf(s, habitat).find((h) => !h.equipment && !h.blocked && !h.taken);
    if (!free) throw new Error("no free hardpoint");
    const queued = ok(applyCommand(s, { type: "queue-install", moduleId: 3, mount: { kind: "hardpoint", index: free.index }, equipment: "antenna" }));
    const working = { ...queued, campaign: { ...campaign(queued), jobs: campaign(queued).jobs.map((j) => ({ ...j, state: "working" as const })) } };
    expect(spacewalkerCells(working)).toEqual([facingCell(free)]);
    expect(spacewalkerCells(s)).toEqual([]);
  });
});
