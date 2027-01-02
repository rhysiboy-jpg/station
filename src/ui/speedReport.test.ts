import { describe, expect, it } from "vitest";
import { headline, linesOf, notesOf, reportOf, SCENES, verdictOf, type Findings, type Measurement } from "./speedReport";

const run = (fps: number, more: Partial<Measurement> = {}): Measurement => ({ frames: Array.from({ length: fps * 5 }, () => 1000 / fps), work: 400, card: 500, ticks: 100, processor: 10, ...more });
/** Each scene at these frame rates, the same both times round. */
const found = (fps: number[], more: Partial<Findings> = {}): Findings => ({
  results: SCENES.map((scene, i) => ({ scene, runs: [run(fps[i]!), run(fps[i]!)] })),
  computer: ["Processor: A test processor, 8 threads"],
  drawnBy: "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)",
  onBattery: false,
  interrupted: 0,
  reducedMotion: false,
  ...more,
});

describe("the speed test's findings (#417)", () => {
  it("calls a scene smooth, playable or too slow by its frames a second", () => {
    expect([60, 50, 49, 30, 29, 0].map(verdictOf)).toEqual(["Smooth", "Smooth", "Playable", "Playable", "Too slow", "Too slow"]);
  });

  it("sums up by what an ordinary screen shows: 4K doesn't count against it", () => {
    expect(headline(found([60, 60, 55, 12]))).toBe("Earthstar runs smoothly on this computer");
    expect(headline(found([60, 60, 35, 12]))).toBe("Earthstar is playable on this computer, but not always smooth");
    expect(headline(found([60, 40, 20, 12]))).toBe("Earthstar runs on this computer, but large stations are too slow");
    expect(headline(found([20, 15, 9, 3]))).toBe("Earthstar is too slow on this computer");
  });

  it("takes both times round together", () => {
    const findings = found([60, 60, 60, 60]);
    findings.results[2]!.runs = [run(60), run(40)];
    expect(linesOf(findings)[2]).toEqual({ name: "Large station, 10×", fps: 50, verdict: "Smooth" });
  });

  it("has nothing to add to a clean run", () => expect(notesOf(found([60, 60, 60, 60]))).toEqual([]));

  it("says what may have spoiled one", () => {
    expect(notesOf(found([60, 60, 60, 60], { onBattery: true }))).toEqual([expect.stringContaining("on battery")]);
    expect(notesOf(found([9, 9, 9, 9], { drawnBy: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))" }))).toEqual([expect.stringContaining("graphics card isn't being used")]);
    expect(notesOf(found([60, 60, 60, 60], { interrupted: 2 }))).toEqual([expect.stringContaining("2 scenes were measured again")]);
    const slowed = found([60, 60, 60, 60]);
    slowed.results[0]!.runs[1] = run(40, { processor: 16 });
    // The processor explains the difference between the two times, so that isn't said as well.
    expect(notesOf(slowed)).toEqual([expect.stringContaining("processor's speed changed")]);
    const uneven = found([60, 60, 60, 60]);
    uneven.results[0]!.runs[1] = run(40);
    expect(notesOf(uneven)).toEqual([expect.stringContaining("came out differently")]);
  });

  it("reports every figure, and a card that can't be timed", () => {
    const findings = found([60, 60, 55, 30], { onBattery: null });
    findings.results[3]!.runs[1] = run(30, { card: null, ticks: 80 });
    const report = reportOf(findings, new Date("2027-01-02T12:00:00Z"));
    expect(report).toContain("Large station, 10×: 55 frames a second, smooth");
    expect(report).toContain("Drawn by: ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)\nProcessor: A test processor, 8 threads");
    expect(report).toContain("Power: not known");
    expect(report).toContain("  2. 30.0 frames a second, slowest 5% over 33.3 ms, longest 33.3 ms, game 40% busy, graphics card not timed, clock at 80%, processor check 10.0 ms");
  });

  it("copes with a scene that drew nothing", () => {
    const findings = found([60, 60, 60, 60]);
    findings.results[0]!.runs = [run(60, { frames: [] }), run(60, { frames: [] })];
    expect(linesOf(findings)[0]).toMatchObject({ fps: 0, verdict: "Too slow" });
    expect(reportOf(findings, new Date())).not.toMatch(/NaN|Infinity/);
  });
});
