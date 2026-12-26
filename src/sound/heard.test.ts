// What's heard and when (#374 to #376), decided without a browser.
import { describe, expect, it } from "vitest";
import { createCampaign, createStation, mountKey, withFire, type Station } from "../sim";
import { ear, gains, GROUP, heardBetween, heardSoon, humOf, SHOWN_BY, SILENT, USUAL_VOLUME, type Ear, type Volumes } from "./heard";
import { LOOPS, ONCE } from "./make";

const usual: Volumes = { ...USUAL_VOLUME, muted: false, quietAway: true };
const base = createCampaign(1);
const campaign = base.campaign!;
const withCampaign = (part: Partial<typeof campaign>): Station => ({ ...base, campaign: { ...campaign, ...part } });
const first = base.modules[0]!;
/** Everything in sight, close up. */
const close = { left: -50, top: -50, right: 50, bottom: 50, close: 1 };
const playing = { speed: 1, skipping: false, stopped: false };
const heard = (e: Ear, sounds: Parameters<Ear["hear"]>[0], now: number, how: Partial<typeof playing> = {}) => e.hear(sounds, now, { ...playing, ...how }).map((p) => p.sound);

describe("volumes", () => {
  it("play every sound as it was made until the player chooses", () => {
    expect(gains(usual, false)).toEqual({ music: 1, station: 1, signals: 1 });
  });

  it("turn a group down alone, and everything together", () => {
    const quiet = gains({ ...usual, station: 30 }, false);
    expect(quiet).toEqual({ music: 1, station: 0.25, signals: 1 });
    expect(gains({ ...usual, everything: 0 }, false)).toEqual({ music: 0, station: 0, signals: 0 });
  });

  it("are silent when muted, and in the background unless the player chose otherwise", () => {
    const none = { music: 0, station: 0, signals: 0 };
    expect(gains({ ...usual, muted: true }, false)).toEqual(none);
    expect(gains(usual, true)).toEqual(none);
    expect(gains({ ...usual, quietAway: false }, true).music).toBe(1);
  });
});

describe("nothing is told by sound alone", () => {
  it("every sound about the station has a place where it shows", () => {
    const own = ["click", "clunk", "refused", "shutter"];
    for (const sound of [...ONCE, ...LOOPS]) expect(SHOWN_BY[sound] === null, sound).toBe(own.includes(sound));
    expect(Object.keys(GROUP).sort()).toEqual([...ONCE].sort());
  });
});

describe("what the station gives to hear", () => {
  it("nothing, when nothing happened", () => {
    expect(heardBetween(base, { ...base, tick: base.tick + 1 })).toEqual([]);
  });

  it("danger for a fire", () => {
    expect(heardBetween(base, withFire(base, first.id))).toEqual(["danger"]);
  });

  it("a warning for new damage, and for a leak the crew know of", () => {
    expect(heardBetween(base, { ...base, damaged: [`${first.id}:0`] as Station["damaged"] })).toEqual(["warning"]);
    const leak = { moduleId: first.id, size: "small" as const };
    const hidden: Station = { ...base, leaks: [{ ...leak, found: false }] };
    const found: Station = { ...base, leaks: [{ ...leak, found: true }] };
    expect(heardBetween(base, hidden)).toEqual([]);
    expect(heardBetween(hidden, found)).toEqual(["warning"]);
  });

  it("a thud for a debris strike, with its warning when it's in the news that air is leaking", () => {
    const struck = withCampaign({ lastStrike: { tick: 5, side: "north", outcome: "leak" } as never });
    expect(heardBetween(base, struck)).toEqual(["strike"]);
    expect(heardBetween(base, { ...struck, leaks: [{ moduleId: first.id, size: "small", found: false }] })).toEqual(["warning", "strike"]);
    expect(heardBetween(struck, { ...struck, tick: 9 })).toEqual([]);
  });

  it("a notice for an arrival and for a contract that ended, met or not", () => {
    expect(heardBetween(base, withCampaign({ arrivals: [{ id: 4, module: "cargo-ship" }] as never }))).toEqual(["notice"]);
    const running = withCampaign({ contracts: [{ id: 9 }] as never });
    expect(heardBetween(base, running)).toEqual([]);
    expect(heardBetween(running, base)).toEqual(["notice"]);
  });

  it("docking as it finishes, and not a spacecraft that left", () => {
    const dockedLater = (stage: "docking" | "docked"): Station => ({ ...base, modules: base.modules.map((m, i) => (i === 0 ? { ...m, attachment: { stage } as never } : m)) });
    expect(heardBetween(dockedLater("docking"), dockedLater("docked"))).toEqual(["dock"]);
    // Known before it's heard, so the sound can be ready.
    expect(heardSoon(dockedLater("docking"))).toEqual(["dock"]);
    expect(heardSoon(dockedLater("docked"))).toEqual([]);
    expect(heardBetween(dockedLater("docking"), { ...base, modules: base.modules.slice(1) })).toEqual([]);
  });
});

describe("alarms", () => {
  it("only the most serious is heard", () => {
    expect(heard(ear(), ["notice", "warning", "danger"], 0)).toEqual(["danger"]);
  });

  it("the same one waits 5 seconds of the player's time, and a more serious one doesn't", () => {
    const e = ear();
    expect(heard(e, ["warning"], 0)).toEqual(["warning"]);
    expect(heard(e, ["warning"], 4.9)).toEqual([]);
    expect(heard(e, ["danger"], 4.9)).toEqual(["danger"]);
    expect(heard(e, ["notice"], 5.5)).toEqual([]);
    expect(heard(e, ["warning"], 7)).toEqual(["warning"]);
  });

  it("a strike is felt just before its warning", () => {
    const [strike, warning] = ear().hear(["warning", "strike"], 0, playing);
    expect(strike).toEqual({ sound: "strike", in: 0 });
    expect(warning!.sound).toBe("warning");
    expect(warning!.in).toBeGreaterThan(0.3);
  });

  it("small sounds thin out at speed, and danger never does", () => {
    const count = (sound: "notice" | "danger", speed: number) => {
      const e = ear();
      return Array.from({ length: 60 }, (_, s) => heard(e, [sound], s, { speed })).flat().length;
    };
    expect(count("notice", 10)).toBeLessThan(count("notice", 1));
    expect(count("danger", 10)).toBe(count("danger", 1));
  });

  it("skipping is quiet until it stops, then says what stopped it", () => {
    const e = ear();
    expect(heard(e, ["notice", "dock", "strike"], 0, { skipping: true })).toEqual([]);
    expect(heard(e, ["warning"], 1, { stopped: true })).toEqual(["warning"]);
    // Something with no sound of its own stopped it: a notice.
    expect(heard(ear(), [], 0, { stopped: true })).toEqual(["notice"]);
    // Every skip that stops is heard, however soon after the last.
    expect(heard(e, [], 4, { stopped: true })).toEqual(["notice"]);
    expect(heard(e, [], 6.5, { stopped: true })).toEqual(["notice"]);
  });
});

describe("the hum", () => {
  const whole = humOf(base, close);

  it("is heard close up, fades as roofs close, and only for what's on screen", () => {
    expect(whole.fans).toBeGreaterThan(0);
    expect(humOf(base, { ...close, close: 0.5 }).fans).toBeCloseTo(whole.fans / 2);
    expect(humOf(base, { ...close, close: 0 })).toEqual(SILENT);
    expect(humOf(base, { ...close, left: 40 })).toEqual(SILENT);
  });

  it("an Offline module falls silent", () => {
    expect(humOf({ ...base, offline: [first.id] }, close).fans).toBeLessThan(whole.fans);
    expect(humOf({ ...base, offline: base.modules.map((m) => m.id) }, close)).toEqual(SILENT);
  });

  it("each kind of room has its own mix: a lab whirs, life support pumps", () => {
    const only = (type: "lab" | "life-support") => humOf({ ...createStation(), modules: [{ ...first, type }] }, close);
    expect(only("lab").whir).toBeGreaterThan(only("life-support").whir);
    expect(only("life-support").pump).toBeGreaterThan(only("lab").pump);
  });

  it("a leak the crew know of hisses, and one they don't makes no sound", () => {
    const leak = { moduleId: first.id, size: "large" as const };
    expect(humOf({ ...base, leaks: [{ ...leak, found: false }] }, close)).toEqual(whole);
    expect(humOf({ ...base, leaks: [{ ...leak, found: true }] }, close).hiss).toBeGreaterThan(0);
  });

  it("equipment due for Service rattles, until its module goes Offline", () => {
    const slot = first.slots.findIndex((x) => x !== null);
    const worn = { ...withCampaign({ failures: {} as never }), wear: { [mountKey(first.id, { kind: "slot", index: slot })]: 0.6 } };
    expect(humOf(worn, close).rattle).toBeGreaterThan(0);
    expect(humOf({ ...worn, offline: [first.id] }, close).rattle).toBe(0);
  });

  it("is no louder for a hundred modules than for a few", () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ ...first, id: i + 1, position: { x: (i % 10) * 2, y: Math.floor(i / 10) * 2 } }));
    expect(humOf({ ...base, modules: many }, close).fans).toBeLessThanOrEqual(1);
  });
});
