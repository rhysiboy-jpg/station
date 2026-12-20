// The reserved colours (#267): what colour means, kept out of everything drawn for looks.
import { describe, expect, it } from "vitest";
import { backdropColours, colourDistance, network, palette, reserved, reservedColours } from "./palette";

/** How close a look colour may come to a reserved one, in RGB. */
const MIN_DISTANCE = 60;

describe("the reserved colours (#267)", () => {
  it("are the networks, the docking ports' pink, the warning yellow and red, and the placement previews", () => {
    expect(reservedColours).toEqual(
      expect.arrayContaining([...Object.values(network), palette.dockingPort, palette.warning, palette.danger, palette.valid, palette.invalid]),
    );
    expect(reservedColours).toHaveLength(Object.values(reserved).flat().length);
  });

  it("nothing behind the station comes near one", () => {
    const near = Object.entries(backdropColours).flatMap(([name, colour]) =>
      reservedColours.filter((r) => colourDistance(colour, r) < MIN_DISTANCE).map((r) => `${name} ${colour.toString(16)} near ${r.toString(16)}`),
    );
    expect(near).toEqual([]);
  });
});
