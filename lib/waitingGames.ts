/**
 * Finished games waiting in this browser to be saved to an account.
 *
 * A game finished while logged out can join whichever account logs in within a day (not longer,
 * because the computer might be shared). Making an account here holds those games for it, so
 * nothing is lost if the email is only confirmed days later.
 */
import type { GameResult } from "./results";

export type Waiting = {
  /** Who played it, or null if nobody was logged in. */
  owner: string | null;
  at: number;
  result: GameResult;
  /** The account that was made in this browser after playing it. */
  heldFor?: string;
};

const KEY = "endigo-unsaved-results";
const GUEST_MS = 24 * 60 * 60 * 1000;
const MOST_DAILIES = 30;
const MOST_OTHERS = 50;

/**
 * Behavior: Reads the finished games waiting in this browser.
 * Exceptions: None.
 * Returns: The games, oldest first. Damaged ones are left out.
 * Parameters: None.
 */
export function loadWaiting(): Waiting[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? (list as (Waiting | null)[]).filter((w): w is Waiting => typeof w?.result?.gameKey === "string" && Array.isArray(w.result.words)) : [];
  } catch {
    return [];
  }
}

/**
 * Behavior: Keeps only the newest games. Dailies are counted apart, so a long run of Infinite can't
 *   push one out.
 * Exceptions: None.
 * Returns: Those games, in the same order.
 * Parameters:
 *   list - the waiting games
 */
export function newest(list: Waiting[]): Waiting[] {
  const keep = new Set([
    ...list.filter((w) => w.result.mode === "daily").slice(-MOST_DAILIES),
    ...list.filter((w) => w.result.mode !== "daily").slice(-MOST_OTHERS),
  ]);
  return list.filter((w) => keep.has(w));
}

/**
 * Behavior: Saves the list of waiting games, in place of the old one. If storage is blocked,
 *   they're lost when the page closes.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   list - every game that should wait
 */
export function storeWaiting(list: Waiting[]) {
  try {
    if (list.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(newest(list)));
  } catch {
    // Storage blocked: this game just won't be saved.
  }
}

/**
 * Behavior: Says whether two entries are the same player's try at the same game.
 * Exceptions: None.
 * Returns: True if they are.
 * Parameters:
 *   a - one entry
 *   b - the other entry
 */
export const sameGame = (a: Waiting, b: Waiting) => a.owner === b.owner && a.result.gameKey === b.result.gameKey;

/**
 * Behavior: Says whether a game was played logged out in the last day.
 * Exceptions: None.
 * Returns: True if it was.
 * Parameters:
 *   w - the game
 *   now - the time, in milliseconds
 */
const recentGuest = (w: Waiting, now: number) => w.owner === null && now - w.at < GUEST_MS;

/**
 * Behavior: Finds the waiting games that belong to a player: their own, those held for them, and
 *   recent ones played logged out.
 * Exceptions: None.
 * Returns: Those games.
 * Parameters:
 *   userId - the player's account id
 *   list - the waiting games
 *   now - the time, in milliseconds
 */
export function gamesFor(userId: string, list: Waiting[], now: number): Waiting[] {
  return list.filter((w) => w.owner === userId || (w.owner === null && w.heldFor === userId) || recentGuest(w, now));
}

/**
 * Behavior: Keeps the games played logged out for an account that was just made in this browser.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   userId - the new account's id
 */
export function holdGuestGames(userId: string): void {
  const now = Date.now();
  storeWaiting(loadWaiting().map((w) => (recentGuest(w, now) ? { ...w, heldFor: userId } : w)));
}

/**
 * Behavior: Throws away a deleted account's waiting games.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   userId - the deleted account's id
 */
export function forgetGames(userId: string): void {
  storeWaiting(loadWaiting().filter((w) => w.owner !== userId && w.heldFor !== userId));
}

/**
 * Behavior: Says whether there are games that a new account would get.
 * Exceptions: None.
 * Returns: True if there are.
 * Parameters: None.
 */
export const hasGuestGames = () => loadWaiting().some((w) => recentGuest(w, Date.now()));
