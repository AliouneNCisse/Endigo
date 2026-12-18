import { describe, it, expect } from "vitest";
import { DAILY_BACKGROUND, MATCH_BACKGROUNDS, randomMatchBackground } from "../lib/backgrounds";

describe("backgrounds", () => {
  it("plays the Daily Challenge at the campfire", () => {
    expect(DAILY_BACKGROUND).toBe("fireflies");
  });

  it("gives Round Table games every other background, at random, never the campfire", () => {
    const seen = new Set<string>();
    let last = null as ReturnType<typeof randomMatchBackground> | null;
    for (let i = 0; i < 500; i++) {
      const bg = randomMatchBackground(Math.random, last);
      expect(bg).not.toBe(DAILY_BACKGROUND);
      expect(bg).not.toBe(last);
      seen.add(bg);
      last = bg;
    }
    expect([...seen].sort()).toEqual([...MATCH_BACKGROUNDS].sort());
  });
});
