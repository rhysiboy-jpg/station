// What's behind the station (#267): a pure function of the orbit and the clock.
import { describe, expect, it } from "vitest";
import { dayTicks, ORBITS, TICKS_PER_ORBIT } from "../sim";
import { backdropOf, DAY_DIM, ECLIPSE_DIM, SWEEP } from "./backdrop";

const at = (share: number) => Math.round(share * TICKS_PER_ORBIT);
const dusk = ORBITS.LEO.dayFraction;

describe("behind the station (#267)", () => {
  it("in low Earth orbit, Earth fills the view and drifts once an orbit", () => {
    const a = backdropOf("LEO", at(0.2));
    const b = backdropOf("LEO", at(0.3));
    expect(a.earth.kind).toBe("fills");
    if (a.earth.kind !== "fills" || b.earth.kind !== "fills") return;
    expect(b.earth.drift - a.earth.drift).toBeCloseTo(0.1);
    // A whole orbit later it's back where it was.
    expect(backdropOf("LEO", at(0.2) + TICKS_PER_ORBIT)).toEqual(a);
  });

  it("in geostationary orbit, Earth is a smaller disc that doesn't move, and it's never night", () => {
    const discs = [0, 0.25, 0.5, 0.9].map((share) => backdropOf("GEO", at(share)));
    for (const d of discs) {
      expect(d.earth.kind).toBe("disc");
      if (d.earth.kind !== "disc") return;
      expect(d.earth.radius).toBeLessThan(0.5);
      expect(d.night).toBe(0);
      expect(d.cityLights).toBe(false);
    }
    const places = discs.map((d) => (d.earth.kind === "disc" ? [d.earth.x, d.earth.y, d.earth.radius] : []));
    expect(new Set(places.map((p) => p.join()))).toHaveProperty("size", 1);
    // Only the sunlit side turns with the day.
    const angles = discs.map((d) => (d.earth.kind === "disc" ? d.earth.sunAngle : 0));
    expect(new Set(angles).size).toBe(4);
  });

  it("the day is clear, Eclipse is dark with city lights, and the night sweeps across between", () => {
    const day = backdropOf("LEO", at(dusk / 2));
    expect(day).toMatchObject({ night: 0, terminator: null, cityLights: false, dim: DAY_DIM });
    const eclipse = backdropOf("LEO", at((dusk + 1) / 2));
    expect(eclipse).toMatchObject({ night: 1, terminator: null, cityLights: true, dim: ECLIPSE_DIM });

    // Through dusk the line between day and night moves one way across the view...
    const dusks = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => backdropOf("LEO", at(dusk + f * SWEEP)).terminator);
    expect(dusks.every((t) => t !== null && t > 0 && t < 1)).toBe(true);
    expect([...dusks].sort((p, q) => (p as number) - (q as number))).toEqual(dusks);
    // ...and back through dawn, before the orbit ends.
    const dawns = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => backdropOf("LEO", at(1 - SWEEP + f * SWEEP)).terminator);
    expect(dawns.every((t) => t !== null && t > 0 && t < 1)).toBe(true);
    expect([...dawns].sort((p, q) => (q as number) - (p as number))).toEqual(dawns);
  });

  it("the view is wholly lit all through the day, and partly dark all through the simulation's Eclipse", () => {
    for (let tick = 0; tick < TICKS_PER_ORBIT; tick++) {
      const eclipse = tick >= dayTicks({ orbit: "LEO" });
      expect(backdropOf("LEO", tick).night > 0, `tick ${tick}`).toBe(eclipse);
    }
  });

  it("the night never jumps from tick to tick", () => {
    let last = backdropOf("LEO", 0).night;
    for (let tick = 1; tick <= TICKS_PER_ORBIT; tick++) {
      const night = backdropOf("LEO", tick).night;
      expect(Math.abs(night - last)).toBeLessThanOrEqual(1 / (SWEEP * TICKS_PER_ORBIT) + 1e-9);
      last = night;
    }
  });

  it("everything behind the station is always dimmed, more in Eclipse", () => {
    for (let share = 0; share < 1; share += 0.05) {
      const d = backdropOf("LEO", at(share));
      expect(d.dim).toBeGreaterThanOrEqual(DAY_DIM);
      expect(d.dim).toBeLessThanOrEqual(ECLIPSE_DIM);
    }
  });
});
