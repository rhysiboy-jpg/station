// Camera mode (#342): the player's station in 3D, to look round and take pictures of. This is its page: the
// button that opens it, the panel, and the mouse, touch and keyboard. The game waits, paused, underneath, and
// nothing here changes it. The 3D drawing (view/cameraView.ts) is downloaded the first time it opens.
import { orbitOf, type Station } from "../sim";
import { astronautAdded, astronautAt, astronautMoved, astronautRemoved, astronautSet, astronautTurned, MOST_ASTRONAUTS, POSES, type PoseId } from "../view/cameraAstronauts";
import { cameraPlan, type CameraPlan } from "../view/cameraPlan";
import { earthTurned, firstScene, litFor, PLACES, REAL_STARS, starlight, VIVID_STARS, wentTo, type CameraScene, type Mood, type PlaceId } from "../view/cameraScene";
import type { CameraView } from "../view/cameraView";
import type { EarthDetail } from "../view/earthPictures";
import { exportName } from "./missionPatch";
import { download } from "./saves";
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
const EARTH_STEP = 0.08;
const ASTRONAUT_STEP = 0.02;
const NEARER_STEP = 0.15;
const TURN_STEP = Math.PI / 18;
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
};
type Turn = (scene: CameraScene, v: Viewpoint, plan: CameraPlan) => CameraScene;
/** Changes the chosen astronaut. */
const shift = (by: Parameters<typeof astronautMoved>[2]): Turn => (s, v, plan) => (s.chosen === null ? s : { ...s, astronauts: astronautMoved(s.astronauts, s.chosen, by, v, plan) });
const spin = (by: Parameters<typeof astronautTurned>[2]): Turn => (s) => (s.chosen === null ? s : { ...s, astronauts: astronautTurned(s.astronauts, s.chosen, by) });
const suitUp = (to: Parameters<typeof astronautSet>[2]): Turn => (s) => (s.chosen === null ? s : { ...s, astronauts: astronautSet(s.astronauts, s.chosen, to) });
/** The same for what's round the station. Earth's surface goes the way the arrow points. */
const TURNS: Record<string, Turn> = {
  "earth-left": (s, v) => earthTurned(s, -EARTH_STEP, 0, v.round),
  "earth-right": (s, v) => earthTurned(s, EARTH_STEP, 0, v.round),
  "earth-up": (s, v) => earthTurned(s, 0, EARTH_STEP, v.round),
  "earth-down": (s, v) => earthTurned(s, 0, -EARTH_STEP, v.round),
  "stars-real": (s) => ({ ...s, stars: REAL_STARS }),
  "stars-vivid": (s) => ({ ...s, stars: VIVID_STARS }),
  outlines: (s) => ({ ...s, outlines: !s.outlines }),
  "astronaut-add": (s, v, plan) => {
    const added = astronautAdded(s.astronauts, v, plan);
    return added ? { ...s, astronauts: added.all, chosen: added.id } : s;
  },
  "astronaut-remove": (s) => {
    const left = s.chosen === null ? s.astronauts : astronautRemoved(s.astronauts, s.chosen);
    return { ...s, astronauts: left, chosen: left[left.length - 1]?.id ?? null };
  },
  "astronaut-left": shift({ right: -ASTRONAUT_STEP }),
  "astronaut-right": shift({ right: ASTRONAUT_STEP }),
  "astronaut-up": shift({ up: ASTRONAUT_STEP }),
  "astronaut-down": shift({ up: -ASTRONAUT_STEP }),
  "astronaut-nearer": shift({ nearer: NEARER_STEP }),
  "astronaut-further": shift({ nearer: -NEARER_STEP }),
  "astronaut-turn-left": spin({ round: -TURN_STEP }),
  "astronaut-turn-right": spin({ round: TURN_STEP }),
  "astronaut-lean-back": spin({ lean: TURN_STEP }),
  "astronaut-lean-forward": spin({ lean: -TURN_STEP }),
  "astronaut-tip-left": spin({ tip: -TURN_STEP }),
  "astronaut-tip-right": spin({ tip: TURN_STEP }),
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
  j: "earth-left",
  l: "earth-right",
  i: "earth-up",
  k: "earth-down",
  o: "outlines",
  n: "astronaut-add",
  delete: "astronaut-remove",
  r: "reset",
  h: "hide",
};

export function bindCameraMode(actions: CameraModeActions): CameraMode {
  const layer = document.getElementById("camera-mode") as HTMLElement;
  const panel = document.getElementById("camera-panel") as HTMLElement;
  const loading = document.getElementById("camera-loading") as HTMLElement;
  const opener = document.getElementById("open-camera") as HTMLButtonElement;
  const place = document.getElementById("camera-place") as HTMLSelectElement;
  const drags = document.getElementById("camera-drag") as HTMLSelectElement;
  place.append(new Option("Where your station is", "here"), ...Object.entries(PLACES).map(([id, { name }]) => new Option(name, id)), new Option("Somewhere else", ""));
  const who = document.getElementById("camera-who") as HTMLSelectElement;
  const pose = document.getElementById("camera-pose") as HTMLSelectElement;
  const stripes = document.getElementById("camera-stripes") as HTMLInputElement;
  const chosen = document.getElementById("camera-chosen") as HTMLElement;
  const outlines = document.getElementById("camera-outlines") as HTMLInputElement;
  pose.append(...Object.entries(POSES).map(([id, { name }]) => new Option(name, id)));
  /** Each slider: what it shows of the scene, in whole numbers for the player, and what it changes. */
  const sliders: { id: string; shows(scene: CameraScene): number; sets(scene: CameraScene, n: number): CameraScene }[] = [
    { id: "camera-sun-height", shows: (s) => (s.sun.height * 180) / Math.PI, sets: (s, n) => ({ ...s, sun: { ...s.sun, height: (n * Math.PI) / 180 } }) },
    { id: "camera-sun-round", shows: (s) => (s.sun.round * 180) / Math.PI, sets: (s, n) => ({ ...s, sun: { ...s.sun, round: (n * Math.PI) / 180 } }) },
    { id: "camera-stars", shows: (s) => starlight(s) * 100, sets: (s, n) => ({ ...s, stars: { ...s.stars, brightness: n / 100 } }) },
    { id: "camera-nebula", shows: (s) => s.stars.nebula * 100, sets: (s, n) => ({ ...s, stars: { ...s.stars, nebula: n / 100 } }) },
    { id: "camera-hue", shows: (s) => s.stars.hue * 100, sets: (s, n) => ({ ...s, stars: { ...s.stars, hue: n / 100 } }) },
  ];
  const slider = (id: string) => document.getElementById(id) as HTMLInputElement;
  // Chosen by turning Earth, never from the list.
  place.options[place.options.length - 1]!.hidden = true;
  let open: { station: Station; plan: CameraPlan; at: Viewpoint; scene: CameraScene; view: CameraView | null; canvas: HTMLCanvasElement } | null = null;
  let frame = 0;
  /** The panel is out of the way, for the whole picture. */
  let bare = false;
  let hint = 0;
  /** Each finger or button down on the picture: whether it moves the camera, not turns it, and the astronaut it has hold of. */
  const pointers = new Map<number, { x: number; y: number; moves: boolean; holds?: number; still: boolean }>();

  /** Draws the picture once in the next frame, however many moves came since the last. */
  const draw = (): void => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      // Without the panel, nothing in the picture is marked either.
      open?.view?.show(open.at, bare ? { ...open.scene, chosen: null } : open.scene);
    });
  };
  const go = (move: Move): void => {
    if (!open) return;
    open.at = move(open.at, open.plan);
    draw();
  };
  /** Shows the scene's settings in the panel. */
  const settle = (scene: CameraScene): void => {
    place.value = scene.place ?? "";
    for (const { id, shows } of sliders) slider(id).value = String(Math.round(shows(scene)));
    outlines.checked = scene.outlines;
    const now = scene.astronauts.find((a) => a.id === scene.chosen);
    chosen.hidden = !now;
    (panel.querySelector('[data-camera="astronaut-add"]') as HTMLButtonElement).disabled = scene.astronauts.length >= MOST_ASTRONAUTS;
    (panel.querySelector('[data-camera="astronaut-remove"]') as HTMLButtonElement).disabled = !now;
    if (!now) return;
    who.replaceChildren(...scene.astronauts.map((a) => new Option(`Astronaut ${a.id}`, String(a.id), false, a === now)));
    pose.value = now.pose;
    stripes.checked = now.striped;
  };
  const turn = (change: Turn): void => {
    if (!open) return;
    open.scene = change(open.scene, open.at, open.plan);
    settle(open.scene);
    draw();
  };
  /** Does what a button or key is for; false if it's for nothing. */
  const act = (id: string | undefined): boolean => {
    if (id === "hide") hide(true);
    else if (id === "save") void save();
    else if (id === "reset") go((_, plan) => firstView(plan, open?.station.orbit));
    else if (id && MOVES[id]) go(MOVES[id]);
    else if (id && TURNS[id]) turn(TURNS[id]);
    else return false;
    return true;
  };

  /** Takes the panel away, or brings it back. */
  function hide(away: boolean): void {
    if (!open || bare === away) return;
    bare = away;
    panel.hidden = away;
    clearTimeout(hint);
    if (away) {
      // Said for a moment, then gone from the picture too.
      loading.textContent = "Click, tap or press a key to bring the panel back.";
      loading.hidden = false;
      hint = window.setTimeout(() => (loading.hidden = true), 2500);
    } else {
      if (layer.dataset.earth) loading.hidden = true;
      (panel.querySelector('[data-camera="hide"]') as HTMLButtonElement).focus();
    }
    draw();
  }

  async function save(): Promise<void> {
    if (!open?.view) return;
    const { view, at, scene, station } = open;
    try {
      download(await view.picture(at, scene), exportName(station.mission, orbitOf(station).orbit, "png"));
    } catch (error) {
      console.error(error);
      loading.textContent = "The picture couldn't be saved.";
      loading.hidden = false;
      hint = window.setTimeout(() => (loading.hidden = true), 5000);
    }
  }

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
    const mine = { station, plan, at: firstView(plan, station.orbit), scene: firstScene(station), view: null as CameraView | null, canvas };
    open = mine;
    settle(mine.scene);
    drags.value = "camera";
    loading.textContent = "Loading camera mode…";
    loading.hidden = false;
    layer.hidden = false;
    delete layer.dataset.earth;
    // Everything else on the page waits: no clicks, no Tab into it.
    for (const other of document.body.children) if (other !== layer && other instanceof HTMLElement) other.inert = true;
    (panel.querySelector("button") as HTMLButtonElement).focus();
    /** It can't go on: back to the game, which says why. */
    const giveUp = (why: string): void => {
      if (open !== mine) return;
      close();
      actions.say(`${why} The game carries on.`, true);
    };
    // Too much for the graphics card, or the computer slept: the picture has gone for good.
    canvas.addEventListener("webglcontextlost", () => giveUp("Camera mode had to close, as the graphics card stopped drawing it."));
    let openCameraView: (typeof import("../view/cameraView"))["openCameraView"];
    try {
      ({ openCameraView } = await import("../view/cameraView"));
    } catch (error) {
      console.error(error);
      // Not "try again": some browsers never ask twice for code that didn't come until the page reloads (Chrome 153, for one).
      return giveUp("Camera mode couldn't be downloaded. Check your connection, then reload the page.");
    }
    if (open !== mine) return;
    try {
      mine.view = openCameraView(canvas, plan, station.orbit, actions.earthDetail());
      draw();
      loading.textContent = "Loading Earth…";
      await mine.view.earth;
      if (open !== mine) return;
      if (!bare) loading.hidden = true;
      layer.dataset.earth = "ready";
    } catch (error) {
      console.error(error);
      giveUp("Camera mode couldn't start on this device.");
    }
  }

  function close(): void {
    if (!open) return;
    open.view?.close();
    open.canvas.remove();
    open = null;
    clearTimeout(hint);
    bare = panel.hidden = false;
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
    else act(id);
    const mood = (e.target as Element).closest<HTMLButtonElement>("[data-light]")?.dataset.light as Mood | undefined;
    if (mood && open) turn((s, v) => ({ ...s, sun: litFor(mood, open!.station, v.round) }));
  });

  place.addEventListener("change", () => {
    const { station } = open ?? {};
    if (station && place.value) turn((s, v) => wentTo(s, place.value as PlaceId | "here", station, v));
  });

  outlines.addEventListener("change", () => turn(TURNS.outlines!));
  who.addEventListener("change", () => turn((s) => ({ ...s, chosen: Number(who.value) })));
  pose.addEventListener("change", () => turn(suitUp({ pose: pose.value as PoseId })));
  stripes.addEventListener("change", () => turn(suitUp({ striped: stripes.checked })));

  for (const { id, sets } of sliders) slider(id).addEventListener("input", () => turn((s) => sets(s, Number(slider(id).value))));

  // The game's own keys rest while it's open: this hears every key first.
  window.addEventListener(
    "keydown",
    (e) => {
      if (!open) return;
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (bare) {
        // Not the keys a computer's own screenshots are taken with.
        if (!["Shift", "Control", "Alt", "Meta", "PrintScreen"].includes(e.key)) {
          e.preventDefault();
          hide(false);
        }
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "escape") return close();
      // A list or a slider keeps its own keys.
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      if (act(KEYS[key])) e.preventDefault();
    },
    true,
  );

  // Drag an astronaut to move them. Drag anywhere else to look round; with the right or middle button, or Shift, to move. Two fingers move, zoom and tilt.
  const onPicture = (e: Event): boolean => e.target === open?.canvas;
  layer.addEventListener("pointerdown", (e) => {
    if (!onPicture(e) || !open) return;
    const { canvas, scene, at, plan } = open;
    canvas.setPointerCapture(e.pointerId);
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const moves = e.button !== 0 || e.shiftKey;
    // A finger is wider than a pointer.
    const held = bare || moves || pointers.size > 0 ? undefined : astronautAt(scene.astronauts, (e.clientX - left - width / 2) / height, -(e.clientY - top - height / 2) / height, at, plan, (e.pointerType === "touch" ? 24 : 12) / height);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, moves, still: true, ...(held ? { holds: held.id } : {}) });
    if (held) turn((s) => ({ ...s, chosen: held.id }));
  });
  layer.addEventListener("pointermove", (e) => {
    const was = pointers.get(e.pointerId);
    if (!was || !open) return;
    const height = open.canvas.clientHeight || 1;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    // A click wobbles a little.
    if (was.still && Math.hypot(dx, dy) < 4) return;
    const now = { ...was, x: e.clientX, y: e.clientY, still: false };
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
    } else if (was.holds !== undefined) turn(shift({ right: dx / height, up: -dy / height }));
    else if (drags.value === "earth" && !was.moves) turn((s, v) => earthTurned(s, dx / height, -dy / height, v.round));
    else if (was.moves) go((v, plan) => moved(v, -dx / height, dy / height, plan));
    else go((v, plan) => lookedRound(v, (-dx / height) * DRAG_ROUND, (dy / height) * DRAG_ROUND, plan));
  });
  layer.addEventListener("pointerup", (e) => {
    const was = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (bare && was?.still) hide(false);
  });
  layer.addEventListener("pointercancel", (e) => void pointers.delete(e.pointerId));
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
