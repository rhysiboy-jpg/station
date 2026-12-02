// What pointer presses and movement mean on the station view (#118): a click,
// a pan or a pinch-zoom, for mouse, pen and touch alike.
//
// - Left button, pen or one finger: released within a few pixels of where it
//   went down, a click; moved further, a pan (and no click).
// - Right button: a click cancels (what's being placed); a drag pans.
// - Middle button: a drag pans.
// - Two fingers: pinch to zoom about the point between them, and pan as that
//   point moves. Nothing clicks until every finger has lifted.
// Pure: no DOM, so it's tested directly.

export interface PointerInput {
  type: "down" | "move" | "up" | "cancel";
  id: number;
  pointerType: string;
  /** The button pressed (0 left, 1 middle, 2 right); ignored on moves. */
  button: number;
  /** Position within the view, in CSS pixels. */
  x: number;
  y: number;
}

export type GestureAction =
  | { kind: "click"; x: number; y: number }
  | { kind: "cancel" }
  | { kind: "pan"; dx: number; dy: number }
  /** Zoom by this factor, keeping the point (x, y) where it is. */
  | { kind: "zoom"; factor: number; x: number; y: number };

export interface Gestures {
  handle(input: PointerInput): GestureAction[];
  /** Whether the current press has become a drag or pinch. */
  dragging(): boolean;
}

/** How far, in CSS pixels, a press may move and still be a click. */
export const DRAG_THRESHOLD = 4;

interface Press {
  button: number;
  start: { x: number; y: number };
  last: { x: number; y: number };
}

export function gestures(threshold = DRAG_THRESHOLD): Gestures {
  const presses = new Map<number, Press>();
  /** The press became a drag, or more than one pointer joined it: no click on release. */
  let moved = false;
  let pinch: { mid: { x: number; y: number }; distance: number } | null = null;

  const pair = () => {
    const [a, b] = [...presses.values()];
    if (!a || !b) return null;
    return {
      mid: { x: (a.last.x + b.last.x) / 2, y: (a.last.y + b.last.y) / 2 },
      distance: Math.hypot(a.last.x - b.last.x, a.last.y - b.last.y),
    };
  };

  return {
    dragging: () => moved,
    handle(input) {
      const at = { x: input.x, y: input.y };
      if (input.type === "down") {
        presses.set(input.id, { button: input.button, start: at, last: at });
        if (presses.size >= 2) {
          moved = true;
          pinch = pair();
        }
        return [];
      }
      const press = presses.get(input.id);
      if (!press) return [];

      if (input.type === "move") {
        const before = press.last;
        press.last = at;
        if (presses.size >= 2) {
          const now = pair();
          if (!now || !pinch) return [];
          const actions: GestureAction[] = [];
          const dx = now.mid.x - pinch.mid.x;
          const dy = now.mid.y - pinch.mid.y;
          if (dx !== 0 || dy !== 0) actions.push({ kind: "pan", dx, dy });
          if (pinch.distance > 0 && now.distance > 0 && now.distance !== pinch.distance) {
            actions.push({ kind: "zoom", factor: now.distance / pinch.distance, x: now.mid.x, y: now.mid.y });
          }
          pinch = now;
          return actions;
        }
        if (!moved && Math.hypot(at.x - press.start.x, at.y - press.start.y) <= threshold) return [];
        // Past the threshold: pan from where the press began, so the view keeps up with the pointer.
        const from = moved ? before : press.start;
        moved = true;
        return [{ kind: "pan", dx: at.x - from.x, dy: at.y - from.y }];
      }

      // Up or cancel.
      presses.delete(input.id);
      const wasClick = !moved && input.type === "up" && presses.size === 0;
      if (presses.size < 2) pinch = null;
      if (presses.size === 0) moved = false;
      if (!wasClick) return [];
      if (press.button === 0) return [{ kind: "click", x: at.x, y: at.y }];
      if (press.button === 2) return [{ kind: "cancel" }];
      return [];
    },
  };
}
