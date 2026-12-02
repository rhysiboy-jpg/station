// Where crew outside on spacewalks are drawn (#102): beside the hardpoint they
// work on, or on the hull for a hook-up. Geometry only: no Pixi.
import { facingCell, hardpointsOf, stationReadings, type GridCell, type Station } from "../sim";

/** The cell each working spacewalker is in. */
export function spacewalkerCells(station: Station): GridCell[] {
  const cells: GridCell[] = [];
  for (const job of stationReadings(station).campaign?.jobs ?? []) {
    if (!job.spacewalk || job.state !== "working") continue;
    const module = station.modules.find((m) => m.id === job.moduleId);
    if (!module) continue;
    // A hook-up is worked on the module's hull.
    if (job.kind === "hook-up" || !job.mount) {
      cells.push(module.position);
      continue;
    }
    const hardpoint = hardpointsOf(station, module)[job.mount.index];
    if (hardpoint) cells.push(facingCell(hardpoint));
  }
  return cells;
}
