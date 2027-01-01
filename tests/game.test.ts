import { describe, it, expect } from "vitest";
import { litFor, sizeFor } from "../features/game/comboFire";
import animals from "../data/categories/animals.json";
import puzzles from "../data/puzzles.json";
import { CATEGORIES, canonicalOf, playableWords, type Category } from "../features/categories";
import { wordScore } from "../lib/scoring";
import {
  createReducer,
  initialState,
  msLeft,
  requiredLetter,
  totalScore,
  WORD_MS,
  COMBO_START,
  comboBonus,
  REVEAL_MS,
  TRAP_BONUS,
  type Action,
  type GameState,
} from "../features/game/reducer";

const category = animals as Category;
const reducer = createReducer(category);

function run(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce(reducer, state);
}

function typeWord(rest: string): Action[] {
  return [...rest.split("").map((letter): Action => ({ type: "type", letter })), { type: "submit", now: 1000 }];
}

const started = () => run(initialState("TIGER"), { type: "start", now: 1000 });

describe("game reducer", () => {
  it("starts a 15-second clock", () => {
    expect(WORD_MS).toBe(15_000);
    const s = started();
    expect(s.phase).toBe("playing");
    expect(s.endAt).toBe(1000 + WORD_MS);
    expect(requiredLetter(s)).toBe("R");
  });

  it("accepts a valid word and scores it with fixed points", () => {
    const s = run(started(), ...typeWord("ABBIT"));
    // Points come from the word list's fixed frequency, so compute the expected score from the data.
    const expected = wordScore("RABBIT", category.words.RABBIT, category.top);
    expect(s.chain.map((e) => e.word)).toEqual(["TIGER", "RABBIT"]);
    expect(s.chain[1].points).toBe(expected.total);
    expect(s.chain[1].tier).toBe(expected.tier);
    expect(requiredLetter(s)).toBe("T");
    expect(totalScore(s.chain)).toBe(expected.total + COMBO_START);
  });

  it("starts the clock again after a valid word, but not after a wrong one", () => {
    const at = (now: number, rest: string): Action[] => [...typeWord(rest).slice(0, -1), { type: "submit", now }];
    const s = run(started(), ...at(11_000, "ABBIT"));
    expect(s.endAt).toBe(11_000 + WORD_MS);
    const wrong = run(s, ...at(20_000, "RUCK"));
    expect(wrong.messageKind).toBe("error");
    expect(wrong.endAt).toBe(11_000 + WORD_MS);
    expect(run(wrong, { type: "tick", now: 11_000 + WORD_MS }).phase).toBe("done");
  });

  it("doesn't take a word or a skip after the time ran out", () => {
    const late = run(started(), ...typeWord("ABBIT").slice(0, -1), { type: "submit", now: 1000 + WORD_MS });
    expect(late.phase).toBe("done");
    expect(late.chain).toHaveLength(1);
    expect(run(started(), { type: "pass", now: 1000 + WORD_MS, roll: 0.5 })).toMatchObject({ phase: "done", skipsUsed: 0 });
  });

  it("rejects words outside the category with a message", () => {
    const s = run(started(), ...typeWord("ADIO"));
    expect(s.chain).toHaveLength(1);
    expect(s.message).toBe("Not an animal we know");
    expect(s.messageKind).toBe("error");
  });

  it("gives a trap bonus for escaping a hard letter", () => {
    const s = run(initialState("LYNX"), { type: "start", now: 0 }, ...typeWord("ERUS"));
    expect(s.chain[1]).toMatchObject({ word: "XERUS", bonus: TRAP_BONUS });
  });

  it("doubles the bonus for words in a row, until a skip", () => {
    const one = run(started(), ...typeWord("ABBIT"));
    expect(one.combo).toBe(1);
    expect(totalScore(one.chain)).toBe(one.chain[1].points + 10);
    const wrong = run(one, ...typeWord("ZZZZ"));
    expect(wrong.combo).toBe(1); // a wrong word doesn't break it
    const two = run(one, ...typeWord("ERMITE"));
    expect(two.combo).toBe(2);
    expect(totalScore(two.chain)).toBe(two.chain[1].points + two.chain[2].points + 10 + 20);
    const skipped = run(two, { type: "pass", now: 1000, roll: 0.5 });
    expect(skipped.combo).toBe(0);
    expect(totalScore(skipped.chain)).toBe(totalScore(two.chain)); // what's earned stays
  });

  it("doubles the combo bonus from 10, up to 1,280", () => {
    expect([0, 1, 2, 3, 4, 7, 8, 9, 60].map(comboBonus)).toEqual([0, COMBO_START, 20, 40, 80, 640, 1280, 1280, 1280]);
  });

  it("allows 3 skips, each with a new letter and a full clock", () => {
    let s = started();
    const letters = [requiredLetter(s)];
    for (let n = 1; n <= 3; n++) {
      s = run(s, { type: "pass", now: n * 10_000, roll: 0.5 });
      expect(s.skipsUsed).toBe(n);
      expect(s.endAt).toBe(n * 10_000 + WORD_MS);
      letters.push(requiredLetter(s));
    }
    expect(new Set(letters).size).toBe(4); // never back to a letter you just skipped
    const denied = run(s, { type: "pass", now: 31_000, roll: 0.5 });
    expect(denied).toMatchObject({ endAt: s.endAt, letterOverride: s.letterOverride, skipsUsed: 3, skipDeniedId: 1 });
  });

  it("skips to a random letter, any of them as likely, always with words to play", () => {
    const words = Object.keys(playableWords(animals));
    const counts = new Map<string, number>();
    for (let n = 0; n < 1_000; n++) {
      const letter = requiredLetter(run(started(), { type: "pass", now: 1000, roll: n / 1_000 }));
      counts.set(letter, (counts.get(letter) ?? 0) + 1);
    }
    expect(counts.has("R")).toBe(false); // TIGER's own letter
    expect(counts.size).toBeGreaterThan(15);
    expect(Math.max(...counts.values()) - Math.min(...counts.values())).toBeLessThanOrEqual(1);
    for (const l of counts.keys()) expect(words.filter((w) => w[0] === l).length).toBeGreaterThanOrEqual(4);
    expect(requiredLetter(run(started(), { type: "pass", now: 1000, roll: 1 }))).toMatch(/^[A-Z]$/);
  });

  it("never skips back to a letter skipped since the last word", () => {
    for (let n = 0; n < 200; n++) {
      let s = started();
      const seen = [requiredLetter(s)];
      for (const roll of [n / 200, (n * 7 % 200) / 200, (n * 13 % 200) / 200]) {
        s = run(s, { type: "pass", now: 1000, roll });
        seen.push(requiredLetter(s));
      }
      expect(new Set(seen).size).toBe(4);
    }
  });

  it("carries on from a skip's letter, with the other skips still there", () => {
    const rolls = Array.from({ length: 100 }, (_, n) => n / 100);
    const toS = rolls.find((roll) => requiredLetter(run(started(), { type: "pass", now: 1000, roll })) === "S")!;
    const s = run(started(), { type: "pass", now: 1000, roll: toS }, ...typeWord("HARK"), { type: "pass", now: 1000, roll: 0.5 });
    expect(s.chain.at(-1)?.word).toBe("SHARK");
    expect(s.skipsUsed).toBe(2);
    expect(requiredLetter(s)).not.toBe("K");
  });

  it("reveals the word first, then starts the clock after the countdown", () => {
    const r = run(initialState("TIGER"), { type: "reveal", now: 0 });
    expect(r.phase).toBe("reveal");
    expect(run(r, { type: "tick", now: REVEAL_MS - 1 }).phase).toBe("reveal");
    const p = run(r, { type: "tick", now: REVEAL_MS });
    expect(p.phase).toBe("playing");
    expect(p.endAt).toBe(REVEAL_MS + WORD_MS);
  });

  describe("after a refresh", () => {
    const ready = () => initialState("TIGER");
    const played = run(started(), ...typeWord("ABBIT"));
    const playing = { phase: "playing", chain: played.chain, skipsUsed: 2, combo: 4, letterOverride: null, endsAt: 50_000 } as const;
    const countdown = { phase: "reveal", chain: ready().chain, skipsUsed: 0, combo: 0, letterOverride: null, endsAt: 5_000 } as const;

    it("keeps the words and the skips used, and the clock never stopped", () => {
      const back = run(ready(), { type: "resume", now: 40_000, run: playing });
      expect(back.phase).toBe("playing");
      expect(back.chain).toEqual(played.chain);
      expect(back.skipsUsed).toBe(2);
      expect(back.combo).toBe(4);
      expect(back.endAt).toBe(50_000); // the same moment as before
      expect(msLeft(back)).toBe(10_000);
      expect(requiredLetter(back)).toBe("T");
    });

    it("is over if the time ran out meanwhile, with the words kept", () => {
      const back = run(ready(), { type: "resume", now: 50_000, run: playing });
      expect(back.phase).toBe("done");
      expect(back.chain).toEqual(played.chain);
    });

    it("carries the countdown on too, into the round and out the other side", () => {
      const at = (now: number) => run(ready(), { type: "resume", now, run: countdown });
      expect(at(3_000)).toMatchObject({ phase: "reveal", revealEndsAt: 5_000 });
      expect(at(15_000)).toMatchObject({ phase: "playing", endAt: 5_000 + WORD_MS });
      expect(at(5_000 + WORD_MS).phase).toBe("done");
    });

    it("never gives more than a full clock if the computer's time was turned back", () => {
      expect(msLeft(run(ready(), { type: "resume", now: -10_000_000, run: playing }))).toBe(WORD_MS);
    });
  });

  it("doesn't wait for a sleeping computer during the countdown", () => {
    const r = run(initialState("TIGER"), { type: "reveal", now: 0 });
    expect(run(r, { type: "tick", now: 10 * 60_000 }).phase).toBe("done");
  });

  it("lets the player skip the countdown", () => {
    const p = run(initialState("TIGER"), { type: "reveal", now: 0 }, { type: "start", now: 500 });
    expect(p.phase).toBe("playing");
    expect(p.endAt).toBe(500 + WORD_MS);
  });

  it("clears a wrong word only when the setting is on and nothing is suggested", () => {
    const strict = createReducer(category, { autocorrect: true, clearWrong: true, revealMs: REVEAL_MS });
    const go = (r: typeof reducer, s: GameState, ...as: Action[]) => as.reduce(r, s);
    const start = run(initialState("FALCON"), { type: "start", now: 0 });

    const nonsense = go(strict, start, ...typeWord("QQQQ"));
    expect(nonsense.input).toBe("");
    expect(nonsense.messageKind).toBe("error");

    // A close misspelling still gets its "Did you mean …?" and keeps the letters.
    const typo = go(strict, start, ...typeWord("ARWAL"));
    expect(typo.suggestion?.word).toBe("NARWHAL");
    expect(typo.input).toBe("ARWAL");

    // Off (the default): the wrong word stays so it can be fixed.
    const kept = run(start, ...typeWord("QQQQ"));
    expect(kept.input).toBe("QQQQ");
  });

  it("autocorrects: 1st Enter suggests, 2nd fills it in, 3rd submits", () => {
    const start = run(initialState("FALCON"), { type: "start", now: 0 });
    const offered = run(start, ...typeWord("ARWAL"));
    expect(offered.chain).toHaveLength(1);
    expect(offered.suggestion).toEqual({ word: "NARWHAL", stage: "offered" });
    expect(offered.message).toBe("Did you mean NARWHAL? Press Enter to use it");

    const filled = run(offered, { type: "submit", now: 1000 });
    expect(filled.input).toBe("ARWHAL");
    expect(filled.suggestion?.stage).toBe("filled");
    expect(filled.chain).toHaveLength(1);

    const submitted = run(filled, { type: "submit", now: 1000 });
    expect(submitted.chain.map((e) => e.word)).toEqual(["FALCON", "NARWHAL"]);
    expect(submitted.suggestion).toBeNull();
  });

  it("drops the suggestion if the player keeps typing", () => {
    const start = run(initialState("FALCON"), { type: "start", now: 0 });
    const offered = run(start, ...typeWord("ARWAL"));
    const edited = run(offered, { type: "back" });
    expect(edited.suggestion).toBeNull();
  });

  it("doesn't suggest anything for words that are way off", () => {
    const s = run(started(), ...typeWord("QXZZY"));
    expect(s.suggestion).toBeNull();
    expect(s.message).toBe("Not an animal we know");
  });

  it("accepts nicknames, scoring them by the length typed", () => {
    // TIGER ends in R, so both RHINO and RHINOCEROS can follow it.
    const viaNickname = run(initialState("TIGER"), { type: "start", now: 0 }, ...typeWord("HINO"));
    const viaFullName = run(initialState("TIGER"), { type: "start", now: 0 }, ...typeWord("HINOCEROS"));
    const nick = viaNickname.chain[1];
    const full = viaFullName.chain[1];
    expect(nick).toMatchObject({ word: "RHINO", aliasOf: "RHINOCEROS" });
    expect(full.word).toBe("RHINOCEROS");
    expect(nick.tier).toBe(full.tier);
    expect(nick.points).toBeLessThan(full.points);
  });

  it("treats a nickname and its full name as the same word for repeats", () => {
    const afterRhino = run(initialState("TIGER"), { type: "start", now: 0 }, ...typeWord("HINO"));
    // Jump back to R so RHINOCEROS can be tried right after RHINO.
    const again = run({ ...afterRhino, letterOverride: "R" }, ...typeWord("HINOCEROS"));
    expect(again.chain).toHaveLength(2);
    expect(again.message).toBe("Already in your chain");
  });

  it("asks for something more specific when the answer is a group name", () => {
    // TIGER ends in R: RODENT is a group of animals, not an animal.
    const s = run(started(), ...typeWord("ODENT"));
    expect(s.chain).toHaveLength(1);
    expect(s.message).toBe("Be more specific");
    expect(s.suggestion).toBeNull();
  });

  it("ends when time runs out", () => {
    const s = run(started(), { type: "tick", now: 1000 + WORD_MS });
    expect(s.phase).toBe("done");
  });
});

describe("puzzles.json", () => {
  it("gives every puzzle a pronunciation", () => {
    for (const p of puzzles) {
      expect(p.pronunciation.syllables.length).toBeGreaterThan(0);
      expect(p.pronunciation.stress).toBeLessThan(p.pronunciation.syllables.length);
      expect(p.pronunciation.ipa).not.toBe("");
    }
  });

  it("only uses start words that are in their category", () => {
    for (const p of puzzles) {
      expect(Object.keys(CATEGORIES)).toContain(p.category);
      expect(Object.keys(CATEGORIES[p.category].words)).toContain(p.start);
    }
  });
});

describe.each(Object.entries(CATEGORIES))("category: %s", (_id, cat) => {
  it("has only uppercase words of 3+ letters", () => {
    for (const w of Object.keys(cat.words)) expect(w).toMatch(/^[A-Z]{3,}$/);
  });

  it("never lets a too-general word be played", () => {
    for (const g of cat.general ?? []) expect(Object.keys(cat.words)).not.toContain(g);
  });

  it("only has nicknames that point to real words", () => {
    for (const [alias, main] of Object.entries(cat.aliases ?? {})) {
      expect(alias).toMatch(/^[A-Z]{3,}$/);
      expect(Object.keys(cat.words)).toContain(main);
      expect(Object.keys(cat.words)).not.toContain(alias);
    }
  });

  it("never leaves a player with a letter nothing starts with", () => {
    const all = [...Object.keys(cat.words), ...Object.keys(cat.aliases ?? {})];
    const starts = new Set(all.map((w) => w[0]));
    const play = createReducer(cat);
    for (const w of all) {
      let s = play(initialState(`A${w[0]}`), { type: "start", now: 0 });
      for (const letter of w.slice(1)) s = play(s, { type: "type", letter });
      s = play(s, { type: "submit", now: 1000 });
      expect(s.chain.at(-1)?.word, w).toBe(w);
      expect(starts.has(requiredLetter(s)), w).toBe(true);
      // The free letter is only for real dead ends, and doesn't use up a skip.
      expect(s.letterOverride === null, w).toBe(starts.has(w[w.length - 1]));
      expect(s.skipsUsed).toBe(0);
    }
  });
});

describe("a very long round", () => {
  it.each(Object.entries(CATEGORIES))("%s can be played to its very last word, then ends", (_, cat) => {
    const play = createReducer(cat);
    const left = new Map<string, string[]>();
    for (const w of Object.keys(playableWords(cat))) left.set(w[0], [...(left.get(w[0]) ?? []), w]);
    let s = play(initialState("START"), { type: "start", now: 0 });
    const canon = (w: string) => canonicalOf(cat, w);
    while (s.phase === "playing") {
      const used = new Set(s.chain.map((e) => canon(e.word)));
      const options = (left.get(requiredLetter(s)) ?? []).filter((w) => !used.has(canon(w)));
      if (options.length === 0) break;
      for (const letter of options[0].slice(1)) s = play(s, { type: "type", letter });
      s = play(s, { type: "submit", now: 1000 });
    }
    expect(s.phase).toBe("done");
    expect(new Set(s.chain.slice(1).map((e) => canon(e.word))).size).toBe(new Set(Object.keys(playableWords(cat)).map(canon)).size);
  });
});

describe("combo effects", () => {
  it("lights the fire gradually from 6 to 9, and stops growing at 15", () => {
    const lit = [5, 6, 7, 8, 9, 10, 40].map(litFor);
    expect(lit[0]).toBe(0);
    for (let i = 1; i <= 4; i++) expect(lit[i]).toBeGreaterThan(lit[i - 1]);
    expect(lit.slice(4)).toEqual([1, 1, 1]);
    expect(sizeFor(15)).toBeGreaterThan(sizeFor(12));
    expect(sizeFor(16)).toBe(sizeFor(15));
    expect(sizeFor(60)).toBe(sizeFor(15));
  });
});
