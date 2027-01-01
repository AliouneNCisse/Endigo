/**
 * SERVER ONLY. Works out which puzzle each day has, so it must never reach the browser: players
 * could read tomorrow's. The browser asks /api/daily instead (see dailyPuzzle.ts).
 */
import { CATEGORIES } from "@/features/categories";
import { pickWith, seededRandom } from "@/lib/random";
import { starterPool, type Puzzle } from "./starters";

/**
 * The first puzzle that can use the seven categories added in December 2026: #33, which goes
 * live on January 1, 2027 at 22:00 UTC (2 PM Pacific). Earlier puzzles keep picking from the
 * first four, so no past day's puzzle changes. Never move this to a puzzle that's already live.
 */
export const NEW_CATEGORIES_FROM = 33;
const FIRST_CATEGORIES = ["animals", "foods", "countries", "jobs"];

/**
 * Behavior: Lists the categories a day's puzzle can come from.
 * Exceptions: None.
 * Returns: The category ids.
 * Parameters:
 *   puzzleNumber - the day's number
 */
export function categoriesFor(puzzleNumber: number): string[] {
  return puzzleNumber < NEW_CATEGORIES_FROM ? FIRST_CATEGORIES : Object.keys(CATEGORIES);
}

/**
 * From #30 (December 29, 2026, 22:00 UTC) a day's puzzle also keeps clear of the ones just before
 * it. Until then each day was picked on its own, so CANADA came up two days running. Never move
 * this to a puzzle that's already live.
 */
export const NO_REPEATS_FROM = 30;
/** Days before the same category can come back. */
const CATEGORY_GAP = 2;
/** Days before the same word can come back, or as many as a small category allows. */
const WORD_GAP = 90;
/** About 27 years: a computer with its date set far in the future just gets a random puzzle. */
const LAST_PLANNED = 10_000;

/**
 * Behavior: Reads the secret that keeps upcoming puzzles from being worked out.
 * Exceptions: None.
 * Returns: DAILY_SECRET, or an empty text if it isn't set.
 * Parameters: None.
 */
const secret = () => process.env.DAILY_SECRET?.trim() ?? "";

/**
 * Behavior: Puts together a puzzle from its category and word.
 * Exceptions: None.
 * Returns: The puzzle, with the word's definition and pronunciation.
 * Parameters:
 *   category - the category's id
 *   start - the starting word
 */
const make = (category: string, start: string): Puzzle => ({ category, start, ...starterPool(category)[start] });

/**
 * Behavior: Says whether a category has any starting words.
 * Exceptions: None.
 * Returns: True if it does.
 * Parameters:
 *   id - the category's id
 */
const hasStarters = (id: string) => Object.keys(starterPool(id)).length > 0;

/**
 * Behavior: Picks a day's puzzle on its own: a random category, then a random starting word from
 *   it.
 * Exceptions: None.
 * Returns: The puzzle. Always the same one for the same number.
 * Parameters:
 *   puzzleNumber - the day's number
 */
function pickAlone(puzzleNumber: number): Puzzle {
  const rand = seededRandom(`endigo-day-${puzzleNumber}`);
  const category = pickWith(rand, categoriesFor(puzzleNumber).filter(hasStarters).sort());
  return make(category, pickWith(rand, Object.keys(starterPool(category)).sort()));
}

/** Each day needs the days before it, so they're worked out in order once and kept. */
let planned: { category: string; start: string }[] = [];
let plannedWith = "";

/**
 * Behavior: Picks a day's puzzle so that it keeps clear of the days just before it. Each day needs
 *   the days before it, so they're worked out in order once and kept.
 * Exceptions: None.
 * Returns: The puzzle. Always the same one for the same number and secret.
 * Parameters:
 *   puzzleNumber - the day's number, from 1
 */
function plan(puzzleNumber: number): Puzzle {
  if (plannedWith !== secret()) {
    planned = [];
    plannedWith = secret();
  }
  while (planned.length < puzzleNumber) {
    const n = planned.length + 1;
    if (n < NO_REPEATS_FROM) {
      const { category, start } = pickAlone(n);
      planned.push({ category, start });
      continue;
    }
    const rand = seededRandom(`endigo-day-${n}-${secret()}`);
    const lately = planned.slice(-CATEGORY_GAP).map((p) => p.category);
    const category = pickWith(rand, categoriesFor(n).filter((id) => hasStarters(id) && !lately.includes(id)).sort());
    const words = Object.keys(starterPool(category)).sort();
    const used = planned.slice(-WORD_GAP).filter((p) => p.category === category).map((p) => p.start);
    // A small category (12 countries) can't go 90 days without repeating: skip its latest two thirds.
    const avoid = new Set(used.slice(-Math.floor((words.length * 2) / 3)));
    planned.push({ category, start: pickWith(rand, words.filter((w) => !avoid.has(w))) });
  }
  const { category, start } = planned[puzzleNumber - 1];
  return make(category, start);
}

/**
 * Behavior: Gives the puzzle for a day. "Random" is seeded by the puzzle number, so every player
 *   gets the same one that day, and a past day always shows the same puzzle.
 * Exceptions: None.
 * Returns: The puzzle.
 * Parameters:
 *   puzzleNumber - the day's number
 */
export function puzzleFor(puzzleNumber: number): Puzzle {
  return puzzleNumber < NO_REPEATS_FROM || puzzleNumber > LAST_PLANNED ? pickAlone(puzzleNumber) : plan(puzzleNumber);
}
