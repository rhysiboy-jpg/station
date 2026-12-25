// The content rules (docs/content-rules.md) that can be checked mechanically.
// Every module and equipment type, existing or new, must pass these. If a new
// part genuinely needs to break one, change the rule in the doc first, then here.
import { describe, expect, it } from "vitest";
import { SPONSOR_WORDS } from "./templates";
import { hardwareLook } from "../view/equipmentLook";
import { moduleLook } from "../view/moduleLook";
import { colourDistance, LOOK_DISTANCE, reservedColours } from "../view/palette";
import {
  CHALLENGES,
  CREW,
  EQUIPMENT_TYPES,
  MODULE_TYPES,
  SECONDS_PER_TICK,
  TICKS_PER_ORBIT,
  type EquipmentType,
  type EquipmentTypeId,
  type ModuleType,
  type ModuleTypeId,
  type PortDefinition,
  PUBLIC_INTEREST_EVENTS,
  AMBITIONS,
  CENTRIFUGE,
  TOURISM,
  ERAS,
  CAMPAIGN_START,
  FOOD_LOW_ORBITS,
  ORBITS_PER_DAY,
  EQUIPMENT_COSTS,
  DEBRIS,
  REPAIR_SPARES,
  MODULE_COSTS,
  LAUNCH_VEHICLES,
  LAUNCH_SITES,
  SUPPLY_COSTS,
  PATCH_SPARES,
  SERVICE_SPARES,
  WEAR,
  BURST,
  CAMPAIGN_ECONOMY,
  FIRE,
  REFIT_SPARES,
  RESERVE,
  STAND_DOWN,
  SCRUBS,
  CROSSING,
  DIFFICULTIES,
  FATIGUE,
  GREENHOUSE,
  HARVESTER,
  WORKSHOP,
  PARTNER,
  CONTROL_CENTRE,
  SMOKE,
  EXTINGUISHER,
  LAUNCH_WINDOW_ORBITS,
  LAUNCH_TRANSIT_ORBITS,
  CONTRACTS,
  STORY_SPONSORS,
  BOARD,
  EXPERIMENT_PASS,
  UNLOCKS,
  BLOCS,
  BREAKTHROUGH,
  BREAKTHROUGHS,
  WORLD,
  ESCALATION,
  CHAPTERS,
  CREW_ROLES,
  RIVALRY,
  CONTRACT_TEMPLATES,
  ORBITS,
  guideChecks,
} from "./index";

const modules = Object.entries(MODULE_TYPES) as [string, ModuleType][];
const equipment = Object.entries(EQUIPMENT_TYPES) as [string, EquipmentType][];

/** Rule E1: every piece of equipment has exactly one role. Its role decides mount and priority (rules E2, E3). */
const ROLES = {
  power: { fields: ["solar"], mount: "external", priority: 1 },
  storage: { fields: ["storage"], mount: "internal", priority: 1 },
  air: { fields: ["oxygenPerDay", "co2PerDay"], mount: "internal", priority: 1 },
  water: { fields: ["recovery", "waterPerDay"], mount: "internal", priority: 2 },
  cooling: { fields: ["rejects"], mount: "external", priority: 3 },
  science: { fields: ["dataPerHour"], mount: "internal", priority: 4 },
  comms: { fields: ["downlinkPerHour"], mount: "external", priority: 4 },
  records: { fields: ["dataStorage"], mount: "internal", priority: 4 },
  protection: { fields: ["shields"], mount: "external", priority: 1 },
  publicity: { fields: ["answersDisinformation"], mount: "external", priority: 4 },
  growing: { fields: ["foodPerOrbit"], mount: "internal", priority: 2 },
  making: { fields: ["sparesPerOrbit"], mount: "internal", priority: 2 },
  fitness: { fields: ["exercisesCrew"], mount: "internal", priority: 4 },
} as const;

function roleOf(type: EquipmentType): keyof typeof ROLES {
  const matches = (Object.keys(ROLES) as (keyof typeof ROLES)[]).filter((role) =>
    ROLES[role].fields.some((field) => (type as unknown as Record<string, unknown>)[field] !== undefined),
  );
  if (matches.length !== 1) throw new Error(`${type.name} has ${matches.length} roles: ${matches.join(", ") || "none"}`);
  return matches[0] as keyof typeof ROLES;
}

/** A point on a module's outer edge, as a key; two points with the same key share an edge. */
function edgeKey(p: PortDefinition): string {
  const offsets = { north: [0, 0, "h"], south: [0, 1, "h"], west: [0, 0, "v"], east: [1, 0, "v"] } as const;
  const [dx, dy, axis] = offsets[p.side];
  return `${p.x + dx},${p.y + dy},${axis}`;
}

function onOuterEdge(type: ModuleType, p: PortDefinition): boolean {
  const inside = p.x >= 0 && p.y >= 0 && p.x < type.width && p.y < type.height;
  const outer =
    (p.side === "north" && p.y === 0) ||
    (p.side === "south" && p.y === type.height - 1) ||
    (p.side === "west" && p.x === 0) ||
    (p.side === "east" && p.x === type.width - 1);
  return inside && outer;
}

describe("units (rule U1)", () => {
  it("one orbit is 1,200 ticks of 4.6 s, a real 92-minute low Earth orbit", () => {
    expect(TICKS_PER_ORBIT).toBe(1200);
    expect(SECONDS_PER_TICK * TICKS_PER_ORBIT).toBeCloseTo(92 * 60);
  });
});

describe("names (rule N1)", () => {
  it.each([...modules, ...equipment])("%s: id in kebab-case, short label of up to 5 capitals or digits", (id, type) => {
    expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(type.short).toMatch(/^[A-Z0-9]{2,5}$/);
  });

  it("no two parts share a name or a short label", () => {
    const names = [...modules, ...equipment].map(([, t]) => t.name);
    expect(new Set(names).size).toBe(names.length);
    const moduleShorts = modules.map(([, t]) => t.short);
    expect(new Set(moduleShorts).size).toBe(moduleShorts.length);
  });
});

describe.each(modules)("module %s", (id, type) => {
  const cells = type.width * type.height;

  it("M14: has a look, from its kind, size, role and ports, in no reserved colour", () => {
    const look = moduleLook(id as ModuleTypeId);
    expect(look.silhouette).toBeTruthy();
    for (const colour of Object.values(look.colours)) {
      for (const r of reservedColours) expect(colourDistance(colour, r), `${colour.toString(16)} near ${r.toString(16)}`).toBeGreaterThanOrEqual(LOOK_DISTANCE);
    }
  });

  it("M1: is a whole-cell rectangle with at least one port", () => {
    expect(Number.isInteger(type.width) && type.width >= 1).toBe(true);
    expect(Number.isInteger(type.height) && type.height >= 1).toBe(true);
    expect(type.ports.length).toBeGreaterThanOrEqual(1);
    // Small: up to 2×3, except the Centrifuge ring (#255), drawn edge-on at 7×1.
    if (type.name !== "Centrifuge ring") expect(Math.max(type.width, type.height) <= 3 && Math.min(type.width, type.height) <= 2).toBe(true);
  });

  it("M2: every port and hardpoint sits on its own outer edge, never sharing an edge", () => {
    const points = [...type.ports, ...type.hardpoints];
    for (const p of points) expect(onOuterEdge(type, p)).toBe(true);
    const keys = points.map(edgeKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(type.hardpoints.length).toBe(new Set(type.hardpoints.map(edgeKey)).size);
  });

  it("M3: pressurised if and only if it has volume, crew room and fans", () => {
    expect(type.volume > 0).toBe(type.pressurised);
    // ...except a module its built-in equipment fills (the Greenhouse, #237): pressurised, with no crew room.
    if (!type.pressurised) expect(type.maxCrew).toBe(0);
    if (type.pressurised && type.maxCrew === 0) expect(type.builtIn).toBeDefined();
    expect(type.capacity.air > 0).toBe(type.pressurised);
  });

  it("M4: water tanks and beds only in pressurised modules; beds never exceed room", () => {
    if (!type.pressurised) {
      expect(type.waterTank).toBe(0);
      expect(type.beds).toBe(0);
    }
    expect(type.beds).toBeLessThanOrEqual(type.maxCrew);
  });

  it("M5: thermal mass is 300 kJ/°C per grid cell", () => {
    expect(type.heatCapacity).toBe(300 * cells);
  });

  it("M6: port ratings are positive, with heat never above power", () => {
    expect(type.capacity.power).toBeGreaterThan(0);
    expect(type.capacity.heat).toBeGreaterThan(0);
    expect(type.capacity.heat).toBeLessThanOrEqual(type.capacity.power);
  });

  it("M12: a spacecraft has a single docking port; a module with docking ports also has module ports", () => {
    const kinds = type.ports.map((p) => ("kind" in p ? p.kind : "module"));
    for (const kind of kinds) expect(["module", "docking", "spin"]).toContain(kind);
    // Spin ports (#255, R31): the Spin hub has one, beside a module port to join by; the ring has only one.
    if (kinds.includes("spin")) expect(kinds.filter((k) => k === "spin")).toHaveLength(1);
    if (kinds.includes("spin") && type.name === "Spin hub") expect(kinds).toContain("module");
    if (kinds.includes("spin") && type.name !== "Spin hub") expect(kinds).toEqual(["spin"]);
    const spacecraft = kinds.every((k) => k === "docking");
    if (spacecraft) expect(kinds).toHaveLength(1);
    if (spacecraft) expect(type.orderable).toBe(false);
    // Its length (#298): 2 or 3 cells out from its docking port, and only a spacecraft has one.
    const { length } = type as ModuleType;
    if (spacecraft) expect([2, 3]).toContain(length);
    if (spacecraft) expect([type.width, type.height]).toEqual([1, 1]);
    else expect(length).toBeUndefined();
    expect(type.seats > 0 ? spacecraft : true).toBe(true);
  });

  it("M12a: module ports at opposite ends are in line (#351)", () => {
    const ports = (type.ports as ModuleType["ports"]).filter((p) => (p.kind ?? "module") === "module");
    const at = (side: string) => ports.filter((p) => p.side === side);
    if (at("north").length && at("south").length) expect(at("north").map((p) => p.x)).toEqual(at("south").map((p) => p.x));
    if (at("west").length && at("east").length) expect(at("west").map((p) => p.y)).toEqual(at("east").map((p) => p.y));
  });

  it("M13: orderable unless it's a spacecraft or the docking hub; in the sandbox palette unless it's the hub, a cargo ship, the tourists' ship or a visiting payload", () => {
    const spacecraft = type.ports.every((p) => "kind" in p && p.kind === "docking");
    expect(type.orderable).toBe(!spacecraft && !["Docking hub", "Expandable module"].includes(type.name));
    expect(type.buildable).toBe(!["Docking hub", "Cargo ship", "Tourists' ship", "Visiting payload", "Large payload"].includes(type.name));
  });

  it("M7: its own systems draw no more than 0.2 kW per cell; a visiting payload, up to 2 kW; the Spin hub's motor, 3 kW", () => {
    expect(type.draw).toBeGreaterThanOrEqual(0);
    const most = ["Visiting payload", "Large payload"].includes(type.name) ? 2 : type.name === "Spin hub" ? 3 : 0.2 * cells + 1e-9;
    expect(type.draw).toBeLessThanOrEqual(most);
  });
});

describe.each(equipment)("equipment %s", (_id, type) => {
  it("E2b: three cells long if it makes power from sunlight, and one if it doesn't (#352)", () => {
    expect((type as EquipmentType).length ?? 1).toBe((type as EquipmentType).solar === undefined ? 1 : 3);
  });

  it("E13: has a hardware look, from its role and where it mounts, in no reserved colour", () => {
    const look = hardwareLook(_id as EquipmentTypeId);
    expect(look.shape).toBeTruthy();
    for (const colour of [look.body, look.trim, ...(look.light === undefined ? [] : [look.light])]) {
      for (const r of reservedColours) expect(colourDistance(colour, r), `${colour.toString(16)} near ${r.toString(16)}`).toBeGreaterThanOrEqual(LOOK_DISTANCE);
    }
  });

  it("E1: has exactly one role", () => {
    expect(() => roleOf(type)).not.toThrow();
  });

  it("E2: mounts where its role needs: outside for sunlight, cooling and sight of Earth, inside otherwise", () => {
    expect(type.mount).toBe(ROLES[roleOf(type)].mount);
  });

  it("E3: sheds at its role's priority tier (ADR 0004)", () => {
    expect(type.priority).toBe(ROLES[roleOf(type)].priority);
  });

  it("E4: draws power unless it is a source or a store", () => {
    const passive = roleOf(type) === "power" || roleOf(type) === "storage" || roleOf(type) === "protection";
    expect(type.draw === 0).toBe(passive);
  });
});

describe("shielding (rule E11)", () => {
  it("stops three-quarters of strikes, weighs 300 kg, costs $3M and comes with chapter 3", () => {
    expect(EQUIPMENT_TYPES.shielding.shields).toBe(0.75);
    expect(EQUIPMENT_COSTS.shielding).toEqual({ mass: 300, price: 3 });
    expect(EQUIPMENT_TYPES.shielding.chapter).toBe(3);
  });

  it("only shielding and the open-data antenna (#202) name a chapter, and every chapter named is a real one", () => {
    for (const [id, type] of equipment) {
      const chapter = (type as { chapter?: number }).chapter;
      if (chapter !== undefined) expect(CHAPTERS.length >= chapter - 1 && (id === "shielding" || id === "open-data-antenna")).toBe(true);
    }
  });
});

describe("life support sizing (rule E5)", () => {
  // One unit serves one habitat's beds, with no more than 15% headroom.
  const crew = MODULE_TYPES.habitat.beds;
  const within = (value: number, need: number) => {
    expect(value).toBeGreaterThanOrEqual(need);
    expect(value).toBeLessThanOrEqual(need * 1.15 + 1e-9);
  };

  it("oxygen and CO2 for a full habitat", () => {
    within(EQUIPMENT_TYPES["oxygen-generator"].oxygenPerDay, crew * CREW.oxygenPerDay);
    within(EQUIPMENT_TYPES["oxygen-generator"].co2PerDay, crew * CREW.co2PerDay);
  });

  it("water treatment for a full habitat", () => {
    within(EQUIPMENT_TYPES["water-recycler"].waterPerDay, crew * CREW.waterPerDay);
  });
});

describe("challenges (rule C1)", () => {
  it.each(CHALLENGES.map((c) => [c.id, c] as const))("%s has a length, at least one hold or goal, and a one-line brief", (_id, c) => {
    expect(c.orbits).toBeGreaterThan(0);
    expect(c.holds.length + c.goals.length).toBeGreaterThan(0);
    expect(c.brief).toMatch(/\.$/);
    expect(c.brief.length).toBeLessThanOrEqual(100);
  });
});

describe("news (rule S1)", () => {
  it.each(Object.entries(PUBLIC_INTEREST_EVENTS))("%s moves public interest and says so in a sentence or two", (_id, event) => {
    expect(event.change).not.toBe(0);
    expect(Math.abs(event.change)).toBeLessThanOrEqual(25);
    expect(event.text).toMatch(/^[A-Z].*[.!]$/);
    expect(event.text.length).toBeLessThanOrEqual(160);
  });
});

describe("supplies (rule R5)", () => {
  it("food is the ISS figure, including packaging", () => {
    expect(CREW.foodPerDay).toBe(1.8);
  });

  it("the low-food warning comes well before it runs out, but not from the start", () => {
    const perOrbit = (CAMPAIGN_START.crew * CREW.foodPerDay) / ORBITS_PER_DAY;
    expect(FOOD_LOW_ORBITS).toBeGreaterThanOrEqual(5);
    expect(CAMPAIGN_START.cargo.food / perOrbit).toBeGreaterThan(FOOD_LOW_ORBITS * 3);
  });
});

describe("debris strikes (rule R7)", () => {
  it("weigh sides and outcomes in data, each summing to 1, most strikes from the front and most making small leaks", () => {
    const { sides, outcomes } = DEBRIS;
    expect(sides.front + 2 * sides.flank + sides.rear).toBeCloseTo(1, 9);
    expect(outcomes.small + outcomes.large + outcomes.equipment).toBeCloseTo(1, 9);
    expect(sides.front).toBeGreaterThan(0.5);
    expect(outcomes.small).toBeGreaterThan(Math.max(outcomes.large, outcomes.equipment));
  });

  it("repairs take 10 to 30 kg of spare parts, for every piece of equipment but shielding (R8)", () => {
    for (const [id, type] of equipment) {
      const kg = REPAIR_SPARES[id as keyof typeof REPAIR_SPARES];
      if (type.shields === undefined) {
        expect(kg).toBeGreaterThanOrEqual(10);
        expect(kg).toBeLessThanOrEqual(30);
      } else expect(kg).toBeUndefined();
    }
  });
});

describe("wear (rule R8)", () => {
  it("is paced in data: wears out in tens of orbits, nothing fails below half worn, failures climb to under one an orbit", () => {
    expect(WEAR.orbitsToWearOut).toBeGreaterThanOrEqual(20);
    expect(WEAR.safeBelow).toBeGreaterThan(0);
    expect(WEAR.safeBelow).toBeLessThan(1);
    expect(WEAR.failuresPerOrbit).toBeGreaterThan(0);
    expect(WEAR.failuresPerOrbit).toBeLessThan(1);
    expect(WEAR.startingWear.min).toBeGreaterThanOrEqual(0);
    expect(WEAR.startingWear.max).toBeLessThanOrEqual(WEAR.safeBelow);
    expect(WEAR.startingWear.min).toBeLessThan(WEAR.startingWear.max);
  });

  it("a service costs less than any repair", () => {
    expect(SERVICE_SPARES).toBeGreaterThan(0);
    for (const kg of Object.values(REPAIR_SPARES)) expect(SERVICE_SPARES).toBeLessThan(kg as number);
  });
});

describe("extinguishers (rule R9)", () => {
  it("cost $0.5M and weigh 10 kg each; a large fire takes more than a small one; chapter 4 opens with 4", () => {
    expect(EXTINGUISHER).toEqual({ price: 0.5, mass: 10 });
    expect(FIRE.extinguishers.small).toBe(1);
    expect(FIRE.extinguishers.large).toBe(2);
    expect(CHAPTERS.find((c) => c.title === "Keep it running")?.opening?.extinguishers).toBe(4);
  });
});

describe("fire (rule R10)", () => {
  it("starts on a share of failures, grows and spreads on data timings, and a large fire burns more of everything", () => {
    expect(FIRE.startChance).toBeGreaterThan(0);
    expect(FIRE.startChance).toBeLessThan(1);
    expect(FIRE.growOrbits).toBeGreaterThan(0);
    expect(FIRE.spreadOrbits).toBeGreaterThan(0);
    for (const key of ["oxygenPerDay", "smokePerDay", "heatKw"] as const) {
      expect(FIRE.small[key]).toBeGreaterThan(0);
      expect(FIRE.large[key]).toBeGreaterThan(FIRE.small[key]);
    }
  });

  it("makes smoke with yellow below red, scrubbed at a positive rate", () => {
    expect(SMOKE.yellow).toBeGreaterThan(0);
    expect(SMOKE.red).toBeGreaterThan(SMOKE.yellow);
    expect(SMOKE.scrubPerDay).toBeGreaterThan(0);
  });
  it("starves when sealed, and a refit costs more spare parts than any repair", () => {
    expect(FIRE.starveOrbits).toBeGreaterThan(0);
    expect(REFIT_SPARES).toBeGreaterThan(Math.max(...Object.values(REPAIR_SPARES)));
  });

  it("bursts batteries rarely, likelier worn and hot", () => {
    expect(BURST.perOrbit).toBeGreaterThan(0);
    expect(BURST.perOrbit).toBeLessThan(0.01);
    expect(BURST.wornPerOrbit).toBeGreaterThan(0);
    expect(BURST.hotPerDegree).toBeGreaterThan(0);
  });
});

describe("the public interest fade (rule R12)", () => {
  it("has a base up to its pivot and grows above it, so holding interest high takes results", () => {
    const { base, pivot, perPointAbove } = CAMPAIGN_ECONOMY.publicInterest.fade;
    expect(base).toBeGreaterThan(0);
    expect(pivot).toBeGreaterThan(0);
    expect(pivot).toBeLessThan(CAMPAIGN_ECONOMY.publicInterest.max);
    expect(perPointAbove).toBeGreaterThan(0);
    // Holding 90 costs more than a point an orbit.
    expect(base + perPointAbove * (90 - pivot)).toBeGreaterThan(1);
  });
});

describe("crew roles (rule R13)", () => {
  it("speeds a role's work without ever requiring it, on upkeep jobs the game knows", () => {
    expect(CREW_ROLES.scientistRackBoost).toBeGreaterThan(0);
    expect(CREW_ROLES.engineerJobBoost).toBeGreaterThan(0);
    // A bonus, not a doubling: the other role still pulls its weight.
    expect(CREW_ROLES.scientistRackBoost).toBeLessThan(1);
    expect(CREW_ROLES.engineerJobBoost).toBeLessThan(1);
    const upkeep: string[] = ["service", "repair", "patch", "find-leak", "fight-fire", "refit"];
    expect([...CREW_ROLES.engineerJobs].sort()).toEqual([...upkeep].sort());
  });

  it("starts with chapter 5, which asks for both roles aboard", () => {
    const opens = CHAPTERS.findIndex((ch) => ch.opening?.roles);
    expect(opens).toBe(4);
    expect(CHAPTERS[opens]?.milestones.some((m) => m.kind === "crewRoles" && m.scientists > 0 && m.engineers > 0)).toBe(true);
  });
});

describe("blocs and rivalry (rule R14)", () => {
  it("has two blocs, each the other's rival, each making a launch vehicle, with half a level's rivalry and a Favoured discount", () => {
    const ids = Object.keys(BLOCS) as (keyof typeof BLOCS)[];
    expect(ids).toHaveLength(2);
    for (const id of ids) {
      const bloc = BLOCS[id];
      expect(BLOCS[bloc.rival].rival).toBe(id);
      expect(bloc.rival).not.toBe(id);
      expect(bloc.name.length).toBeGreaterThan(0);
      expect(bloc.voice.length).toBeGreaterThan(0);
      expect(Object.values(LAUNCH_VEHICLES).some((v) => v.maker === id)).toBe(true);
    }
    expect(Object.values(LAUNCH_VEHICLES).some((v) => v.maker === "neutral")).toBe(true);
    expect(RIVALRY.standingCost).toBeGreaterThan(0);
    expect(RIVALRY.standingCost).toBeLessThan(1);
    expect(RIVALRY.favouredDiscount).toBeGreaterThan(0);
    expect(RIVALRY.favouredDiscount).toBeLessThan(1);
    expect(RIVALRY.fromChapter).toBe(5);
  });
});

describe("breakthrough programmes (rule R15)", () => {
  it("has three steps at 70% whose demands only rise, the first alone allowing disturbance, each with time to spare", () => {
    expect(BREAKTHROUGH.fromChapter).toBe(5);
    expect(BREAKTHROUGH.pass).toBe(0.7);
    expect(BREAKTHROUGH.publicInterest).toBe(25);
    expect(BREAKTHROUGH.money).toBeGreaterThan(0);
    expect(BREAKTHROUGH.restOrbits).toBeGreaterThan(0);
    expect(BREAKTHROUGH.steps.map((s) => s.rackOrbits)).toEqual([4, 8, 16]);
    expect(BREAKTHROUGH.steps.map((s) => s.disturbanceAllowed)).toEqual([true, false, false]);
    for (const [i, s] of BREAKTHROUGH.steps.entries()) {
      expect(s.orbits).toBeGreaterThan(s.rackOrbits * 1.5);
      const before = BREAKTHROUGH.steps[i - 1];
      if (before) expect(s.band).toBeLessThanOrEqual(before.band);
    }
    for (const p of Object.values(BREAKTHROUGHS)) {
      expect(p.steps).toHaveLength(3);
      expect(p.purpose.length).toBeGreaterThan(0);
      expect(p.earth.length).toBeGreaterThan(0);
    }
    expect(Object.keys(BREAKTHROUGHS).sort()).toEqual(Object.keys(BLOCS).sort());
  });
});

describe("world events (rule R16)", () => {
  it("are quiet for chapter 5's first 5 orbits; Scrutiny lasts 6–10 orbits, 15–20 apart, with reasons for each bloc; Disinformation lasts 8", () => {
    expect(WORLD.fromChapter).toBe(5);
    expect(WORLD.quietOrbits).toBe(5);
    expect(WORLD.scrutiny.firstOrbits).toBeGreaterThan(WORLD.quietOrbits);
    expect(WORLD.scrutiny.lengthOrbits).toEqual({ min: 6, max: 10 });
    expect(WORLD.scrutiny.gapOrbits).toEqual({ min: 15, max: 20 });
    expect(WORLD.scrutiny.interestPerContract).toBe(1);
    expect(WORLD.disinformation).toEqual({ orbits: 8, interestPerOrbit: 1 });
    for (const bloc of Object.keys(BLOCS) as (keyof typeof BLOCS)[]) expect(WORLD.scrutiny.why[bloc].length).toBeGreaterThan(1);
    expect(CHAPTERS[4]?.opening?.world).toBe(true);
  });
});

describe("scrubbed launches (rule R18)", () => {
  it("start after chapter 1, scrub a minority of launches, more on Hard, and give a reason", () => {
    expect(SCRUBS.fromChapter).toBeGreaterThan(1);
    expect(SCRUBS.odds.standard).toBeGreaterThan(0);
    expect(SCRUBS.odds.hard).toBeGreaterThan(SCRUBS.odds.standard);
    expect(SCRUBS.odds.hard).toBeLessThan(0.5);
    expect(SCRUBS.reasons.length).toBeGreaterThan(1);
    for (const r of SCRUBS.reasons) expect(r.text).toMatch(/^[a-z]/);
    // Weather names the launch site, and a fault doesn't (#286); there are some of each.
    for (const r of SCRUBS.reasons) expect(r.text.includes("{site}")).toBe(r.weather);
    expect(SCRUBS.reasons.some((r) => r.weather)).toBe(true);
    expect(SCRUBS.reasons.some((r) => !r.weather)).toBe(true);
  });

  it("each launch vehicle lifts off from a launch site on Earth (#286)", () => {
    for (const id of Object.keys(LAUNCH_VEHICLES) as (keyof typeof LAUNCH_VEHICLES)[]) {
      const site = LAUNCH_SITES[id];
      expect(site.name.length).toBeGreaterThan(0);
      expect(Math.abs(site.latitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(site.longitude)).toBeLessThanOrEqual(180);
    }
  });
});

describe("built-in equipment (rule E12)", () => {
  it("comes only with a module that names it, fills one of its slots, and can't be ordered", () => {
    const named = modules.flatMap(([, t]) => [...(t.builtIn ?? [])]);
    for (const [id, type] of equipment) expect(named.includes(id as never)).toBe(type.builtIn === true);
    for (const [, t] of modules) expect((t.builtIn ?? []).length).toBeLessThanOrEqual(t.slots);
    for (const id of named) expect(EQUIPMENT_TYPES[id].mount).toBe("internal");
  });
});

describe("the Greenhouse (rule R20)", () => {
  it("is a chapter 6 unlock whose grow lights draw heavily and feed about 2 crew, the first crop in 4 orbits", () => {
    expect(UNLOCKS.greenhouse).toMatchObject({ chapter: 6, module: "greenhouse" });
    expect(MODULE_TYPES.greenhouse.maxCrew).toBe(0);
    expect(MODULE_TYPES.greenhouse.builtIn).toEqual(["grow-lights"]);
    const lights = EQUIPMENT_TYPES["grow-lights"];
    // The heaviest draw of any piece of equipment.
    for (const [, type] of equipment) expect(lights.draw).toBeGreaterThanOrEqual(type.draw);
    const perOrbitFor2 = (2 * CREW.foodPerDay) / ORBITS_PER_DAY;
    expect(lights.foodPerOrbit).toBeCloseTo(perOrbitFor2, 1);
    expect(GREENHOUSE.firstCropOrbits).toBe(4);
    expect(GREENHOUSE.dieAfterOrbits).toBe(1);
    expect(GREENHOUSE.oxygenPerDay).toBeLessThan(CREW.oxygenPerDay);
    expect(CHAPTERS[5]?.milestones[0]).toMatchObject({ kind: "harvested" });
  });
});

describe("the Harvester (rule R21)", () => {
  it("is a chapter 6 unlock with no module, arriving every 6 orbits with water and ore and waiting an orbit", () => {
    expect(UNLOCKS.harvester.chapter).toBe(6);
    expect(UNLOCKS.harvester.module).toBeUndefined();
    expect(HARVESTER).toEqual({ everyOrbits: 6, water: 60, ore: 40, waitOrbits: 1 });
    expect(CHAPTERS[5]?.milestones[1]).toMatchObject({ kind: "harvesterDelivered" });
  });
});

describe("the Workshop (rule R22)", () => {
  it("is a chapter 6 unlock with one crew place whose built-in fabricator makes 5 kg of parts an orbit; an extinguisher takes 10 kg", () => {
    expect(UNLOCKS.workshop).toMatchObject({ chapter: 6, module: "workshop" });
    expect(MODULE_TYPES.workshop.maxCrew).toBe(1);
    expect(MODULE_TYPES.workshop.builtIn).toEqual(["fabricator"]);
    expect(EQUIPMENT_TYPES.fabricator.sparesPerOrbit).toBe(5);
    expect(WORKSHOP.extinguisherSpares).toBe(10);
    expect(CHAPTERS[5]?.milestones[2]).toMatchObject({ kind: "partsMade" });
  });
});

describe("the Control centre (rule R23)", () => {
  it("is a chapter 6 unlock with no crew and no slots; Boost and Economy scale output, draw and wear", () => {
    expect(UNLOCKS["control-centre"]).toMatchObject({ chapter: 6, module: "control-centre" });
    expect(MODULE_TYPES["control-centre"]).toMatchObject({ maxCrew: 0, slots: 0, hardpoints: [] });
    expect(MODULE_TYPES["control-centre"].draw).toBeGreaterThan(0);
    expect(CONTROL_CENTRE.boost).toEqual({ output: 1.25, draw: 1.25, wear: 1.25 });
    expect(CONTROL_CENTRE.economy).toEqual({ output: 0.75, draw: 0.6, wear: 0.5 });
  });
});

describe("Partner unlocks (rule R24)", () => {
  it("give each bloc one chapter 6 unlock at half price and one exclusive, better piece", () => {
    expect(PARTNER.discount).toBe(0.5);
    // The Aster Accord's Free play capstone (#256): the Deep-space dish.
    expect(BLOCS.aster.partner).toEqual({ discounted: "greenhouse", exclusive: "closed-loop-recycler", capstone: "deep-space-dish" });
    // The Talon Compact's Free play capstone (#255): the Centrifuge, discounted the same way.
    expect(BLOCS.talon.partner).toEqual({ discounted: "workshop", exclusive: "hardened-life-support", capstone: "centrifuge" });
    for (const bloc of ["aster", "talon"] as const) {
      const { discounted, exclusive } = BLOCS[bloc].partner;
      expect(UNLOCKS[discounted].chapter).toBe(6);
      expect(UNLOCKS[exclusive]).toMatchObject({ chapter: 6, bloc });
      expect(UNLOCKS[exclusive].equipment).toBeDefined();
    }
    expect(EQUIPMENT_TYPES["closed-loop-recycler"].recovery).toBe(0.98);
    expect(EQUIPMENT_TYPES["hardened-life-support"].wearRate).toBe(0.5);
    expect(EQUIPMENT_TYPES["hardened-life-support"].oxygenPerDay).toBe(EQUIPMENT_TYPES["oxygen-generator"].oxygenPerDay);
  });
});

describe("The Centrifuge (rule R31)", () => {
  it("is in data: a Free play unlock gating both parts, each filling a module carrier, the Talon Compact's capstone", () => {
    expect(UNLOCKS.centrifuge).toMatchObject({ price: 250, orbits: 12, module: "spin-hub", alsoModule: "centrifuge-ring", freePlay: true });
    expect(BLOCS.talon.partner.capstone).toBe("centrifuge");
    for (const part of ["spin-hub", "centrifuge-ring"] as const) {
      expect(MODULE_COSTS[part].mass).toBeLessThanOrEqual(LAUNCH_VEHICLES["module-carrier"].massLimit);
      expect(MODULE_TYPES[part]).toMatchObject({ slots: 0, hardpoints: [], orderable: true, buildable: true });
    }
    expect(MODULE_TYPES["spin-hub"]).toMatchObject({ width: 1, height: 2, beds: 0, draw: 3 });
    expect(MODULE_TYPES["centrifuge-ring"]).toMatchObject({ width: 7, height: 1, beds: 8 });
    expect(CENTRIFUGE).toEqual({ across: 4, along: 1, spinUpOrbits: 4, fatigueRate: 0.5, recoveryOrbits: 10 });
  });
});

describe("the Spaceport and Tourism (rule R33)", () => {
  it("is in data: a Free play module with four docking ports and no beds, a Tourism template paying more than other visitors, an evacuation cost and Grand hotel", () => {
    expect(UNLOCKS.spaceport).toMatchObject({ module: "spaceport", freePlay: true });
    expect(UNLOCKS.spaceport.bloc).toBeUndefined();
    const port: ModuleType = MODULE_TYPES.spaceport;
    expect(port).toMatchObject({ width: 2, height: 2, beds: 0, slots: 0, hardpoints: [], orderable: true, buildable: true });
    expect(port.ports.filter((p) => p.kind === "docking")).toHaveLength(4);
    expect(port.ports.filter((p) => p.kind === undefined || p.kind === "module")).toHaveLength(2);
    expect(MODULE_COSTS.spaceport.mass).toBeLessThanOrEqual(LAUNCH_VEHICLES["module-carrier"].massLimit);
    const tourism = CONTRACT_TEMPLATES.filter((t) => t.tourism);
    expect(tourism.map((t) => t.id)).toEqual(["tourism"]);
    expect(tourism[0]?.demands).toEqual([expect.objectContaining({ kind: "visitors", tourists: true })]);
    expect(TOURISM).toEqual({ fewest: 4, most: 8 });
    for (const other of CONTRACT_TEMPLATES.filter((t) => !t.tourism && t.demands.some((d) => d.kind === "visitors"))) {
      expect(tourism[0]?.reward.base).toBeGreaterThan(other.reward.base);
      expect(tourism[0]?.reward.perDifficulty).toBeGreaterThan(other.reward.perDifficulty);
    }
    expect(PUBLIC_INTEREST_EVENTS["tourists-evacuated"].change).toBe(-10);
    expect(AMBITIONS.find((a) => a.id === "grand-hotel")).toMatchObject({ reading: "visitorsAboard", target: 8 });
  });
});

describe("Ambitions (rule R28)", () => {
  it("are in data, each judged on one reading with a target, paying public interest and news but no money", () => {
    expect(new Set(AMBITIONS.map((a) => a.id)).size).toBe(AMBITIONS.length);
    expect(new Set(AMBITIONS.map((a) => a.name)).size).toBe(AMBITIONS.length);
    for (const a of AMBITIONS) {
      expect(a.target).toBeGreaterThan(0);
      if (a.heldOrbits !== undefined) expect(a.heldOrbits).toBeGreaterThan(0);
      expect(a.goal).toMatch(/^[A-Z0-9].*\.$/);
      expect(a.publicInterest).toBeGreaterThan(0);
      expect(a.publicInterest).toBeLessThanOrEqual(25);
      expect(a.news).toMatch(/^[A-Z].*[.!]$/);
      expect(a.news.length).toBeLessThanOrEqual(160);
      expect(a.news.startsWith(`${a.name}:`)).toBe(true);
      expect(a).not.toHaveProperty("money");
    }
  });
});

describe("Eras (rule R29)", () => {
  it("are in data, each changing one thing as a multiplier against no era, never stacking; Easy leaves out the two with debris and strikes", () => {
    expect(ERAS.orbits).toBe(50);
    expect(ERAS.warningOrbits).toBe(10);
    expect(ERAS.gapOrbits.min).toBeGreaterThanOrEqual(0);
    expect(ERAS.gapOrbits.max).toBeGreaterThanOrEqual(ERAS.gapOrbits.min);
    for (const e of ERAS.deck) {
      const levers = [e.launchPrice, e.blocPay, e.debris, e.experimentPay ?? e.otherPay, e.cargoStrike].filter((x) => x !== undefined);
      expect(levers).toHaveLength(1);
      for (const x of [e.launchPrice, e.blocPay, e.debris, e.experimentPay, e.otherPay]) if (x !== undefined) expect(x).toBeGreaterThan(0);
      if (e.cargoStrike) expect(e.cargoStrike.fromOrbit + e.cargoStrike.orbits).toBeLessThanOrEqual(ERAS.orbits);
      expect(e.says).toMatch(/^[A-Z{].*\.$/);
      expect(e.news).toMatch(/^[A-Z{].*\.$/);
      expect(e.news.length).toBeLessThanOrEqual(160);
    }
    expect(ERAS.deck.filter((e) => e.leftOut?.includes("easy")).map((e) => e.id)).toEqual(["debris-season", "supply-strike"]);
  });
});

describe("the self-sufficient run (rule R25)", () => {
  it("is chapter 6's last milestone: 30 orbits without supplies from Earth", () => {
    expect(CHAPTERS[5]?.milestones.at(-1)).toMatchObject({ kind: "selfSufficient", orbits: 30 });
    expect(CHAPTERS[5]?.milestones.map((m) => m.kind)).toEqual(["harvested", "harvesterDelivered", "partsMade", "selfSufficient"]);
  });
});

describe("fatigue (rule R19)", () => {
  it("starts at chapter 6's opening, comes sooner on Hard, and slows jobs without stopping them", () => {
    expect(FATIGUE.orbits.standard).toBe(40);
    expect(FATIGUE.orbits.hard).toBeLessThan(FATIGUE.orbits.standard);
    expect(FATIGUE.jobSlowdown).toBeGreaterThan(1);
    expect(FATIGUE.jobSlowdown).toBeLessThanOrEqual(2);
    expect(CHAPTERS.findIndex((ch) => ch.opening?.fatigue)).toBe(5);
  });
});

describe("the Escalation (rule R17)", () => {
  it("comes 2–8 orbits after the Long run, grounds a bloc's vehicles for 4–8, with a premium on commercial ones; chapter 5 ends on interest held", () => {
    expect(ESCALATION.startOrbits).toEqual({ min: 2, max: 8 });
    expect(ESCALATION.lengthOrbits).toEqual({ min: 4, max: 8 });
    expect(ESCALATION.neutralSurcharge).toBe(0.25);
    expect(Object.values(LAUNCH_VEHICLES).filter((v) => v.maker === "neutral").length).toBeGreaterThan(0);
    expect(CHAPTERS[4]?.milestones.at(-1)).toMatchObject({ kind: "interestHeld", atLeast: 80, orbits: 5 });
  });
});

describe("reserve and the launch stand-down (rule R11)", () => {
  it("colours the Reserve red below yellow, and paces the stand-down inside chapter 4", () => {
    expect(RESERVE.red).toBeGreaterThan(0);
    expect(RESERVE.yellow).toBeGreaterThan(RESERVE.red);
    expect(STAND_DOWN.startOrbits.min).toBeGreaterThan(0);
    expect(STAND_DOWN.startOrbits.max).toBeGreaterThan(STAND_DOWN.startOrbits.min);
    expect(STAND_DOWN.lengthOrbits.max).toBeGreaterThan(STAND_DOWN.lengthOrbits.min);
    expect(STAND_DOWN.estimateOrbits).toBeGreaterThanOrEqual(STAND_DOWN.lengthOrbits.min);
    expect(STAND_DOWN.estimateOrbits).toBeLessThanOrEqual(STAND_DOWN.lengthOrbits.max);
    expect(STAND_DOWN.insurance).toBeGreaterThan(0);
    expect(STAND_DOWN.insurance).toBeLessThan(1);
  });
});

describe("spare parts (rule R6)", () => {
  it("cost more per kg than food or water, and a large leak takes more to patch than a small one", () => {
    expect(SUPPLY_COSTS.spares.pricePerKg).toBeGreaterThan(SUPPLY_COSTS.food.pricePerKg);
    expect(SUPPLY_COSTS.spares.pricePerKg).toBeGreaterThan(SUPPLY_COSTS.water.pricePerKg);
    expect(PATCH_SPARES.large).toBeGreaterThan(PATCH_SPARES.small);
    expect(PATCH_SPARES.small).toBeGreaterThan(0);
  });
});

describe("costs and launches (rule L1)", () => {
  it.each(Object.keys(MODULE_TYPES))("module %s has a mass and a price", (id) => {
    const cost = MODULE_COSTS[id as keyof typeof MODULE_COSTS];
    expect(cost.mass).toBeGreaterThan(0);
    expect(cost.price).toBeGreaterThan(0);
  });

  it.each(Object.keys(EQUIPMENT_TYPES))("equipment %s has a mass and a price, and fits on the smallest cargo vehicle", (id) => {
    const cost = EQUIPMENT_COSTS[id as keyof typeof EQUIPMENT_COSTS];
    // Cargo vehicles, that is: a crew spacecraft carries crew and a little besides.
    const smallest = Math.min(...Object.values(LAUNCH_VEHICLES).filter((v) => v.seats === 0).map((v) => v.massLimit));
    expect(cost.mass).toBeGreaterThan(0);
    expect(cost.price).toBeGreaterThan(0);
    expect(cost.mass).toBeLessThanOrEqual(smallest);
  });

  it("supplies have a price per kg", () => {
    expect(SUPPLY_COSTS.food.pricePerKg).toBeGreaterThan(0);
    expect(SUPPLY_COSTS.water.pricePerKg).toBeGreaterThan(0);
  });

  it.each(Object.entries(LAUNCH_VEHICLES))("vehicle %s has a mass limit and a price; a bigger cargo vehicle costs more", (_id, v) => {
    expect(v.massLimit).toBeGreaterThan(0);
    expect(v.price).toBeGreaterThan(0);
    if (v.seats > 0) return;
    for (const other of Object.values(LAUNCH_VEHICLES)) {
      if (other.seats === 0 && other.massLimit > v.massLimit) expect(other.price).toBeGreaterThan(v.price);
    }
  });

  it("crew vehicles have seats, and dock as an escape vehicle with as many", () => {
    for (const v of Object.values(LAUNCH_VEHICLES)) if (v.seats > 0) expect(v.seats).toBe(MODULE_TYPES["crew-vehicle"].seats);
    expect(MODULE_TYPES["crew-vehicle"].maxCrew).toBeGreaterThanOrEqual(MODULE_TYPES["crew-vehicle"].seats);
  });

  it("every module fits on a vehicle that can carry one", () => {
    const carriers = Object.values(LAUNCH_VEHICLES).filter((v) => v.carriesModule);
    expect(carriers.length).toBeGreaterThan(0);
    for (const cost of Object.values(MODULE_COSTS)) expect(cost.mass).toBeLessThanOrEqual(Math.max(...carriers.map((v) => v.massLimit)));
  });

  it("launches arrive by the time the next window opens", () => {
    expect(LAUNCH_TRANSIT_ORBITS).toBeGreaterThan(0);
    expect(LAUNCH_TRANSIT_ORBITS).toBeLessThanOrEqual(LAUNCH_WINDOW_ORBITS);
    for (const d of Object.values(DIFFICULTIES)) expect(LAUNCH_TRANSIT_ORBITS, d.name).toBeLessThanOrEqual(d.launchWindowOrbits);
  });

  it("every difficulty is easier on Easy and harder on Hard, lever by lever, with Standard at today's values (R26)", () => {
    const { easy: e, standard: s, hard: h } = DIFFICULTIES;
    // Bigger is easier for these; smaller is easier for the rest.
    for (const k of ["funding", "offlineAfterTicks"] as const) {
      expect(e[k], k).toBeGreaterThanOrEqual(s[k]);
      expect(h[k], k).toBeLessThanOrEqual(s[k]);
    }
    for (const k of ["launchPrice", "launchWindowOrbits", "debris", "failures", "bursts", "interestFade"] as const) {
      expect(e[k], k).toBeLessThanOrEqual(s[k]);
      expect(h[k], k).toBeGreaterThanOrEqual(s[k]);
    }
    expect(e.crossingStrikes.max).toBeLessThanOrEqual(s.crossingStrikes.min);
    expect(h.crossingStrikes.min).toBeGreaterThanOrEqual(s.crossingStrikes.min);
    expect([s.funding, s.launchPrice, s.debris, s.failures, s.bursts, s.interestFade, s.launchWindowOrbits]).toEqual([1, 1, 1, 1, 1, 1, LAUNCH_WINDOW_ORBITS]);
    expect(s.crossingStrikes).toEqual(CROSSING.strikes);
    expect(SCRUBS.odds.easy).toBeLessThanOrEqual(SCRUBS.odds.standard);
    expect(FATIGUE.orbits.easy).toBeGreaterThanOrEqual(FATIGUE.orbits.standard);
    // Only Hard keeps a single save (#248).
    expect([e.singleSave, s.singleSave, h.singleSave]).toEqual([false, false, true]);
  });

  it("every orbit type is a multiplier on low Earth orbit, which is all ones; only geostationary draws Relay contracts (R27)", () => {
    const { LEO } = ORBITS;
    expect([LEO.launchPrice, LEO.launchWindows, LEO.startingMoney, LEO.radiators, LEO.fatigue, LEO.debris]).toEqual([1, 1, 1, 1, 1, 1]);
    expect(LEO.relays).toBe(false);
    expect(LEO.briefing).toEqual([]);
    for (const [id, o] of Object.entries(ORBITS)) {
      expect(o.dayFraction, id).toBeGreaterThan(0);
      expect(o.dayFraction, id).toBeLessThanOrEqual(1);
      // Windows never come oftener than a launch's transit, on any difficulty.
      for (const d of Object.values(DIFFICULTIES)) expect(d.launchWindowOrbits * o.launchWindows, id).toBeGreaterThanOrEqual(LAUNCH_TRANSIT_ORBITS);
      if (id !== "LEO") expect(o.briefing.length, id).toBeGreaterThan(0);
    }
    for (const t of CONTRACT_TEMPLATES.filter((t) => t.orbit !== undefined)) expect(ORBITS[t.orbit as keyof typeof ORBITS].relays, t.id).toBe(true);
  });
});

describe("contracts (rule C2)", () => {
  it("no generated sponsor shares a first word with a story sponsor, so no name is in both lists", () => {
    const firsts = new Set(Object.values(SPONSOR_WORDS).flatMap((w) => w.first));
    const story = new Set([...Object.keys(STORY_SPONSORS), ...CONTRACTS.map((c) => c.sponsor)]);
    for (const name of story) expect(firsts.has(name.split(" ")[0] as string), name).toBe(false);
  });

  it.each(CONTRACTS.map((c) => [c.id, c] as const))("%s names its sponsor, says what and why, and has terms", (_id, c) => {
    expect(c.sponsor.length).toBeGreaterThan(0);
    expect(c.title.length).toBeGreaterThan(0);
    expect(c.brief).toMatch(/^[A-Z].*\.$/);
    expect(c.brief.length).toBeLessThanOrEqual(120);
    expect(c.orbits).toBeGreaterThan(0);
    expect(c.holds.length + c.goals.length + ("experiment" in c ? 1 : 0)).toBeGreaterThan(0);
    expect(c.penalty.money + c.penalty.publicInterest).toBeGreaterThan(0);
    if (c.kind === "commercial") expect(c.reward.money).toBeGreaterThan(c.penalty.money);
  });

  it("each has a kind of work: an experiment makes it an Experiment contract", () => {
    for (const c of [...CONTRACTS, ...CONTRACT_TEMPLATES]) {
      expect(["service", "build", "host", "experiment"], c.id).toContain(c.work);
      const experiment = "experiment" in c || ("demands" in c && c.demands.some((d) => d.kind === "experiment"));
      expect(c.work === "experiment", c.id).toBe(experiment);
    }
  });

  it("Service and Build templates are offered from chapter 1", () => {
    for (const work of ["service", "build"] as const) expect(CONTRACT_TEMPLATES.some((t) => t.work === work && t.fromChapter === 1), work).toBe(true);
    expect(CONTRACT_TEMPLATES.filter((t) => t.work === "build").length).toBeGreaterThanOrEqual(4);
  });

  it("there are enough for a full board, and a starter for the first one", () => {
    expect(CONTRACTS.length).toBeGreaterThan(BOARD.max);
    expect(CONTRACTS.some((c) => "starter" in c && c.starter)).toBe(true);
  });
});

describe("experiments (rule C3)", () => {
  const research = CONTRACTS.filter((c) => c.kind === "research");

  it("there are research contracts, each with an experiment and a public interest reward", () => {
    expect(research.length).toBeGreaterThan(0);
    for (const c of research) {
      expect("experiment" in c).toBe(true);
      expect(c.reward.publicInterest).toBeGreaterThan(0);
      expect(c.reward.publicInterest).toBeGreaterThan(c.reward.money);
    }
  });

  it.each(research.map((c) => [c.id, c] as const))("%s has a band around the set point and fits its deadline", (_id, c) => {
    if (!("experiment" in c)) throw new Error("no experiment");
    const e = c.experiment;
    expect(e.minC).toBeLessThan(21);
    expect(e.maxC).toBeGreaterThan(21);
    expect(e.dataGB).toBeGreaterThan(0);
    // Its rack-hours fit in under half its deadline, leaving time to set up and send the data.
    const orbitHours = (TICKS_PER_ORBIT * SECONDS_PER_TICK) / 3600;
    expect(e.rackHours).toBeLessThan((c.orbits * orbitHours) / 2);
  });

  it("passes at 60%", () => {
    expect(EXPERIMENT_PASS).toBe(0.6);
  });
});

describe("unlocks (rule U2)", () => {
  it.each(Object.entries(UNLOCKS))("%s says what it gives, and when", (_id, u) => {
    expect(u.description).toMatch(/^[A-Z].*\.$/);
    expect(u.chapter).toBeGreaterThanOrEqual(1);
    expect(u.price).toBeGreaterThanOrEqual(0);
    expect(u.orbits).toBeGreaterThanOrEqual(0);
    // Something to develop costs money and takes time; nothing to develop is free and instant.
    expect(u.price > 0).toBe(u.orbits > 0);
  });

  it("every module the campaign can't start with is behind an unlock, except spacecraft, the docking hub and a story contract's module", () => {
    const starting = ["core-node", "corridor", "habitat", "life-support", "truss", "crew-vehicle", "cargo-ship", "tourist-ship", "payload", "large-payload", "expandable", "docking-hub"];
    const gated = Object.values(UNLOCKS).flatMap((u) => [...(u.module ? [u.module] : []), ...(u.alsoModule ? [u.alsoModule] : [])]);
    for (const id of Object.keys(MODULE_TYPES)) expect(starting.includes(id) || gated.includes(id as never)).toBe(true);
  });
});

describe("chapters (rule S2)", () => {
  it.each(CHAPTERS.map((c, i) => [i + 1, c] as const))("chapter %i has a briefing, milestones, a reward and guided first steps", (_n, c) => {
    expect(c.title.length).toBeGreaterThan(0);
    expect(c.briefing.length).toBeGreaterThanOrEqual(1);
    expect(c.briefing.length).toBeLessThanOrEqual(4);
    for (const p of c.briefing) {
      expect(p).toMatch(/^[A-Z].*[.!]$/);
      expect(p.length).toBeLessThanOrEqual(260);
    }
    expect(c.milestones.length).toBeGreaterThan(0);
    for (const m of c.milestones) expect(m.label).toMatch(/^[A-Z]/);
    expect(c.publicInterest).toBeGreaterThan(0);
    expect(c.guide.length).toBeGreaterThan(0);
    for (const step of c.guide) expect(step.text).toMatch(/\.$/);
    // Every guided step has a check for being done, or the guide sticks on it.
    expect(guideChecks(_n)).toBe(c.guide.length);
  });

  it("a milestone that needs a module only comes once that module can be ordered", () => {
    CHAPTERS.forEach((c, i) => {
      for (const m of c.milestones) {
        if (m.kind !== "moduleJoined") continue;
        const gate = Object.values(UNLOCKS).find((u) => u.module === m.module);
        expect(gate?.chapter ?? 1).toBeLessThanOrEqual(i + 1);
      }
    });
  });
});
