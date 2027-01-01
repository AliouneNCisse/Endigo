import { describe, it, expect } from "vitest";
import { nameProblem } from "../lib/nameFilter";

describe("player names", () => {
  it("blocks rude, hateful and dangerous names, even disguised", () => {
    for (const name of ["f.u.c.k", "FuUuCk", "sh1t", "$lut", "@ss", "a s s", "Hitler99", "k y s", "1488", "KillYourself", "pu55y", "CumLord", "Bïtch"]) {
      expect(nameProblem(name), name).not.toBeNull();
    }
  });

  it("allows ordinary names that only look similar", () => {
    for (const name of ["Cassandra", "Assassin", "Nigel", "Peacock", "Dickens", "Essex", "Skillet", "Fukuoka", "Crisis", "Skyscraper", "Player 4821", "Nigeria"]) {
      expect(nameProblem(name), name).toBeNull();
    }
  });

  it("blocks the n-word however it's written, and every word with it inside", () => {
    for (const name of ["nigga", "nigger", "Niggas", "xXniggerXx", "my_nigga_99", "n1gg3r", "N1GG4", "ni99a", "n.i.g.g.a", "n i g g e r", "niiiggaaa", "niga", "niqqa", "nlgger", "reggin", "snigger", "Sniggering", "NiggaPlease"]) {
      expect(nameProblem(name), name).not.toBeNull();
    }
  });

  it("makes no exceptions for real words that contain a blocked one", () => {
    for (const name of ["Scunthorpe", "penistone", "shiitake", "matsushita", "therapist", "retardant", "anusha", "anushka", "manus", "janus", "uranus", "nazir", "nazim"]) {
      expect(nameProblem(name), name).not.toBeNull();
    }
  });

  it("needs a name", () => {
    expect(nameProblem("   ")).not.toBeNull();
  });
});
