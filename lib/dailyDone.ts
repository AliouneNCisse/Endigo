/**
 * Today's finished daily, kept in this browser: the daily is one try a day, so opening the page
 * again shows how you did instead of starting over.
 */
import type { Entry } from "@/features/game/reducer";
import { isChain } from "./savedRun";

const KEY = "endigo-daily-done";
export type DailyDone = { puzzle: number; chain: Entry[]; usedEveryWord: boolean };

export function loadDailyDone(puzzle: number): DailyDone | null {
  try {
    const done = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as DailyDone | null;
    return done?.puzzle === puzzle && isChain(done.chain) ? { ...done, usedEveryWord: done.usedEveryWord === true } : null;
  } catch {
    return null;
  }
}

/** The first finish counts, even if it was also open in another tab. */
export function saveDailyDone(done: DailyDone): void {
  if (loadDailyDone(done.puzzle)) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(done));
  } catch {
    // Storage blocked: it can't be remembered.
  }
}

/** For testing: play the day again. */
export function clearDailyDone(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
