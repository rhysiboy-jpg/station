// Camera mode's sky (#346): the stars are where the game's own sky has them.
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { TICKS_PER_ORBIT } from "../sim";
import { geoSkyFrame, skyFrame, type Vec3 } from "./backdrop";
import { firstScene } from "./cameraScene";
import { local, skyTurn } from "./cameraSky";
import { catalogueStars } from "./sky";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const [sirius] = catalogueStars();

describe("the stars' places", () => {
  it.each([0, 777, 5432])("are the real ones in low Earth orbit, at tick %i", (tick) => {
    const { up, along, cross } = skyFrame(tick / TICKS_PER_ORBIT);
    const at = local(sirius!.at).applyMatrix4(skyTurn(firstScene({ orbit: "LEO", tick })));
    // Right of the grid is along the orbit; up the grid is the way across it that the game's view looks.
    expect(at.distanceTo(new Vector3(dot(sirius!.at, along), dot(sirius!.at, up), -dot(sirius!.at, cross)))).toBeCloseTo(0);
  });

  it.each([0, 777, 5432])("are the real ones in geostationary orbit, at tick %i", (tick) => {
    const { look, east, north } = geoSkyFrame(tick / TICKS_PER_ORBIT);
    const at = local(sirius!.at).applyMatrix4(skyTurn(firstScene({ orbit: "GEO", tick })));
    expect(at.distanceTo(new Vector3(dot(sirius!.at, east), -dot(sirius!.at, look), -dot(sirius!.at, north)))).toBeCloseTo(0);
  });
});
