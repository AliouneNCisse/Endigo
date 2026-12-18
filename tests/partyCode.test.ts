import { describe, it, expect } from "vitest";
import { isPartyCode, newPartyCode, normalizePartyCode } from "../lib/partyCode";

describe("party codes", () => {
  it("are 6 characters, mixing letters and numbers", () => {
    for (let i = 0; i < 2000; i++) {
      const code = newPartyCode(() => false);
      expect(code).toMatch(/^[A-Z0-9]{6}$/);
      expect(code).toMatch(/[A-Z]/);
      expect(code).toMatch(/[0-9]/);
      expect(isPartyCode(code)).toBe(true);
    }
  });

  it("are never handed out twice", () => {
    const issued = new Set<string>();
    for (let i = 0; i < 20_000; i++) {
      const code = newPartyCode((c) => issued.has(c));
      expect(issued.has(code)).toBe(false);
      issued.add(code);
    }
  });

  it("skip look-alike characters and tidy up what players type", () => {
    expect(isPartyCode("ABCDEF")).toBe(false); // no number
    expect(isPartyCode("234567")).toBe(false); // no letter
    expect(isPartyCode("AB0DE2")).toBe(false); // 0 is never used
    expect(normalizePartyCode(" k7r-m2q ")).toBe("K7RM2Q");
  });
});
