/**
 * Infinite: the Daily Challenge's game, as many times as you like, each with a
 * random category and starting word.
 */
import { pickWith } from "@/lib/random";
import { CATEGORIES } from "@/features/categories";
import { starterPool, type Puzzle } from "./starters";

/** Every category with starting words. New ones can be played here before they join the daily. */
const categoryIds = Object.keys(CATEGORIES).filter((id) => Object.keys(starterPool(id)).length > 0);

/** How many starting words back a round remembers, so they don't come up again soon. */
export const REMEMBERED = 40;
const RECENT_KEY = "endigo-infinite-recent";

/** One round. The id says which category and word it is, and is different for every round. */
export type InfiniteRound = { id: string; puzzle: Puzzle };

const nameOf = (p: Puzzle) => `${p.category}:${p.start}`;

/**
 * A random round. Never the category you just had, nor a starting word from the last few rounds,
 * nor today's daily puzzle, if this browser has it (that would be practice for the real thing).
 * `recent` is a list of "category:WORD", newest last.
 */
export function randomRound(recent: string[], todaysPuzzle: Puzzle | null, rand: () => number = Math.random): InfiniteRound {
  const lastCategory = recent.at(-1)?.split(":")[0];
  const category = pickWith(rand, categoryIds.filter((id) => id !== lastCategory));
  const pool = starterPool(category);
  const avoid = new Set([...recent, ...(todaysPuzzle ? [nameOf(todaysPuzzle)] : [])]);
  const words = Object.keys(pool);
  const fresh = words.filter((w) => !avoid.has(`${category}:${w}`));
  const start = pickWith(rand, fresh.length > 0 ? fresh : words);
  const puzzle = { category, start, ...pool[start] };
  return { id: `${nameOf(puzzle)}:${crypto.randomUUID()}`, puzzle };
}

/** The round a saved run belongs to, or null if its word is no longer in the game. */
export function roundFromId(id: unknown): InfiniteRound | null {
  if (typeof id !== "string") return null;
  const [category, start] = id.split(":");
  if (!categoryIds.includes(category)) return null;
  const info = starterPool(category)[start];
  return info ? { id, puzzle: { category, start, ...info } } : null;
}

export function loadRecent(): string[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Remember that this round has been seen. */
export function rememberRound(round: InfiniteRound): void {
  const name = nameOf(round.puzzle);
  const list = loadRecent();
  if (list.at(-1) === name) return;
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify([...list, name].slice(-REMEMBERED)));
  } catch {
    // Storage blocked: a word might come up again sooner.
  }
}
