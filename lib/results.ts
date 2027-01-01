/**
 * Saves finished games to the player's account, and reads their stats back.
 *
 * Games wait in this browser until they're safely saved, so losing the connection doesn't lose
 * a score. That includes games finished while logged out (see waitingGames.ts).
 */
import { client, getAccount } from "./account";
import type { Tier } from "./scoring";
import { countGame } from "./usage";
import { gamesFor, loadWaiting, sameGame, storeWaiting, type Waiting } from "./waitingGames";

export type ModeKey = "daily" | "infinite" | "round_table";
export type SavedWord = { word: string; points: number; tier: Tier };
export type GameResult = {
  mode: ModeKey;
  /** Which game it was; the same one never counts twice. */
  gameKey: string;
  score: number;
  category: string | null;
  place: number | null;
  words: SavedWord[];
};

export type ModeStats = {
  mode: ModeKey;
  games: number;
  average: number;
  wins: number;
  best: { score: number; category: string | null; words: number; playedAt: string } | null;
  bestWords: SavedWord[];
};

/**
 * Behavior: Saves a finished game: in this browser first, then to the account if the player is
 *   logged in. Only the first try at a game counts. Nothing is saved if accounts are off. Also adds
 *   it to the day's anonymous totals.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   result - how the game went
 */
export function recordResult(result: GameResult): void {
  countGame(result.mode, result.gameKey);
  const { status, userId } = getAccount();
  if (status === "off") return;
  const entry: Waiting = { owner: userId, at: Date.now(), result };
  const list = loadWaiting();
  // Only the first try at a game counts.
  if (!list.some((w) => sameGame(w, entry))) storeWaiting([...list, entry]);
  void saveWaiting();
}

let saving: Promise<void> | null = null;

/**
 * Behavior: Sends any games waiting in this browser to the account. Safe to call at any time: it
 *   never runs twice at once, and a game is only taken off the list once the account has it, or has
 *   refused it.
 * Exceptions: None. If it can't connect, the games wait for next time.
 * Returns: A promise that's done when it has finished trying.
 * Parameters: None.
 */
export function saveWaiting(): Promise<void> {
  saving ??= (async () => {
    const { userId } = getAccount();
    if (!userId) return;
    for (const w of gamesFor(userId, loadWaiting(), Date.now())) {
      const { mode, gameKey, category, place } = w.result;
      // The most the database takes, far beyond any real chain.
      const score = Math.min(w.result.score, 50_000);
      const words = w.result.words.slice(0, 200);
      const { error, status } = await (await client())
        .from("game_results")
        .upsert(
          { mode, game_key: gameKey, score, category, place, words },
          { onConflict: "user_id,mode,game_key", ignoreDuplicates: true }
        );
      // No connection, or the server is having trouble: keep it and try again next time.
      if (error && (!status || status >= 500 || status === 401 || status === 429)) return;
      storeWaiting(loadWaiting().filter((x) => !sameGame(x, w)));
    }
  })()
    .catch(() => {})
    .finally(() => {
      saving = null;
    });
  return saving;
}

type StatsRow = {
  mode: ModeKey;
  games: number | string;
  average: number | string;
  wins: number | string;
  best_run: { score: number; category: string | null; words: number; played_at: string } | null;
  best_words: SavedWord[] | null;
};

/**
 * Behavior: Turns the database's rows into the shape the account page uses.
 * Exceptions: None.
 * Returns: The stats, one per mode.
 * Parameters:
 *   rows - what my_stats() returned
 */
export function toStats(rows: StatsRow[]): ModeStats[] {
  return rows.map((r) => ({
    mode: r.mode,
    games: Number(r.games),
    average: Number(r.average),
    wins: Number(r.wins),
    best: r.best_run && { score: r.best_run.score, category: r.best_run.category, words: r.best_run.words, playedAt: r.best_run.played_at },
    bestWords: r.best_words ?? [],
  }));
}

/**
 * Behavior: Gets the logged-in player's stats, after saving any waiting games.
 * Exceptions: None.
 * Returns: One entry per mode they've played, or null if they couldn't be loaded.
 * Parameters: None.
 */
export async function loadStats(): Promise<ModeStats[] | null> {
  await saveWaiting();
  try {
    const { data, error } = await (await client()).rpc("my_stats");
    return error ? null : toStats(data as StatsRow[]);
  } catch {
    return null;
  }
}
