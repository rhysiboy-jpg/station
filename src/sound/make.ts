// The game's sounds, made in code (#374). They're the ones chosen by ear in the sound design session
// (docs/specs/sound/samples.py, which this follows step by step): soft mechanical buttons, chimes for alarms, thuds
// through the hull, and a hum of fans and pumps. Pure numbers: nothing here knows about the browser.

export const RATE = 44_100;
/** Left and right. */
export type Wave = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

/** Sounds heard once. */
export const ONCE = ["click", "clunk", "refused", "shutter", "notice", "warning", "danger", "dock", "strike"] as const;
export type Once = (typeof ONCE)[number];
/** Sounds that go on: the hum's three voices, a leak's hiss and a worn part's rattle. */
export const LOOPS = ["fans", "pump", "whir", "hiss", "rattle"] as const;
export type Loop = (typeof LOOPS)[number];
export type SoundName = Once | Loop;

/** How loud each is made, at its loudest for a sound heard once and on average for one that goes on. */
const LOUDNESS: Record<SoundName, number> = {
  click: 0.1, clunk: 0.26, refused: 0.16, shutter: 0.18, notice: 0.18, warning: 0.27, danger: 0.36, dock: 0.32, strike: 0.44,
  fans: 0.03, pump: 0.03, whir: 0.02, hiss: 0.022, rattle: 0.006,
};

const TAU = 2 * Math.PI;
const samples = (seconds: number): number => Math.round(seconds * RATE);
/** A sound worked out moment by moment. */
const over = (seconds: number, at: (t: number) => number): Float64Array => filled(samples(seconds), (i) => at(i / RATE));
/** Numbers worked out one by one. A plain loop: there are millions, and the array's own ways to do it take several times as long. */
function filled(length: number, at: (i: number) => number): Float64Array {
  const all = new Float64Array(length);
  for (let i = 0; i < length; i++) all[i] = at(i);
  return all;
}

/** The same noise every time. */
function noise(seed: number): () => number {
  let a = seed;
  const even = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Even noise is enough: shaped into a band, it can't be told from any other.
  return () => even() * 2 - 1;
}

/** Each length's turns, worked out once: for each half length the transform goes through, that many side by side. */
const turns = new Map<number, [Float64Array, Float64Array]>();
function turnsFor(n: number): [Float64Array, Float64Array] {
  let found = turns.get(n);
  if (!found) {
    const [cos, sin] = [new Float64Array(n), new Float64Array(n)];
    for (let k = 0; k < n / 2; k++) {
      cos[n / 2 + k] = Math.cos((TAU * k) / n);
      sin[n / 2 + k] = -Math.sin((TAU * k) / n);
    }
    // A shorter one's turns are every other one of the next.
    for (let i = n / 2 - 1; i > 0; i--) {
      cos[i] = cos[i * 2]!;
      sin[i] = sin[i * 2]!;
    }
    found = [cos, sin];
    turns.set(n, found);
  }
  return found;
}

/** The Fourier transform in place, both ways; the length is a power of two. Millions of steps, so it makes nothing on the way. */
function transform(re: Float64Array, im: Float64Array, back = false): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = re[i]!;
      re[i] = re[j]!;
      re[j] = a;
      const b = im[i]!;
      im[i] = im[j]!;
      im[j] = b;
    }
  }
  const [cos, sin] = turnsFor(n);
  for (let half = 1; half < n; half *= 2) {
    for (let start = 0; start < n; start += half * 2) {
      for (let k = 0; k < half; k++) {
        const c = cos[half + k]!;
        const s = back ? -sin[half + k]! : sin[half + k]!;
        const i = start + k;
        const j = i + half;
        const x = re[j]! * c - im[j]! * s;
        const y = re[j]! * s + im[j]! * c;
        re[j] = re[i]! - x;
        im[j] = im[i]! - y;
        re[i] = re[i]! + x;
        im[i] = im[i]! + y;
      }
    }
  }
  if (back) {
    for (let i = 0; i < n; i++) {
      re[i] = re[i]! / n;
      im[i] = im[i]! / n;
    }
  }
}

const powerOfTwo = (n: number): number => 2 ** Math.ceil(Math.log2(n));
const power = (x: Float64Array): number => {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i]! * x[i]!;
  return sum;
};
const average = (x: Float64Array): number => Math.sqrt(power(x) / x.length);

/**
 * Two noises between two pitches, one for each side. Powers of two long, they join up end to end, so they can go on for ever.
 * Both are plain numbers, so one transform does for the two of them.
 */
function bands(random: () => number, length: number, low: number, high: number, slope = 0): [Float64Array, Float64Array] {
  const n = powerOfTwo(length);
  const re = filled(n, random);
  const im = filled(n, random);
  shape(re, im, low, high, slope);
  return [steady(re, length), steady(im, length)];
}

/** One noise between two pitches. */
function band(random: () => number, length: number, low: number, high: number, slope = 0): Float64Array {
  const n = powerOfTwo(length);
  const re = filled(n, random);
  shape(re, new Float64Array(n), low, high, slope);
  return steady(re, length);
}

/** Keeps what's between two pitches, in each of two sounds. */
function shape(re: Float64Array, im: Float64Array, low: number, high: number, slope: number): void {
  const n = re.length;
  transform(re, im);
  const edge = 3 / 0.35;
  const [from, to] = [Math.log2(low), Math.log2(high)];
  for (let i = 0; i <= n / 2; i++) {
    const f = (i * RATE) / n + 1e-9;
    const octave = Math.log2(f);
    const gain = (1 / (1 + Math.exp(-(octave - from) * edge))) * (1 / (1 + Math.exp((octave - to) * edge))) * (slope ? (f / 200) ** slope : 1);
    re[i] = re[i]! * gain;
    im[i] = im[i]! * gain;
    if (i > 0 && i < n / 2) {
      re[n - i] = re[n - i]! * gain;
      im[n - i] = im[n - i]! * gain;
    }
  }
  transform(re, im, true);
}

/** This much of a sound, at an average loudness of one. */
function steady(sound: Float64Array, length: number): Float64Array {
  const cut = sound.slice(0, length);
  const loud = average(cut);
  for (let i = 0; i < length; i++) cut[i]! /= loud;
  return cut;
}

/** Adds one sound to another from a moment on. */
function put(into: Float64Array, sound: Float64Array, at: number, gain = 1): void {
  const from = samples(at);
  for (let i = 0; i < sound.length && from + i < into.length; i++) into[from + i]! += sound[i]! * gain;
}

/** A room round the sound, a little different on each side. */
function room(random: () => number, dry: Float64Array, seconds: number, wet: number, low: number, high: number): [Float64Array, Float64Array] {
  const tail = samples(seconds);
  const n = powerOfTwo(dry.length + tail);
  const echoes = bands(random, tail, low, high).map((side) => {
    const echo = filled(tail, (i) => side[i]! * Math.exp((-i / RATE / seconds) * 5));
    const strength = Math.sqrt(power(echo));
    return filled(tail, (i) => echo[i]! / strength);
  });
  const [soundRe, soundIm] = [new Float64Array(n), new Float64Array(n)];
  soundRe.set(dry);
  transform(soundRe, soundIm);
  // The left echo and the right go through together.
  const [re, im] = [new Float64Array(n), new Float64Array(n)];
  re.set(echoes[0]!);
  im.set(echoes[1]!);
  transform(re, im);
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [soundRe[i]!, soundIm[i]!, re[i]!, im[i]!];
    re[i] = a * c - b * d;
    im[i] = a * d + b * c;
  }
  transform(re, im, true);
  const heard = (side: Float64Array): Float64Array => filled(dry.length + tail, (i) => side[i]! * wet + (i < dry.length ? dry[i]! * (1 - wet / 2) : 0));
  return [heard(re), heard(im)];
}

const swell = (t: number, rise: number, fall: number): number => Math.min(t / rise, 1) * Math.exp(-Math.max(t - rise, 0) / fall);

/** A struck note: its pitch and the ones above it, which die away sooner. */
const struck = (pitch: number, seconds: number, above: readonly number[], rise: number, fall: number, apart = 0): Float64Array =>
  over(seconds, (t) => above.reduce((sum, g, k) => sum + g * Math.sin(TAU * pitch * (k + 1) * (1 + apart * k) * t) * Math.exp(-t * k * 1.5), 0) * swell(t, rise, fall));

/** Chimes: each note's pitch, when, and how loud. */
const CHIMES = {
  danger: { seconds: 2.2, notes: [[587, 0, 1], [415, 0.22, 1], [587, 0.55, 1], [415, 0.77, 1]] },
  warning: { seconds: 1.8, notes: [[523, 0, 1], [440, 0.26, 1]] },
  notice: { seconds: 1.7, notes: [[523, 0, 0.7], [784, 0.13, 0.8]] },
} as const;

function chime(random: () => number, { seconds, notes }: (typeof CHIMES)[keyof typeof CHIMES]): [Float64Array, Float64Array] {
  const all = new Float64Array(samples(seconds));
  for (const [pitch, at, gain] of notes) put(all, struck(pitch, 1.8, [1, 0.35, 0.12, 0.05], 0.004, 0.5, 0.002), at, gain);
  return room(random, all, 1.6, 0.35, 200, 5000);
}

function click(random: () => number): Float64Array {
  const hiss = band(random, samples(0.05), 900, 3500);
  const tick = struck(1100, 0.05, [1], 0.001, 0.008);
  return hiss.map((v, i) => v * Math.exp(-i / RATE / 0.006) * 0.3 + tick[i]! * 0.4);
}

function clunk(random: () => number): Float64Array {
  const knock = band(random, samples(0.6), 300, 2200);
  const latch = band(random, samples(0.6), 1200, 4500);
  const late = samples(0.11);
  return over(0.6, (t) => Math.sin(TAU * (78 + 60 * Math.exp(-t / 0.02)) * t) * Math.exp(-t / 0.11)).map((v, i) => {
    const t = i / RATE;
    return v + knock[i]! * Math.exp(-t / 0.018) * 0.35 + (i >= late ? latch[i - late]! * Math.exp(-(t - 0.11) / 0.012) * 0.22 : 0);
  });
}

function refused(random: () => number): Float64Array {
  const dull = band(random, samples(0.25), 150, 600);
  return over(0.25, (t) => Math.sin(TAU * 120 * t) * swell(t, 0.002, 0.045)).map((v, i) => v + dull[i]! * Math.exp(-i / RATE / 0.02) * 0.2);
}

/** A camera's shutter: open, and closed again. */
function shutter(random: () => number): Float64Array {
  const all = new Float64Array(samples(0.3));
  for (const [at, gain] of [[0, 0.8], [0.09, 1]] as const) {
    const leaf = band(random, samples(0.08), 700, 5000);
    put(all, leaf.map((v, i) => v * Math.exp(-i / RATE / 0.009)), at, gain);
  }
  return all;
}

/** Something heavy met the hull; hard, the hull rings. */
function thud(random: () => number, hard: boolean): Float64Array {
  const rumble = band(random, samples(2.5), 40, 350, -0.3);
  const crack = band(random, samples(2.5), 400, 3000);
  const rings = hard ? ([[213, 0.25, 0.7], [347, 0.18, 0.5], [521, 0.12, 0.35]] as const) : [];
  return over(2.5, (t) => Math.sin(TAU * (38 + 50 * Math.exp(-t / 0.03)) * t) * Math.exp(-t / 0.25)).map((v, i) => {
    const t = i / RATE;
    const ringing = rings.reduce((sum, [pitch, gain, fall]) => sum + gain * Math.sin(TAU * pitch * t) * Math.exp(-t / fall), 0);
    return v + rumble[i]! * Math.exp(-t / 0.12) * 0.6 + ringing + (hard ? crack[i]! * Math.exp(-t / 0.015) * 0.8 : 0);
  });
}

/** A spacecraft slides in, meets the port, and four latches close. */
function dock(random: () => number): [Float64Array, Float64Array] {
  const all = new Float64Array(samples(5));
  const slide = band(random, samples(1.6), 80, 400);
  put(all, slide.map((v, i) => v * Math.sin((Math.PI * i) / slide.length) ** 2), 0, 0.12);
  put(all, thud(random, false), 1.6, 0.9);
  for (let i = 0; i < 4; i++) put(all, clunk(random), 2.6 + i * 0.22, (0.6 - 0.08 * i) / 2);
  return room(random, all, 1.5, 0.3, 60, 900);
}

/** How long a sound that goes on is before it starts again: a power of two, so its noise joins up. */
const LOOP = 2 ** 18;
/** The nearest pitch that fits a loop a whole number of times, so its end meets its start. */
const fits = (pitch: number): number => (Math.round((pitch * LOOP) / RATE) * RATE) / LOOP;
const turning = (pitch: number, i: number): number => Math.sin((TAU * fits(pitch) * i) / RATE);

function loop(random: () => number, name: Loop): [Float64Array, Float64Array] {
  const both = (at: (i: number, noise: number) => number, low: number, high: number, slope = 0): [Float64Array, Float64Array] => {
    const [a, b] = bands(random, LOOP, low, high, slope);
    return [filled(LOOP, (i) => at(i, a[i]! * 0.8 + b[i]! * 0.2)), filled(LOOP, (i) => at(i, b[i]! * 0.8 + a[i]! * 0.2))];
  };
  switch (name) {
    case "fans":
      return both((i, n) => n * 0.32 * (1 + 0.08 * turning(0.17, i)) + 0.22 * turning(98, i) + 0.13 * turning(196.4, i), 60, 1600, -0.5);
    case "pump":
      return both((i, n) => n * 0.12 + 0.12 * turning(98, i) + Math.max(0, turning(0.84, i)) ** 3 * turning(61, i) * 0.4, 60, 600, -0.5);
    case "whir":
      return both((i, n) => n * 0.1 + 0.1 * turning(294, i) + 0.07 * turning(441, i) * (1 + 0.3 * turning(1.68, i)), 200, 1600, -0.5);
    case "hiss": {
      const flutter = band(random, LOOP, 0.4, 3);
      return both((i, n) => n * (0.8 + 0.07 * flutter[i]!), 2500, 8000);
    }
    case "rattle": {
      const all = new Float64Array(LOOP);
      const knocks = Math.round((LOOP / RATE) * 11.5);
      for (let k = 0; k < knocks; k++) {
        const knock = band(random, samples(0.03), 700, 2600).map((v, i) => v * Math.exp(-i / RATE / 0.005));
        const at = (k * LOOP) / knocks + random() * 0.006 * RATE;
        const gain = 0.3 + 0.7 * Math.min(1, Math.abs(random()) / 2);
        for (let i = 0; i < knock.length; i++) all[(Math.round(at) + i + LOOP) % LOOP]! += knock[i]! * gain;
      }
      return [all, all];
    }
  }
}

/** Makes a sound, as loud as it should be beside the others. */
export function make(name: SoundName): Wave {
  const random = noise([...ONCE, ...LOOPS].indexOf(name) + 7);
  const goesOn = (LOOPS as readonly string[]).includes(name);
  const same = (x: Float64Array): [Float64Array, Float64Array] => [x, x];
  const wave = ((): [Float64Array, Float64Array] => {
    switch (name) {
      case "click": return same(click(random));
      case "clunk": return same(clunk(random));
      case "refused": return same(refused(random));
      case "shutter": return same(shutter(random));
      case "notice":
      case "warning":
      case "danger": return chime(random, CHIMES[name]);
      case "dock": return dock(random);
      case "strike": return room(random, thud(random, true), 1.8, 0.35, 60, 2500);
      default: return loop(random, name);
    }
  })();
  const loudest = goesOn ? Math.max(...wave.map(average)) : wave.reduce((most, side) => side.reduce((m, v) => Math.max(m, Math.abs(v)), most), 0);
  const gain = LOUDNESS[name] / loudest;
  // One heard once ends in quiet, so it never stops with a tick.
  const last = goesOn ? 0 : samples(0.01);
  const finished = (side: Float64Array): Wave[0] => {
    const out = new Float32Array(side.length);
    for (let i = 0; i < side.length; i++) out[i] = side[i]! * gain * (last ? Math.min(1, (side.length - 1 - i) / last) : 1);
    return out;
  };
  const left = finished(wave[0]);
  return [left, wave[1] === wave[0] ? left : finished(wave[1])];
}
