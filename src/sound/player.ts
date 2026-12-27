// Plays what heard.ts decides (#374), through the browser. Browsers allow no sound before the first click or key, and
// may have none at all: the game plays on either way, and says nothing.
import { GROUP, SILENT, type Group, type Hum, type Play } from "./heard";
import { jukebox } from "./jukebox";
import type { Made } from "./make.worker";
import { LOOPS, RATE, type Loop, type Once, type SoundName } from "./make";
import type { Scene } from "./music";

export interface Player {
  /** The player clicked or pressed something, so sound may start. */
  wake(): void;
  play(plays: readonly Play[]): void;
  hum(now: Hum): void;
  /** These are about to be heard: have them ready. */
  expect(sounds: readonly Once[]): void;
  gains(now: Record<Group, number>): void;
}

/** How long a change of volume, and of the hum, takes to settle, in seconds. */
const SETTLE = 0.05;
const HUM_SETTLE = 0.4;
/** Sounds worth having ready before they're needed, the most serious first. */
const AHEAD: readonly Once[] = ["danger", "warning", "strike", "notice", "dock"];
/** They're made one at a time, this far apart in milliseconds, so the game never feels it. */
const AHEAD_EVERY = 3000;
/** A sound that was still being made is played late by this much at most, in seconds: an alarm is better late than lost. */
const LATE = 3;
/**
 * How far ahead sound is worked out, in seconds. The browser's own choice is a fifth of this, a hundred times a second,
 * which cost a laptop on battery a frame or two a second (#378). Nobody hears a click this much later.
 */
const AHEAD_BY = 0.05;
/** An alarm lowers the music to this much for this long, in seconds, so it's heard. */
const UNDER = 0.35;
const UNDER_FOR = 2.5;

/** `scene` says what the player is doing, for the music. */
export function player(scene: () => Scene): Player {
  const made = new Map<SoundName, AudioBuffer>();
  let context: AudioContext | null = null;
  const groups = new Map<Group, GainNode>();
  const voices = new Map<Loop, GainNode>();
  /** What an alarm lowers: the music alone. */
  let under: GainNode | null = null;
  let wanted: Record<Group, number> = { music: 0, station: 0, signals: 0 };
  let humming: Hum = SILENT;
  let tried = false;
  let resting: number | undefined;
  let maker: Worker | undefined;
  const asked = new Set<SoundName>();
  /** Sounds wanted before they were made, and when, by the browser's sound clock. */
  const awaited = new Map<Once, number>();

  /** Has sounds made that haven't been. */
  function need(names: readonly SoundName[]): void {
    const fresh = names.filter((name) => !asked.has(name));
    if (!maker || fresh.length === 0) return;
    for (const name of fresh) asked.add(name);
    maker.postMessage(fresh);
  }

  function sounds(sound: Once, buffer: AudioBuffer, at: number, group: Group = GROUP[sound]): void {
    if (!context) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(groups.get(group)!);
    const from = Math.max(at, context.currentTime);
    source.start(from);
    if (under && (sound === "danger" || sound === "warning")) {
      under.gain.cancelScheduledValues(context.currentTime);
      under.gain.setTargetAtTime(UNDER, from, 0.1);
      under.gain.setTargetAtTime(1, from + UNDER_FOR, 0.6);
    }
    // The last one heard, for the browser tests.
    document.body.dataset.heard = sound;
  }

  const settle = (gain: AudioParam, to: number, over: number): void => {
    if (context) gain.setTargetAtTime(to, context.currentTime, over);
  };
  const silent = (): boolean => Object.values(wanted).every((g) => g === 0);

  function apply(): void {
    if (!context) return;
    need(LOOPS.filter((loop) => humming[loop] > 0 && wanted.station > 0));
    for (const [group, node] of groups) settle(node.gain, wanted[group], SETTLE);
    for (const loop of LOOPS) {
      const buffer = made.get(loop);
      let voice = voices.get(loop);
      // A voice starts the first time it's heard, and then goes on: five at most, however big the station.
      if (!voice && buffer && humming[loop] > 0) {
        voice = context.createGain();
        voice.gain.value = 0;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(voice).connect(groups.get("station")!);
        source.start();
        voices.set(loop, voice);
      }
      if (voice) settle(voice.gain, humming[loop], HUM_SETTLE);
    }
    // Silent, the browser's sound rests: it costs nothing.
    clearTimeout(resting);
    if (silent()) resting = window.setTimeout(() => void context?.suspend().catch(() => undefined), 500);
    else if (context.state === "suspended") void context.resume().catch(() => undefined);
  }

  function start(): void {
    context = new AudioContext({ latencyHint: AHEAD_BY });
    // Several loud sounds together are held back, not distorted.
    const limit = context.createDynamicsCompressor();
    limit.threshold.value = -6;
    limit.ratio.value = 12;
    limit.connect(context.destination);
    for (const group of ["music", "station", "signals"] as const) {
      const node = context.createGain();
      node.gain.value = wanted[group];
      node.connect(limit);
      groups.set(group, node);
    }
    under = context.createGain();
    under.connect(groups.get("music")!);
    jukebox(context, under, scene, () => wanted.music > 0);
    maker = new Worker(new URL("./make.worker.ts", import.meta.url), { type: "module" });
    maker.onmessage = ({ data: { name, wave } }: MessageEvent<Made>) => {
      if (!context) return;
      const buffer = new AudioBuffer({ numberOfChannels: 2, length: wave[0].length, sampleRate: RATE });
      wave.forEach((side, i) => buffer.copyToChannel(side, i));
      made.set(name, buffer);
      const at = awaited.get(name as Once);
      if (at !== undefined && context.currentTime - at < LATE) sounds(name as Once, buffer, at);
      if ((LOOPS as readonly SoundName[]).includes(name)) apply();
    };
    need(["click", "clunk", "refused"]);
    const ahead = window.setInterval(() => {
      if (silent()) return;
      const next = AHEAD.find((name) => !asked.has(name));
      if (next) need([next]);
      else clearInterval(ahead);
    }, AHEAD_EVERY);
  }

  return {
    wake() {
      if (tried) {
        if (context?.state === "suspended" && !silent()) void context.resume().catch(() => undefined);
        return;
      }
      tried = true;
      try {
        start();
      } catch {
        context = null;
      }
    },
    play(plays) {
      if (!context) return;
      for (const { sound, in: wait, at: group = GROUP[sound] } of plays) {
        if (wanted[group] === 0) continue;
        const buffer = made.get(sound);
        const at = context.currentTime + wait;
        if (buffer) sounds(sound, buffer, at, group);
        else {
          awaited.set(sound, at);
          need([sound]);
        }
      }
    },
    expect: need,
    hum(now) {
      if (LOOPS.every((loop) => now[loop] === humming[loop])) return;
      humming = now;
      apply();
    },
    gains(now) {
      wanted = now;
      apply();
    },
  };
}
