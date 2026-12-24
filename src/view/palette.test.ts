// The reserved colours (#267): what colour means, kept out of everything drawn for looks.
import { describe, expect, it } from "vitest";
import { backdropColours, colourDistance, hardware, LOOK_DISTANCE as MIN_DISTANCE, network, palette, reserved, reservedColours } from "./palette";

describe("the reserved colours (#267)", () => {
  it("are the networks, the docking ports' pink, the warning yellow and red, and the placement previews", () => {
    expect(reservedColours).toEqual(
      expect.arrayContaining([...Object.values(network), palette.dockingPort, palette.warning, palette.danger, palette.valid, palette.invalid]),
    );
    expect(reservedColours).toHaveLength(Object.values(reserved).flat().length);
  });

  it("no hardware colour comes near one (#268)", () => {
    const near = Object.entries(hardware).flatMap(([name, c]) => [c].flat().map((one) => [name, one] as const)).flatMap(([name, colour]) =>
      reservedColours.filter((r) => colourDistance(colour, r) < MIN_DISTANCE).map((r) => `${name} ${colour.toString(16)} near ${r.toString(16)}`),
    );
    expect(near).toEqual([]);
  });

  it("nothing behind the station comes near one", () => {
    const near = Object.entries(backdropColours).flatMap(([name, colour]) =>
      reservedColours.filter((r) => colourDistance(colour, r) < MIN_DISTANCE).map((r) => `${name} ${colour.toString(16)} near ${r.toString(16)}`),
    );
    expect(near).toEqual([]);
  });
});
