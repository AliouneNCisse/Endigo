import { describe, it, expect } from "vitest";
import { holidayFor, isHolidaySeason } from "../lib/season";

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);

describe("holiday season", () => {
  it("runs from December 1 to January 6", () => {
    expect(isHolidaySeason(d(2026, 11, 30))).toBe(false);
    expect(isHolidaySeason(d(2026, 12, 1))).toBe(true);
    expect(isHolidaySeason(d(2026, 12, 25))).toBe(true);
    expect(isHolidaySeason(d(2026, 12, 31))).toBe(true);
    expect(isHolidaySeason(d(2027, 1, 1))).toBe(true);
    expect(isHolidaySeason(d(2027, 1, 6))).toBe(true);
    expect(isHolidaySeason(d(2027, 1, 7))).toBe(false);
    expect(isHolidaySeason(d(2027, 7, 4))).toBe(false);
  });

  it("can be forced on or off for testing", () => {
    expect(holidayFor(d(2027, 7, 4), "on")).toBe(true);
    expect(holidayFor(d(2026, 12, 25), "off")).toBe(false);
    expect(holidayFor(d(2026, 12, 25), "auto")).toBe(true);
  });
});
