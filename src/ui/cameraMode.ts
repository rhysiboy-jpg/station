// Camera mode (#342): the player's station in 3D, to look round and take pictures of. This is its page: the
// button that opens it, the panel, and the mouse, touch and keyboard. The game waits, paused, underneath, and
// nothing here changes it. The 3D drawing (view/cameraView.ts) is downloaded the first time it opens.
import { TICKS_PER_ORBIT, type Station } from "../sim";
import { cameraPlan, type CameraPlan } from "../view/cameraPlan";
import type { CameraView } from "../view/cameraView";
import type { EarthDetail } from "../view/earthPictures";
import { firstView, lookedRound, moved, tilted, zoomed, type Viewpoint } from "../view/viewpoint";

export interface CameraModeActions {
  current(): Station;
  earthDetail(): EarthDetail;
  /** Why it can't open now, in words, or null if it can. */
  refusal(): string | null;
  /** It's opening: the game pauses and stops drawing. */
  opened(): void;
  /** It has closed: the game goes on as it was. */
  closed(): void;
  say(text: string, bad?: boolean): void;
}

export interface CameraMode {
  isOpen(): boolean;
}

/** One press of a key or button. */
const LOOK_STEP = Math.PI / 36;
const MOVE_STEP = 0.05;
const ZOOM_STEP = 1.15;
const TILT_STEP = Math.PI / 60;
/** How far a drag across the whole height of the picture looks round. */
const DRAG_ROUND = Math.PI;

type Move = (v: Viewpoint, plan: CameraPlan) => Viewpoint;
/** What each button does; the keys do the same. */
const MOVES: Record<string, Move> = {
  "look-left": (v, plan) => lookedRound(v, -LOOK_STEP, 0, plan),
  "look-right": (v, plan) => lookedRound(v, LOOK_STEP, 0, plan),
  "look-up": (v, plan) => lookedRound(v, 0, LOOK_STEP, plan),
  "look-down": (v, plan) => lookedRound(v, 0, -LOOK_STEP, plan),
  "move-left": (v, plan) => moved(v, -MOVE_STEP, 0, plan),
  "move-right": (v, plan) => moved(v, MOVE_STEP, 0, plan),
  "move-up": (v, plan) => moved(v, 0, MOVE_STEP, plan),
  "move-down": (v, plan) => moved(v, 0, -MOVE_STEP, plan),
  "zoom-in": (v, plan) => zoomed(v, ZOOM_STEP, plan),
  "zoom-out": (v, plan) => zoomed(v, 1 / ZOOM_STEP, plan),
  "tilt-left": (v, plan) => tilted(v, -TILT_STEP, plan),
  "tilt-right": (v, plan) => tilted(v, TILT_STEP, plan),
  reset: (_, plan) => firstView(plan),
};
const KEYS: Record<string, string> = {
  arrowleft: "look-left",
  arrowright: "look-right",
  arrowup: "look-up",
  arrowdown: "look-down",
  a: "move-left",
  d: "move-right",
  w: "move-up",
  s: "move-down",
  "+": "zoom-in",
  "=": "zoom-in",
  "-": "zoom-out",
  _: "zoom-out",
  q: "tilt-left",
  e: "tilt-right",
  r: "reset",
};

export function bindCameraMode(actions: CameraModeActions): CameraMode {
  const layer = document.getElementById("camera-mode") as HTMLElement;
  const panel = document.getElementById("camera-panel") as HTMLElement;
  const loading = document.getElementById("camera-loading") as HTMLElement;
  const opener = document.getElementById("open-camera") as HTMLButtonElement;
  let open: { plan: CameraPlan; at: Viewpoint; view: CameraView | null; canvas: HTMLCanvasElement } | null = null;
  let frame = 0;
  const pointers = new Map<number, { x: number; y: number; moves: boolean }>();

  /** Draws the picture once in the next frame, however many moves came since the last. */
  const draw = (): void => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      open?.view?.show(open.at);
    });
  };
  const go = (move: Move): void => {
    if (!open) return;
    open.at = move(open.at, open.plan);
    draw();
  };

  async function start(): Promise<void> {
    if (open) return;
    const why = actions.refusal();
    if (why) return actions.say(`Can't open camera mode: ${why}`, true);
    actions.opened();
    const station = actions.current();
    const plan = cameraPlan(station);
    // A canvas of its own each time: closing gives its graphics memory back for good.
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Your station in 3D, above Earth");
    layer.prepend(canvas);
    const mine = { plan, at: firstView(plan), view: null as CameraView | null, canvas };
    open = mine;
    loading.textContent = "Loading camera mode…";
    loading.hidden = false;
    layer.hidden = false;
    delete layer.dataset.earth;
    // Everything else on the page waits: no clicks, no Tab into it.
    for (const other of document.body.children) if (other !== layer && other instanceof HTMLElement) other.inert = true;
    (panel.querySelector("button") as HTMLButtonElement).focus();
    try {
      const { openCameraView } = await import("../view/cameraView");
      if (open !== mine) return;
      mine.view = openCameraView(canvas, plan, { orbit: station.orbit, orbits: station.tick / TICKS_PER_ORBIT }, actions.earthDetail());
      draw();
      loading.textContent = "Loading Earth…";
      await mine.view.earth;
      if (open !== mine) return;
      loading.hidden = true;
      layer.dataset.earth = "ready";
    } catch (error) {
      console.error(error);
      if (open !== mine) return;
      close();
      actions.say("Camera mode couldn't start on this device. The game carries on.", true);
    }
  }

  function close(): void {
    if (!open) return;
    open.view?.close();
    open.canvas.remove();
    open = null;
    pointers.clear();
    layer.hidden = true;
    for (const other of document.body.children) if (other instanceof HTMLElement) other.inert = false;
    actions.closed();
    opener.focus();
  }

  opener.addEventListener("click", () => void start());
  panel.addEventListener("click", (e) => {
    const id = (e.target as Element).closest<HTMLButtonElement>("[data-camera]")?.dataset.camera;
    if (id === "close") close();
    else if (id && MOVES[id]) go(MOVES[id]);
  });

  // The game's own keys rest while it's open: this hears every key first.
  window.addEventListener(
    "keydown",
    (e) => {
      if (!open) return;
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "escape") return close();
      const move = MOVES[KEYS[key] ?? ""];
      if (!move) return;
      e.preventDefault();
      go(move);
    },
    true,
  );

  // Drag to look round; with the right or middle button, or Shift, to move. Two fingers move, zoom and tilt.
  const onPicture = (e: Event): boolean => e.target === open?.canvas;
  layer.addEventListener("pointerdown", (e) => {
    if (!onPicture(e)) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, moves: e.button !== 0 || e.shiftKey });
  });
  layer.addEventListener("pointermove", (e) => {
    const was = pointers.get(e.pointerId);
    if (!was || !open) return;
    const height = open.canvas.clientHeight || 1;
    const now = { ...was, x: e.clientX, y: e.clientY };
    const [dx, dy] = [now.x - was.x, now.y - was.y];
    pointers.set(e.pointerId, now);
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const [before, after] = [was, now].map((p) => ({ far: Math.hypot(p.x - other.x, p.y - other.y), angle: Math.atan2(p.y - other.y, p.x - other.x) })) as [{ far: number; angle: number }, { far: number; angle: number }];
      const turn = Math.atan2(Math.sin(after.angle - before.angle), Math.cos(after.angle - before.angle));
      go((v, plan) => {
        // The point between the fingers moves half as far as the one that moved.
        const next = moved(v, -dx / 2 / height, dy / 2 / height, plan);
        const nearer = before.far > 0 && after.far > 0 ? zoomed(next, after.far / before.far, plan) : next;
        // The picture turns with the fingers, so the camera turns the other way.
        return tilted(nearer, -turn, plan);
      });
    } else if (was.moves) go((v, plan) => moved(v, -dx / height, dy / height, plan));
    else go((v, plan) => lookedRound(v, (-dx / height) * DRAG_ROUND, (dy / height) * DRAG_ROUND, plan));
  });
  for (const over of ["pointerup", "pointercancel"] as const) layer.addEventListener(over, (e) => void pointers.delete(e.pointerId));
  layer.addEventListener("contextmenu", (e) => onPicture(e) && e.preventDefault());
  layer.addEventListener(
    "wheel",
    (e) => {
      if (!onPicture(e)) return;
      e.preventDefault();
      go((v, plan) => zoomed(v, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.03 : 0.0012)), plan));
    },
    { passive: false },
  );
  window.addEventListener("resize", () => open?.view?.resize());

  return { isOpen: () => open !== null };
}
