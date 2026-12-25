// Camera mode's scene (#344): it opens as things really are, and each control does what it says.
import { describe, expect, it } from "vitest";
import { dayTicks, TICKS_PER_ORBIT } from "../sim";
import { backdropOf, GEO_LONGITUDE, GEO_STARLIGHT, orbitFrame, type Vec3 } from "./backdrop";
import { aheadOf, crossOf, dipOf, earthTurned, firstScene, lightAt, litFor, placeBelow, PLACES, REAL_STARS, starlight, VIVID_STARS, sunNow, sunward, wentTo, type PlaceId } from "./cameraScene";

const low = { orbit: "LEO", tick: 4321 } as const;
const geo = { orbit: "GEO", tick: 4321 } as const;
/** Straight down on it, so a place is right below. */
const down = { round: 0, above: Math.PI / 2 };
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe("which place is below (#344)", () => {
  it("opens over the station's real position, facing along its orbit", () => {
    const { up, along } = orbitFrame(low.tick / TICKS_PER_ORBIT);
    expect(firstScene(low)).toMatchObject({ earth: { up, along }, place: "here" });
    expect(placeBelow(firstScene(geo))).toEqual({ latitude: 0, longitude: expect.closeTo((GEO_LONGITUDE * 180) / Math.PI) });
  });

  it.each(Object.keys(PLACES) as PlaceId[])("goes to %s, with north up the grid", (id) => {
    const scene = wentTo(firstScene(low), id, low, down);
    expect(placeBelow(scene).latitude).toBeCloseTo(PLACES[id].latitude);
    expect(placeBelow(scene).longitude).toBeCloseTo(PLACES[id].longitude);
    expect(scene.place).toBe(id);
    expect(crossOf(scene.earth.up, scene.earth.along)[2]).toBeGreaterThan(0);
    expect(scene.earth.along[2]).toBeCloseTo(0);
  });

  it("puts a named place ahead, where the camera sees it, and not behind the horizon", () => {
    for (const above of [-0.5, 0, 0.42, 1]) {
      const ahead = aheadOf("LEO", above);
      expect(ahead).toBeGreaterThan(0);
      // The horizon is this far off.
      expect(ahead).toBeLessThan(Math.acos(9 / 10));
      const { latitude, longitude } = placeBelow(wentTo(firstScene(low), "italy", low, { round: 0, above }));
      expect(latitude).toBeCloseTo(PLACES.italy.latitude - (ahead * 180) / Math.PI);
      expect(longitude).toBeCloseTo(PLACES.italy.longitude);
      // From the east, looking west, it's the station that's east of it.
      expect(placeBelow(wentTo(firstScene(low), "italy", low, { round: Math.PI / 2, above })).longitude).toBeGreaterThan(PLACES.italy.longitude);
    }
    expect(placeBelow(wentTo(firstScene(geo), "italy", geo, { round: 1, above: 0.4 })).latitude).toBeCloseTo(PLACES.italy.latitude);
  });

  it("comes back to the real place", () => {
    expect(wentTo(wentTo(firstScene(low), "japan", low, down), "here", low, down)).toEqual(firstScene(low));
  });

  it("follows a drag: its surface goes the way it's pulled, whichever way the camera looks", () => {
    const italy = wentTo(firstScene(low), "italy", low, down);
    const from = placeBelow(italy);
    // Looking north: pulled right, the station is over somewhere further west; pulled up, further south.
    expect(placeBelow(earthTurned(italy, 0.2, 0, 0)).longitude).toBeLessThan(from.longitude - 1);
    expect(placeBelow(earthTurned(italy, 0, 0.2, 0)).latitude).toBeLessThan(from.latitude - 1);
    // Looking west, from the east: pulled right, north goes by, so it's further south.
    expect(placeBelow(earthTurned(italy, 0.2, 0, Math.PI / 2)).latitude).toBeLessThan(from.latitude - 1);
    expect(placeBelow(earthTurned(italy, 0.2, 0, Math.PI / 2)).longitude).toBeCloseTo(from.longitude, 0);
    expect(earthTurned(italy, 0.2, 0, 0).place).toBeNull();
  });

  it("can be turned for ever, over the poles too, without bending", () => {
    let scene = firstScene(low);
    for (let i = 0; i < 3000; i++) scene = earthTurned(scene, 0.3, 0.17, i / 9);
    const { up, along } = scene.earth;
    expect(Math.hypot(...up)).toBeCloseTo(1);
    expect(Math.hypot(...along)).toBeCloseTo(1);
    expect(dot(up, along)).toBeCloseTo(0);
  });

  it("turns a far-off Earth further for the same drag", () => {
    const moved = (s: typeof low | typeof geo) => Math.acos(dot(firstScene(s).earth.up, earthTurned(firstScene(s), 0.1, 0, 0).earth.up));
    expect(moved(geo)).toBeGreaterThan(moved(low) * 5);
  });
});

describe("the sun (#345)", () => {
  const at = (tick: number) => ({ orbit: "LEO", tick }) as const;
  const light = (tick: number) => lightAt(firstScene(at(tick)));

  it("opens in the station's real light: sunlit all day, and dark once the view is all night", () => {
    for (let tick = 0; tick < TICKS_PER_ORBIT; tick += 10) {
      const { sunlight, dark } = light(tick);
      if (tick < dayTicks({ orbit: "LEO" })) expect(sunlight, `tick ${tick}`).toBe(1);
      if (backdropOf("LEO", tick).night === 1) {
        expect(sunlight, `tick ${tick}`).toBe(0);
        expect(dark, `tick ${tick}`).toBe(1);
      }
    }
  });

  it("moves smoothly through the orbit, and round to its start again", () => {
    for (let tick = 0; tick < TICKS_PER_ORBIT; tick++) expect(Math.abs(sunNow(at(tick + 1)).height - sunNow(at(tick)).height), `tick ${tick}`).toBeLessThan(0.04);
  });

  it("goes round once a day in geostationary orbit, and never sets", () => {
    for (let tick = 0; tick < TICKS_PER_ORBIT; tick += 50) expect(lightAt(firstScene({ orbit: "GEO", tick })).sunlight).toBe(1);
    const [morning, evening] = [0, TICKS_PER_ORBIT / 2].map((tick) => sunward(sunNow({ orbit: "GEO", tick })));
    expect(dot(morning!, evening!)).toBeLessThan(-0.9);
  });

  it.each(["LEO", "GEO"] as const)("each mood in %s is what it says", (orbit) => {
    const station = { orbit, tick: 100 };
    const mood = (m: Parameters<typeof litFor>[0]) => ({ orbit, sun: litFor(m, station, 1) });
    expect(lightAt(mood("midday"))).toMatchObject({ sunlight: 1, dark: 0 });
    expect(lightAt(mood("sunrise")).sunlight).toBeGreaterThan(0.5);
    expect(lightAt(mood("sunrise")).warmth).toBeGreaterThan(0.3);
    expect(lightAt(mood("night"))).toEqual({ sunlight: 0, warmth: 1, dark: 1 });
    expect(mood("now").sun).toEqual(sunNow(station));
    // The sun is behind Earth exactly when it's lower than Earth's edge.
    expect(mood("night").sun.height).toBeLessThan(-dipOf(orbit));
  });
});

describe("the stars (#346)", () => {
  const lit = (orbit: "LEO" | "GEO", mood: Parameters<typeof litFor>[0], stars = REAL_STARS) => starlight({ orbit, stars, sun: litFor(mood, { orbit, tick: 100 }, 0) });

  it("opens on the real ones: out at night, and outshone by day", () => {
    expect(firstScene(low).stars).toEqual(REAL_STARS);
    expect([lit("LEO", "midday"), lit("LEO", "night")]).toEqual([0, 1]);
    // From geostationary orbit the brightest always show, faintly.
    expect([lit("GEO", "midday"), lit("GEO", "night")]).toEqual([GEO_STARLIGHT, 1]);
  });

  it("shows them as bright as they're set, by day too, within what the slider allows", () => {
    expect(lit("LEO", "midday", VIVID_STARS)).toBe(VIVID_STARS.brightness);
    expect(lit("LEO", "midday", { ...REAL_STARS, brightness: 9 })).toBe(2);
    expect(lit("LEO", "midday", { ...REAL_STARS, brightness: -1 })).toBe(0);
  });
});
