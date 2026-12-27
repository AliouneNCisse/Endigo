import { describe, it, expect } from "vitest";
import { seededRandom } from "../lib/random";
import { MATCH_CATEGORIES } from "../features/categories";
import { ROUNDS, botWord, checkEntry, isBotLikeName, makeBots, planChain, planRounds, standings, startWordFor, turnOrder } from "../features/match/rules";

describe("multiplayer rules", () => {
  it("plans 5 rounds with 5 different categories and 5 different starting words", () => {
    for (let i = 0; i < 50; i++) {
      const rounds = planRounds();
      expect(rounds).toHaveLength(ROUNDS);
      expect(new Set(rounds.map((r) => r.categoryId)).size).toBe(ROUNDS);
      expect(new Set(rounds.map((r) => r.startWord)).size).toBe(ROUNDS);
      for (const r of rounds) expect(Object.keys(MATCH_CATEGORIES[r.categoryId].words)).toContain(r.startWord);
      const chain = planChain(rounds);
      expect(rounds.map((r) => r.startWord)).not.toContain(chain.startWord);
    }
  });

  it("never starts two rounds with the same word, even one that's in two categories", () => {
    // This game used to clash
    const rounds = planRounds(seededRandom("g1292"));
    expect(new Set(rounds.map((r) => r.startWord)).size).toBe(ROUNDS);
  });

  it("picks starting words that leave plenty of answers", () => {
    for (const [id, cat] of Object.entries(MATCH_CATEGORIES)) {
      const w = startWordFor(cat, Math.random);
      const answers = Object.keys(cat.words).filter((x) => x[0] === w[w.length - 1] && x !== w);
      expect(answers.length, id).toBeGreaterThanOrEqual(5);
    }
  });

  it("rotates who goes first, left to right", () => {
    expect(turnOrder(["a", "b", "c", "d"], 0)).toEqual(["a", "b", "c", "d"]);
    expect(turnOrder(["a", "b", "c", "d"], 1)).toEqual(["b", "c", "d", "a"]);
    expect(turnOrder(["a", "b", "c", "d"], 4)).toEqual(["a", "b", "c", "d"]);
  });

  it("checks answers: right letter, in the category, not already used", () => {
    const round = { categoryId: "animals", startWord: "TIGER" };
    const ok = checkEntry(round, "rabbit", []);
    expect(ok.ok && ok.word).toBe("RABBIT");
    expect(checkEntry(round, "RABBIT", ["RABBIT"])).toEqual({ ok: false, message: "Already used this game" });
    expect(checkEntry(round, "HORSE", []).ok).toBe(false);
    expect(checkEntry(round, "RX", []).ok).toBe(false);
  });

  it("follows the player's own last word in the chain race", () => {
    const round = { categoryId: "animals", startWord: "TIGER" };
    const r = checkEntry(round, "TURTLE", ["RABBIT"], "RABBIT");
    expect(r.ok).toBe(true);
    expect(checkEntry(round, "TURTLE", ["RABBIT", "TURTLE"], "RABBIT")).toEqual({ ok: false, message: "Already in your chain" });
  });

  it("ranks the podium by total score, ties sharing a place", () => {
    const s = standings([
      { id: "a", name: "A", score: 40 },
      { id: "b", name: "B", score: 90 },
      { id: "c", name: "C", score: 40 },
      { id: "d", name: "D", score: 10 },
    ]);
    expect(s.map((p) => [p.id, p.place])).toEqual([["b", 1], ["a", 2], ["c", 2], ["d", 4]]);
  });

  it("bots only play real, unused words that fit", () => {
    for (const round of planRounds()) {
      const used: string[] = [];
      for (let i = 0; i < 4; i++) {
        const w = botWord(round, used, round.startWord, () => 0.5);
        expect(w).not.toBeNull();
        expect(checkEntry(round, w!, used).ok).toBe(true);
        used.push(w!);
      }
    }
  });

  it("names bots Bot1, Bot2… and keeps those names for bots", () => {
    expect(makeBots(2, "g").map((b) => [b.name, b.bot])).toEqual([["Bot1", true], ["Bot2", true]]);
    expect(isBotLikeName("bot 2")).toBe(true);
    expect(isBotLikeName("Bottle")).toBe(false);
  });

  it("has clean word lists in every category", () => {
    for (const [id, cat] of Object.entries(MATCH_CATEGORIES)) {
      expect(Object.keys(cat.words).length, id).toBeGreaterThan(130);
      for (const w of Object.keys(cat.words)) expect(w).toMatch(/^[A-Z]{3,}$/);
      for (const g of cat.general ?? []) expect(Object.keys(cat.words)).not.toContain(g);
      for (const [alias, main] of Object.entries(cat.aliases ?? {})) {
        expect(Object.keys(cat.words), alias).toContain(main);
        expect(Object.keys(cat.words)).not.toContain(alias);
      }
    }
  });

  it("uses a category in the chain race that phase 1 didn't", () => {
    for (let i = 0; i < 50; i++) {
      const rounds = planRounds();
      expect(rounds.map((r) => r.categoryId)).not.toContain(planChain(rounds).categoryId);
    }
  });
});
