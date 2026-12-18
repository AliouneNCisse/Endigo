import { describe, it, expect } from "vitest";
import { nameProblem } from "../lib/nameFilter";

describe("player names", () => {
  it("blocks rude, hateful and dangerous names, even disguised", () => {
    for (const name of ["f.u.c.k", "FuUuCk", "sh1t", "$lut", "@ss", "a s s", "Hitler99", "k y s", "1488", "KillYourself", "pu55y", "CumLord", "Bïtch"]) {
      expect(nameProblem(name), name).not.toBeNull();
    }
  });

  it("allows ordinary names that only look similar", () => {
    for (const name of ["Cassandra", "Scunthorpe", "Assassin", "Nigel", "Peacock", "Dickens", "Essex", "Skillet", "Fukuoka", "Crisis", "Skyscraper", "Player 4821", "Matsushita", "Uranus"]) {
      expect(nameProblem(name), name).toBeNull();
    }
  });

  it("needs a name", () => {
    expect(nameProblem("   ")).not.toBeNull();
  });
});
