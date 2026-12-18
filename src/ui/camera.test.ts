// #229: the camera, out of main.ts: zoom about a point, fit, pan, and the zoom kept across a reload.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCamera, ZOOM_MAX, ZOOM_MIN } from "./camera";

const view = { getBoundingClientRect: () => ({ width: 800, height: 600 }) } as unknown as HTMLElement;

describe("the camera", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  });

  it("zooms about the point under the pointer, within its limits, and remembers the zoom", () => {
    const moved = vi.fn();
    const camera = createCamera(view, moved);
    const at = { x: 600, y: 200 };
    const before = { x: (at.x - 400 - camera.x) / camera.zoom, y: (at.y - 300 - camera.y) / camera.zoom };
    camera.zoomAt(at, 1.5);
    expect((at.x - 400 - camera.x) / camera.zoom).toBeCloseTo(before.x, 9);
    expect((at.y - 300 - camera.y) / camera.zoom).toBeCloseTo(before.y, 9);
    expect(moved).toHaveBeenCalledOnce();
    camera.zoomAt(null, 99);
    expect(camera.zoom).toBe(ZOOM_MAX);
    expect(createCamera(view, () => {}).zoom).toBe(ZOOM_MAX);
    camera.zoomAt(null, 0);
    expect(camera.zoom).toBe(ZOOM_MIN);
  });

  it("fits cells in the middle, pans by steps and centres on grid (0, 0)", () => {
    const camera = createCamera(view, () => {});
    camera.fit([{ x: -2, y: 0 }, { x: 1, y: 0 }]);
    expect(camera.x).toBeCloseTo(0, 9);
    const x = camera.x;
    camera.pan(1, 0);
    expect(camera.x).toBeLessThan(x);
    camera.centre();
    expect(camera.x).toBeCloseTo((-48 / 2) * camera.zoom, 9);
    expect(camera.labels()).toBeGreaterThanOrEqual(0);
  });
});
