/**
 * The daily leaderboard. The browser sends what the player did, never a score: the server plays
 * the round again and works the score out (app/api/daily/score).
 *
 * Nobody's name is shown until they ask for it. If the leaderboard isn't set up, everything here
 * quietly does nothing.
 */
import type { Move } from "@/features/game/reducer";
import { client, getAccount } from "./account";

export type BoardRow = { place: number; username: string; score: number; words: number; you: boolean };
/** `shown`: whether this player's name is on it. Null when nobody is logged in. */
export type Board = { rows: BoardRow[]; shown: boolean | null };

/** A connection that drops as the round ends gets a few more tries; after that it's too late to count. */
const RETRY_MS = [2_000, 8_000, 20_000];

/** The round being checked right now, so the leaderboard can wait for it. */
let checking: Promise<void> = Promise.resolve();

/**
 * Behavior: Tells the database that the player pressed Play. Only the first time each day counts.
 * Exceptions: None.
 * Returns: A promise that's done when it has been told, or couldn't be.
 * Parameters:
 *   puzzle - the day's puzzle number
 */
export async function startDaily(puzzle: number): Promise<void> {
  if (getAccount().status === "off") return;
  try {
    const supabase = await client();
    const { data } = await supabase.auth.getSession();
    if (data.session) await supabase.rpc("start_daily", { puzzle });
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
 * Behavior: Posts a round to the server, and tries again if there's no connection.
 * Exceptions: Rejects if accounts can't be reached.
 * Returns: A promise that's done when the server has answered, or there are no tries left.
 * Parameters:
 *   puzzle - the day's puzzle number
 *   moves - everything the player did
 */
async function send(puzzle: number, moves: Move[]): Promise<void> {
  if (getAccount().status === "off") return;
  const { data } = await (await client()).auth.getSession();
  if (!data.session) return;
  for (const wait of [...RETRY_MS, 0]) {
    const answer = await fetch("/api/daily/score", {
      method: "POST",
      headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ puzzle, moves }),
    }).catch(() => null);
    if (answer || !wait) return;
    await new Promise((done) => setTimeout(done, wait));
  }
}

/**
 * Behavior: Gets a day's leaderboard, once any round being checked is done.
 * Exceptions: None.
 * Returns: The leaderboard, or null if there isn't one or it couldn't be loaded.
 * Parameters:
 *   puzzle - the day's puzzle number
 */
export async function loadBoard(puzzle: number): Promise<Board | null> {
  if (getAccount().status === "off") return null;
  await checking;
  try {
    const supabase = await client();
    const { data: login } = await supabase.auth.getSession();
    const { data, error } = await supabase.rpc("daily_leaderboard", { puzzle });
    if (error) return null;
    let shown: boolean | null = null;
    if (login.session) {
      const { data: profile } = await supabase.from("profiles").select("on_leaderboard").eq("id", login.session.user.id).maybeSingle();
      shown = Boolean(profile?.on_leaderboard);
    }
    const rows = (data as BoardRow[]).map((r) => ({ ...r, place: Number(r.place) }));
    return { rows, shown };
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
