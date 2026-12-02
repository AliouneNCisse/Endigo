import { describe, it, expect } from "vitest";
import { lengthPoints, rarityPoints, tierFor, wordScore } from "../lib/scoring";

describe("scoring", () => {
  it("gives 10 per letter up to 8, then 5", () => {
    expect(lengthPoints("EEL")).toBe(30);
    expect(lengthPoints("ELEPHANT")).toBe(80);
    expect(lengthPoints("SALAMANDER")).toBe(90);
  });

  it("caps rarity between 0 and 250", () => {
    expect(rarityPoints(6, 5.3)).toBe(0);
    expect(rarityPoints(-5, 5.3)).toBe(250);
  });

  it("assigns tiers", () => {
    expect(tierFor(10)).toBe("common");
    expect(tierFor(60)).toBe("uncommon");
    expect(tierFor(120)).toBe("rare");
    expect(tierFor(160)).toBe("epic");
    expect(tierFor(179)).toBe("epic");
    expect(tierFor(180)).toBe("legendary");
    expect(tierFor(250)).toBe("legendary");
  });

  it("gives the same word the same score every time", () => {
    expect(wordScore("XERUS", 1.5, 5.3)).toEqual(wordScore("xerus", 1.5, 5.3));
    expect(wordScore("XERUS", 1.5, 5.3).total).toBe(240);
  });
});
