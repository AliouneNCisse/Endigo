import { afterEach, describe, expect, it, vi } from "vitest";
import { CATEGORIES, canonicalOf, playableWords } from "../features/categories";
import { SKIPS, WORD_MS, createReducer, initialState, requiredLetter, totalScore, type Action, type GameState } from "../features/game/reducer";
import { starterPool } from "../features/game/starters";
import { loadDailyDone, saveDailyDone } from "../lib/dailyDone";
import { seededRandom } from "../lib/random";
import { INFINITE_RUN, loadSavedRun } from "../lib/savedRun";

/** Players do strange things, and what's saved in a browser can be old, damaged or edited. */

function fakeStorage() {
  const data = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  });
  return data;
}
afterEach(() => vi.unstubAllGlobals());

describe("whatever a player does", () => {
  it("never breaks the rules, however the keys and clock are mashed", () => {
    const rand = seededRandom("mash");
    const any = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
    let accepted = 0;
    for (let game = 0; game < 120; game++) {
      const id = any(Object.keys(CATEGORIES));
      const category = CATEGORIES[id];
      const words = Object.keys(playableWords(category));
      const play = createReducer(category, { autocorrect: rand() < 0.7, clearWrong: rand() < 0.5, revealMs: 5000 });
      let now = 1000;
      let s: GameState = initialState(any(Object.keys(starterPool(id))));
      const go = (a: Action) => void (s = play(s, a));
      go({ type: "start", now });
      for (let i = 0; i < 150; i++) {
        const before = s;
        now += rand() < 0.02 ? rand() * 20_000 : rand() * 900;
        const k = rand();
        if (k < 0.3) go({ type: "type", letter: any(["A", "Q", "é", "1", " ", "", "ZZ", "<", "\u0000", "ß"]) });
        else if (k < 0.4) go({ type: "back" });
        else if (k < 0.5) go({ type: "submit", now });
        else if (k < 0.53) go({ type: "pass", now, roll: rand() });
        else if (k < 0.7) go({ type: "tick", now });
        else if (k < 0.75) go({ type: any(["reveal", "start"] as const), now });
        else {
          while (s.phase === "playing" && s.input) go({ type: "back" });
          const options = words.filter((w) => w[0] === requiredLetter(s));
          if (options.length > 0) [...any(options).slice(1)].forEach((letter) => go({ type: "type", letter }));
          go({ type: "submit", now });
        }
        expect(s.input).toMatch(/^[A-Z]{0,14}$/);
        expect(s.skipsUsed).toBeLessThanOrEqual(SKIPS);
        expect(totalScore(s.chain)).toBeGreaterThanOrEqual(0);
        if (before.phase === "done") expect(s.chain).toBe(before.chain);
        if (s.phase === "playing") expect(s.endAt - now).toBeLessThanOrEqual(WORD_MS + 1);
        if (s.chain.length > before.chain.length) {
          accepted++;
          expect(s.chain.length).toBe(before.chain.length + 1);
          expect(s.chain.at(-1)!.word[0]).toBe(requiredLetter(before));
          const used = s.chain.map((e) => canonicalOf(category, e.word));
          expect(new Set(used).size).toBe(used.length);
        }
      }
    }
    expect(accepted).toBeGreaterThan(300);
  }, 30_000);
});

describe("damaged saves", () => {
  const start = { word: "TIGER", points: 0, tier: "start", bonus: 0 };
  const run = (extra: object) => JSON.stringify({ puzzle: "animals:TIGER:x", phase: "playing", chain: [start], skipsUsed: 0, combo: 0, letterOverride: null, endsAt: 5, ...extra });

  it("are ignored or repaired", () => {
    const data = fakeStorage();
    for (const bad of ["", "{", "null", "[]", "7", run({ chain: [] }), run({ chain: [null] }), run({ chain: ["TIGER"] }), run({ chain: [{}] }), run({ chain: [{ ...start, points: "9" }] }), run({ chain: [{ ...start, tier: "hax" }] }), run({ endsAt: "soon" }), run({ phase: "done" })]) {
      data.set(INFINITE_RUN, bad);
      expect(loadSavedRun(INFINITE_RUN), bad).toBeNull();
    }
    data.set(INFINITE_RUN, run({ skipsUsed: -50, combo: 1e9, letterOverride: 5 }));
    expect(loadSavedRun(INFINITE_RUN)).toMatchObject({ skipsUsed: 0, combo: 0, letterOverride: null });
  });

  it("the daily counts once, for its own day only", () => {
    const data = fakeStorage();
    const chain = [{ ...start, tier: "start" as const }];
    saveDailyDone({ puzzle: 40, chain, usedEveryWord: false });
    saveDailyDone({ puzzle: 40, chain: [...chain, ...chain], usedEveryWord: false });
    expect(loadDailyDone(40)?.chain).toHaveLength(1);
    expect(loadDailyDone(41)).toBeNull();
    saveDailyDone({ puzzle: 41, chain, usedEveryWord: true });
    expect(loadDailyDone(41)?.usedEveryWord).toBe(true);
    data.set("endigo-daily-done", '{"puzzle":41,"chain":[null]}');
    expect(loadDailyDone(41)).toBeNull();
  });
});
