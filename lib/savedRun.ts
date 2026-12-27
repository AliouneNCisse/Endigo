/**
 * A round in progress, saved in this browser so a refresh doesn't lose it.
 * The clock never stops: what's saved is the time it runs out, so refreshing, closing the page
 * or leaving it for a while gives no extra time to think.
 */
import { SKIPS, type Entry, type ResumableRun } from "@/features/game/reducer";

export type SavedRun = ResumableRun & {
  /** Which puzzle this run belongs to: the daily's number (a run from another day is ignored), or an Infinite round's id. */
  puzzle: number | string;
};

const TIERS = new Set<unknown>(["start", "common", "uncommon", "rare", "epic", "legendary"]);

/** Is this really a chain of words? What's in the browser can be old, damaged or edited. */
export function isChain(chain: unknown): chain is Entry[] {
  return (
    Array.isArray(chain) &&
    chain.length > 0 &&
    chain.every((e: Partial<Entry> | null) => {
      if (typeof e !== "object" || e === null) return false;
      const { word, points, bonus, tier, combo } = e;
      return (
        typeof word === "string" &&
        /^[A-Z]+$/.test(word) &&
        Number.isFinite(points) &&
        Number.isFinite(bonus) &&
        TIERS.has(tier) &&
        (combo === undefined || Number.isInteger(combo))
      );
    })
  );
}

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
    if (!run || !isChain(run.chain)) return null;
    if (!Number.isFinite(run.endsAt) || (run.phase !== "reveal" && run.phase !== "playing")) return null;
    const count = (n: unknown, most: number) => (typeof n === "number" && Number.isInteger(n) ? Math.min(most, Math.max(0, n)) : 0);
    return {
      ...run,
      skipsUsed: count(run.skipsUsed, SKIPS),
      combo: count(run.combo, run.chain.length - 1),
      letterOverride: /^[A-Z]$/.test(String(run.letterOverride)) ? run.letterOverride : null,
    };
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
