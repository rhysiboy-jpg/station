// The night sky beyond Earth (#290): the real stars, none by day, fixed to
// the sky as it turns past the view, setting into the air at the limb.
import { describe, expect, it } from "vitest";
import { ORBITS, TICKS_PER_ORBIT } from "../sim";
import { backdropOf, GEO_STARLIGHT, skyFrame, STARS_COME_OUT } from "./backdrop";
import { catalogueStars, FAINTEST, FAINTEST_IN_SUNLIGHT, starColour, starsInView, throughAir } from "./sky";

const [W, H] = [1280, 720];
const dusk = Math.round(ORBITS.LEO.dayFraction * TICKS_PER_ORBIT);
const deepNight = Math.round(((ORBITS.LEO.dayFraction + 1) / 2) * TICKS_PER_ORBIT);
const degrees = (v: readonly number[]) => ({
  ra: ((Math.atan2(v[1]!, v[0]!) * 180) / Math.PI + 360) % 360,
  dec: (Math.asin(v[2]!) * 180) / Math.PI,
});

describe("the night sky (#290)", () => {
  it("is the Yale Bright Star Catalogue: Sirius brightest, Betelgeuse orange and Rigel blue-white, where they really are", () => {
    const stars = catalogueStars();
    expect(stars.length).toBeGreaterThan(5000);
    expect(stars.every((s) => s.magnitude <= FAINTEST)).toBe(true);
    const sirius = degrees(stars[0]!.at);
    expect(stars[0]!.magnitude).toBeCloseTo(-1.5, 1);
    expect(sirius.ra).toBeCloseTo(101.29, 1);
    expect(sirius.dec).toBeCloseTo(-16.72, 1);
    const find = (ra: number, dec: number) =>
      stars.find((s) => Math.abs(degrees(s.at).ra - ra) < 0.05 && Math.abs(degrees(s.at).dec - dec) < 0.05)!;
    const betelgeuse = find(88.79, 7.41);
    const rigel = find(78.63, -8.2);
    expect(betelgeuse.colour[0]).toBeGreaterThan(betelgeuse.colour[2] + 0.3);
    expect(rigel.colour[2]).toBeGreaterThanOrEqual(rigel.colour[0]);
    // Pale colours, as the eye sees stars: never saturated.
    expect(Math.min(...starColour(2500))).toBeGreaterThan(0.3);
  });

  it("by day in low Earth orbit there are none: sunlit Earth and the station outshine them", () => {
    for (let tick = 0; tick < dusk; tick += 37) {
      expect(backdropOf("LEO", tick).starlight).toBe(0);
      expect(starsInView(backdropOf("LEO", tick), W, H)).toEqual([]);
    }
  });

  it("they come out over the first minutes of Eclipse, and a few at a time show above the limb all night", () => {
    const comingOut = [0, 0.25, 0.5, 1].map((f) => backdropOf("LEO", dusk + Math.round(f * STARS_COME_OUT * TICKS_PER_ORBIT)).starlight);
    expect([...comingOut].sort((a, b) => a - b)).toEqual(comingOut);
    expect(comingOut[0]).toBeLessThan(0.1);
    expect(comingOut[3]).toBe(1);
    for (let tick = dusk + STARS_COME_OUT * TICKS_PER_ORBIT; tick < TICKS_PER_ORBIT * 0.94; tick += 20) {
      const stars = starsInView(backdropOf("LEO", tick), W, H);
      expect(stars.length, `tick ${tick}`).toBeGreaterThan(0);
      // All of them in the strip of sky above the limb, near the top of the view (lower at its sides, where the limb curves down).
      for (const s of stars) expect(s.y, `tick ${tick}`).toBeLessThan(H * 0.4);
    }
  });

  it("they're fixed to the sky, which turns past the view once an orbit", () => {
    // The orbit holds still against the stars: an orbit later the view is back where it was.
    const a = skyFrame(0.7);
    const b = skyFrame(1.7);
    for (const k of ["up", "along", "cross"] as const) a[k].forEach((x, i) => expect(b[k][i]).toBeCloseTo(x, 9));
    // The station looks the same way all orbit, towards the orbit's pole at declination +38...
    expect(degrees(a.cross).dec).toBeCloseTo(38.4, 1);
    expect(degrees(skyFrame(0.9).cross).dec).toBeCloseTo(38.4, 1);
    // ...while the sky turns about it: a quarter of a turn in a quarter of an orbit.
    const turned = a.up.reduce((sum, x, i) => sum + x * skyFrame(0.95).up[i]!, 0);
    expect(turned).toBeCloseTo(0, 9);
    // So the stars in view move from moment to moment.
    const now = starsInView(backdropOf("LEO", deepNight), W, H);
    const later = starsInView(backdropOf("LEO", deepNight + 10), W, H);
    expect(later.map((s) => [Math.round(s.x), Math.round(s.y)])).not.toEqual(now.map((s) => [Math.round(s.x), Math.round(s.y)]));
  });

  it("they dim and redden setting into the air at the limb", () => {
    const high = throughAir(0.2);
    const low = throughAir(0.01);
    expect(low.light).toBeLessThan(high.light);
    expect(low.tint[2]).toBeLessThan(high.tint[2]);
    expect(low.tint[1]).toBeLessThan(high.tint[1]);
    expect(low.tint[0]).toBe(high.tint[0]);
  });

  it("in geostationary orbit's constant sunlight only a handful of the brightest show, faintly, and none on Earth", () => {
    for (const share of [0, 0.3, 0.6, 0.9]) {
      const b = backdropOf("GEO", Math.round(share * TICKS_PER_ORBIT));
      expect(b.starlight).toBe(GEO_STARLIGHT);
      const stars = starsInView(b, W, H);
      expect(stars.length).toBeLessThanOrEqual(8);
      if (b.earth.kind !== "disc") throw new Error("a disc");
      const r = b.earth.radius * H;
      for (const s of stars) {
        expect(s.brightness).toBeLessThan(0.6);
        expect(Math.hypot(s.x - b.earth.x * W, s.y - b.earth.y * H)).toBeGreaterThan(r);
      }
    }
    expect(catalogueStars().filter((s) => s.magnitude <= FAINTEST_IN_SUNLIGHT).length).toBeLessThan(20);
  });
});
