import { describe, it, expect } from "vitest";
import { TIER_THRESHOLDS, tierFor, rarityPoints } from "../lib/scoring";
import { CATEGORIES, belongs, build, tierOf, toZipf } from "../scripts/datamuse.mjs";

const entry = (word: string, f: number, def: string, tags = ["n"]) => ({ word, tags: [...tags, `f:${f}`], defs: [`n\t${def}`] });

describe("Datamuse word lists", () => {
  it("turns uses per million into the 0-8 rarity scale", () => {
    expect(toZipf(1)).toBe(3);
    expect(toZipf(10.872495)).toBe(4.04); // piano
    expect(toZipf(0)).toBe(1);
  });

  it("uses the same tiers as the game", () => {
    expect(TIER_THRESHOLDS.legendary).toBe(180);
    for (let f = 0; f <= 6; f += 0.1) expect(tierOf(f, 5.2)).toBe(tierFor(rarityPoints(f, 5.2)));
  });

  it("keeps words whose meaning fits and leaves out the rest", () => {
    const cat = CATEGORIES.instruments;
    expect(belongs(entry("violin", 3.5, "A small four-stringed instrument played with a bow."), cat)).toBe(true);
    expect(belongs(entry("gadget", 0.4, "Any small, clever device."), cat)).toBe(false);
    const { data, missing, unchecked } = build(
      cat,
      [
        entry("piano", 10.9, "A keyboard instrument."),
        entry("rebec", 0.1, "An early bowed instrument with three strings."),
        entry("tampon", 0.5, "A double-headed drumstick for playing drums."),
        entry("tool", 30, "A device that makes a task easier."),
        entry("instrument", 28, "A device used to produce music, an instrument."),
      ],
      { approved: ["REBEC", "ZURNA"], aliases: { PIANOFORTE: "PIANO" } }
    );
    expect(data.words).toEqual({ PIANO: 4.04, REBEC: 2 }); // only seeds and approved words
    expect(data.aliases).toEqual({ PIANOFORTE: "PIANO" });
    expect(missing).toContain("ZURNA");
    expect(unchecked.likely).toEqual(["TAMPON"]); // for a person to look at
  });

  it("gives every category enough hand-picked words", () => {
    for (const [id, c] of Object.entries(CATEGORIES) as [string, { seeds: string[] }][]) {
      expect(new Set(c.seeds).size, id).toBe(c.seeds.length);
      expect(c.seeds.every((w) => /^[a-z]{3,}$/.test(w)), id).toBe(true);
      expect(c.seeds.length, id).toBeGreaterThanOrEqual(55);
    }
  });
});
