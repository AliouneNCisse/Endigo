import { describe, it, expect } from "vitest";
import { REMEMBERED, randomRound, roundFromId } from "../features/game/infinite";
import { puzzleFor } from "../features/game/schedule";
import { starterPool } from "../features/game/starters";
import { CATEGORIES } from "../features/categories";

describe("Infinite rounds", () => {
  it("gives random rounds, never the same category twice in a row or a recent word", () => {
    let recent: string[] = [];
    const categories = new Set<string>();
    const ids = new Set<string>();
    for (let i = 0; i < 1500; i++) {
      const { id, puzzle } = randomRound(recent, puzzleFor(23));
      const name = `${puzzle.category}:${puzzle.start}`;
      expect(recent.at(-1)?.split(":")[0]).not.toBe(puzzle.category);
      expect(recent).not.toContain(name);
      expect(Object.keys(starterPool(puzzle.category))).toContain(puzzle.start);
      expect(puzzle.definition.length).toBeGreaterThan(0);
      categories.add(puzzle.category);
      ids.add(id);
      recent = [...recent, name].slice(-REMEMBERED);
    }
    expect(categories.size).toBe(Object.keys(CATEGORIES).length); // the new categories too
    expect(ids.size).toBe(1500);
  });

  it("never gives away today's daily puzzle", () => {
    const today = puzzleFor(23);
    for (let i = 0; i < 3000; i++) {
      const { puzzle } = randomRound([], today);
      expect(puzzle.category === today.category && puzzle.start === today.start).toBe(false);
    }
  });

  it("brings a refreshed round back, and ignores anything it doesn't know", () => {
    const round = randomRound([], null);
    expect(roundFromId(round.id)).toEqual(round);
    for (const bad of [undefined, null, 23, "", "animals", "animals:NOTAWORD:x", "nope:TIGER:x", "constructor:name:x"]) {
      expect(roundFromId(bad)).toBeNull();
    }
  });
});
