/**
 * Everyone worldwide switches to the next puzzle at the same moment:
 * 22:00 UTC every day. That is 2 PM Pacific / 5 PM Eastern in winter and
 * 3 PM Pacific / 6 PM Eastern in summer. UTC has no daylight saving, so
 * the switch happens at exactly the same instant all year.
 */
export const RESET_HOUR_UTC = 22;

/** Puzzle #1 went live at 22:00 UTC on November 30, 2026 (2 PM Pacific). */
const LAUNCH_MS = Date.UTC(2026, 10, 30, RESET_HOUR_UTC);
const DAY_MS = 86_400_000;

/** The current puzzle number, counted from launch. Never less than 1. */
export function puzzleNumberFor(date: Date): number {
  return Math.max(1, Math.floor((date.getTime() - LAUNCH_MS) / DAY_MS) + 1);
}

/** The moment the next puzzle unlocks. */
export function nextPuzzleAt(date: Date): Date {
  const n = Math.max(0, Math.floor((date.getTime() - LAUNCH_MS) / DAY_MS) + 1);
  return new Date(LAUNCH_MS + n * DAY_MS);
}

/** Picks the puzzle for a puzzle number, cycling through the list. */
export function pickPuzzle<T>(puzzles: T[], puzzleNumber: number): T {
  return puzzles[(puzzleNumber - 1) % puzzles.length];
}

/** Milliseconds until the next puzzle unlocks. */
export function msUntilNextPuzzle(date: Date): number {
  return nextPuzzleAt(date).getTime() - date.getTime();
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}
