// What damage and wear show in the Illustrated look (#272), without a renderer.
import { badgeSpot } from "./interior";
import { describe, expect, it } from "vitest";
import { createCampaign, createStation, debrisStrike, footprintOf, loadStation, saveStation, SMOKE, withLeak, type Station } from "../sim";
import { damageLook, damageNow, FLASH_TICKS, flashStrength, flicker, grimeOf, grimeTint, hazeOf, holeSpot, hullId, puffs } from "./damageLook";
import { mountId } from "./equipmentState";
import { CELL } from "./geometry";
import { colourDistance, damage, hardware, LOOK_DISTANCE, palette, reservedColours } from "./palette";
import { stationDrawKey } from "./stationView";

const start = createCampaign(1);
const typed = (type: string) => start.modules.find((m) => m.type === type)!;
const habitat = typed("habitat");
const truss = typed("truss");
const fitted = truss.hardpoints.findIndex((e) => e !== null);
const key = (s: Station) => stationDrawKey(s, { look: "illustrated" });
const occupied = (s: Station, x: number, y: number) => s.modules.flatMap(footprintOf).some((c) => c.x === x && c.y === y);

describe("damage in the Illustrated look (#272)", () => {
  it("an undamaged, unworn station shows none, and looking changes nothing", () => {
    const before = JSON.stringify(start);
    expect(damageLook(start)).toEqual({ vents: [], scorches: [], burnt: [], grime: {} });
    expect(damageNow(start)).toEqual({ haze: {}, venting: {}, strike: undefined });
    expect(JSON.stringify(start)).toBe(before);
  });

  it("a hole never lands on its module's badge, whichever side is struck and however it's turned (#338)", () => {
    for (const type of ["lab", "habitat", "airlock", "docking-hub"] as const)
      for (const rotation of [0, 90, 180, 270] as const) {
        const m = { ...start.modules[0]!, type, rotation, position: { x: 40, y: 40 } } as (typeof start.modules)[number];
        const badge = badgeSpot(m);
        for (const side of ["north", "east", "south", "west"] as const)
          for (const nth of [0, 1]) {
            const { x, y } = holeSpot(start, m, side, nth);
            expect(x > badge.x && x < badge.x + badge.w && y > badge.y && y < badge.y + badge.h, `${type} ${rotation} ${side} ${nth}`).toBe(false);
          }
      }
  });

  it("a hole vents from the side it was struck on, out into space, until it's patched", () => {
    const s = withLeak(start, habitat.id, "large", "west");
    const [vent] = damageLook(s).vents;
    expect(vent).toMatchObject({ moduleId: habitat.id, size: "large", out: [-1, 0] });
    // Just beyond it there's nothing.
    expect(occupied(s, Math.floor((vent!.x - CELL / 2) / CELL), Math.floor(vent!.y / CELL))).toBe(false);
    expect(damageNow(s).venting[habitat.id]).toBe(1);
    expect(damageLook({ ...s, leaks: [] }).vents).toEqual([]);
    expect(key(s)).not.toBe(key(start));
  });

  it("a small leak shows nowhere until crew find it", () => {
    const hidden = withLeak(start, habitat.id, "small", "west");
    expect(damageLook(hidden).vents).toEqual([]);
    expect(key(hidden)).toBe(key(start));
    const found = { ...hidden, leaks: hidden.leaks.map((l) => ({ ...l, found: true })) };
    expect(damageLook(found).vents).toHaveLength(1);
  });

  it("two holes in a module are apart, and a leak from an older save has a place too", () => {
    const s = withLeak(withLeak(start, habitat.id, "large"), habitat.id, "large");
    const [a, b] = damageLook(s).vents;
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeGreaterThan(CELL / 2);
  });

  it("a hole keeps off sides joined to another module when it can", () => {
    for (const side of ["north", "east", "south", "west"] as const) {
      for (const m of start.modules) {
        const { x, y, out } = holeSpot(start, m, side);
        expect(occupied(start, Math.floor((x + out[0] * CELL * 0.6) / CELL), Math.floor((y + out[1] * CELL * 0.6) / CELL)), `${m.type} ${side}`).toBe(false);
      }
    }
  });

  it("a jet weakens as the air runs out", () => {
    const s = withLeak(start, habitat.id, "large");
    expect(damageNow({ ...s, pressure: { [habitat.id]: 50 } }).venting[habitat.id]).toBeCloseTo(50 / 101.3, 1);
  });

  it("smoke thickens to a limit, and clears", () => {
    expect(hazeOf(0)).toBe(0);
    expect(hazeOf(SMOKE.yellow)).toBeGreaterThan(0.2);
    expect(hazeOf(SMOKE.red)).toBeGreaterThan(hazeOf(SMOKE.yellow));
    expect(hazeOf(100)).toBe(1);
    const air = start.air[habitat.id] ?? { o2: 20, co2: 0 };
    expect(damageNow({ ...start, air: { ...start.air, [habitat.id]: { ...air, smoke: 0.1 } } }).haze[habitat.id]).toBeGreaterThan(0);
  });

  it("Damaged external equipment is scorched until repaired, and a burnt-out module is black until refitted", () => {
    const s = { ...start, damaged: [`${truss.id}:${fitted}`], burntOut: [habitat.id] };
    expect(damageLook(s).scorches).toHaveLength(1);
    expect(damageLook(s).burnt).toEqual([habitat.id]);
    expect(damageLook({ ...s, damaged: [], burntOut: [] })).toEqual(damageLook(start));
  });

  it("flames flicker with the clock, never far from their height, and hold still with motion reduced", () => {
    const heights = Array.from({ length: 60 }, (_, t) => flicker(t, 3, false));
    expect(new Set(heights).size).toBeGreaterThan(20);
    for (const h of heights) expect(Math.abs(h - 1)).toBeLessThan(0.2);
    expect(flicker(7, 3, true)).toBe(flicker(8, 3, true));
    expect(puffs(7, true)).toEqual(puffs(8, true));
    expect(puffs(7, false)).not.toEqual(puffs(8, false));
  });
});

describe("a debris strike's flash (#272)", () => {
  /** Strikes until one does this. */
  const struck = (outcome: string): Station => {
    for (let seed = 1; seed < 3000; seed++) {
      let x = (seed * 1000003) % 2147483647;
      const { station, strike } = debrisStrike(start, () => (x = (x * 16807) % 2147483647) / 2147483647);
      if (strike.outcome === outcome) return station;
    }
    throw new Error(`no ${outcome} strike`);
  };

  it("fades out over a moment, or is a steady mark as long with motion reduced", () => {
    expect(flashStrength(100, 100)).toBe(1);
    expect(flashStrength(100, 106)).toBeCloseTo(0.5);
    expect(flashStrength(100, 100 + FLASH_TICKS)).toBe(0);
    expect(flashStrength(100, 99)).toBe(0);
    expect(flashStrength(100, 101, FLASH_TICKS, true)).toBe(flashStrength(100, 110, FLASH_TICKS, true));
  });

  it("is where the hole is, for a large leak", () => {
    const s = struck("large");
    const [vent] = damageLook(s).vents;
    expect(damageNow(s).strike?.at).toMatchObject({ x: vent!.x, y: vent!.y });
    expect(s.leaks[0]?.side).toBe(s.campaign?.lastStrike?.side);
    const later = { ...s, tick: s.tick + FLASH_TICKS };
    expect(damageNow(later).strike).toBeUndefined();
    // As long to watch at 10×.
    expect(damageNow(later, 10).strike).toBeDefined();
    expect(damageNow({ ...s, tick: s.tick + FLASH_TICKS * 10 }, 10).strike).toBeUndefined();
  });

  it("is at the piece that was hit", () => {
    const s = struck("equipment");
    const [scorch] = damageLook(s).scorches;
    const at = damageNow(s).strike!.at;
    expect(Math.hypot(at.x - scorch!.x, at.y - scorch!.y)).toBeLessThan(CELL / 2);
  });

  it("for a small leak, says no more than the news: the side of the station, whichever module it is", () => {
    const s = struck("small");
    const at = damageNow(s).strike?.at;
    const elsewhere = { ...s, campaign: { ...s.campaign!, lastStrike: { ...s.campaign!.lastStrike!, moduleId: habitat.id } } };
    expect(at).toBeDefined();
    expect(damageNow(elsewhere).strike?.at).toEqual(at);
  });

  it("is kept in the save, and older saves have none", () => {
    const s = struck("large");
    const back = loadStation(saveStation(s));
    if (!back.ok) throw new Error(back.message);
    expect(back.station.campaign?.lastStrike).toEqual(s.campaign?.lastStrike);
    expect(back.station.leaks).toEqual(s.leaks);
    const old = loadStation(saveStation(withLeak(start, habitat.id, "large")));
    expect(old.ok && old.station.leaks).toEqual([{ moduleId: habitat.id, size: "large", found: true }]);
  });
});

describe("wear in the Illustrated look (#272)", () => {
  const wear = Object.fromEntries(truss.hardpoints.flatMap((e, i) => (e ? [[`${truss.id}:${i}`, 0.9]] : [])));

  it("makes equipment grimy, and its module's hull as much as its pieces on average; Service cleans both", () => {
    const s = { ...start, wear };
    const { grime } = damageLook(s);
    expect(grime[mountId(truss.id, "hardpoint", fitted)]).toBe(grimeOf(0.9));
    expect(grime[hullId(truss.id)]).toBeGreaterThan(0);
    expect(grime[hullId(habitat.id)]).toBeUndefined();
    const { [`${truss.id}:${fitted}`]: _serviced, ...rest } = wear;
    const after = damageLook({ ...s, wear: rest }).grime;
    expect(after[mountId(truss.id, "hardpoint", fitted)]).toBeUndefined();
    expect(after[hullId(truss.id)] ?? 0).toBeLessThan(grime[hullId(truss.id)]!);
  });

  it("builds up in steps, so the station isn't drawn again every tick", () => {
    const at = (w: number) => key({ ...start, wear: { [`${truss.id}:${fitted}`]: w } });
    expect(at(0.5)).toBe(at(0.5001));
    expect(at(0.9)).not.toBe(at(0.5));
  });

  it("shows nothing in the sandbox, where nothing wears", () => {
    expect(damageLook(createStation()).grime).toEqual({});
  });

  it("is subtle, and never brings a hull or a piece near a reserved colour", () => {
    expect(grimeTint(0)).toBe(0xffffff);
    const parts = { blanket: hardware.blanket, radiator: hardware.radiatorPanel, cells: hardware.solarCell, steel: hardware.steel, grey: hardware.grey };
    for (const [name, colour] of Object.entries(parts)) {
      for (let g = 0; g <= 1; g += 0.2) {
        const tint = grimeTint(g);
        const ch = (k: number) => Math.round((((colour >> k) & 0xff) * ((tint >> k) & 0xff)) / 255);
        const seen = (ch(16) << 16) | (ch(8) << 8) | ch(0);
        for (const r of reservedColours) expect(colourDistance(seen, r), `${name} at ${g.toFixed(1)} near ${r.toString(16)}`).toBeGreaterThanOrEqual(LOOK_DISTANCE);
      }
    }
  });
});

describe("damage colours (#272)", () => {
  it("are the warning yellow and red, or greys that come near no reserved colour", () => {
    for (const [name, colour] of Object.entries(damage)) {
      if (colour === palette.warning || colour === palette.danger) continue;
      const channels = [16, 8, 0].map((k) => (colour >> k) & 0xff);
      expect(Math.max(...channels) - Math.min(...channels), `${name} is a grey`).toBeLessThan(12);
      for (const r of reservedColours) expect(colourDistance(colour, r), name).toBeGreaterThanOrEqual(LOOK_DISTANCE);
    }
  });
});
