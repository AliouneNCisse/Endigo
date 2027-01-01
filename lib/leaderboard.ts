/**
 * The daily leaderboard. The browser sends what the player did, never a score: the server plays
 * the round again and works the score out (app/api/daily/score).
 *
 * Nobody's name is shown until they ask for it. If the leaderboard isn't set up, everything here
 * quietly does nothing.
 */
import type { Move } from "@/features/game/reducer";
import { client, getAccount } from "./account";
import { askedToJoin, askToJoin, loadGuestRound, saveGuestRound, type GuestRound } from "./guestDaily";

export type BoardRow = { place: number; username: string; score: number; words: number; you: boolean };
/**
 * `shown`: whether this player's name is on it. Null when nobody is logged in.
 * `waiting`: a guest's score is checked and ready to go on it once they log in.
 */
export type Board = { rows: BoardRow[]; shown: boolean | null; waiting: boolean };

/** A connection that drops as the round ends gets a few more tries; after that it's too late to count. */
const RETRY_MS = [2_000, 8_000, 20_000];
/** Pressing Play has to be noted before the clock starts, a few seconds later. */
const START_RETRY_MS = [1_500];

/** The round being checked right now, so the leaderboard can wait for it. */
let checking: Promise<void> = Promise.resolve();

/**
 * Behavior: Gets the login of whoever is logged in on this device.
 * Exceptions: Rejects if accounts can't be reached.
 * Returns: The login, or null if nobody is.
 * Parameters: None.
 */
async function login(): Promise<string | null> {
  const { data } = await (await client()).auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * Behavior: Posts something to the website's server, and tries again if there's no connection.
 * Exceptions: None.
 * Returns: The server's answer, or null if there are no tries left.
 * Parameters:
 *   path - where to, under /api/daily/
 *   body - what to send
 *   token - the player's login, if it's needed
 *   retries - how long to wait before each new try, in milliseconds
 */
async function post(path: string, body: object, token: string | null, retries: number[]): Promise<Response | null> {
  for (const wait of [...retries, 0]) {
    const answer = await fetch(`/api/daily/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (answer || !wait) return answer;
    await new Promise((done) => setTimeout(done, wait));
  }
  return null;
}

/**
 * Behavior: Notes that the player pressed Play: in the database, or with a ticket from the server if
 *   they aren't logged in. Only the first time each day counts.
 * Exceptions: None.
 * Returns: A promise that's done when it has been noted, or couldn't be.
 * Parameters:
 *   puzzle - the day's puzzle number
 */
export async function startDaily(puzzle: number): Promise<void> {
  if (getAccount().status === "off") return;
  // Started before logging in, and carried on after: it stays a guest's round until it's over.
  if (loadGuestRound()?.puzzle === puzzle) return;
  try {
    if (await login()) {
      await (await client()).rpc("start_daily", { puzzle });
      return;
    }
    const answer = await post("guest/start", {}, null, START_RETRY_MS);
    if (!answer?.ok) return;
    const started = (await answer.json()) as GuestRound;
    if (started.puzzle === puzzle) saveGuestRound({ puzzle, ticket: started.ticket });
  } catch {
    // No connection: this round won't be on the leaderboard.
  }
}

/**
 * Behavior: Sends a finished round to be checked.
 * Exceptions: None.
 * Returns: A promise that's done when the answer is in.
 * Parameters:
 *   puzzle - the day's puzzle number
 *   moves - everything the player did
 */
export function submitDaily(puzzle: number, moves: Move[]): Promise<void> {
  checking = send(puzzle, moves).catch(() => {});
  return checking;
}

/**
 * Behavior: Has a round checked. A guest's score is kept in this browser, signed, until they log in.
 * Exceptions: Rejects if accounts can't be reached.
 * Returns: A promise that's done when the server has answered, or there are no tries left.
 * Parameters:
 *   puzzle - the day's puzzle number
 *   moves - everything the player did
 */
async function send(puzzle: number, moves: Move[]): Promise<void> {
  if (getAccount().status === "off") return;
  const guest = loadGuestRound();
  if (guest?.puzzle === puzzle) {
    if (guest.receipt) return;
    const answer = await post("guest/finish", { ticket: guest.ticket, moves }, null, RETRY_MS);
    if (!answer?.ok) return;
    const { receipt } = (await answer.json()) as { receipt: string };
    saveGuestRound({ ...guest, receipt });
    return;
  }
  const token = await login();
  if (token) await post("score", { puzzle, moves }, token, RETRY_MS);
}

let claiming: Promise<void> | null = null;

/**
 * Behavior: Gives the player who just logged in what they did as a guest: today's score, and their
 *   place on the leaderboard if they asked to join it. Does nothing if there's nothing to give, so
 *   it's safe to call at any time, and it never runs twice at once.
 * Exceptions: None. If it can't connect, it waits for next time.
 * Returns: A promise that's done when it has finished trying.
 * Parameters: None.
 */
export function claimGuestDaily(): Promise<void> {
  claiming ??= (async () => {
    const round = loadGuestRound();
    if (!round?.receipt && !askedToJoin()) return;
    const token = await login();
    if (!token) return;
    if (round?.receipt) {
      const answer = await post("guest/claim", { receipt: round.receipt }, token, []);
      // 400 and 409 are final: the day is over, or this account already played. Anything else can be tried again.
      if (answer && (answer.ok || answer.status === 400 || answer.status === 409)) saveGuestRound(null);
    }
    if (askedToJoin() && (await showOnBoard(true))) askToJoin(false);
  })()
    .catch(() => {})
    .finally(() => {
      claiming = null;
    });
  return claiming;
}

/**
 * Behavior: Gets a day's leaderboard, once any round being checked is done and any played before
 *   logging in has been added.
 * Exceptions: None.
 * Returns: The leaderboard, or null if there isn't one or it couldn't be loaded.
 * Parameters:
 *   puzzle - the day's puzzle number
 */
export async function loadBoard(puzzle: number): Promise<Board | null> {
  if (getAccount().status === "off") return null;
  // The results page asks for the board a moment before it sends the round that just ended.
  await Promise.resolve();
  await checking;
  await claimGuestDaily();
  try {
    const supabase = await client();
    const { data: auth } = await supabase.auth.getSession();
    const { data, error } = await supabase.rpc("daily_leaderboard", { puzzle });
    if (error) return null;
    let shown: boolean | null = null;
    if (auth.session) {
      const { data: profile } = await supabase.from("profiles").select("on_leaderboard").eq("id", auth.session.user.id).maybeSingle();
      shown = Boolean(profile?.on_leaderboard);
    }
    const rows = (data as BoardRow[]).map((r) => ({ ...r, place: Number(r.place) }));
    const guest = loadGuestRound();
    return { rows, shown, waiting: shown === null && guest?.puzzle === puzzle && Boolean(guest.receipt) };
  } catch {
    return null;
  }
}

/**
 * Behavior: Puts the player on the leaderboard, or takes them off it.
 * Exceptions: None.
 * Returns: True if it worked.
 * Parameters:
 *   show - whether others can see their username and daily scores
 */
export async function showOnBoard(show: boolean): Promise<boolean> {
  try {
    const { error } = await (await client()).rpc("show_on_leaderboard", { show });
    return !error;
  } catch {
    return false;
  }
}
