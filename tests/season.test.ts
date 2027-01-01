import { describe, it, expect } from "vitest";
import { hasFireworks, isSnowy, msUntilMidnight, seasonFor, seasonOn } from "../lib/season";

const d = (y: number, m: number, day: number, h = 12, min = 0, s = 0) => new Date(y, m - 1, day, h, min, s);

describe("seasons", () => {
  it.each([2026, 2027, 2031])("come round every year (%i)", (y) => {
    expect(seasonOn(d(y, 11, 30))).toBe("none");
    expect(seasonOn(d(y, 12, 1, 0))).toBe("christmas");
    expect(seasonOn(d(y, 12, 25))).toBe("christmas");
    expect(seasonOn(d(y, 12, 31, 23, 59, 59))).toBe("christmas");
    expect(seasonOn(d(y + 1, 1, 1, 0))).toBe("newYear");
    expect(seasonOn(d(y + 1, 1, 6, 23, 59, 59))).toBe("newYear");
    expect(seasonOn(d(y + 1, 1, 7, 0))).toBe("fireworks");
    expect(seasonOn(d(y + 1, 1, 14, 23, 59, 59))).toBe("fireworks");
    expect(seasonOn(d(y + 1, 1, 15, 0))).toBe("none");
    expect(seasonOn(d(y + 1, 7, 4))).toBe("none");
  });

  it("swap Santa for fireworks at midnight, and keep the snow until January 6", () => {
    expect([isSnowy("christmas"), hasFireworks("christmas")]).toEqual([true, false]);
    expect([isSnowy("newYear"), hasFireworks("newYear")]).toEqual([true, true]);
    expect([isSnowy("fireworks"), hasFireworks("fireworks")]).toEqual([false, true]);
    expect([isSnowy("none"), hasFireworks("none")]).toEqual([false, false]);
  });

  it("can be picked by hand for testing", () => {
    expect(seasonFor(d(2027, 7, 4), "newYear")).toBe("newYear");
    expect(seasonFor(d(2026, 12, 25), "none")).toBe("none");
    expect(seasonFor(d(2026, 12, 25), "auto")).toBe("christmas");
  });

  it("know how long it is until midnight", () => {
    expect(msUntilMidnight(d(2026, 12, 31, 23, 59, 50))).toBe(10_000);
    expect(msUntilMidnight(d(2027, 1, 1, 0))).toBe(86_400_000);
  });
});
