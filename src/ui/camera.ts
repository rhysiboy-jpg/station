// The map's camera (#229): where grid (0, 0) sits from the centre of the view, and the zoom, kept across a
// reload. Zooming keeps the point under the pointer still; Fit frames the whole station.
import { CELL } from "../view/stationView";
import type { GridCell } from "../sim";
import { readStored, writeStored } from "./browserStore";

/** Zoom limits, the step per key, and where labels fade out (they're gone by ZOOM_LABELS_GONE). */
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 2;
const ZOOM_STEP = 1.25;
const ZOOM_LABELS_FULL = 0.6;
const ZOOM_LABELS_GONE = 0.5;
const ZOOM_KEY = "orbitwright.zoom";
/** How far an arrow key pans, in grid pixels. */
const PAN_STEP = CELL * 2;

function savedZoom(): number {
  const saved = Number(readStored(ZOOM_KEY));
  return saved >= ZOOM_MIN && saved <= ZOOM_MAX ? saved : 1;
}

const saveZoom = (zoom: number) => writeStored(ZOOM_KEY, String(zoom));

export interface Camera {
  /** Screen offset of grid cell (0, 0)'s corner from the centre of the view. */
  x: number;
  y: number;
  /** 1 is a cell at CELL pixels. */
  readonly zoom: number;
  /** How much the module labels show at this zoom, 0 to 1. */
  labels(): number;
  /** Zooms to a level, keeping the grid point under `at` (pixels in the view; its centre if null) where it is. */
  zoomAt(at: { x: number; y: number } | null, to: number): void;
  /** A zoom key: in for a positive step, out for a negative one. */
  zoomStep(step: number): void;
  /** Moves by screen pixels (a drag). */
  drag(dx: number, dy: number): void;
  /** An arrow key's pan, in steps. */
  pan(dx: number, dy: number): void;
  /** Frames these cells: the zoom that fits them, centred. */
  fit(cells: GridCell[]): void;
  /** Shows grid (0, 0) in the middle at this zoom, without keeping the zoom for next time. */
  show(zoom: number): void;
  /** Back to grid (0, 0) in the middle, at the same zoom. */
  centre(): void;
}

/** `moved` runs whenever the camera moves, so what's under the pointer and the view can be worked out again. */
export function createCamera(view: HTMLElement, moved: () => void): Camera {
  let zoom = savedZoom();
  const camera: Camera = {
    x: (-CELL / 2) * zoom,
    y: (-CELL / 2) * zoom,
    get zoom() {
      return zoom;
    },
    labels: () => Math.max(0, Math.min(1, (zoom - ZOOM_LABELS_GONE) / (ZOOM_LABELS_FULL - ZOOM_LABELS_GONE))),
    zoomAt(at, to) {
      const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, to));
      if (next === zoom) return;
      const { width, height } = view.getBoundingClientRect();
      const point = at ?? { x: width / 2, y: height / 2 };
      const origin = { x: width / 2 + camera.x, y: height / 2 + camera.y };
      // The grid point under the pointer, in grid pixels; then where the origin must go to keep it there.
      const gx = (point.x - origin.x) / zoom;
      const gy = (point.y - origin.y) / zoom;
      camera.x = point.x - gx * next - width / 2;
      camera.y = point.y - gy * next - height / 2;
      zoom = next;
      saveZoom(zoom);
      moved();
    },
    zoomStep: (step) => camera.zoomAt(null, step > 0 ? zoom * ZOOM_STEP : zoom / ZOOM_STEP),
    drag(dx, dy) {
      camera.x += dx;
      camera.y += dy;
      moved();
    },
    pan(dx, dy) {
      camera.x -= dx * PAN_STEP;
      camera.y -= dy * PAN_STEP;
      moved();
    },
    fit(cells) {
      if (cells.length === 0) return;
      const xs = cells.map((c) => c.x);
      const ys = cells.map((c) => c.y);
      const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1];
      const { width, height } = view.getBoundingClientRect();
      // Leave room for the panels: about 60% of the width and 70% of the height, plus a cell of margin.
      const fit = Math.min((width * 0.6) / ((maxX - minX + 2) * CELL), (height * 0.7) / ((maxY - minY + 2) * CELL));
      zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, fit));
      camera.x = -((minX + maxX) / 2) * CELL * zoom;
      camera.y = -((minY + maxY) / 2) * CELL * zoom;
      saveZoom(zoom);
      moved();
    },
    show(to) {
      zoom = to;
      camera.centre();
      moved();
    },
    centre() {
      camera.x = (-CELL / 2) * zoom;
      camera.y = (-CELL / 2) * zoom;
    },
  };
  return camera;
}
