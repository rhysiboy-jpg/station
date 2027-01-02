import { describe, expect, it } from "vitest";
import { createMeter } from "./frameMeter";

/** A graphics card whose every frame takes `each` milliseconds, and which answers `late` frames later. */
function fakeCard(each: number, late: number) {
  const card = { begun: 0, ended: 0, deleted: 0, disjoint: false };
  const gl = {
    QUERY_RESULT_AVAILABLE: 1,
    QUERY_RESULT: 2,
    getExtension: () => ({ TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 }),
    getParameter: () => card.disjoint,
    createQuery: () => ({ at: card.begun }),
    beginQuery: () => void card.begun++,
    endQuery: () => void card.ended++,
    deleteQuery: () => void card.deleted++,
    getQueryParameter: (query: { at: number }, what: number) => (what === 1 ? card.begun - query.at > late : each * 1e6),
  };
  return { card, gl: gl as unknown as WebGL2RenderingContext };
}

describe("timing frames (#417)", () => {
  it("works out the card's time over them all, counting those it hasn't answered for yet", () => {
    const meter = createMeter();
    const { card, gl } = fakeCard(8, 3);
    meter.start();
    for (let i = 0; i < 60; i++) meter.timed(gl, () => undefined);
    expect(meter.over(1000).card).toBeCloseTo(480);
    expect(card.begun).toBe(card.ended);
    meter.stop();
    expect(card.deleted).toBe(60);
  });

  it("leaves out what was being timed when the card was interrupted", () => {
    const meter = createMeter();
    const { card, gl } = fakeCard(8, 3);
    meter.start();
    for (let i = 0; i < 30; i++) {
      card.disjoint = i === 10;
      meter.timed(gl, () => undefined);
    }
    expect(meter.over(1000).card).toBeCloseTo(240);
  });

  it("only draws, when nothing is being measured", () => {
    const { card, gl } = fakeCard(8, 3);
    let drawn = 0;
    createMeter().timed(gl, () => void drawn++);
    expect([drawn, card.begun]).toEqual([1, 0]);
  });

  it("says so when the card can't be timed, and ends the timing of a frame that fails", () => {
    const meter = createMeter();
    meter.start();
    meter.timed(undefined, () => undefined);
    expect(meter.over(1000).card).toBeNull();
    const { card, gl } = fakeCard(8, 3);
    expect(() => meter.timed(gl, () => { throw new Error("no"); })).toThrow("no");
    expect(card.ended).toBe(1);
  });
});
