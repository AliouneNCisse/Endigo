import { describe, it, expect } from "vitest";
import { BACKGROUNDS, REPEAT_WEIGHT, backgroundChances, backgroundFor } from "../lib/backgrounds";

const DAYS = 20_000;
const picks = Array.from({ length: DAYS }, (_, i) => backgroundFor(i + 1));

describe("daily background", () => {
  it("is the same every time for the same day", () => {
    expect(backgroundFor(42)).toBe(backgroundFor(42));
    expect(backgroundFor(1)).toBe(picks[0]);
  });

  it("only picks real backgrounds", () => {
    const ids = new Set<string>(BACKGROUNDS.map((b) => b.id));
    expect(picks.every((p) => ids.has(p))).toBe(true);
  });

  it("gives yesterday's background 1/4 less chance than each other one", () => {
    const chances = backgroundChances("storybook");
    expect(chances.storybook / chances.aurora).toBeCloseTo(REPEAT_WEIGHT);
    const total = Object.values(chances).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1);
  });

  it("gives every background the same chance on day 1", () => {
    for (const c of Object.values(backgroundChances(null))) expect(c).toBeCloseTo(1 / BACKGROUNDS.length);
  });

  it("repeats about as often as the weights say, over many days", () => {
    let repeats = 0;
    for (let i = 1; i < DAYS; i++) if (picks[i] === picks[i - 1]) repeats++;
    const expected = REPEAT_WEIGHT / (REPEAT_WEIGHT + BACKGROUNDS.length - 1); // ≈ 0.158
    expect(repeats / (DAYS - 1)).toBeGreaterThan(expected - 0.02);
    expect(repeats / (DAYS - 1)).toBeLessThan(expected + 0.02);
  });

  it("uses every background roughly equally in the long run", () => {
    for (const b of BACKGROUNDS) {
      const share = picks.filter((p) => p === b.id).length / DAYS;
      expect(share).toBeGreaterThan(0.17);
      expect(share).toBeLessThan(0.23);
    }
  });
});
