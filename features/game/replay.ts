/**
 * Plays a finished round again from the player's moves, with the same rules the browser used. The
 * server does this to work out a score for itself instead of trusting the one it's told.
 */
import { getCategory } from "@/features/categories";
import { createReducer, initialState, totalScore, type Move } from "./reducer";

/** Nobody types and sends a word faster than this. */
const FASTEST_WORD_MS = 250;

export type Replay = {
  score: number;
  words: number;
  /** How long the round lasted, from the clock starting to it running out. */
  tookMs: number;
};

/**
 * Behavior: Plays a round again. Every move has to be one the game would have accepted, at a time
 *   it could have been made.
 * Exceptions: None.
 * Returns: How the round went, or null if it couldn't have happened.
 * Parameters:
 *   puzzle - the round's category and starting word
 *   moves - what the player did, in order
 */
export function replay(puzzle: { category: string; start: string }, moves: Move[]): Replay | null {
  const reducer = createReducer(getCategory(puzzle.category));
  let state = reducer(initialState(puzzle.start), { type: "start", now: 0 });
  let last = 0;
  for (const move of moves) {
    const before = state;
    if (move.at < last) return null;
    if ("word" in move) {
      if (move.at - last < FASTEST_WORD_MS) return null;
      for (const letter of move.word.slice(1)) state = reducer(state, { type: "type", letter });
      state = reducer(state, { type: "submit", now: move.at });
      if (state.chain.length !== before.chain.length + 1 || state.chain[state.chain.length - 1].word !== move.word) return null;
    } else {
      state = reducer(state, { type: "pass", now: move.at, roll: move.roll });
      if (state.skipsUsed !== before.skipsUsed + 1) return null;
    }
    last = move.at;
  }
  return { score: totalScore(state.chain), words: state.chain.length - 1, tookMs: state.phase === "done" ? last : state.endAt };
}
