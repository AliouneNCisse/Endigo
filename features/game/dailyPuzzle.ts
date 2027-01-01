"use client";

/**
 * Gets a day's puzzle from the server, which only gives out puzzles that are already live. It's
 * kept in this browser, so a refresh in the middle of a round works even without a connection.
 */
import { useCallback, useEffect, useState } from "react";
import { getCategory } from "@/features/categories";
import { starterPool, type Puzzle } from "./starters";

export type Daily = { number: number; puzzle: Puzzle };

const KEY = "endigo-daily-puzzle";

/**
 * Behavior: Rebuilds the puzzle from its category and word, so a damaged or edited copy can't break
 *   the game.
 * Exceptions: None.
 * Returns: The puzzle, or null if the data doesn't describe a real one.
 * Parameters:
 *   data - anything, from the server or from storage
 */
function toDaily(data: unknown): Daily | null {
  const { number, category, start } = (data ?? {}) as Record<string, unknown>;
  if (typeof number !== "number" || typeof category !== "string" || typeof start !== "string") return null;
  try {
    getCategory(category);
    const pool = starterPool(category);
    return Object.hasOwn(pool, start) ? { number, puzzle: { category, start, ...pool[start] } } : null;
  } catch {
    return null;
  }
}

/**
 * Behavior: Reads the puzzle saved in this browser.
 * Exceptions: None.
 * Returns: The puzzle, or null if there isn't a usable one.
 * Parameters: None.
 */
function load(): Daily | null {
  try {
    return toDaily(JSON.parse(window.localStorage.getItem(KEY) ?? "null"));
  } catch {
    return null;
  }
}

/**
 * Behavior: Gets a day's puzzle if this browser already has it.
 * Exceptions: None.
 * Returns: The puzzle, or null.
 * Parameters:
 *   number - the day's puzzle number
 */
export function savedPuzzle(number: number): Puzzle | null {
  const saved = load();
  return saved?.number === number ? saved.puzzle : null;
}

/**
 * Behavior: Asks the server for a day's puzzle and saves it in this browser.
 * Exceptions: Rejects if there's no connection, no answer within 10 seconds, or no usable puzzle in
 *   it.
 * Returns: The puzzle that's live. Its number can be lower than asked for, if this device's clock
 *   is ahead.
 * Parameters:
 *   number - the day's puzzle number
 */
async function fetchDaily(number: number): Promise<Daily> {
  const res = await fetch(`/api/daily?n=${number}`, { signal: AbortSignal.timeout(10_000) });
  const daily = res.ok ? toDaily(await res.json()) : null;
  if (!daily) throw new Error("No puzzle");
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ number: daily.number, category: daily.puzzle.category, start: daily.puzzle.start }));
  } catch {
    // Storage blocked: it's fetched again next time.
  }
  return daily;
}

type Got = { wanted: number; daily: Daily | null };

/**
 * Behavior: Gets the puzzle for a day, from this browser or else the server. It asks twice before
 *   giving up.
 * Exceptions: None. If it can't be loaded, `failed` is true.
 * Returns: The puzzle (null until it's there), whether it failed, and a function to try again. If
 *   the device's clock is ahead, the puzzle's `number` can be lower than `wanted`.
 * Parameters:
 *   wanted - the day's puzzle number, or 0 if it isn't known yet
 */
export function usePuzzle(wanted: number): { daily: Daily | null; failed: boolean; retry: () => void } {
  const [got, setGot] = useState<Got | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (wanted === 0) return;
    let stopped = false;
    const saved = load();
    const answer = saved?.number === wanted ? Promise.resolve(saved) : fetchDaily(wanted).catch(() => fetchDaily(wanted));
    answer.then(
      (daily) => !stopped && setGot({ wanted, daily }),
      () => !stopped && setGot({ wanted, daily: null })
    );
    return () => {
      stopped = true;
    };
  }, [wanted, attempt]);

  const retry = useCallback(() => {
    setGot(null);
    setAttempt((a) => a + 1);
  }, []);
  const now = got?.wanted === wanted ? got : null;
  return { daily: now?.daily ?? null, failed: now !== null && now.daily === null, retry };
}
