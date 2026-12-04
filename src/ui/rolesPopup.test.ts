// The crew roles pop-up's choice (#172), worked out without a page.
import { describe, expect, it } from "vitest";
import { rolesChoice, ROLE_TEXT } from "./rolesPopup";

describe("the roles pop-up", () => {
  it("keeps the scientists between none and the whole crew, and says the mix", () => {
    expect(rolesChoice(4, 2)).toEqual({ scientists: 2, engineers: 2, summary: "2 scientists and 2 engineers." });
    expect(rolesChoice(3, 5)).toMatchObject({ scientists: 3, engineers: 0 });
    expect(rolesChoice(3, -1)).toMatchObject({ scientists: 0, engineers: 3, summary: "0 scientists and 3 engineers." });
    expect(rolesChoice(2, 1).summary).toBe("1 scientist and 1 engineer.");
  });

  it("says what each role is good at", () => {
    expect(ROLE_TEXT.scientist).toMatch(/25% faster/);
    expect(ROLE_TEXT.engineer).toMatch(/fight fires/);
  });
});
