// Decides what should be heard (#374 to #376), and knows nothing about the browser: playing it is player.ts's. What's
// heard about trouble follows what's shown, so sound never gives anything away, and nothing is told by sound alone:
// SHOWN_BY says where each one shows.
import { dueForService, footprintOf, type ModuleTypeId, type Station } from "../sim";
import type { Loop, Once } from "./make";

/** The volumes a player can set beside the one for everything. */
export type Group = "music" | "station" | "signals";

export const GROUP: Record<Once, Exclude<Group, "music">> = {
  click: "signals", clunk: "signals", refused: "signals", shutter: "signals",
  notice: "signals", warning: "signals", danger: "signals",
  dock: "station", strike: "station",
};

/** Where what a sound tells is shown. Those with none are the player's own doing, on screen where they did it. */
export const SHOWN_BY: Record<Once | Loop, string | null> = {
  click: null, clunk: null, refused: null, shutter: null,
  notice: "a notice, a pop-up or the news line",
  warning: "the message, the news line and the module's Warning",
  danger: "the pause, the news line and the fire on its module",
  dock: "the spacecraft or module, docked",
  strike: "the news line and the Warning it leaves",
  fans: "the module on screen", pump: "the module on screen", whir: "the module on screen",
  hiss: "the leak on its module", rattle: "the wear mark on the equipment",
};

/** The volumes the player chose, in per cent, and whether anything should be heard at all. */
export interface Volumes extends Record<Group | "everything", number> {
  muted: boolean;
  /** Whether to be silent while the player is in another window or tab. */
  quietAway: boolean;
}
/** What the volumes are until the player chooses. The sounds are made as loud as they should be at these. */
export const USUAL_VOLUME: Record<Group | "everything", number> = { everything: 80, music: 60, station: 60, signals: 80 };

/** How much louder or quieter than made each group plays: squared, as ears hear it, so half way sounds half as loud. */
export function gains(v: Volumes, away: boolean): Record<Group, number> {
  const silent = v.muted || (away && v.quietAway);
  const of = (which: Group | "everything") => (v[which] / USUAL_VOLUME[which]) ** 2;
  const gain = (group: Group) => (silent ? 0 : of("everything") * of(group));
  return { music: gain("music"), station: gain("station"), signals: gain("signals") };
}

/** Alarms, the most serious first: only one is heard at a time. */
const ALARMS = ["danger", "warning", "notice"] as const;
type AlarmSound = (typeof ALARMS)[number];
const isAlarm = (sound: Once): sound is AlarmSound => (ALARMS as readonly Once[]).includes(sound);

const added = <T>(before: readonly T[] | undefined, after: readonly T[] | undefined, id: (x: T) => number): boolean => {
  const had = new Set((before ?? []).map(id));
  return (after ?? []).some((x) => !had.has(id(x)));
};

/** What the station gave to hear between these two moments, in no order. */
export function heardBetween(before: Station, after: Station): Once[] {
  const [b, a] = [before.campaign, after.campaign];
  const struck = a?.lastStrike !== undefined && a.lastStrike.tick !== b?.lastStrike?.tick;
  const known = (s: Station) => s.leaks.filter((l) => l.found);
  const docking = (s: Station) => s.modules.filter((m) => m.attachment?.stage === "docking");
  const still = new Set(docking(after).map((m) => m.id));
  const here = new Set(after.modules.map((m) => m.id));
  return [
    ...(added(before.fires, after.fires, (f) => f.moduleId) ? (["danger"] as const) : []),
    // A leak nobody has found is only heard about when the strike that made it is in the news.
    ...(after.damaged.some((key) => !before.damaged.includes(key)) ||
    added(known(before), known(after), (l) => l.moduleId) ||
    (struck && added(before.leaks, after.leaks, (l) => l.moduleId))
      ? (["warning"] as const)
      : []),
    ...(added(b?.arrivals, a?.arrivals, (x) => x.id) || added(a?.contracts, b?.contracts, (x) => x.id) ? (["notice"] as const) : []),
    ...(docking(before).some((m) => !still.has(m.id) && here.has(m.id)) ? (["dock"] as const) : []),
    ...(struck ? (["strike"] as const) : []),
  ];
}

/** What will be heard soon, as far as can be told: something on its way in will dock. */
export const heardSoon = (station: Station): Once[] => (station.modules.some((m) => m.attachment?.stage === "docking") ? ["dock"] : []);

/** A sound to play, and how many seconds from now. */
export interface Play {
  sound: Once;
  in: number;
  /** Whose volume it plays at, when it isn't its own group's: to hear a volume as it's set. */
  at?: Group;
}

/** How long before the same sound may come again, in seconds of the player's time. */
const AGAIN = 5;
/** Small sounds come this many times less often at speed. */
const THINNED = 3;
/** For this long after an alarm, one no more serious stays quiet. */
const ALARM_LASTS = 2;
/** A strike is felt just before its warning. */
const STRIKE_FIRST = 0.7;

export interface Ear {
  /**
   * What to play of what was heard. `now` is the player's time in seconds, never the game's. While skipping it's quiet
   * until the skip stops; `stopped` says the station stopped it, which is always heard, if only as a notice.
   */
  hear(sounds: readonly Once[], now: number, how: { speed: number; skipping: boolean; stopped: boolean }): Play[];
}

export function ear(): Ear {
  const last = new Map<Once, number>();
  let alarm: { rank: number; at: number } | null = null;
  return {
    hear(sounds, now, { speed, skipping, stopped }) {
      if (skipping && !stopped) return [];
      const all: Once[] = stopped && !sounds.some(isAlarm) ? [...sounds, "notice"] : [...sounds];
      const may = (sound: Once) => {
        const small = sound === "notice" || sound === "dock";
        return stopped || now - (last.get(sound) ?? -Infinity) >= AGAIN * (small && speed > 1 ? THINNED : 1);
      };
      const plays: Play[] = [];
      for (const sound of all.filter((s) => !isAlarm(s) && may(s))) {
        plays.push({ sound, in: 0 });
        last.set(sound, now);
      }
      const rank = ALARMS.findIndex((name) => all.includes(name));
      const worst = ALARMS[rank];
      if (worst && may(worst) && !(alarm && now - alarm.at < ALARM_LASTS && alarm.rank <= rank)) {
        plays.push({ sound: worst, in: plays.some((p) => p.sound === "strike") ? STRIKE_FIRST : 0 });
        last.set(worst, now);
        alarm = { rank, at: now };
      }
      return plays;
    },
  };
}

/** How loud each sound that goes on is, 0 to 1 of how it's made. */
export type Hum = Record<Loop, number>;
export const SILENT: Hum = { fans: 0, pump: 0, whir: 0, hiss: 0, rattle: 0 };

/** How much of each voice a kind of module has. One with no air in it is silent: space carries no sound. */
const VOICES: Record<ModuleTypeId, readonly [fans: number, pump: number, whir: number]> = {
  "core-node": [0.7, 0.1, 0.2],
  "docking-hub": [0.7, 0.2, 0.1],
  corridor: [0.5, 0, 0],
  habitat: [0.8, 0.1, 0],
  "life-support": [0.5, 1, 0.1],
  lab: [0.4, 0, 0.9],
  greenhouse: [0.7, 0.6, 0],
  workshop: [0.5, 0.4, 0.7],
  "control-centre": [0.5, 0, 0.7],
  truss: [0, 0, 0],
  "docking-node": [0.5, 0.1, 0.1],
  airlock: [0.4, 0.5, 0],
  "spin-hub": [0.5, 0.3, 0.4],
  "centrifuge-ring": [0.6, 0.3, 0.5],
  spaceport: [0.6, 0.4, 0.2],
  "cargo-ship": [0.4, 0, 0],
  "large-payload": [0.3, 0, 0.6],
  expandable: [0.6, 0, 0],
  payload: [0.3, 0, 0.6],
  "crew-vehicle": [0.4, 0, 0.1],
  "tourist-ship": [0.5, 0, 0.1],
};
/** Fewer modules on screen than this don't fill the ear. */
const FULL = 3;

/** What the player is looking at: the grid cells on screen, and how close, 0 where roofs close to 1. */
export interface Looking {
  left: number;
  top: number;
  right: number;
  bottom: number;
  close: number;
}

/**
 * The hum of the modules on screen. It says how they're doing: an Offline one is silent, a leak the crew know of
 * hisses, and equipment due for Service rattles. The same few voices serve any number of modules.
 */
export function humOf(station: Station, at: Looking): Hum {
  if (at.close <= 0) return SILENT;
  const seen = new Set(
    station.modules
      .filter((m) => footprintOf(m).some((c) => c.x + 1 > at.left && c.x < at.right && c.y + 1 > at.top && c.y < at.bottom))
      .filter((m) => VOICES[m.type].some((v) => v > 0))
      .map((m) => m.id),
  );
  const works = (id: number) => seen.has(id) && !station.offline.includes(id);
  const voice = (which: 0 | 1 | 2): number =>
    station.modules.reduce((sum, m) => sum + (works(m.id) ? VOICES[m.type][which] : 0), 0) / Math.max(seen.size, FULL);
  const leaks = station.leaks.filter((l) => l.found && seen.has(l.moduleId));
  const worn = new Set(dueForService(station).map((p) => p.moduleId).filter(works)).size;
  const { close } = at;
  return {
    fans: voice(0) * close,
    pump: voice(1) * close,
    whir: voice(2) * close,
    hiss: leaks.length === 0 ? 0 : close * (leaks.some((l) => l.size === "large") ? 1 : 0.6),
    rattle: worn === 0 ? 0 : close * Math.min(1, 0.4 + 0.2 * worn),
  };
}
