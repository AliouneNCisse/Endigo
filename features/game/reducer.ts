import { validateMove, type MoveResult } from "@/lib/validate";
import { wordScore, type Tier } from "@/lib/scoring";
import { nearestWord } from "@/lib/suggest";
import { canonicalOf, playableWords, type Category } from "@/features/categories";

export const GAME_MS = 60_000;
/** Time to read the category and starting word before the clock starts. */
export const REVEAL_MS = 5_000;
export const PASS_PENALTY_MS = 5_000;
export const TRAP_LETTERS = ["X", "Q", "Z", "J"];
export const TRAP_BONUS = 40;
const MAX_LETTERS = 15;
/** Letters a pass can jump to, friendliest first. */
const PASS_LETTERS = "STCPBRMLDGHAEFKW".split("");

export type Entry = {
  word: string;
  points: number;
  tier: Tier | "start";
  bonus: number;
  /** Set when the player typed a nickname, e.g. RHINO -> "RHINOCEROS". */
  aliasOf?: string;
};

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
  passUsed: boolean;
  /** Increments each time the player tries to skip after already using it. */
  skipDeniedId: number;
  /**
   * Autocorrect for misspelled words:
   * "offered" = we showed "Did you mean X?" (Enter fills it in),
   * "filled"  = X is now in the box (Enter submits it).
   */
  suggestion: { word: string; stage: "offered" | "filled" } | null;
  /** When the reveal countdown ends and the clock starts. */
  revealEndsAt: number;
  endAt: number;
  now: number;
};

export type Action =
  | { type: "reveal"; now: number }
  | { type: "start"; now: number }
  /** Pick up a round saved before the page was refreshed: the clock restarts with the time that was left. */
  | {
      type: "resume";
      now: number;
      run: { chain: Entry[]; passUsed: boolean; letterOverride: string | null; msLeft: number };
    }
  /** Pick up the countdown (before the clock starts) where a refresh left it. */
  | { type: "resumeReveal"; now: number; msLeft: number }
  | { type: "tick"; now: number }
  | { type: "type"; letter: string }
  | { type: "back" }
  | { type: "submit" }
  | { type: "pass" };

export function initialState(startWord: string): GameState {
  return {
    phase: "ready",
    chain: [{ word: startWord.toUpperCase(), points: 0, tier: "start", bonus: 0 }],
    input: "",
    message: null,
    messageKind: "info",
    messageId: 0,
    letterOverride: null,
    passUsed: false,
    skipDeniedId: 0,
    suggestion: null,
    revealEndsAt: 0,
    endAt: 0,
    now: 0,
  };
}

export function requiredLetter(state: GameState): string {
  if (state.letterOverride) return state.letterOverride;
  const last = state.chain[state.chain.length - 1].word;
  return last[last.length - 1];
}

export function totalScore(chain: Entry[]): number {
  return chain.reduce((sum, e) => sum + e.points + e.bonus, 0);
}

export function msLeft(state: GameState): number {
  if (state.phase === "ready" || state.phase === "reveal") return GAME_MS;
  return Math.max(0, state.endAt - state.now);
}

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
        return { ...state, phase: "playing", endAt: action.now + GAME_MS, now: action.now };

      case "resume":
        if (state.phase !== "ready") return state;
        return {
          ...state,
          phase: "playing",
          chain: action.run.chain,
          passUsed: action.run.passUsed,
          letterOverride: action.run.letterOverride,
          endAt: action.now + action.run.msLeft,
          now: action.now,
          message: "Welcome back! Your clock is running again",
          messageKind: "info",
          messageId: state.messageId + 1,
        };

      case "resumeReveal":
        if (state.phase !== "ready") return state;
        return { ...state, phase: "reveal", revealEndsAt: action.now + action.msLeft, now: action.now };

      case "tick":
        if (state.phase === "reveal") {
          if (action.now < state.revealEndsAt) return { ...state, now: action.now };
          return { ...state, phase: "playing", endAt: state.revealEndsAt + GAME_MS, now: action.now };
        }
        if (state.phase !== "playing") return state;
        if (action.now >= state.endAt) return { ...state, now: action.now, phase: "done" };
        return { ...state, now: action.now };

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
        const freeLetter = canStart(nextLetter) ? null : (PASS_LETTERS.find(canStart) ?? null);
        const notes = [
          bonus ? `Trap escaped! +${bonus}` : null,
          freeLetter ? `Nothing starts with ${nextLetter}! Free letter: ${freeLetter}` : null,
        ].filter(Boolean);
        return {
          ...state,
          chain: [
            ...state.chain,
            {
              word: result.word,
              points: score.total,
              tier: score.tier,
              bonus,
              ...(main !== result.word ? { aliasOf: main } : {}),
            },
          ],
          input: "",
          letterOverride: freeLetter,
          suggestion: null,
          message: notes.length > 0 ? notes.join(" · ") : null,
          messageKind: "info",
          messageId: state.messageId + 1,
        };
      }

      case "pass": {
        if (state.phase !== "playing") return state;
        if (state.passUsed) return { ...state, skipDeniedId: state.skipDeniedId + 1 };
        const current = requiredLetter(state);
        const used = new Set(state.chain.map((e) => e.word));
        const next =
          PASS_LETTERS.find(
            (l) => l !== current && [...words].some((w) => w[0] === l && !used.has(w))
          ) ?? current;
        return {
          ...state,
          passUsed: true,
          endAt: state.endAt - PASS_PENALTY_MS,
          letterOverride: next,
          input: "",
          suggestion: null,
          message: `Skipped: now starts with ${next} (−5s)`,
          messageKind: "info",
          messageId: state.messageId + 1,
        };
      }
    }
  };
}
