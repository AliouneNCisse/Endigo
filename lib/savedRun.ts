/**
 * A round in progress, saved in this browser so a refresh doesn't lose it.
 * The clock never stops: what's saved is the time it runs out, so refreshing, closing the page
 * or leaving it for a while gives no extra time to think.
 */
import { SKIPS, type Entry, type Move, type ResumableRun } from "@/features/game/reducer";

export type SavedRun = ResumableRun & {
  /** Which puzzle this run belongs to: the daily's number (a run from another day is ignored), or an Infinite round's id. */
  puzzle: number | string;
};

const TIERS = new Set<unknown>(["start", "common", "uncommon", "rare", "epic", "legendary"]);

/**
 * Behavior: Checks that something is really a chain of words. What's in the browser can be old,
 *   damaged or edited.
 * Exceptions: None.
 * Returns: True if it is.
 * Parameters:
 *   chain - anything
 */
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

/**
 * Behavior: Checks that something is really a list of moves.
 * Exceptions: None.
 * Returns: True if it is.
 * Parameters:
 *   moves - anything
 */
export function isMoves(moves: unknown): moves is Move[] {
  return (
    Array.isArray(moves) &&
    moves.every((m: Record<string, unknown> | null) => {
      if (typeof m !== "object" || m === null || !Number.isInteger(m.at) || (m.at as number) < 0) return false;
      if ("word" in m) return typeof m.word === "string" && /^[A-Z]{3,15}$/.test(m.word);
      return typeof m.roll === "number" && m.roll >= 0 && m.roll < 1;
    })
  );
}

/** Each mode keeps its own unfinished run, so playing one doesn't lose the other. */
export const DAILY_RUN = "endigo-run";
export const INFINITE_RUN = "endigo-infinite-run";
export type RunSlot = typeof DAILY_RUN | typeof INFINITE_RUN;

/**
 * Behavior: Gets the unfinished run for one puzzle. Its time may have run out since.
 * Exceptions: None.
 * Returns: The run, or null if there isn't one for this puzzle.
 * Parameters:
 *   slot - which mode's run
 *   puzzle - the puzzle it has to belong to
 */
export function loadRun(slot: RunSlot, puzzle: SavedRun["puzzle"]): SavedRun | null {
  const run = loadSavedRun(slot);
  return run?.puzzle === puzzle ? run : null;
}

/**
 * Behavior: Gets whatever unfinished run a mode has, with damaged parts repaired.
 * Exceptions: None.
 * Returns: The run, or null if there isn't a usable one.
 * Parameters:
 *   slot - which mode's run
 */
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
      startedAt: Number.isFinite(run.startedAt) ? run.startedAt : undefined,
      moves: isMoves(run.moves) ? run.moves : null,
    };
  } catch {
    return null;
  }
}

/**
 * Behavior: Saves a round in progress. If storage is blocked, it just won't survive a refresh.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   slot - which mode's run
 *   run - the round
 */
export function saveRun(slot: RunSlot, run: SavedRun): void {
  try {
    window.localStorage.setItem(slot, JSON.stringify(run));
  } catch {
    // Storage blocked: the run just won't survive a refresh.
  }
}

/**
 * Behavior: Forgets a mode's unfinished run.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   slot - which mode's run
 */
export function clearRun(slot: RunSlot): void {
  try {
    window.localStorage.removeItem(slot);
  } catch {
    // Nothing to clear.
  }
}
