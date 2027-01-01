/**
 * Testing helper: pretend days have passed so you can try other puzzles.
 *
 * Only active on your computer (`npm run dev`) and on Vercel preview links,
 * never on the live site, so players can't peek at future puzzles.
 * The offset is saved in this browser only.
 */

const KEY = "endigo-dev-day-offset";
const EVENT = "endigo-dev-day-change";

/**
 * Behavior: Says whether the testing tools are on. They never are on the live site.
 * Exceptions: None.
 * Returns: True in development and on Vercel's preview links.
 * Parameters: None.
 */
export function devToolsEnabled(): boolean {
  return process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";
}

/**
 * Behavior: Gets how many days ahead of today we're pretending it is.
 * Exceptions: None.
 * Returns: The number of days. 0 means today, and always 0 on the live site.
 * Parameters: None.
 */
export function getDayOffset(): number {
  if (!devToolsEnabled()) return 0;
  try {
    return Number(window.localStorage.getItem(KEY)) || 0;
  } catch {
    return 0; // Storage can be blocked (e.g. private mode); just use today.
  }
}

/**
 * Behavior: Pretends it's another day, and tells every part of the page that cares.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   offset - days ahead of today, or 0 for today
 */
export function setDayOffset(offset: number): void {
  try {
    if (offset === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, String(offset));
  } catch {
    // Storage blocked; the change won't stick, which is fine for testing.
  }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Behavior: Calls a function whenever the pretend day changes, in this tab or another.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters:
 *   onChange - what to call
 */
export function subscribeDayOffset(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * Behavior: Picks a different puzzle than the current one.
 * Exceptions: None.
 * Returns: How many days ahead it is.
 * Parameters:
 *   current - days ahead now
 *   puzzleCount - how many days to choose from
 */
export function randomOffset(current: number, puzzleCount: number): number {
  if (puzzleCount < 2) return current + 1;
  return current + 1 + Math.floor(Math.random() * (puzzleCount - 1));
}
