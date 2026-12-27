/**
 * Saves finished games to the player's account, and reads their stats back.
 *
 * Games wait in this browser until they're safely saved, so losing the connection doesn't lose
 * a score. A game finished while logged out is kept for a day: log in or sign up in that time
 * and it's added to the account.
 */
import { client, getAccount } from "./account";
import type { Tier } from "./scoring";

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
type Waiting = { owner: string | null; at: number; result: GameResult };

export type ModeStats = {
  mode: ModeKey;
  games: number;
  average: number;
  wins: number;
  best: { score: number; category: string | null; words: number; playedAt: string } | null;
  bestWords: SavedWord[];
};

const KEY = "endigo-unsaved-results";
const GUEST_MS = 24 * 60 * 60 * 1000;

function load(): Waiting[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? (list as (Waiting | null)[]).filter((w): w is Waiting => typeof w?.result?.gameKey === "string" && Array.isArray(w.result.words)) : [];
  } catch {
    return [];
  }
}
function store(list: Waiting[]) {
  try {
    if (list.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(list.slice(-20)));
  } catch {
    // Storage blocked: this game just won't be saved.
  }
}
const sameGame = (a: Waiting, b: Waiting) => a.owner === b.owner && a.result.gameKey === b.result.gameKey;

/** Which waiting games belong to this player: their own, and recent ones played logged out. */
export function gamesFor(userId: string, list: Waiting[], now: number): Waiting[] {
  return list.filter((w) => w.owner === userId || (w.owner === null && now - w.at < GUEST_MS));
}

/** Call when a game ends. */
export function recordResult(result: GameResult): void {
  const { status, userId } = getAccount();
  if (status === "off") return;
  const entry: Waiting = { owner: userId, at: Date.now(), result };
  const list = load();
  // Only the first try at a game counts.
  if (!list.some((w) => sameGame(w, entry))) store([...list, entry]);
  void saveWaiting();
}

let saving: Promise<void> | null = null;

/** Send any waiting games to the account. Safe to call at any time. */
export function saveWaiting(): Promise<void> {
  saving ??= (async () => {
    const { userId } = getAccount();
    if (!userId) return;
    for (const w of gamesFor(userId, load(), Date.now())) {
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
      store(load().filter((x) => !sameGame(x, w)));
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

/** The logged-in player's stats, one per mode they've played. Null if they couldn't be loaded. */
export async function loadStats(): Promise<ModeStats[] | null> {
  await saveWaiting();
  try {
    const { data, error } = await (await client()).rpc("my_stats");
    return error ? null : toStats(data as StatsRow[]);
  } catch {
    return null;
  }
}
