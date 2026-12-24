import { describe, expect, it } from "vitest";
import { DOCKING_TICKS, JOB_TICKS, TICKS_PER_ORBIT } from "../sim";
import { orbitsLong, plural } from "./words";

describe("lengths of time in words (#321)", () => {
  it("says shares of an orbit the way people do, and counts whole ones", () => {
    expect(orbitsLong(JOB_TICKS["find-leak"])).toBe("a tenth of an orbit");
    expect(orbitsLong(DOCKING_TICKS)).toBe("a quarter orbit");
    expect(orbitsLong(JOB_TICKS.refit)).toBe("half an orbit");
    expect(orbitsLong(TICKS_PER_ORBIT)).toBe("1 orbit");
    expect(orbitsLong(2 * TICKS_PER_ORBIT)).toBe("2 orbits");
    expect(orbitsLong(0.4 * TICKS_PER_ORBIT)).toBe("0.4 orbits");
  });
  it("counts one and several", () => {
    expect([plural(1, "module"), plural(3, "module")]).toEqual(["1 module", "3 modules"]);
  });
});
