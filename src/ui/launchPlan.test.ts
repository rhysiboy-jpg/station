// The launch plan (#125, #126), worked out without a browser.
import { describe, expect, it } from "vitest";
import { applyCommand, blocFavoured, blocOf, createCampaign, DIFFICULTIES, ERAS, sponsorName, sponsorsFor, EQUIPMENT_TYPES, LAUNCH_VEHICLES, LAUNCH_WINDOW_ORBITS, TICKS_PER_ORBIT, type CommandResult, type Difficulty, type EraId, type OrbitType, type Station } from "../sim";
import { chooseVehicle, chooseWindow, currentPlan, emptyPlan, EQUIPMENT_GROUPS, planFor, planView, setModule, setRotation, stepItem, type Plan, type PlanView } from "./launchPlan";

const station = createCampaign(1);
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(result.message);
  return result.station;
};
const rows = (view: PlanView, key: string) => view.groups.find((g) => g.key === key)?.rows.map((r) => r.item);
const withBattery = (plan = emptyPlan()) => stepItem(plan, "battery", 1);

describe("the planner's sections", () => {
  it("folds into groups by what they do, each with what it comes to (#371)", () => {
    const view = planView(station, emptyPlan());
    expect(view.crew).toMatchObject({ item: "crew", name: "Crew", count: "0" });
    expect(view.module.current).toBeNull();
    expect(view.module.options.find((o) => o.id === "core-node")).toMatchObject({ unlocked: true });
    expect(view.module.options.find((o) => o.id === "lab")).toMatchObject({ unlocked: false, label: "Lab (not unlocked)" });
    expect(view.groups.map((g) => [g.title, g.figure])).toEqual([
      ["Power and cooling", "3 kinds"],
      ["Module", "none chosen"],
      ["Crew", "up to 4"],
      ["Life support", expect.stringMatching(/^\d kinds$/)],
      ["Science and comms", expect.stringMatching(/^\d kinds$/)],
      ["Supplies", "none"],
    ]);
    expect(rows(view, "supplies")).toEqual(["food", "water"]);
  });

  it("lists what's on the launch first, and each group says what it adds (#371)", () => {
    const plan = stepItem(stepItem(stepItem(emptyPlan(), "food", 4), "solar-panel", 2), "battery", 1);
    const view = planView(station, plan);
    expect(view.onLaunch.map((r) => [r.name, r.count])).toEqual([["Solar panel", "2"], ["Battery", "1"], ["Food", "40 kg"]]);
    const figure = (key: string) => view.groups.find((g) => g.key === key)?.figure;
    expect([figure("power-and-cooling"), figure("supplies")]).toEqual(["3 chosen", "40 kg food"]);
    // Taken off, it goes from the top; its group still offers it.
    const off = planView(station, stepItem(plan, "battery", -1));
    expect(off.onLaunch.map((r) => r.item)).toEqual(["solar-panel", "food"]);
    expect(rows(off, "power-and-cooling")).toContain("battery");
    expect(planView(station, setModule(emptyPlan(), "core-node")).groups.find((g) => g.key === "module")?.figure).toBe("Core node");
    expect(planView(station, emptyPlan()).onLaunch).toEqual([]);
  });

  it("measures the load against its vehicle, and against the most any carries when it's too heavy for all (#371)", () => {
    expect(planView(station, withBattery())).toMatchObject({ massLimit: LAUNCH_VEHICLES["light-cargo"].massLimit, overloaded: false });
    const most = Math.max(...Object.values(LAUNCH_VEHICLES).filter((v) => v.seats === 0).map((v) => v.massLimit));
    const heavy = planView(station, { ...emptyPlan(), manifest: { equipment: {}, food: most + 10, water: 0 } });
    expect(heavy).toMatchObject({ massLimit: most, overloaded: true, command: null });
    expect(heavy.blockers[0]).toContain("Split it into two launches");
    // Mass isn't why these can't fly.
    expect(planView(station, emptyPlan())).toMatchObject({ massLimit: null, overloaded: false });
    expect(planView(station, setModule(stepItem(emptyPlan(), "crew", 1), "core-node"))).toMatchObject({ massLimit: null, overloaded: false });
  });

  it("puts every kind of equipment that can be ordered in exactly one group, and no Prototype (#148) or built-in piece (#237)", () => {
    const listed = EQUIPMENT_GROUPS.flatMap((g) => g.items);
    const orderable = Object.entries(EQUIPMENT_TYPES).filter(([, t]) => !("prototype" in t) && !("builtIn" in t)).map(([id]) => id);
    expect([...listed].sort()).toEqual(orderable.sort());
  });

  it("groups equipment by what it mainly does, not by name (#134)", () => {
    const group = (id: string) => EQUIPMENT_GROUPS.find((g) => (g.items as string[]).includes(id))?.title;
    expect([group("solar-panel"), group("battery"), group("radiator"), group("water-recycler"), group("lab-rack"), group("antenna"), group("data-storage")]).toEqual([
      "Power and cooling",
      "Power and cooling",
      "Power and cooling",
      "Life support",
      "Science and comms",
      "Science and comms",
      "Science and comms",
    ]);
  });
});

describe("extinguishers in the planner (#165)", () => {
  it("show from chapter 4, by the unit, and go on the launch", () => {
    const four: Station = { ...station, campaign: { ...campaign(station), chapter: 4 } };
    expect(rows(planView(four, emptyPlan()), "supplies")).toEqual(["food", "water", "spares", "extinguishers"]);
    const plan = stepItem(stepItem(emptyPlan(), "extinguishers", 1), "extinguishers", 1);
    expect(plan.manifest.extinguishers).toBe(2);
    expect(stepItem(plan, "extinguishers", -2).manifest.extinguishers).toBeUndefined();
  });
});

describe("the vehicle a plan flies on", () => {
  it("picks nothing for an empty plan, and says what's missing", () => {
    const view = planView(station, emptyPlan());
    expect(view.vehicle).toBeNull();
    expect(view.command).toBeNull();
    expect(view.blockers).toEqual(["Put something on the launch first."]);
  });

  it("picks the cheapest that fits, says so, and orders on it", () => {
    const view = planView(station, withBattery());
    expect(view.vehicle).toBe("light-cargo");
    expect(view.vehicleWhy).toBe("Light cargo vehicle: the cheapest that can carry it.");
    expect(view.blockers).toEqual([]);
    expect(view.command).toMatchObject({ type: "order-launch", vehicle: "light-cargo", manifest: { equipment: { battery: 1 } } });
    expect(view.orderLabel).toMatch(/^Order for \$\d+\.\dM$/);
  });

  it("says what on the plan picked the vehicle: crew, a module, or mass (#134)", () => {
    expect(planView(station, stepItem(emptyPlan(), "crew", 2)).vehicleWhy).toBe("Crew vehicle: carries 2 crew.");
    expect(planView(station, setModule(emptyPlan(), "core-node")).vehicleWhy).toBe("Module carrier: carries the core node.");
    const heavy = { ...emptyPlan(), manifest: { equipment: {}, food: 3500, water: 0 } };
    expect(planView(station, heavy).vehicleWhy).toBe("Medium cargo vehicle: 3,500 kg is more than the light cargo vehicle carries.");
  });

  it("a module is chosen directly, and the module carrier picked for it", () => {
    const view = planView(station, setModule(emptyPlan(), "core-node"));
    expect(view.vehicle).toBe("module-carrier");
    expect(view.module.current).toBe("core-node");
  });

  it("crew fly in the crew spacecraft; crew and a module can't fly together, saying why", () => {
    const crew = stepItem(emptyPlan(), "crew", 1);
    expect(planView(station, crew).vehicle).toBe("crew-carrier");
    const both = planView(station, setModule(crew, "core-node"));
    expect(both.vehicle).toBeNull();
    expect(both.command).toBeNull();
    expect(both.blockers).toEqual(["Crew and a module can't fly on one launch: book them as two."]);
  });

  it("shows every vehicle, those that can't carry the plan unavailable with why", () => {
    const vehicles = planView(station, withBattery()).vehicles;
    expect(vehicles.map((v) => v.id)).toEqual(["light-cargo", "medium-cargo", "module-carrier", "crew-carrier"]);
    expect(vehicles.find((v) => v.id === "medium-cargo")?.cannot).toBeUndefined();
    expect(vehicles.find((v) => v.id === "crew-carrier")?.cannot).toBe("A crew vehicle flies with crew aboard.");
  });

  it("lets the player choose another that can carry it, and go back to the cheapest", () => {
    const chosen = chooseVehicle(withBattery(), "medium-cargo");
    const view = planView(station, chosen);
    expect(view).toMatchObject({ vehicle: "medium-cargo", chosen: true, vehicleWhy: "Medium cargo vehicle: as chosen." });
    expect(view.command).toMatchObject({ vehicle: "medium-cargo" });
    expect(planView(station, chooseVehicle(chosen, null)).vehicle).toBe("light-cargo");
    // One that can't carry it isn't taken.
    expect(chooseVehicle(withBattery(), "crew-carrier")).toEqual(withBattery());
  });

  it("goes back to the cheapest that fits, saying so, when the chosen one can't carry a change", () => {
    const chosen = chooseVehicle(withBattery(), "light-cargo");
    const moved = setModule(chosen, "core-node");
    expect(moved.vehicle).toBeNull();
    expect(moved.note).toBe("Switched to the cheapest vehicle that fits: the light cargo vehicle can't carry that.");
    expect(planView(station, moved).vehicle).toBe("module-carrier");
  });
});

describe("why an order can't go", () => {
  it("money: says what it costs and what there is", () => {
    const poor = { ...station, campaign: { ...campaign(station), money: 1 } };
    const view = planView(poor, withBattery());
    expect(view.command).toBeNull();
    expect(view.blockers).toEqual([expect.stringMatching(/^That costs \$\d+\.\dM, and you have \$1\.0M\.$/)]);
  });

  it("mass: a chosen vehicle stays, and the plan says it's too heavy only when nothing fits", () => {
    const heavy = { ...emptyPlan(), manifest: { equipment: {}, food: 20000, water: 0 } };
    expect(planView(station, heavy).blockers).toEqual([expect.stringContaining("no vehicle that can fly it carries more than")]);
  });
});

describe("keeping a plan", () => {
  it("is plain data the planner keeps: working it out changes nothing", () => {
    const plan: Plan = withBattery();
    const before = structuredClone(plan);
    planView(station, plan);
    expect(plan).toEqual(before);
  });

  it("a window that has passed moves to the soonest", () => {
    const plan = chooseWindow(withBattery(), LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT);
    const later = { ...station, tick: LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT + 1 };
    expect(planView(later, plan).window).toBeGreaterThan(LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT);
  });

  it("changing an ordered launch starts from it as booked, and saves on its vehicle", () => {
    const command = planView(station, withBattery()).command;
    if (!command) throw new Error("no command");
    const ordered = ok(applyCommand(station, command));
    const launch = ordered.campaign?.launches[0];
    if (!launch) throw new Error("not ordered");
    const report = { ...launch, arrives: 0, mass: 0, status: "ordered" as const, progress: 0 };
    const view = planView(ordered, stepItem(planFor(report), "battery", 1));
    expect(view.title).toBe("Change a launch");
    expect(view.orderLabel).toBe("Save changes");
    expect(view.command).toMatchObject({ type: "change-launch", launchId: launch.id, vehicle: "light-cargo", manifest: { equipment: { battery: 2 } } });
  });

  it("never picks a vehicle the Escalation grounds, and says why it flies on another (#223)", () => {
    const escalating = { ...station, campaign: { ...campaign(station), escalation: { bloc: "aster" as const, at: 0, length: 10_000, began: true } } };
    const view = planView(escalating, { ...emptyPlan(), manifest: { equipment: {}, food: 4000, water: 0 } });
    expect(view.vehicle).toBe("module-carrier");
    expect(view.vehicleWhy).toBe("Module carrier: the medium cargo vehicle is grounded by the Escalation.");
  });

  it("stops changing a launch once it has lifted off or is no longer ordered (#223)", () => {
    const command = planView(station, withBattery()).command;
    if (!command) throw new Error("no command");
    const ordered = ok(applyCommand(station, command));
    const launch = ordered.campaign?.launches[0];
    if (!launch) throw new Error("not ordered");
    const changing = planFor({ ...launch, arrives: 0, mass: 0, status: "ordered", progress: 0 });
    expect(currentPlan(ordered, changing)).toBe(changing);
    const lifted = currentPlan({ ...ordered, tick: launch.window }, changing);
    expect(lifted).toMatchObject({ launchId: null, manifest: emptyPlan().manifest, note: "That launch has lifted off: there's nothing left to change." });
    expect(planView({ ...ordered, tick: launch.window }, lifted).title).toBe("Plan a launch");
    const gone = { ...ordered, campaign: { ...campaign(ordered), launches: [] } };
    expect(currentPlan(gone, changing)).toMatchObject({ launchId: null, note: "That launch is no longer ordered: there's nothing left to change." });
  });
});

describe("a crew rotation in the plan (#236)", () => {
  it("is only for a launch with crew, and goes with the last of them", () => {
    expect(setRotation(emptyPlan(), true).manifest.rotation).toBeUndefined();
    const crewed = setRotation(stepItem(emptyPlan(), "crew", 2), true);
    expect(crewed.manifest.rotation).toBe(true);
    expect(planView(station, crewed).command).toMatchObject({ type: "order-launch", manifest: { crew: 2, rotation: true } });
    expect(setRotation(crewed, false).manifest.rotation).toBeUndefined();
    expect(stepItem(stepItem(crewed, "crew", -1), "crew", -1).manifest.rotation).toBeUndefined();
  });
});

describe("why a vehicle costs what it does (#312)", () => {
  type Campaign = NonNullable<Station["campaign"]>;
  const labels = (s: Station) => Object.fromEntries(planView(s, emptyPlan()).vehicles.map((v) => [v.id, v.label]));
  const having = (s: Station, some: Partial<Campaign>): Station => ({ ...s, campaign: { ...campaign(s), ...some } });
  const games = (Object.keys(DIFFICULTIES) as Difficulty[]).flatMap((d) => (["LEO", "GEO"] as OrbitType[]).map((o) => createCampaign(1, d, o)));
  const inEra = (s: Station, id: EraId): Station => {
    const late = { since: 0, met: [], sent: [0] };
    return having(s, { late: { ...late, eras: { current: { id, at: 0, until: ERAS.orbits * TICKS_PER_ORBIT }, next: { id: "science-rush", at: 60 * TICKS_PER_ORBIT }, drawn: 2 } } });
  };
  /** The Aster Accord at Favoured: its own government sponsor at the top standing. */
  const favoured = (s: Station): Station => {
    const ours = sponsorsFor(campaign(s).seed).map((x) => sponsorName(x)).filter((name) => blocOf({ ...campaign(s), chapter: 5 }, name) === "aster").slice(0, 1);
    return having(s, { chapter: 5, standing: Object.fromEntries(ours.map((name) => [name, 2])) });
  };
  const escalating = { escalation: { bloc: "talon" as const, at: 0, length: 10_000, began: true } };

  it("is only the price when nothing special moves it, on every difficulty and orbit type", () => {
    for (const s of games) for (const label of Object.values(labels(s))) expect(label).not.toMatch(/Favoured|Escalation|%/);
  });

  it("says a Favoured bloc's 20% off and the Escalation's 25% more, on every difficulty and orbit type", () => {
    for (const s of games) {
      const f = favoured(s);
      expect(blocFavoured(campaign(f), "aster")).toBe(true);
      expect(labels(f)["medium-cargo"]).toMatch(/\(20% off, Favoured\)$/);
      expect(labels(f)["light-cargo"]).not.toMatch(/%/);
      expect(labels(having(s, escalating))["light-cargo"]).toMatch(/\(25% more, Escalation\)$/);
    }
  });

  it("names a launch boom or slump, beside a discount or surcharge if there is one", () => {
    expect(labels(inEra(station, "launch-boom"))["light-cargo"]).toMatch(/\(30% off, Launch boom\)$/);
    expect(labels(inEra(station, "launch-slump"))["light-cargo"]).toMatch(/\(40% more, Launch slump\)$/);
    expect(labels(inEra(favoured(station), "launch-slump"))["medium-cargo"]).toMatch(/\(20% off, Favoured; 40% more, Launch slump\)$/);
    expect(labels(inEra(station, "science-rush"))["light-cargo"]).not.toMatch(/%/);
  });
});
