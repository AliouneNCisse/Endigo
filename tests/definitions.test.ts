import { readFileSync, readdirSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { MATCH_CATEGORIES } from "../features/categories";
import { loadDefinitions } from "../features/game/definitions";

describe("definitions", () => {
  it.each(Object.keys(MATCH_CATEGORIES))("%s: every word has a short meaning, and nothing else is in the file", async (id) => {
    const definitions = await loadDefinitions(id);
    expect(Object.keys(definitions).sort()).toEqual(Object.keys(MATCH_CATEGORIES[id].words).sort());
    for (const [word, text] of Object.entries(definitions)) {
      expect(text, word).toMatch(/^[A-Z'"].*[.!?]['"]?$/);
      expect(text.length, word).toBeLessThanOrEqual(150);
      // KING is a ruler here, not "a tennis player (born in 1943)".
      expect(text, word).not.toMatch(/\((?:born|\d{4})/);
    }
  });

  it("every nickname leads to a word with a meaning", async () => {
    for (const [id, category] of Object.entries(MATCH_CATEGORIES)) {
      const definitions = await loadDefinitions(id);
      for (const main of Object.values(category.aliases ?? {})) expect(definitions[main], main).toBeTruthy();
    }
  });

  it("a starting word means the same before and after the game", async () => {
    for (const file of readdirSync("data/starters")) {
      const starters = JSON.parse(readFileSync(`data/starters/${file}`, "utf8")) as Record<string, { definition: string }>;
      const definitions = await loadDefinitions(file.replace(".json", ""));
      for (const [word, s] of Object.entries(starters)) expect(definitions[word], word).toBe(s.definition);
    }
  });

  it("an unknown category is refused", async () => {
    await expect(loadDefinitions("constructor")).rejects.toThrow();
  });
});
