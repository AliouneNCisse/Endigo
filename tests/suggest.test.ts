import { describe, it, expect } from "vitest";
import { editDistance, maxTyposFor, nearestWord } from "../lib/suggest";
import animals from "../data/categories/animals.json";

const words = animals.words as Record<string, number>;

describe("editDistance", () => {
  it("counts adds, removes, replacements and swaps as one change each", () => {
    expect(editDistance("NARWAL", "NARWHAL")).toBe(1);
    expect(editDistance("NARWHALL", "NARWHAL")).toBe(1);
    expect(editDistance("NARWHEL", "NARWHAL")).toBe(1);
    expect(editDistance("NRAWHAL", "NARWHAL")).toBe(1);
    expect(editDistance("NERWHEL", "NARWHAL")).toBe(2);
  });
});

describe("nearestWord", () => {
  it("forgives 1 typo in short words and 2 in longer ones", () => {
    expect(maxTyposFor("NEWT")).toBe(1);
    expect(maxTyposFor("NARWHAL")).toBe(2);
  });

  it("suggests the closest word with the right starting letter", () => {
    expect(nearestWord("narwal", words, { startsWith: "N", exclude: [] })).toBe("NARWHAL");
    expect(nearestWord("NERWHEL", words, { startsWith: "N", exclude: [] })).toBe("NARWHAL");
    expect(nearestWord("TOUCEN", words, { startsWith: "T", exclude: [] })).toBe("TOUCAN");
  });

  it("returns nothing when the word is too far off", () => {
    expect(nearestWord("NXQZZ", words, { startsWith: "N", exclude: [] })).toBeNull();
  });

  it("never suggests a word already in the chain", () => {
    expect(nearestWord("NARWAL", words, { startsWith: "N", exclude: ["NARWHAL"] })).not.toBe("NARWHAL");
  });
});
