import { describe, it, expect } from "vitest";
import { NEW_CATEGORIES_FROM, NO_REPEATS_FROM, categoriesFor, puzzleFor } from "../features/game/schedule";
import { starterPool } from "../features/game/starters";
import { CATEGORIES } from "../features/categories";
import { puzzleNumberFor } from "../lib/daily";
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

  it("keeps the puzzles from before the new categories exactly as they were", () => {
    expect([23, 24, 28, 29].map((n) => `${puzzleFor(n).category}:${puzzleFor(n).start}`)).toEqual([
      "countries:PERU",
      "animals:TIGER",
      "animals:COUGAR",
      "foods:COCONUT",
    ]);
    for (let n = 1; n < NEW_CATEGORIES_FROM; n++) expect(categoriesFor(n)).toContain(puzzleFor(n).category);
    expect(categoriesFor(NEW_CATEGORIES_FROM - 1)).toHaveLength(4);
    expect(categoriesFor(NEW_CATEGORIES_FROM)).toHaveLength(11);
    // January 1, 2027, 2 PM Pacific
    expect(puzzleNumberFor(new Date("2027-01-01T21:59:59Z"))).toBe(NEW_CATEGORIES_FROM - 1);
    expect(puzzleNumberFor(new Date("2027-01-01T22:00:00Z"))).toBe(NEW_CATEGORIES_FROM);
  });

  it("doesn't bring a word or category back too soon", () => {
    // December 29, 2026, 2 PM Pacific
    expect(puzzleNumberFor(new Date("2026-12-29T22:00:00Z"))).toBe(NO_REPEATS_FROM);
    const days = Array.from({ length: 800 }, (_, i) => puzzleFor(NO_REPEATS_FROM + i));
    days.forEach((p, i) => {
      expect(days.slice(Math.max(0, i - 2), i).map((d) => d.category)).not.toContain(p.category);
      const gap = Object.keys(starterPool(p.category)).length >= 30 ? 90 : 20;
      expect(days.slice(Math.max(0, i - gap), i).map((d) => `${d.category}:${d.start}`), `day ${i}`).not.toContain(`${p.category}:${p.start}`);
    });
  });

  it("copes with a computer whose date is centuries out", () => {
    expect(puzzleFor(3_000_000).definition.length).toBeGreaterThan(0);
  });

  it("has plenty of starting words in every category, none of which is a dead end", () => {
    for (const id of Object.keys(CATEGORIES)) {
      const pool = Object.keys(starterPool(id));
      expect(pool.length, id).toBeGreaterThanOrEqual(10);
      for (const w of pool) {
        const next = Object.keys(CATEGORIES[id].words).filter((x) => x[0] === w[w.length - 1] && x !== w);
        expect(next.length, `${id}: ${w}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("uses every category that has starting words", () => {
    const used = new Set(DAYS.map((n) => puzzleFor(n).category));
    for (const id of Object.keys(CATEGORIES)) {
      if (Object.keys(starterPool(id)).length > 0) expect(used.has(id)).toBe(true);
    }
  });
});
