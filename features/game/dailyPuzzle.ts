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

/** Rebuilds the puzzle from its category and word, so a damaged or edited copy can't break the game. */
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

function load(): Daily | null {
  try {
    return toDaily(JSON.parse(window.localStorage.getItem(KEY) ?? "null"));
  } catch {
    return null;
  }
}

/** This day's puzzle if this browser already has it. */
export function savedPuzzle(number: number): Puzzle | null {
  const saved = load();
  return saved?.number === number ? saved.puzzle : null;
}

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
 * The puzzle for a day (0 = not known yet). If the device's clock is ahead, the server sends the
 * puzzle that's really live, so its `number` can be lower than the one asked for.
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
