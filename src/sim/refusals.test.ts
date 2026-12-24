// A greyed-out button says what the command itself would (#321).
import { describe, expect, it } from "vitest";
import { applyCommand, createCampaign, createStation, crewButtons, supplyOpen, refusalOf, REFIT_SPARES, type Command, type Station } from "./index";

const place = (station: Station, ...commands: Command[]): Station =>
  commands.reduce((s, c) => {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(r.message);
    return r.station;
  }, station);
const button = (station: Station, id: number) => crewButtons(station, station.modules.find((m) => m.id === id) as Station["modules"][number]);

describe("why a command would be refused", () => {
  it("is the command's own message, or nothing when it would go through", () => {
    const start = createCampaign(1);
    const burnt: Station = { ...start, burntOut: [3] };
    const refit: Command = { type: "queue-refit", moduleId: 3 };
    const refused = applyCommand(burnt, refit);
    expect(refused.ok).toBe(false);
    expect(refusalOf(burnt, refit)).toBe(refused.ok ? "" : refused.message);
    const c = burnt.campaign as NonNullable<Station["campaign"]>;
    expect(refusalOf({ ...burnt, campaign: { ...c, cargo: { ...c.cargo, spares: REFIT_SPARES } } }, refit)).toBeNull();
  });
});

describe("the crew buttons", () => {
  it("in the sandbox, ask for a habitat, add crew while there are beds, then move them", () => {
    const start = createStation();
    expect(button(start, 1).plus).toEqual({ does: "nothing", why: "Crew need somewhere to sleep: build a habitat first. Each habitat sleeps 4." });
    expect(button(start, 1).minus).toEqual({ does: "nothing", why: "There's no one here to remove." });
    const housed = place(start, { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 });
    expect(button(housed, 2).plus).toEqual({ does: "add", bedsFree: 4 });
    const full = place(housed, { type: "crew", moduleId: 2, headcount: 4 });
    expect(button(full, 2).plus).toEqual({ does: "nothing", why: "All beds are taken. Build another habitat to add crew." });
    expect(button(full, 1).plus).toEqual({ does: "move", from: 2 });
    expect(button(full, 2).minus).toEqual({ does: "remove" });
  });

  it("in the campaign, only ever move crew", () => {
    const start = createCampaign(1);
    const home = start.modules.find((m) => m.crew > 0);
    if (!home) throw new Error("no crew");
    expect(button(start, home.id).plus).toEqual({ does: "nothing", why: "Everyone aboard is here already. In the campaign, new crew arrive by launch." });
    expect(button(start, home.id).minus).toEqual({ does: "nothing", why: "In the campaign, crew arrive and leave by launch. Use + on another module to move someone there." });
    expect(button(start, 1).plus).toEqual({ does: "move", from: home.id });
  });
});

describe("supplies that come in with a chapter", () => {
  it("are read from the chapters' openings and the Harvester", () => {
    const from = (supply: Parameters<typeof supplyOpen>[1]) => [1, 2, 3, 4, 5, 6].find((n) => supplyOpen(n, supply));
    expect([from("spares"), from("extinguishers"), from("ore")]).toEqual([3, 4, 6]);
  });
});
