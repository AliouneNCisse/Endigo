/**
 * A daily played without logging in, kept in this browser so it can go on the leaderboard after the
 * player logs in. The server signed both notes (see app/api/daily/checkScore.ts), so changing them
 * here only makes them worthless.
 */
const ROUND = "endigo-guest-daily";
const JOIN = "endigo-join-leaderboard";
/** As long as a game played logged out waits for an account (see waitingGames.ts). */
const JOIN_MS = 24 * 60 * 60 * 1000;

export type GuestRound = {
  puzzle: number;
  /** From pressing Play. */
  ticket: string;
  /** From finishing: the checked score. */
  receipt?: string;
};

/**
 * Behavior: Gets the daily that was played logged out in this browser.
 * Exceptions: None.
 * Returns: The round, or null if there isn't one.
 * Parameters: None.
 */
export function loadGuestRound(): GuestRound | null {
  try {
    const r = JSON.parse(window.localStorage.getItem(ROUND) ?? "null") as GuestRound | null;
    return r && Number.isInteger(r.puzzle) && typeof r.ticket === "string" ? r : null;
  } catch {
    return null;
  }
}

/**
 * Behavior: Keeps a daily played logged out, in place of the last one.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   round - the round, or null to forget it
 */
export function saveGuestRound(round: GuestRound | null): void {
  try {
    if (round) window.localStorage.setItem(ROUND, JSON.stringify(round));
    else window.localStorage.removeItem(ROUND);
  } catch {
    // Storage blocked: this round won't be on the leaderboard.
  }
}

/**
 * Behavior: Remembers that a guest asked to join the leaderboard, for when they've logged in.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   join - true when they ask, false once it's done
 */
export function askToJoin(join: boolean): void {
  try {
    if (join) window.localStorage.setItem(JOIN, String(Date.now()));
    else window.localStorage.removeItem(JOIN);
  } catch {
    // Storage blocked: they can still join after logging in.
  }
}

/**
 * Behavior: Says whether a guest asked to join in the last day.
 * Exceptions: None.
 * Returns: True if they did.
 * Parameters: None.
 */
export function askedToJoin(): boolean {
  try {
    return Date.now() - Number(window.localStorage.getItem(JOIN) ?? 0) < JOIN_MS;
  } catch {
    return false;
  }
}
