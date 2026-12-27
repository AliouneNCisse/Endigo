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

export function loadWaiting(): Waiting[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? (list as (Waiting | null)[]).filter((w): w is Waiting => typeof w?.result?.gameKey === "string" && Array.isArray(w.result.words)) : [];
  } catch {
    return [];
  }
}

/** The newest games. Dailies are counted apart, so a long run of Infinite can't push one out. */
export function newest(list: Waiting[]): Waiting[] {
  const keep = new Set([
    ...list.filter((w) => w.result.mode === "daily").slice(-MOST_DAILIES),
    ...list.filter((w) => w.result.mode !== "daily").slice(-MOST_OTHERS),
  ]);
  return list.filter((w) => keep.has(w));
}

export function storeWaiting(list: Waiting[]) {
  try {
    if (list.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(newest(list)));
  } catch {
    // Storage blocked: this game just won't be saved.
  }
}

export const sameGame = (a: Waiting, b: Waiting) => a.owner === b.owner && a.result.gameKey === b.result.gameKey;

const recentGuest = (w: Waiting, now: number) => w.owner === null && now - w.at < GUEST_MS;

/** Which waiting games belong to this player: their own, those held for them, and recent ones played logged out. */
export function gamesFor(userId: string, list: Waiting[], now: number): Waiting[] {
  return list.filter((w) => w.owner === userId || (w.owner === null && w.heldFor === userId) || recentGuest(w, now));
}

/** An account was just made in this browser: keep the games played logged out for it. */
export function holdGuestGames(userId: string): void {
  const now = Date.now();
  storeWaiting(loadWaiting().map((w) => (recentGuest(w, now) ? { ...w, heldFor: userId } : w)));
}

/** The account was deleted: so are its games that were still waiting. */
export function forgetGames(userId: string): void {
  storeWaiting(loadWaiting().filter((w) => w.owner !== userId && w.heldFor !== userId));
}

/** Are there games that a new account would get? */
export const hasGuestGames = () => loadWaiting().some((w) => recentGuest(w, Date.now()));
