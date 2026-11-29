import { describe, it, expect } from "vitest";
import { validateMove } from "../lib/validate";
import animals from "../data/categories/animals.json";

const category = new Set(Object.keys(animals.words));

describe("validateMove", () => {
  it("accepts a word that starts with the last letter and fits the category", () => {
    expect(validateMove("rabbit", "TIGER", ["TIGER"], category)).toEqual({ ok: true, word: "RABBIT" });
  });
  it("rejects the wrong starting letter", () => {
    expect(validateMove("LION", "TIGER", [], category)).toEqual({ ok: false, reason: "wrong-letter" });
  });
  it("rejects repeats", () => {
    expect(validateMove("RABBIT", "TIGER", ["rabbit"], category)).toEqual({ ok: false, reason: "repeat" });
  });
  it("rejects words outside the category", () => {
    expect(validateMove("RADIO", "TIGER", [], category)).toEqual({ ok: false, reason: "not-in-category" });
  });
  it("rejects words shorter than 3 letters", () => {
    expect(validateMove("RA", "TIGER", [], category)).toEqual({ ok: false, reason: "too-short" });
  });
});

describe("animals.json", () => {
  it("has only uppercase words of 3+ letters", () => {
    for (const w of Object.keys(animals.words)) expect(w).toMatch(/^[A-Z]{3,}$/);
  });
});
