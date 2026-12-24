// Module badges (#330): the small picture on each kind of module's hull that
// says what it is, so nobody has to learn codes. Kept as SVG paths in a square
// 24 across, centred on (0, 0): the station draws them on the canvas, and a
// panel can show the same picture. Pure: no Pixi.
import type { ModuleTypeId } from "../sim";

/** One mark of a badge: filled in, or drawn as a line this wide. `light` is cut out of the picture, in the plate's colour. */
export interface BadgeMark {
  d: string;
  line?: number;
  light?: boolean;
}

/** A circle as a path. */
const circle = (x: number, y: number, r: number): string => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
const LINE = 2.6;

export const BADGES: Record<ModuleTypeId, BadgeMark[]> = {
  // A junction: ways on every side.
  "core-node": [{ d: "M-9 0L9 0M0 -9L0 9", line: LINE }],
  // A docking port, face on.
  "docking-hub": [{ d: circle(0, 0, 8.5), line: LINE }, { d: circle(0, 0, 3.6) }],
  // A docking port with a way through.
  "docking-node": [{ d: circle(0, 0, 5), line: LINE }, { d: "M-11 0L-5 0M5 0L11 0", line: LINE }],
  corridor: [{ d: "M-9 0L9 0M-5 -4L-9 0L-5 4M5 -4L9 0L5 4", line: LINE }],
  // A crescent moon.
  habitat: [{ d: "M3 -9.5A9.5 9.5 0 1 0 9.5 4.5A8 8 0 0 1 3 -9.5Z" }],
  // A fan.
  "life-support": [{ d: "M0 0C-6 -3 -5 -11 1 -10.5C6 -10 5 -4 0 0ZM0 0C5.6 -3.7 12 1.2 8.6 6.1C5.7 10.2 1 6.3 0 0ZM0 0C0.4 6.7 -7 9.8 -9.6 4.4C-11.7 -0.2 -6 -2.3 0 0Z" }, { d: circle(0, 0, 1.6), light: true }],
  // A flask.
  lab: [{ d: "M-3 -9L-3 -3L-9 8L9 8L3 -3L3 -9M-5 -9L5 -9M-5 3L5 3", line: LINE }],
  // A leaf.
  greenhouse: [{ d: "M-7 7Q-9 -8 9 -9Q9 8 -7 7Z" }, { d: "M-8 8L4 -4", line: 1.8, light: true }],
  // A wrench.
  workshop: [{ d: "M-7 7L3 -3", line: 5 }, { d: "M9.6 -4.2A5 5 0 1 1 4.2 -9.6", line: 3 }],
  // A dial.
  "control-centre": [{ d: "M-9 5A9 9 0 0 1 9 5Z", line: LINE }, { d: "M0 4L4.5 -2.5", line: LINE }],
  // A braced beam.
  truss: [{ d: "M-10 -5L10 -5M-10 5L10 5M-9 5L-3 -5L3 5L9 -5", line: 2.2 }],
  // A helmet.
  airlock: [{ d: circle(0, -1, 8.5), line: LINE }, { d: "M-3 -5L3 -5A3.5 3.5 0 0 1 3 2L-3 2A3.5 3.5 0 0 1 -3 -5Z" }, { d: "M-6 9L6 9", line: LINE }],
  // A turning arrow.
  "spin-hub": [{ d: "M7 4A8 8 0 1 1 5.5 -6", line: LINE }, { d: "M9.5 -10L9 -2L2 -5.5Z" }],
  // A ring on its spoke.
  "centrifuge-ring": [{ d: circle(0, 0, 8.5), line: 3.6 }, { d: "M-8 0L8 0", line: LINE }],
  // A rocket over its pad.
  spaceport: [{ d: "M0 -10Q7 -2 4 6L-4 6Q-7 -2 0 -10Z" }, { d: "M-7 9.5L7 9.5", line: LINE }],
  // Pushing outwards.
  expandable: [{ d: circle(0, 0, 3) }, { d: "M4 -4L8 -8M4 4L8 8M-4 4L-8 8M-4 -4L-8 -8", line: LINE }, { d: "M4 -9L9 -9L9 -4M4 9L9 9L9 4M-4 9L-9 9L-9 4M-4 -9L-9 -9L-9 -4", line: 1.8 }],
  // A crate.
  "cargo-ship": [{ d: "M-8 -7L8 -7L8 8L-8 8Z", line: LINE }, { d: "M-8 -2L8 -2M0 -7L0 -2", line: LINE }],
  // A satellite.
  payload: [{ d: "M-3 -4L3 -4L3 4L-3 4Z" }, { d: "M-11 -3.5L-6 -3.5L-6 3.5L-11 3.5ZM11 -3.5L6 -3.5L6 3.5L11 3.5Z", line: 1.8 }, { d: "M-6 0L6 0M0 4L0 9", line: 1.8 }],
  // A telescope.
  "large-payload": [{ d: "M-9 1L5 -7L8.5 -1L-5.5 7Z" }, { d: "M6.5 -9L11 -1", line: LINE }, { d: "M0 3L-3 10M0 3L4 10", line: 2 }],
  // A lifebuoy.
  "crew-vehicle": [{ d: circle(0, 0, 7), line: 5 }, { d: "M-4 -4L-7.5 -7.5M4 -4L7.5 -7.5M4 4L7.5 7.5M-4 4L-7.5 7.5", line: 2.4, light: true }],
  // A camera.
  "tourist-ship": [{ d: "M-10 -5L-5 -5L-3 -8L3 -8L5 -5L10 -5L10 8L-10 8Z" }, { d: circle(0, 1.5, 3.6), line: 2, light: true }],
};
