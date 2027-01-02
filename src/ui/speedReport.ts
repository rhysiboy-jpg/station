// What a speed test found, in words (#417): how smooth each scene was, what to know about the run, and the report to
// send. Pure: no DOM, so it's tested directly. speedTest.ts does the measuring.

/** The dots drawn on a Full HD screen and a 4K one: what every computer is asked for, whatever its own screen has. */
export const DOTS = { "1080p": 1920 * 1080, "4K": 3840 * 2160 } as const;
export type Sharpness = keyof typeof DOTS;

export interface Scene {
  name: string;
  station: "small" | "large";
  speed: 1 | 10;
  /** The camera's zoom on a 1440×900 window; a window of another size shows the same part of the station. */
  zoom: number;
  sharpness: Sharpness;
}

/** From a new player's station to the most the game is meant to run smoothly (ADR 0010), then the same on a 4K screen. */
export const SCENES: readonly Scene[] = [
  { name: "Small station, 1×", station: "small", speed: 1, zoom: 1, sharpness: "1080p" },
  { name: "Large station, 1×", station: "large", speed: 1, zoom: 1.5, sharpness: "1080p" },
  { name: "Large station, 10×", station: "large", speed: 10, zoom: 1.5, sharpness: "1080p" },
  { name: "Large station, 10×, in 4K", station: "large", speed: 10, zoom: 1.5, sharpness: "4K" },
];

/** One scene, watched for a few seconds. Times are in milliseconds. */
export interface Measurement {
  /** How long each frame took to come. */
  frames: number[];
  /** What the game itself worked in each second. */
  work: number;
  /** What the graphics card drew in each second; null if it can't be timed. */
  card: number | null;
  /** Ticks the clock ran in each second. */
  ticks: number;
  /** How long a fixed piece of work took just before: longer once a processor has slowed down. */
  processor: number;
}

export interface Result {
  scene: Scene;
  /** One for each time round, in the order they ran. */
  runs: Measurement[];
}

export interface Findings {
  results: Result[];
  /** What it ran on, a line each. */
  computer: string[];
  /** What draws the game, as the graphics card's driver names it. */
  drawnBy: string;
  /** Whether it ran on battery at any point; null if that can't be known. */
  onBattery: boolean | null;
  /** How often a scene was started again because the window wasn't in front, or changed size. */
  interrupted: number;
  /** The device's own setting, which leaves out some movement. */
  reducedMotion: boolean;
}

const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);
const mean = (list: number[]): number => (list.length === 0 ? 0 : sum(list) / list.length);
export const fpsOf = ({ frames }: Measurement): number => (frames.length === 0 ? 0 : (frames.length * 1000) / sum(frames));
/** The frame time that only the slowest 5% go over. */
function slowest(frames: number[]): number {
  const sorted = [...frames].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
}

export type Verdict = "Smooth" | "Playable" | "Too slow";
/** Most screens show 60 frames a second. Just under that still looks smooth; under 30, it's hard to play. */
export const verdictOf = (fps: number): Verdict => (fps >= 50 ? "Smooth" : fps >= 30 ? "Playable" : "Too slow");

export interface Line {
  name: string;
  fps: number;
  verdict: Verdict;
}
export const linesOf = ({ results }: Findings): Line[] =>
  results.map(({ scene, runs }) => {
    const fps = Math.round(mean(runs.map(fpsOf)));
    return { name: scene.name, fps, verdict: verdictOf(fps) };
  });

/** How it went altogether, for an ordinary screen: 4K is an extra, and has a line of its own. */
export function headline(findings: Findings): string {
  const verdicts = linesOf(findings).filter((_, i) => findings.results[i]!.scene.sharpness === "1080p").map((line) => line.verdict);
  if (verdicts.every((v) => v === "Smooth")) return "Earthstar runs smoothly on this computer";
  if (verdicts.every((v) => v === "Too slow")) return "Earthstar is too slow on this computer";
  if (verdicts.includes("Too slow")) return "Earthstar runs on this computer, but large stations are too slow";
  return "Earthstar is playable on this computer, but not always smooth";
}

/** Graphics drawn by the processor, as it does when the graphics card can't be used. */
const byProcessor = (drawnBy: string): boolean => /swiftshader|llvmpipe|softpipe|basic render/i.test(drawnBy);
/** How much longer the same work may take before the processor has slowed down, rather than been interrupted for a moment. */
const SLOWED = 1.25;
/** How far apart, as a share, the two times round may be and still agree. */
const AGREE = 0.15;

/** What else to know before believing the figures. */
export function notesOf({ results, drawnBy, onBattery, interrupted, reducedMotion }: Findings): string[] {
  const notes: string[] = [];
  if (byProcessor(drawnBy)) notes.push("The graphics card isn't being used. Update its driver, then run this again.");
  if (onBattery) notes.push("It ran on battery, which slows most laptops. Plug in and run it again to see the difference.");
  const processor = results.flatMap(({ runs }) => runs.map((run) => run.processor));
  if (Math.max(...processor) > Math.min(...processor) * SLOWED) notes.push("The processor's speed changed during the test, so some figures may be low. Let it cool down, close other programs and run it again.");
  else if (results.some(({ runs }) => Math.max(...runs.map(fpsOf)) * (1 - AGREE) > Math.min(...runs.map(fpsOf)))) notes.push("The same scene came out differently the second time. Close other programs and run it again.");
  if (interrupted > 0) notes.push(`The window was left or changed size, so ${interrupted === 1 ? "a scene was" : `${interrupted} scenes were`} measured again.`);
  if (reducedMotion) notes.push("This computer asks for less motion, so a little less was drawn than usual.");
  return notes;
}

const ms = (n: number): string => `${n.toFixed(1)} ms`;
/** Milliseconds of work a second, as a share of all there are. */
const busy = (n: number): string => `${Math.round(n / 10)}% busy`;
function runLine({ speed }: Scene, run: Measurement): string {
  const wanted = speed * 10;
  return [
    `${fpsOf(run).toFixed(1)} frames a second`,
    `slowest 5% over ${ms(slowest(run.frames))}`,
    `longest ${ms(run.frames.reduce((a, b) => Math.max(a, b), 0))}`,
    `game ${busy(run.work)}`,
    `graphics card ${run.card === null ? "not timed" : busy(run.card)}`,
    `clock at ${Math.round((run.ticks / wanted) * 100)}%`,
    `processor check ${ms(run.processor)}`,
  ].join(", ");
}

/** All of it, to send. Nothing in it says whose computer it is. */
export function reportOf(findings: Findings, when: Date): string {
  const { results, computer, drawnBy, onBattery } = findings;
  const lines = linesOf(findings);
  return [
    "EARTHSTAR SPEED TEST",
    when.toISOString().slice(0, 10),
    headline(findings),
    "",
    ...lines.map(({ name, fps, verdict }) => `${name}: ${fps} frames a second, ${verdict.toLowerCase()}`),
    "",
    ...notesOf(findings).map((note) => `Note: ${note}`),
    `Power: ${onBattery === null ? "not known" : onBattery ? "battery" : "plugged in"}`,
    `Drawn by: ${drawnBy}`,
    ...computer,
    "",
    "Each time round:",
    ...results.flatMap(({ scene, runs }) => [scene.name, ...runs.map((run, i) => `  ${i + 1}. ${runLine(scene, run)}`)]),
    "",
  ].join("\n");
}
