// Layout-based holds (#80, spec: docs/specs/contract-variety.md): equipment
// fitted on hardpoints, a module kept online, docking ports kept free, and one
// module kept cool while the rest may run warmer. Each is met and broken by the
// station's state, in a contract and in a challenge.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  challengeOf,
  CHALLENGE_LAPSE_TICKS,
  contractById,
  createCampaign,
  createStation,
  freeDockingPorts,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  type Command,
  type CommandResult,
  type Contract,
  type Hold,
  type Station,
} from "./index";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};

/** A two-orbit contract holding just this. */
const holding = (hold: Hold): Contract => ({ ...contractById("sleep-study"), id: "layout", title: "Layout job", orbits: 2, holds: [hold] });
const running = (hold: Hold, base = createCampaign(1)): Station =>
  ok(applyCommand({ ...base, campaign: { ...campaign(base), board: [{ offerId: 99, contract: holding(hold) }] } }, { type: "accept-contract", offerId: 99 }));
const light = (station: Station) => report(station).contracts[0]?.holds[0];

describe("layout-based holds in a contract", () => {
  const start = createCampaign(1);
  const solar = start.modules.flatMap((m) => m.hardpoints).filter((e) => e === "solar-panel").length;
  const ports = freeDockingPorts(start);

  it("the starting station has panels fitted and a docking port free to ask about", () => {
    expect(solar).toBeGreaterThanOrEqual(1);
    expect(ports).toBeGreaterThanOrEqual(1);
  });

  const cases: { name: string; met: Hold; broken: Hold; label: string }[] = [
    { name: "equipment fitted", met: { kind: "fitted", equipment: "solar-panel", atLeast: solar }, broken: { kind: "fitted", equipment: "solar-panel", atLeast: 9 }, label: "9 solar panels fitted and working" },
    { name: "a module online", met: { kind: "online", module: "habitat" }, broken: { kind: "online", module: "lab" }, label: "The lab online" },
    { name: "docking ports free", met: { kind: "portsFree", atLeast: ports }, broken: { kind: "portsFree", atLeast: ports + 2 }, label: `${ports + 2} docking ports free` },
    { name: "one module cool", met: { kind: "moduleCooler", module: "habitat", celsius: 26 }, broken: { kind: "moduleCooler", module: "habitat", celsius: 15 }, label: "The habitat below 15 °C" },
  ];

  it.each(cases)("$name: met, it shows green and the contract is paid", ({ met }) => {
    const s = running(met);
    expect(light(advance(s, 10))?.met).toBe(true);
    expect(report(advance(s, 2 * TICKS_PER_ORBIT + 1)).outcomes.at(-1)).toMatchObject({ met: true });
  });

  it.each(cases)("$name: broken, it shows red, and the contract fails saying why", ({ broken, label }) => {
    const s = running(broken);
    expect(light(advance(s, 10))).toMatchObject({ met: false, label });
    const done = report(advance(s, CHALLENGE_LAPSE_TICKS + 2)).outcomes.at(-1);
    expect(done).toMatchObject({ met: false });
    expect(done?.reason).toContain(label);
  });

  it("an online module that fails breaks its hold", () => {
    const s = running({ kind: "online", module: "habitat" });
    const habitat = s.modules.find((m) => m.type === "habitat")?.id ?? 0;
    expect(light({ ...s, offline: [habitat] })?.met).toBe(false);
  });

  it("is saved with the contract", () => {
    for (const { met } of cases) {
      const s = running(met);
      expect(loadStation(saveStation(s))).toEqual({ ok: true, station: s });
    }
  });
});

describe("layout-based holds in a challenge", () => {
  const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => ok(applyCommand(s, c)), station);
  const out = (moduleId: number, index: number, equipment: "solar-panel" | "antenna" | "radiator"): Command => ({
    type: "fit",
    moduleId,
    mount: { kind: "hardpoint", index },
    equipment,
  });
  // The Broadcast challenge's station: two antennas on the lab, powered and cooled.
  const built = run(
    createStation(),
    { type: "fit", moduleId: 1, mount: { kind: "slot", index: 0 }, equipment: "battery" },
    { type: "place", module: "truss", position: { x: 1, y: 0 }, rotation: 90 },
    { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 },
    { type: "place", module: "lab", position: { x: -1, y: -2 }, rotation: 180 },
    out(2, 0, "solar-panel"),
    out(2, 1, "solar-panel"),
    out(4, 0, "antenna"),
    out(4, 1, "antenna"),
    out(2, 3, "radiator"),
    { type: "crew", moduleId: 3, headcount: 2 },
  );
  const started = run(advance(built, 700), { type: "challenge", challenge: "broadcast" });
  const lab = started.modules.find((m) => m.type === "lab");
  if (!lab) throw new Error("no lab");

  it("reads each hold met on a station built for it", () => {
    expect(challengeOf(advance(started, 10))?.holds.map((h) => h.met)).toEqual([true, true, true]);
  });

  it("reads each hold broken by the station's state", () => {
    const noAntenna = { ...started, modules: started.modules.map((m) => (m.id === lab.id ? { ...m, hardpoints: m.hardpoints.map((e) => (e === "antenna" ? null : e)) } : m)) };
    expect(challengeOf(noAntenna)?.holds[0]).toMatchObject({ met: false, value: 0 });
    expect(challengeOf({ ...started, offline: [lab.id] })?.holds[1]?.met).toBe(false);
    expect(challengeOf({ ...started, temperature: { ...started.temperature, [lab.id]: 30 } })?.holds[2]).toMatchObject({ met: false, value: 30 });
  });

  it("fails, saying which, once a hold stays broken", () => {
    const noAntenna = { ...started, modules: started.modules.map((m) => (m.id === lab.id ? { ...m, hardpoints: m.hardpoints.map((e, i) => (i === 1 ? null : e)) } : m)) };
    const result = challengeOf(advance(noAntenna, CHALLENGE_LAPSE_TICKS + 2));
    expect(result).toMatchObject({ outcome: "failed" });
    expect(result?.failedBecause).toContain("2 antennas fitted and working");
  });
});
