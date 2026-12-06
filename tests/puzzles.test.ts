import { describe, it, expect } from "vitest";
import { puzzleFor, starterPool } from "../features/game/puzzles";
import { CATEGORIES } from "../features/categories";
import { seededRandom } from "../lib/random";

const DAYS = Array.from({ length: 400 }, (_, i) => i + 1);

describe("seededRandom", () => {
  it("gives the same numbers for the same seed", () => {
    const a = seededRandom("x");
    const b = seededRandom("x");
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("stays between 0 and 1", () => {
    const r = seededRandom("y");
    for (let i = 0; i < 1000; i++) {
      const n = r();
      expect(n >= 0 && n < 1).toBe(true);
    }
  });
});

describe("daily puzzle", () => {
  it("is the same every time for the same day", () => {
    expect(puzzleFor(42)).toEqual(puzzleFor(42));
  });

  it("changes from day to day", () => {
    const starts = new Set(DAYS.slice(0, 30).map((n) => `${puzzleFor(n).category}:${puzzleFor(n).start}`));
    expect(starts.size).toBeGreaterThan(5);
  });

  it("always uses a playable word with a definition and pronunciation", () => {
    for (const n of DAYS) {
      const p = puzzleFor(n);
      const category = CATEGORIES[p.category];
      expect(Object.keys(category.words)).toContain(p.start);
      expect(category.general ?? []).not.toContain(p.start);
      expect(p.definition.length).toBeGreaterThan(0);
      expect(p.pronunciation.syllables.length).toBeGreaterThan(0);
      expect(p.pronunciation.stress).toBeLessThan(p.pronunciation.syllables.length);
    }
  });

  it("uses every category that has starting words", () => {
    const used = new Set(DAYS.map((n) => puzzleFor(n).category));
    for (const id of Object.keys(CATEGORIES)) {
      if (Object.keys(starterPool(id)).length > 0) expect(used.has(id)).toBe(true);
    }
  });
});
