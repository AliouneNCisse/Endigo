/**
 * A round in progress, saved in this browser so a refresh doesn't lose it.
 * The clock is paused while the page is closed: the player gets back exactly
 * the time they had left, and it starts again when they press Continue.
 */
import type { Entry } from "@/features/game/reducer";

export type SavedRun = {
  /** Which puzzle this run belongs to: the daily's number (a run from another day is ignored), or an Infinite round's id. */
  puzzle: number | string;
  /**
   * "reveal": refreshed during the countdown before the clock starts; it picks up again
   * straight away with the time it had left (it never starts over).
   * "playing": refreshed mid-round; Continue on the start screen picks it up. (Older saves
   * without this field were always mid-round.)
   */
  phase?: "reveal" | "playing";
  chain: Entry[];
  passUsed: boolean;
  letterOverride: string | null;
  /** Milliseconds left when it was saved: on the round's clock, or on the countdown for "reveal". */
  msLeft: number;
};

/** Each mode keeps its own unfinished run, so playing one doesn't lose the other. */
export const DAILY_RUN = "endigo-run";
export const INFINITE_RUN = "endigo-infinite-run";
export type RunSlot = typeof DAILY_RUN | typeof INFINITE_RUN;

/** The unfinished run for this puzzle, or null if there isn't one. */
export function loadRun(slot: RunSlot, puzzle: SavedRun["puzzle"]): SavedRun | null {
  const run = loadSavedRun(slot);
  return run?.puzzle === puzzle ? run : null;
}

/** Whatever unfinished run this mode has, or null. */
export function loadSavedRun(slot: RunSlot): SavedRun | null {
  try {
    const run = JSON.parse(window.localStorage.getItem(slot) ?? "null") as SavedRun | null;
    if (!run || !Array.isArray(run.chain) || run.chain.length === 0) return null;
    if (!(run.msLeft > 0)) return null;
    return run;
  } catch {
    return null;
  }
}

export function saveRun(slot: RunSlot, run: SavedRun): void {
  try {
    window.localStorage.setItem(slot, JSON.stringify(run));
  } catch {
    // Storage blocked: the run just won't survive a refresh.
  }
}

export function clearRun(slot: RunSlot): void {
  try {
    window.localStorage.removeItem(slot);
  } catch {
    // Nothing to clear.
  }
}
