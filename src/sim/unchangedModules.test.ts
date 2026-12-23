// A tick that changes no module hands on the same modules list (#262), so what's
// remembered for a layout lasts from tick to tick instead of being worked out again.
import { expect, it } from "vitest";
import { loadFixture } from "../../bench/stations";
import { advance } from "./simulation";

it("a tick keeps the modules list when nobody moves", () => {
  const station = loadFixture("sandbox100.json");
  expect(advance(station, 1).modules).toBe(station.modules);
});

it("a tick that takes a module offline makes a new list, its crew moved out, and leaves the old one alone", () => {
  const start = loadFixture("freeplay.json");
  const home = start.modules.find((m) => m.crew > 0)!;
  const station = { ...start, temperature: { ...start.temperature, [home.id]: 90 }, redTicks: { [home.id]: 100_000 } };
  const next = advance(station, 1);
  expect(next.offline).toContain(home.id);
  expect(next.modules).not.toBe(station.modules);
  expect(next.modules.find((m) => m.id === home.id)?.crew).toBe(0);
  expect(station.modules.find((m) => m.id === home.id)?.crew).toBe(home.crew);
});
