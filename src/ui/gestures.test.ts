// Touch and left-drag (#118): pointer events in, what they mean out.
import { describe, expect, it } from "vitest";
import { gestures, type GestureAction, type PointerInput } from "./gestures";

const mouse = (type: PointerInput["type"], x: number, y: number, button = 0): PointerInput => ({ type, id: 1, pointerType: "mouse", button, x, y });
const finger = (type: PointerInput["type"], id: number, x: number, y: number): PointerInput => ({ type, id, pointerType: "touch", button: 0, x, y });

/** Feeds events in order and gathers every action. */
const run = (events: PointerInput[]): GestureAction[] => {
  const g = gestures();
  return events.flatMap((e) => g.handle(e));
};

describe("pointer gestures", () => {
  it("a left click without dragging is a click where it was released", () => {
    expect(run([mouse("down", 100, 100), mouse("move", 102, 101), mouse("up", 102, 101)])).toEqual([{ kind: "click", x: 102, y: 101 }]);
  });

  it("a left drag past a few pixels pans, and clicks nothing", () => {
    const actions = run([mouse("down", 100, 100), mouse("move", 110, 100), mouse("move", 130, 90), mouse("up", 130, 90)]);
    expect(actions).toEqual([
      { kind: "pan", dx: 10, dy: 0 },
      { kind: "pan", dx: 20, dy: -10 },
    ]);
  });

  it("panning starts from where the drag began, so nothing is lost below the threshold", () => {
    const actions = run([mouse("down", 0, 0), mouse("move", 3, 0), mouse("move", 8, 0)]);
    expect(actions).toEqual([{ kind: "pan", dx: 8, dy: 0 }]);
  });

  it("a right-click without dragging cancels; a right-drag pans", () => {
    expect(run([mouse("down", 0, 0, 2), mouse("up", 1, 0, 2)])).toEqual([{ kind: "cancel" }]);
    expect(run([mouse("down", 0, 0, 2), mouse("move", 20, 0, 2), mouse("up", 20, 0, 2)])).toEqual([{ kind: "pan", dx: 20, dy: 0 }]);
  });

  it("a middle-drag pans and a middle-click does nothing", () => {
    expect(run([mouse("down", 0, 0, 1), mouse("up", 0, 0, 1)])).toEqual([]);
    expect(run([mouse("down", 0, 0, 1), mouse("move", 0, 9, 1)])).toEqual([{ kind: "pan", dx: 0, dy: 9 }]);
  });

  it("moving the mouse with no button down does nothing", () => {
    expect(run([mouse("move", 0, 0), mouse("move", 50, 50)])).toEqual([]);
  });

  it("a tap is a click", () => {
    expect(run([finger("down", 7, 40, 40), finger("up", 7, 41, 40)])).toEqual([{ kind: "click", x: 41, y: 40 }]);
  });

  it("one finger dragging pans", () => {
    expect(run([finger("down", 7, 40, 40), finger("move", 7, 40, 70), finger("up", 7, 40, 70)])).toEqual([{ kind: "pan", dx: 0, dy: 30 }]);
  });

  it("two fingers pinch to zoom about the point between them, and pan with it", () => {
    const actions = run([
      finger("down", 1, 100, 100),
      finger("down", 2, 200, 100),
      // Fingers spread to twice the distance, about the same midpoint.
      finger("move", 2, 250, 100),
      finger("move", 1, 50, 100),
    ]);
    const zooms = actions.filter((a) => a.kind === "zoom");
    const total = zooms.reduce((f, a) => f * (a.kind === "zoom" ? a.factor : 1), 1);
    expect(total).toBeCloseTo(2);
    const last = zooms[zooms.length - 1];
    expect(last).toMatchObject({ x: 150, y: 100 });
  });

  it("two fingers moving together pan", () => {
    const actions = run([finger("down", 1, 100, 100), finger("down", 2, 200, 100), finger("move", 1, 100, 140), finger("move", 2, 200, 140)]);
    const pan = actions.filter((a) => a.kind === "pan").reduce((sum, a) => sum + (a.kind === "pan" ? a.dy : 0), 0);
    expect(pan).toBeCloseTo(40);
  });

  it("lifting fingers after a pinch clicks nothing, and the next tap clicks again", () => {
    const g = gestures();
    const actions = [
      finger("down", 1, 100, 100),
      finger("down", 2, 200, 100),
      finger("move", 2, 260, 100),
      finger("up", 2, 260, 100),
      finger("move", 1, 101, 100),
      finger("up", 1, 101, 100),
    ].flatMap((e) => g.handle(e));
    expect(actions.some((a) => a.kind === "click")).toBe(false);
    expect([finger("down", 3, 10, 10), finger("up", 3, 10, 10)].flatMap((e) => g.handle(e))).toEqual([{ kind: "click", x: 10, y: 10 }]);
  });

  it("a cancelled pointer clicks nothing", () => {
    expect(run([finger("down", 1, 0, 0), finger("cancel", 1, 0, 0)])).toEqual([]);
  });

  it("says when it's dragging, so a drag mid-placement never places", () => {
    const g = gestures();
    g.handle(mouse("down", 0, 0));
    expect(g.dragging()).toBe(false);
    g.handle(mouse("move", 30, 0));
    expect(g.dragging()).toBe(true);
    expect(g.handle(mouse("up", 30, 0))).toEqual([]);
    expect(g.dragging()).toBe(false);
  });
});
