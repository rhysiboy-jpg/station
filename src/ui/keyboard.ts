// Keyboard shortcuts, as one table from key to action.
import type { ModuleTypeId } from "../sim";
import { OVERLAYS, type OverlayKind } from "../view/overlays";
import { BUILDABLE_MODULES, moduleKey } from "./buildPanel";

export interface KeyboardActions {
  /** Whether the game is being played: with a screen open over it (#356), its keys do nothing. */
  playing(): boolean;
  undo(): void;
  togglePause(): void;
  /** Skip to next (#205), or stop skipping. */
  skipToNext(): void;
  rotate(): void;
  toggleOverlay(kind: OverlayKind): void;
  toggleRemove(): void;
  /** Select the next module (+1) or the one before (-1), reading across and then down (#330). */
  selectModule(step: 1 | -1): void;
  cancel(): void;
  pickModule(id: ModuleTypeId): void;
  /** Pan by whole steps: x right, y down. */
  pan(dx: number, dy: number): void;
  /** Zoom in (+1) or out (-1) a step about the centre of the view, or fit the whole station. */
  zoom(step: 1 | -1): void;
  fit(): void;
  /** Something changed that needs a redraw. */
  changed(): void;
}

export function bindKeyboard(actions: KeyboardActions): void {
  // The number keys pick modules in the build palette's order.
  const keys: Record<string, () => void> = {
    " ": actions.togglePause,
    n: actions.skipToNext,
    r: actions.rotate,
    x: actions.toggleRemove,
    delete: actions.toggleRemove,
    escape: actions.cancel,
    "]": () => actions.selectModule(1),
    "[": () => actions.selectModule(-1),
    arrowleft: () => actions.pan(-1, 0),
    a: () => actions.pan(-1, 0),
    arrowright: () => actions.pan(1, 0),
    d: () => actions.pan(1, 0),
    arrowup: () => actions.pan(0, -1),
    w: () => actions.pan(0, -1),
    arrowdown: () => actions.pan(0, 1),
    s: () => actions.pan(0, 1),
    "+": () => actions.zoom(1),
    "=": () => actions.zoom(1),
    "-": () => actions.zoom(-1),
    _: () => actions.zoom(-1),
    f: actions.fit,
  };
  for (const { kind, key } of OVERLAYS) keys[key] = () => actions.toggleOverlay(kind);
  for (const id of BUILDABLE_MODULES) {
    const key = moduleKey(id);
    if (key) keys[key] = () => actions.pickModule(id);
  }

  window.addEventListener("keydown", (e) => {
    if (!actions.playing() || e.defaultPrevented) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === "z") {
      e.preventDefault();
      actions.undo();
      return;
    }
    const action = keys[key];
    if (!action || e.ctrlKey || e.metaKey || e.altKey) return;
    // Space on a focused button presses that button (#225), not the clock; the speed controls are the clock's own.
    if (key === " " && e.target instanceof HTMLButtonElement && !e.target.matches("[data-speed], #skip-next")) return;
    if (key === " ") e.preventDefault();
    action();
    actions.changed();
  });
}
