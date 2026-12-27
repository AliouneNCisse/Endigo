/**
 * A round in progress, saved in this browser so a refresh doesn't lose it.
 * The clock never stops: what's saved is the time it runs out, so refreshing, closing the page
 * or leaving it for a while gives no extra time to think.
 */
import type { ResumableRun } from "@/features/game/reducer";

export type SavedRun = ResumableRun & {
  /** Which puzzle this run belongs to: the daily's number (a run from another day is ignored), or an Infinite round's id. */
  puzzle: number | string;
};

/** Each mode keeps its own unfinished run, so playing one doesn't lose the other. */
export const DAILY_RUN = "endigo-run";
export const INFINITE_RUN = "endigo-infinite-run";
export type RunSlot = typeof DAILY_RUN | typeof INFINITE_RUN;

/** The unfinished run for this puzzle (its time may have run out since), or null if there isn't one. */
export function loadRun(slot: RunSlot, puzzle: SavedRun["puzzle"]): SavedRun | null {
  const run = loadSavedRun(slot);
  return run?.puzzle === puzzle ? run : null;
}

/** Whatever unfinished run this mode has, or null. */
export function loadSavedRun(slot: RunSlot): SavedRun | null {
  try {
    const run = JSON.parse(window.localStorage.getItem(slot) ?? "null") as SavedRun | null;
    if (!run || !Array.isArray(run.chain) || run.chain.length === 0) return null;
    if (!Number.isFinite(run.endsAt) || (run.phase !== "reveal" && run.phase !== "playing")) return null;
    const count = (n: unknown) => (typeof n === "number" && Number.isInteger(n) ? n : 0);
    return { ...run, skipsUsed: count(run.skipsUsed), combo: count(run.combo) };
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
