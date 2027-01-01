import { WORD_SECONDS } from "@/lib/gameLength";
import { validateMove, type MoveResult } from "@/lib/validate";
import { wordScore, type Tier } from "@/lib/scoring";
import { nearestWord } from "@/lib/suggest";
import { canonicalOf, playableWords, type Category } from "@/features/categories";

/**
 * The clock is for one word, not the whole round: a valid word or a skip starts it again, and
 * the round lasts until it runs out.
 */
export const WORD_MS = WORD_SECONDS * 1000;
/** Time to read the category and starting word before the clock starts. */
export const REVEAL_MS = 5_000;
/** Skips in each round. Each one gives a new letter and a full clock. */
export const SKIPS = 3;
export const TRAP_LETTERS = ["X", "Q", "Z", "J"];
export const TRAP_BONUS = 40;
/** Combo: the bonus for the first word, which doubles with every word in a row without a skip. */
export const COMBO_START = 10;
/**
 * The doubling stops here (the 8th word in a row). A round can go on for as long as the player
 * keeps finding words, and without a limit the 30th would be worth 5 billion points.
 */
export const COMBO_MAX = 1_280;

/**
 * Behavior: Works out the bonus for the nth word in a row: 10, 20, 40, 80… up to COMBO_MAX.
 * Exceptions: None.
 * Returns: The bonus points. 0 if n is less than 1.
 * Parameters:
 *   n - which word in a row it is, from 1
 */
export function comboBonus(n: number): number {
  return n < 1 ? 0 : Math.min(COMBO_START * 2 ** (n - 1), COMBO_MAX);
}
const MAX_LETTERS = 15;
/** A skip lands on a letter with at least this many unused words, so that it helps. */
const SKIP_CHOICES = 4;
/** The letters a dead end tries, friendliest first. Any will do, so the round only ends early when no words are left at all. */
const FREE_LETTERS = "STCPBRMLDGHAEFKWNOIVUYJZQX".split("");

export type Entry = {
  word: string;
  points: number;
  tier: Tier | "start";
  /** Trap letter bonus. */
  bonus: number;
  /** Which word in a row this was without a skip (1 = the first). Its bonus is comboBonus(combo). */
  combo?: number;
  /** Set when the player typed a nickname, e.g. RHINO -> "RHINOCEROS". */
  aliasOf?: string;
};

/**
 * One thing the player did, `at` milliseconds into the round. A round can be played again from
 * these alone, which is how the server checks a score (see replay.ts).
 */
export type Move = { at: number; word: string } | { at: number; roll: number };

export type Phase = "ready" | "reveal" | "playing" | "done";

export type GameState = {
  phase: Phase;
  chain: Entry[];
  /** Letters typed after the required first letter. */
  input: string;
  message: string | null;
  messageKind: "error" | "info";
  /** Increments on every new message so the UI can replay its animation. */
  messageId: number;
  letterOverride: string | null;
  /** Letters skipped since the last word, so that another skip doesn't give one back. */
  skippedLetters: string[];
  skipsUsed: number;
  /** Words in a row since the start or the last skip. A wrong word doesn't break it. */
  combo: number;
  /** Increments each time the player tries to skip after running out. */
  skipDeniedId: number;
  /**
   * Autocorrect for misspelled words:
   * "offered" = we showed "Did you mean X?" (Enter fills it in),
   * "filled"  = X is now in the box (Enter submits it).
   */
  suggestion: { word: string; stage: "offered" | "filled" } | null;
  /**
   * Times are real clock times (Date.now()), so they mean the same after a refresh or after the
   * computer has been asleep. revealEndsAt: the countdown ends and the clock starts.
   */
  revealEndsAt: number;
  endAt: number;
  now: number;
  /** When the clock first started. */
  startedAt: number;
  /** Every accepted word and skip, in order. Null if part of the round wasn't recorded. */
  moves: Move[] | null;
};

/** What's needed to pick a round up again. `endsAt` is when its countdown or clock runs out. */
export type ResumableRun = {
  phase: "reveal" | "playing";
  chain: Entry[];
  skipsUsed: number;
  combo: number;
  letterOverride: string | null;
  endsAt: number;
  /** Missing from rounds saved by an older version. */
  startedAt?: number;
  moves?: Move[] | null;
};

export type Action =
  | { type: "reveal"; now: number }
  | { type: "start"; now: number }
  /**
   * Pick up a round after a refresh. Time never stops: it carries on as if the page had stayed
   * open, so it may have moved from the countdown to playing, or be over.
   */
  | { type: "resume"; now: number; run: ResumableRun }
  | { type: "tick"; now: number }
  | { type: "type"; letter: string }
  | { type: "back" }
  | { type: "submit"; now: number }
  /** Skip to a random letter. `roll` (0 up to 1) picks it, so the same action always gives the same letter. */
  | { type: "pass"; now: number; roll: number };

/**
 * Behavior: Sets up a round that hasn't started.
 * Exceptions: None.
 * Returns: The round, with only the starting word in its chain.
 * Parameters:
 *   startWord - the puzzle's starting word, in any capitals
 */
export function initialState(startWord: string): GameState {
  return {
    phase: "ready",
    chain: [{ word: startWord.toUpperCase(), points: 0, tier: "start", bonus: 0 }],
    input: "",
    message: null,
    messageKind: "info",
    messageId: 0,
    letterOverride: null,
    skippedLetters: [],
    skipsUsed: 0,
    combo: 0,
    skipDeniedId: 0,
    suggestion: null,
    revealEndsAt: 0,
    endAt: 0,
    now: 0,
    startedAt: 0,
    moves: [],
  };
}

/**
 * Behavior: Finds the letter the next word has to start with: the one from a skip or a dead end, or
 *   else the last letter of the last word.
 * Exceptions: None.
 * Returns: One capital letter.
 * Parameters:
 *   state - the round
 */
export function requiredLetter(state: GameState): string {
  if (state.letterOverride) return state.letterOverride;
  const last = state.chain[state.chain.length - 1].word;
  return last[last.length - 1];
}

/**
 * Behavior: Adds up everything a word earned: its points, the trap bonus and the combo bonus.
 * Exceptions: None.
 * Returns: The points.
 * Parameters:
 *   e - the word's place in the chain
 */
export function entryTotal(e: Entry): number {
  return e.points + e.bonus + comboBonus(e.combo ?? 0);
}

/**
 * Behavior: Adds up a whole chain.
 * Exceptions: None.
 * Returns: The score.
 * Parameters:
 *   chain - the words played, with the starting word first
 */
export function totalScore(chain: Entry[]): number {
  return chain.reduce((sum, e) => sum + entryTotal(e), 0);
}

/**
 * Behavior: Moves the round on to a moment in time: the countdown gives way to the clock, and the
 *   clock runs out.
 * Exceptions: None.
 * Returns: The round at that moment. The same object if the round hasn't started or is over.
 * Parameters:
 *   state - the round
 *   now - the time, in milliseconds
 */
function passTime(state: GameState, now: number): GameState {
  let next = state;
  if (next.phase === "reveal" && now >= next.revealEndsAt) {
    next = { ...next, phase: "playing", endAt: next.revealEndsAt + WORD_MS, startedAt: next.revealEndsAt };
  }
  if (next.phase === "playing" && now >= next.endAt) next = { ...next, phase: "done" };
  return next.phase === "ready" || state.phase === "done" ? state : { ...next, now };
}

/**
 * Behavior: Works out how long is left for the next word.
 * Exceptions: None.
 * Returns: Milliseconds, never below 0. A full clock if it hasn't started yet.
 * Parameters:
 *   state - the round
 */
export function msLeft(state: GameState): number {
  if (state.phase === "ready" || state.phase === "reveal") return WORD_MS;
  return Math.max(0, state.endAt - state.now);
}

/**
 * Behavior: Puts the reason a word wasn't accepted into words.
 * Exceptions: None.
 * Returns: The message to show.
 * Parameters:
 *   reason - why it wasn't accepted
 *   category - the round's category, which the message may name
 */
function errorText(reason: Extract<MoveResult, { ok: false }>["reason"], category: Category): string {
  switch (reason) {
    case "too-short":
      return "Words need at least 3 letters";
    case "repeat":
      return "Already in your chain";
    case "not-in-category": {
      const article = /^[aeiou]/i.test(category.singular) ? "an" : "a";
      return `Not ${article} ${category.singular} we know`;
    }
    case "wrong-letter":
      return "Wrong starting letter";
  }
}

/** Player settings the game rules depend on. */
export type GameOptions = {
  autocorrect: boolean;
  /** Empty the box after a rejected word that has no suggestion. */
  clearWrong: boolean;
  revealMs: number;
};
const DEFAULT_OPTIONS: GameOptions = { autocorrect: true, clearWrong: false, revealMs: REVEAL_MS };

/**
 * Behavior: Makes the rules of a round for one category. The rules are a pure function: they never
 *   read the clock or change what they're given, and the time comes with each action.
 * Exceptions: None. An action that isn't possible right now changes nothing.
 * Returns: The reducer: it takes the round and an action, and returns the round after it.
 * Parameters:
 *   category - the words that count
 *   options - the player's settings that affect the rules
 */
export function createReducer(category: Category, options: GameOptions = DEFAULT_OPTIONS) {
  const playable = playableWords(category);
  const words = new Set(Object.keys(playable));
  const canonical = (w: string) => canonicalOf(category, w);

  return function reducer(state: GameState, action: Action): GameState {
    switch (action.type) {
      case "reveal":
        if (state.phase !== "ready") return state;
        return { ...state, phase: "reveal", revealEndsAt: action.now + options.revealMs, now: action.now };

      case "start":
        if (state.phase !== "ready" && state.phase !== "reveal") return state;
        return { ...state, phase: "playing", endAt: action.now + WORD_MS, startedAt: action.now, now: action.now };

      case "resume": {
        if (state.phase !== "ready") return state;
        const { phase, chain, skipsUsed, combo, letterOverride, endsAt } = action.run;
        const back = { ...state, phase, chain, skipsUsed, combo, letterOverride, now: action.now };
        // Never more than a full countdown or clock, in case the computer's time was changed.
        if (phase === "reveal") {
          return passTime({ ...back, revealEndsAt: Math.min(endsAt, action.now + options.revealMs) }, action.now);
        }
        return passTime(
          {
            ...back,
            startedAt: action.run.startedAt ?? 0,
            moves: (action.run.startedAt && action.run.moves) || null,
            endAt: Math.min(endsAt, action.now + WORD_MS),
            message: "Welcome back! The clock kept running",
            messageKind: "info",
            messageId: state.messageId + 1,
          },
          action.now
        );
      }

      case "tick":
        return passTime(state, action.now);

      case "type": {
        if (state.phase !== "playing") return state;
        const letter = action.letter.toUpperCase();
        if (!/^[A-Z]$/.test(letter) || state.input.length >= MAX_LETTERS - 1) return state;
        return { ...state, input: state.input + letter, message: null, suggestion: null };
      }

      case "back":
        if (state.phase !== "playing") return state;
        return { ...state, input: state.input.slice(0, -1), message: null, suggestion: null };

      case "submit": {
        // Too late, even if the clock hasn't ticked since the time ran out.
        state = passTime(state, action.now);
        if (state.phase !== "playing") return state;
        const letter = requiredLetter(state);

        // Second Enter after a suggestion: put the suggested word in the box.
        if (state.suggestion?.stage === "offered") {
          const word = state.suggestion.word;
          return {
            ...state,
            input: word.slice(1),
            suggestion: { word, stage: "filled" },
            message: `Press Enter to submit ${word}`,
            messageKind: "info",
            messageId: state.messageId + 1,
          };
        }

        const result = validateMove(
          letter + state.input,
          letter,
          state.chain.map((e) => e.word),
          words,
          canonical
        );
        if (!result.ok) {
          // Too broad (e.g. BIRD for animals): ask for something more specific instead.
          if (result.reason === "not-in-category" && category.general?.includes(letter + state.input)) {
            return {
              ...state,
              input: options.clearWrong ? "" : state.input,
              message: "Be more specific",
              messageKind: "error",
              messageId: state.messageId + 1,
              suggestion: null,
            };
          }
          // Misspelled? Offer the nearest word within 1-2 typos.
          const suggested =
            options.autocorrect && result.reason === "not-in-category"
              ? nearestWord(letter + state.input, playable, {
                  startsWith: letter,
                  // Skip anything that's the same animal as a word already played.
                  exclude: [...words].filter((w) =>
                    state.chain.some((e) => canonical(e.word) === canonical(w))
                  ),
                })
              : null;
          return {
            ...state,
            input: options.clearWrong && !suggested ? "" : state.input,
            message: suggested
              ? `Did you mean ${suggested}? Press Enter to use it`
              : errorText(result.reason, category),
            messageKind: "error",
            messageId: state.messageId + 1,
            suggestion: suggested ? { word: suggested, stage: "offered" } : null,
          };
        }
        const score = wordScore(result.word, playable[result.word], category.top);
        const main = canonical(result.word);
        const bonus = TRAP_LETTERS.includes(letter) ? TRAP_BONUS : 0;
        // Nothing left that starts with the next letter (KIDNEY in Body parts)? A new one, for free.
        const used = new Set([...state.chain.map((e) => canonical(e.word)), main]);
        const canStart = (l: string) => [...words].some((w) => w[0] === l && !used.has(canonical(w)));
        const nextLetter = result.word[result.word.length - 1];
        const freeLetter = canStart(nextLetter) ? null : (FREE_LETTERS.find(canStart) ?? null);
        const notes = [
          bonus ? `Trap escaped! +${bonus}` : null,
          freeLetter ? `Nothing starts with ${nextLetter}! Free letter: ${freeLetter}` : null,
        ].filter(Boolean);
        const outOfWords = !freeLetter && !canStart(nextLetter);
        return {
          ...state,
          // Every word in the category used: nothing left to play.
          phase: outOfWords ? "done" : "playing",
          endAt: action.now + WORD_MS,
          combo: state.combo + 1,
          chain: [
            ...state.chain,
            {
              word: result.word,
              points: score.total,
              tier: score.tier,
              bonus,
              combo: state.combo + 1,
              ...(main !== result.word ? { aliasOf: main } : {}),
            },
          ],
          moves: state.moves && [...state.moves, { at: action.now - state.startedAt, word: result.word }],
          input: "",
          letterOverride: freeLetter,
          skippedLetters: [],
          suggestion: null,
          message: notes.length > 0 ? notes.join(" · ") : null,
          messageKind: "info",
          messageId: state.messageId + 1,
        };
      }

      case "pass": {
        state = passTime(state, action.now);
        if (state.phase !== "playing") return state;
        if (state.skipsUsed >= SKIPS) return { ...state, skipDeniedId: state.skipDeniedId + 1 };
        const current = requiredLetter(state);
        const used = new Set(state.chain.map((e) => canonical(e.word)));
        const lastWord = state.chain[state.chain.length - 1].word;
        const avoid = new Set([current, lastWord[lastWord.length - 1], ...state.skippedLetters]);
        const choices = new Map<string, Set<string>>();
        for (const w of words) {
          if (avoid.has(w[0]) || used.has(canonical(w))) continue;
          choices.set(w[0], (choices.get(w[0]) ?? new Set()).add(canonical(w)));
        }
        // Any letter with plenty of words is as likely as the next. Near the end, the best that's left.
        const most = Math.max(0, ...[...choices.values()].map((c) => c.size));
        const letters = [...choices].filter(([, c]) => c.size >= Math.min(SKIP_CHOICES, most)).map(([l]) => l).sort();
        const next = letters[Math.min(letters.length - 1, Math.floor(action.roll * letters.length))] ?? current;
        return {
          ...state,
          skipsUsed: state.skipsUsed + 1,
          combo: 0,
          endAt: action.now + WORD_MS,
          letterOverride: next,
          moves: state.moves && [...state.moves, { at: action.now - state.startedAt, roll: action.roll }],
          skippedLetters: [...state.skippedLetters, current],
          input: "",
          suggestion: null,
          message: `Skipped: now starts with ${next}${state.combo > 0 ? ". Combo over!" : ""}`,
          messageKind: "info",
          messageId: state.messageId + 1,
        };
      }
    }
  };
}
