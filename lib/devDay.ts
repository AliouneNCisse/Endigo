/**
 * Testing helper: pretend days have passed so you can try other puzzles.
 *
 * Only active on your computer (`npm run dev`) and on Vercel preview links,
 * never on the live site, so players can't peek at future puzzles.
 * The offset is saved in this browser only.
 */

const KEY = "endigo-dev-day-offset";
const EVENT = "endigo-dev-day-change";

export function devToolsEnabled(): boolean {
  return process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";
}

/** How many days ahead of today we're pretending it is (0 = today). */
export function getDayOffset(): number {
  if (!devToolsEnabled()) return 0;
  try {
    return Number(window.localStorage.getItem(KEY)) || 0;
  } catch {
    return 0; // Storage can be blocked (e.g. private mode); just use today.
  }
}

export function setDayOffset(offset: number): void {
  try {
    if (offset === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, String(offset));
  } catch {
    // Storage blocked; the change won't stick, which is fine for testing.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeDayOffset(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** A different puzzle than the current one, out of `puzzleCount` in the rotation. */
export function randomOffset(current: number, puzzleCount: number): number {
  if (puzzleCount < 2) return current + 1;
  return current + 1 + Math.floor(Math.random() * (puzzleCount - 1));
}
