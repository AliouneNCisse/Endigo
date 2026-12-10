/**
 * A round in progress, saved in this browser so a refresh doesn't lose it.
 * The clock is paused while the page is closed: the player gets back exactly
 * the time they had left, and it starts again when they press Continue.
 */
import type { Entry } from "@/features/game/reducer";

export type SavedRun = {
  /** Which daily puzzle this run belongs to (a run from another day is ignored). */
  puzzle: number;
  chain: Entry[];
  passUsed: boolean;
  letterOverride: string | null;
  /** Milliseconds left on the clock when it was saved. */
  msLeft: number;
};

const KEY = "endigo-run";

/** Today's unfinished run, or null if there isn't one. */
export function loadRun(puzzle: number): SavedRun | null {
  try {
    const run = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as SavedRun | null;
    if (!run || run.puzzle !== puzzle || !Array.isArray(run.chain) || run.chain.length === 0) return null;
    if (!(run.msLeft > 0)) return null;
    return run;
  } catch {
    return null;
  }
}

export function saveRun(run: SavedRun): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(run));
  } catch {
    // Storage blocked: the run just won't survive a refresh.
  }
}

export function clearRun(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
