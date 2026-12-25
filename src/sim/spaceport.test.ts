// The Spaceport and Tourism (#257, R33): Tourism contracts only in Free play with a Spaceport joined, 4 to 8
// tourists whose ship docks only at a Spaceport and who sleep beside it, a public interest cost if they're
// caught in an evacuation, and Grand hotel, 8 visitors aboard at once.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CHAPTERS,
  checkPlacement,
  CONTRACT_TEMPLATES,
  createCampaign,
  DOCKING_TICKS,
  dockingSpots,
  loadStation,
  MODULE_TYPES,
  PUBLIC_INTEREST_EVENTS,
  saveStation,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Contract,
  type Station,
} from "./index";
import { stepAmbitions } from "./ambitions";
import { fillBoard } from "./board";
import { capabilityOf, generateContract, sponsorsFor } from "./generator";
import { holdReading } from "./challenge";
import { powerReport } from "./power";
import { spaceportOf } from "./spaceport";
import { newModule, type PlacedModule } from "./station";
import type { Rotation } from "./geometry";

const ORBIT = TICKS_PER_ORBIT;
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const tourismTemplate = CONTRACT_TEMPLATES.find((t) => t.id === "tourism");
if (!tourismTemplate) throw new Error("no tourism template");

/** Free play from orbit 300. */
function freePlay(): Station {
  const s = { ...createCampaign(1), tick: 300 * ORBIT };
  const done: Station = {
    ...s,
    campaign: {
      ...campaign(s),
      chapter: CHAPTERS.length,
      money: 500,
      complete: { orbits: 300, difficulty: "standard", orbit: "LEO", seed: 1, money: 100, peakInterest: 80, contracts: 40, breakthroughs: [], favoured: [] },
    },
  };
  return ok(applyCommand(done, { type: "carry-on" }));
}

/** The first place a module of this type can join the station, nearest the core. */
function placed(s: Station, type: PlacedModule["type"], near?: (p: { x: number; y: number }) => boolean): Station {
  const cells: { x: number; y: number }[] = [];
  for (let x = -8; x <= 8; x += 1) for (let y = -10; y <= 10; y += 1) cells.push({ x, y });
  cells.sort((a, b) => Math.abs(a.x) + Math.abs(a.y) - (Math.abs(b.x) + Math.abs(b.y)));
  for (const position of cells) {
    if (near && !near(position)) continue;
    for (const rotation of [0, 90, 180, 270] as Rotation[]) {
      const placement = { type, position, rotation };
      if (!checkPlacement(s, placement).ok) continue;
      return { ...s, modules: [...s.modules, newModule(s.nextModuleId, placement)], nextModuleId: s.nextModuleId + 1 };
    }
  }
  throw new Error(`nowhere to place a ${type}`);
}
// Below the life support module (4), joined by its north port; its south port is free for a module of its own.
const withSpaceport = (s: Station) => placed(s, "spaceport", (p) => p.x === 0 && p.y === 6);
const spaceport = (s: Station) => s.modules.find((m) => m.type === "spaceport") as PlacedModule;

/** A Tourism contract for `n` tourists, accepted. */
function tourism(s: Station, n: number): Station {
  const contract: Contract = { ...generateContract(tourismTemplate as NonNullable<typeof tourismTemplate>, capabilityOf(s), sponsorsFor(1), () => 0.3, 1) };
  const host = { ...(contract.host as Extract<NonNullable<Contract["host"]>, { kind: "visitors" }>), visitors: n };
  const offered = { ...s, campaign: { ...campaign(s), board: [{ offerId: 9, contract: { ...contract, host } }] } };
  return ok(applyCommand(offered, { type: "accept-contract", offerId: 9 }));
}
function arrived(s: Station): Station {
  const run = campaign(s).contracts.at(-1);
  return advance(s, (run?.host?.arrives ?? 0) - s.tick);
}

describe("Tourism contracts", () => {
  it("are drawn only in Free play, while a Spaceport is joined", () => {
    const offered = (s: Station) => {
      let seen = false;
      for (let seed = 1; seed <= 40 && !seen; seed += 1) {
        const board = fillBoard({ ...s, campaign: { ...campaign(s), random: seed * 7919 } }, "fresh").board;
        seen = board.some((o) => o.contract.host?.kind === "visitors" && o.contract.host.tourism === true);
      }
      return seen;
    };
    const late = freePlay();
    expect(offered(withSpaceport(late))).toBe(true);
    expect(offered(late)).toBe(false);
    // Chapter 6, before Free play: no Tourism, Spaceport or not.
    const ch6 = { ...createCampaign(1), campaign: { ...campaign(createCampaign(1)), chapter: CHAPTERS.length } };
    expect(offered(withSpaceport(ch6))).toBe(false);
  });

  it("bring 4 to 8 tourists, paying more than other visitors", () => {
    const s = withSpaceport(freePlay());
    const cap = capabilityOf(s);
    for (let i = 0; i < 20; i += 1) {
      let x = i * 0.6180339;
      const draw = () => (x = (x + 0.6180339) % 1);
      const k = generateContract(tourismTemplate as NonNullable<typeof tourismTemplate>, cap, sponsorsFor(1), draw, i);
      const host = k.host;
      if (host?.kind !== "visitors") throw new Error("not visitors");
      expect(host.tourism).toBe(true);
      expect(host.visitors).toBeGreaterThanOrEqual(4);
      expect(host.visitors).toBeLessThanOrEqual(8);
      expect(k.brief).toContain(`${host.visitors} visitors`);
    }
  });
});

describe("the tourists' ship", () => {
  it("docks only at a Spaceport's docking port", () => {
    const s = arrived(tourism(withSpaceport(freePlay()), 4));
    const arrival = campaign(s).arrivals.at(-1);
    if (!arrival) throw new Error("nothing arrived");
    const spots = dockingSpots(s, arrival.id);
    expect(spots.length).toBeGreaterThan(0);
    expect(spots.every((spot) => spot.moduleId === spaceport(s).id)).toBe(true);
    // Another module's free docking port is refused.
    const { hostFor: _, ...plain } = arrival;
    const own = { ...s, campaign: { ...campaign(s), arrivals: [plain] } };
    const atHub = dockingSpots(own, arrival.id).find((spot) => spot.moduleId !== spaceport(s).id);
    if (!atHub) throw new Error("no free port elsewhere");
    const refused = applyCommand(s, { type: "dock", arrivalId: arrival.id, position: atHub.position, rotation: atHub.rotation });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.message).toBe("Tourists' spacecraft dock only at a Spaceport. Choose one of its docking ports.");
    const spot = spots[0] as (typeof spots)[number];
    const docked = advance(ok(applyCommand(s, { type: "dock", arrivalId: arrival.id, position: spot.position, rotation: spot.rotation })), DOCKING_TICKS + 1);
    const ship = docked.modules.find((m) => m.visitors === 4) as PlacedModule;
    expect(spaceportOf(docked.modules, ship.id)?.id).toBe(spaceport(docked).id);
    expect(campaign(docked).news.some((n) => n.text.startsWith("The tourists' spacecraft has docked: 4 visitors are aboard."))).toBe(true);
  });

  it("is their own, 3 cells long, and older saves, where it was an escape vehicle, load with it (#298)", () => {
    const here = arrived(tourism(withSpaceport(freePlay()), 4));
    const id = campaign(here).arrivals.at(-1)?.id ?? 0;
    expect(campaign(here).arrivals.at(-1)?.module).toBe("tourist-ship");
    const spot = dockingSpots(here, id)[0] as ReturnType<typeof dockingSpots>[number];
    const docked = advance(ok(applyCommand(here, { type: "dock", arrivalId: id, position: spot.position, rotation: spot.rotation })), DOCKING_TICKS + 1);
    const asBefore = (s: Station) => saveStation(s).replaceAll('"tourist-ship"', '"crew-vehicle"');
    for (const s of [here, docked]) {
      const loaded = loadStation(asBefore(s));
      if (!loaded.ok) throw new Error(loaded.message);
      expect(loaded.station.modules.map((m) => m.type)).toEqual(s.modules.map((m) => m.type));
      expect(campaign(loaded.station).arrivals.map((a) => a.module)).toEqual(campaign(s).arrivals.map((a) => a.module));
    }
    // The station's own escape vehicle stays one.
    expect(docked.modules.filter((m) => m.type === "crew-vehicle")).toHaveLength(1);
  });

  it("keeps its tourists' needs in the save", () => {
    const s = tourism(withSpaceport(freePlay()), 5);
    const loaded = loadStation(saveStation(s));
    if (!loaded.ok) throw new Error("didn't load");
    const host = campaign(loaded.station).contracts.at(-1)?.contract.host;
    expect(host).toMatchObject({ kind: "visitors", tourism: true, visitors: 5 });
  });
});

/** Tourists docked at the Spaceport, with these modules joined to it. */
function touristsAboard(n: number, joined: PlacedModule["type"][] = []): Station {
  let s = withSpaceport(freePlay());
  const port = spaceport(s);
  for (const type of joined) s = placedJoinedTo(s, type, port.id);
  const spot = dockingSpots({ ...s, campaign: { ...campaign(s), arrivals: [{ id: 99, module: "tourist-ship" }] } }, 99).find((x) => x.moduleId === port.id);
  if (!spot) throw new Error("no free Spaceport port");
  const ship = { ...newModule(s.nextModuleId, { type: "tourist-ship", position: spot.position, rotation: spot.rotation }), visitors: n, hostFor: 1 };
  return { ...s, modules: [...s.modules, ship], nextModuleId: s.nextModuleId + 1 };
}
const spaceportOfJoined = (s: Station, portId: number, id: number) => spaceportOf(s.modules, id)?.id === portId;
function placedJoinedTo(s: Station, type: PlacedModule["type"], portId: number): Station {
  for (let x = -10; x <= 10; x += 1)
    for (let y = -12; y <= 12; y += 1)
      for (const rotation of [0, 90, 180, 270] as Rotation[]) {
        const placement = { type, position: { x, y }, rotation };
        if (!checkPlacement(s, placement).ok) continue;
        const next = { ...s, modules: [...s.modules, newModule(s.nextModuleId, placement)], nextModuleId: s.nextModuleId + 1 };
        if (spaceportOfJoined(next, portId, s.nextModuleId)) return next;
      }
  throw new Error(`nowhere to join a ${type} to the Spaceport`);
}

describe("housing tourists", () => {
  it("counts only the beds on modules joined to their Spaceport", () => {
    const power = (s: Station) => powerReport(s, false);
    // Beds elsewhere (the habitat by the core) don't count for them.
    const far = touristsAboard(4);
    expect(holdReading(far, { kind: "housed" }, power(far)).met).toBe(false);
    const near = touristsAboard(4, ["habitat"]);
    expect(MODULE_TYPES.habitat.beds).toBeGreaterThanOrEqual(4);
    expect(holdReading(near, { kind: "housed" }, power(near)).met).toBe(true);
  });
});

describe("tourists caught in an evacuation", () => {
  it("cost public interest, with news, when a module their holiday hangs on goes offline", () => {
    const aboard = touristsAboard(4, ["habitat"]);
    // Their contract running, and the ship theirs.
    const s = tourism({ ...aboard, campaign: { ...campaign(aboard), publicInterest: 60 } }, 4);
    const runId = campaign(s).contracts.at(-1)?.id as number;
    const ship = s.modules.find((m) => m.visitors === 4) as PlacedModule;
    const withShip = { ...s, modules: s.modules.map((m) => (m.id === ship.id ? { ...m, hostFor: runId } : m)) };
    const habitat = withShip.modules.find((m) => m.type === "habitat" && spaceportOf(withShip.modules, m.id)) as PlacedModule;
    // The habitat joined to the Spaceport fails.
    const hit = advance({ ...withShip, temperature: { [habitat.id]: 80 }, redTicks: { [habitat.id]: 10_000 } }, 1);
    expect(hit.offline).toContain(habitat.id);
    const evacuated = campaign(hit).news.filter((n) => n.text.startsWith("Tourists were caught in an evacuation"));
    expect(evacuated).toHaveLength(1);
    expect(evacuated[0]?.change).toBe(PUBLIC_INTEREST_EVENTS["tourists-evacuated"].change);
  });
});

describe("Grand hotel", () => {
  it("is met with 8 visitors aboard at once, not 7", () => {
    const met = (s: Station) => campaign(stepAmbitions(s, powerReport(s, false))).late?.met.map((m) => m.id) ?? [];
    expect(met(touristsAboard(7))).not.toContain("grand-hotel");
    expect(met(touristsAboard(8))).toContain("grand-hotel");
  });
});
