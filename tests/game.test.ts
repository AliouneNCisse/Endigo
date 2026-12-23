import { describe, it, expect } from "vitest";
import animals from "../data/categories/animals.json";
import puzzles from "../data/puzzles.json";
import { CATEGORIES, type Category } from "../features/categories";
import { wordScore } from "../lib/scoring";
import {
  createReducer,
  initialState,
  requiredLetter,
  totalScore,
  GAME_MS,
  REVEAL_MS,
  PASS_PENALTY_MS,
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
  return [...rest.split("").map((letter): Action => ({ type: "type", letter })), { type: "submit" }];
}

const started = () => run(initialState("TIGER"), { type: "start", now: 1000 });

describe("game reducer", () => {
  it("starts a 60-second clock", () => {
    const s = started();
    expect(s.phase).toBe("playing");
    expect(s.endAt).toBe(1000 + GAME_MS);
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
    expect(totalScore(s.chain)).toBe(expected.total);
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

  it("allows one pass, costing 5 seconds", () => {
    const s1 = run(started(), { type: "pass" });
    expect(s1.passUsed).toBe(true);
    expect(s1.endAt).toBe(1000 + GAME_MS - PASS_PENALTY_MS);
    expect(requiredLetter(s1)).not.toBe("R");
    const s2 = run(s1, { type: "pass" });
    expect(s2.endAt).toBe(s1.endAt);
    expect(requiredLetter(s2)).toBe(requiredLetter(s1));
    expect(s2.skipDeniedId).toBe(1);
  });

  it("reveals the word first, then starts the clock after the countdown", () => {
    const r = run(initialState("TIGER"), { type: "reveal", now: 0 });
    expect(r.phase).toBe("reveal");
    expect(run(r, { type: "tick", now: REVEAL_MS - 1 }).phase).toBe("reveal");
    const p = run(r, { type: "tick", now: REVEAL_MS });
    expect(p.phase).toBe("playing");
    expect(p.endAt).toBe(REVEAL_MS + GAME_MS);
  });

  it("resumes a saved round with its words, skip and time left", () => {
    const played = run(started(), ...typeWord("ABBIT"));
    expect(played.chain).toHaveLength(2);
    const resumed = run(initialState("TIGER"), {
      type: "resume",
      now: 5000,
      run: { chain: played.chain, passUsed: true, letterOverride: null, msLeft: 42_000 },
    });
    expect(resumed.phase).toBe("playing");
    expect(resumed.chain).toEqual(played.chain);
    expect(resumed.passUsed).toBe(true);
    expect(resumed.endAt).toBe(5000 + 42_000);
    expect(requiredLetter(resumed)).toBe("T");
  });

  it("picks the countdown up where a refresh left it", () => {
    const resumed = run(initialState("TIGER"), { type: "resumeReveal", now: 1000, msLeft: 2300 });
    expect(resumed.phase).toBe("reveal");
    expect(resumed.revealEndsAt).toBe(3300);
    const started = run(resumed, { type: "tick", now: 3300 });
    expect(started.phase).toBe("playing");
    expect(started.endAt).toBe(3300 + GAME_MS);
  });

  it("lets the player skip the countdown", () => {
    const p = run(initialState("TIGER"), { type: "reveal", now: 0 }, { type: "start", now: 500 });
    expect(p.phase).toBe("playing");
    expect(p.endAt).toBe(500 + GAME_MS);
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

    const filled = run(offered, { type: "submit" });
    expect(filled.input).toBe("ARWHAL");
    expect(filled.suggestion?.stage).toBe("filled");
    expect(filled.chain).toHaveLength(1);

    const submitted = run(filled, { type: "submit" });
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
    const s = run(started(), { type: "tick", now: 1000 + GAME_MS });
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
      s = play(s, { type: "submit" });
      expect(s.chain.at(-1)?.word, w).toBe(w);
      expect(starts.has(requiredLetter(s)), w).toBe(true);
      // The free letter is only for real dead ends, and doesn't use up the skip.
      expect(s.letterOverride === null, w).toBe(starts.has(w[w.length - 1]));
      expect(s.passUsed).toBe(false);
    }
  });
});
