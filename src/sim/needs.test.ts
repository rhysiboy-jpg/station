// What an offer needs of the station (#124), each ticked or crossed as it is now.
import { describe, expect, it } from "vitest";
import { holdKinds } from "./challenge";
import { contractById, createCampaign, offerNeeds, type Contract, type Hold, type Station } from "./index";
import { powerReport } from "./power";

// The starting station: a truss with two solar panels and a radiator, a habitat, life support, a docking hub, 2 crew; no lab, no antenna.
const start = createCampaign(1);
const sleep = contractById("sleep-study");
const wanting = (fields: Partial<Contract>): Contract => ({ ...sleep, holds: [], goals: [], experiment: undefined, ...fields });
const needsOf = (station: Station, fields: Partial<Contract>) => offerNeeds(station, wanting(fields));

/** For each kind of hold: one the starting station meets and one it doesn't, and the need's words. */
// The hub's east port taken by a cargo ship; an antenna on the truss; 6 crew in 4 beds.
const portsFull: Station = { ...start, modules: [...start.modules, { id: 99, type: "cargo-ship" as const, position: { x: 1, y: 0 }, rotation: 180 as const, slots: [], hardpoints: [], crew: 0 }] };
const truss = start.modules.find((m) => m.type === "truss");
const withAntenna: Station = { ...start, modules: start.modules.map((m) => (m === truss ? { ...m, hardpoints: ["solar-panel", "solar-panel", "antenna", "radiator"] as typeof m.hardpoints } : m)) };
const crowded: Station = { ...start, modules: start.modules.map((m) => (m.type === "habitat" ? { ...m, crew: 6 } : m)) };

/** For each kind of hold: one the starting station meets and one it doesn't (on `metOn` and `unmetOn` if given), and the need's words. */
const CASES: {
  [K in Hold["kind"]]: { met: Extract<Hold, { kind: K }>; unmet: Extract<Hold, { kind: K }>; text: string; metOn?: Station; unmetOn?: Station };
} = {
  crew: { met: { kind: "crew", atLeast: 2 }, unmet: { kind: "crew", atLeast: 4 }, text: "4 crew" },
  racks: { met: { kind: "racks", atLeast: 0 }, unmet: { kind: "racks", atLeast: 2 }, text: "2 lab racks working" },
  coolerThan: { met: { kind: "coolerThan", celsius: 40 }, unmet: { kind: "coolerThan", celsius: 10 }, text: "every module below 10 °C" },
  fitted: { met: { kind: "fitted", equipment: "solar-panel", atLeast: 2 }, unmet: { kind: "fitted", equipment: "antenna", atLeast: 2 }, text: "2 antennas" },
  online: { met: { kind: "online", module: "habitat" }, unmet: { kind: "online", module: "lab" }, text: "the lab online" },
  portsFree: { met: { kind: "portsFree", atLeast: 1 }, unmet: { kind: "portsFree", atLeast: 20 }, text: "20 docking ports free" },
  moduleCooler: { met: { kind: "moduleCooler", module: "habitat", celsius: 40 }, unmet: { kind: "moduleCooler", module: "lab", celsius: 23 }, text: "the lab below 23 °C" },
  // A payload's, before it has docked (#147): what the station could offer one now.
  payloadPowered: { met: { kind: "payloadPowered" }, unmet: { kind: "payloadPowered" }, text: "a free docking port, powered, for the payload", unmetOn: portsFull },
  payloadCooler: { met: { kind: "payloadCooler", celsius: 40 }, unmet: { kind: "payloadCooler", celsius: 10 }, text: "cooling to keep the payload below 10 °C" },
  payloadLinked: { met: { kind: "payloadLinked" }, unmet: { kind: "payloadLinked" }, text: "an antenna for the payload's data", metOn: withAntenna },
  housed: { met: { kind: "housed" }, unmet: { kind: "housed" }, text: "a bed for everyone aboard", unmetOn: crowded },
  // A Relay contract's (#245): one antenna, sending nothing, has 3 GB/h spare.
  spareDownlink: { met: { kind: "spareDownlink", atLeast: 3 }, unmet: { kind: "spareDownlink", atLeast: 6 }, text: "6 GB/h of antenna downlink spare", metOn: withAntenna },
};

describe("an offer's needs", () => {
  it("covers every kind of hold", () => {
    expect(Object.keys(CASES).sort()).toEqual([...holdKinds()].sort());
  });

  it.each(Object.entries(CASES))("a %s hold: ticked when the station meets it, crossed when not, in a few words", (_kind, { met, unmet, text, metOn, unmetOn }) => {
    expect(needsOf(metOn ?? start, { holds: [met] })).toEqual([{ text: expect.any(String), met: true }]);
    expect(needsOf(unmetOn ?? start, { holds: [unmet] })).toEqual([{ text, met: false }]);
  });

  it("a goal of data sent needs an antenna", () => {
    expect(needsOf(start, { goals: [{ kind: "downlinked", atLeast: 3 }] })).toEqual([{ text: "an antenna to send 3 GB", met: false }]);
    const truss = start.modules.find((m) => m.type === "truss");
    const withAntenna = { ...start, modules: start.modules.map((m) => (m === truss ? { ...m, hardpoints: ["solar-panel", "solar-panel", "antenna", "radiator"] as typeof m.hardpoints } : m)) };
    expect(needsOf(withAntenna, { goals: [{ kind: "downlinked", atLeast: 3 }] })).toEqual([{ text: "an antenna to send 3 GB", met: true }]);
  });

  it("an experiment needs a lab, a lab rack in it and the lab in its band", () => {
    const experiment = { rackHours: 6, minC: 19, maxC: 23, dataGB: 2 };
    expect(needsOf(start, { experiment })).toEqual([
      { text: "a lab", met: false },
      { text: "a lab rack in it", met: false },
      { text: "the lab at 19–23 °C", met: false },
    ]);
    // A lab joined, with a rack, at 21 °C (the experiment's needs read only the modules and their temperatures).
    const habitat = start.modules.find((m) => m.type === "habitat");
    if (!habitat) throw new Error("no habitat");
    const lab = { ...habitat, id: 99, type: "lab" as const, slots: ["lab-rack", null, null, null] as typeof habitat.slots };
    const withLab = { ...start, modules: [...start.modules, lab], temperature: { ...start.temperature, 99: 21 } };
    expect(offerNeeds(withLab, wanting({ experiment }), powerReport(start, false)).map((n) => n.met)).toEqual([true, true, true]);
    const hot = { ...withLab, temperature: { ...withLab.temperature, 99: 26 } };
    expect(offerNeeds(hot, wanting({ experiment }), powerReport(start, false)).map((n) => n.met)).toEqual([true, true, false]);
  });

  it("an experiment's band is met by any lab with a rack in it, not just the warmest (#220)", () => {
    const experiment = { rackHours: 6, minC: 19, maxC: 23, dataGB: 2 };
    const habitat = start.modules.find((m) => m.type === "habitat");
    if (!habitat) throw new Error("no habitat");
    const lab = (id: number) => ({ ...habitat, id, type: "lab" as const, slots: ["lab-rack", null, null, null] as typeof habitat.slots });
    // A hot lab at 26 °C and a cool one at 21 °C.
    const two = { ...start, modules: [...start.modules, lab(98), lab(99)], temperature: { ...start.temperature, 98: 26, 99: 21 } };
    expect(offerNeeds(two, wanting({ experiment }), powerReport(start, false)).map((n) => n.met)).toEqual([true, true, true]);
    // The cool lab has no rack: only the hot one can run it.
    const bare = { ...two, modules: two.modules.map((m) => (m.id === 99 ? { ...m, slots: [null, null, null, null] as typeof habitat.slots } : m)) };
    expect(offerNeeds(bare, wanting({ experiment }), powerReport(start, false)).map((n) => n.met)).toEqual([true, true, false]);
  });

  it("lists the experiment's needs, then the holds', then the goals'", () => {
    const needs = needsOf(start, {
      experiment: { rackHours: 6, minC: 19, maxC: 23, dataGB: 2 },
      holds: [{ kind: "crew", atLeast: 2 }],
      goals: [{ kind: "downlinked", atLeast: 1 }],
    });
    expect(needs.map((n) => n.text)).toEqual(["a lab", "a lab rack in it", "the lab at 19–23 °C", "2 crew", "an antenna to send 1 GB"]);
  });
});
