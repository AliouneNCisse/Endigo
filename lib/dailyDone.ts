/**
 * Today's finished daily, kept in this browser: the daily is one try a day, so opening the page
 * again shows how you did instead of starting over.
 */
import type { Entry } from "@/features/game/reducer";
import { isChain } from "./savedRun";

const KEY = "endigo-daily-done";
export type DailyDone = { puzzle: number; chain: Entry[]; usedEveryWord: boolean };

/**
 * Behavior: Gets how a day's puzzle went, if it was already finished in this browser.
 * Exceptions: None.
 * Returns: The finished round, or null if there isn't one or it's damaged.
 * Parameters:
 *   puzzle - the day's puzzle number
 */
export function loadDailyDone(puzzle: number): DailyDone | null {
  try {
    const done = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as DailyDone | null;
    return done?.puzzle === puzzle && isChain(done.chain) ? { ...done, usedEveryWord: done.usedEveryWord === true } : null;
  } catch {
    return null;
  }
}

/**
 * Behavior: Remembers how today's puzzle went. The first finish counts, even if it was also open in
 *   another tab.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   done - the finished round
 */
export function saveDailyDone(done: DailyDone): void {
  if (loadDailyDone(done.puzzle)) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(done));
  } catch {
    // Storage blocked: it can't be remembered.
  }
}

/**
 * Behavior: Forgets today's result, to play the day again. For testing.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters: None.
 */
export function clearDailyDone(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
