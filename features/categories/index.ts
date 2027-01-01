import animalsJson from "@/data/categories/animals.json";
import foodsJson from "@/data/categories/foods.json";
import countriesJson from "@/data/categories/countries.json";
import jobsJson from "@/data/categories/jobs.json";
import mythicalJson from "@/data/categories/mythical.json";
import sportsJson from "@/data/categories/sports.json";
import instrumentsJson from "@/data/categories/instruments.json";
import clothingJson from "@/data/categories/clothing.json";
import bodyJson from "@/data/categories/body.json";
import vehiclesJson from "@/data/categories/vehicles.json";
import plantsJson from "@/data/categories/plants.json";
import householdJson from "@/data/categories/household.json";

export type Category = {
  /** Display name, e.g. "Animals" */
  name: string;
  /** One item of the category, e.g. "animal" */
  singular: string;
  /** Frequency of the most common word in the category (rarity baseline) */
  top: number;
  /** Every accepted word, mapped to its fixed frequency score */
  words: Record<string, number>;
  /** Nicknames and alternate names, mapped to their main word (e.g. RHINO -> RHINOCEROS) */
  aliases?: Record<string, string>;
  /** Words that are too broad to count, e.g. BIRD or RODENT for animals ("Be more specific"). */
  general?: string[];
};

/** Categories of the Daily Challenge. When each one joins is set in features/game/schedule.ts. */
export const CATEGORIES: Record<string, Category> = {
  animals: animalsJson as Category,
  foods: foodsJson as Category,
  countries: countriesJson as Category,
  jobs: jobsJson as Category,
  // From Datamuse (scripts/datamuse.mjs)
  sports: sportsJson as Category,
  instruments: instrumentsJson as Category,
  clothing: clothingJson as Category,
  body: bodyJson as Category,
  vehicles: vehiclesJson as Category,
  plants: plantsJson as Category,
  household: householdJson as Category,
};

/**
 * Categories for Round Table: the daily ones plus Mythical creatures, which has no daily
 * starting words yet (those need a definition and pronunciation).
 */
export const MATCH_CATEGORIES: Record<string, Category> = {
  ...CATEGORIES,
  mythical: mythicalJson as Category,
};

/**
 * Behavior: Finds one of the daily categories.
 * Exceptions: Throws an Error if there is no daily category with that id. Mythical creatures is
 *   only in MATCH_CATEGORIES.
 * Returns: The category.
 * Parameters:
 *   id - the category's id, like "animals"
 */
export function getCategory(id: string): Category {
  const category = CATEGORIES[id];
  if (!category) throw new Error(`Unknown category: ${id}`);
  return category;
}

/**
 * Behavior: Finds the main word for a nickname or alternate name, so RHINO and RHINOCEROS count as
 *   the same animal.
 * Exceptions: None.
 * Returns: The main word in capitals, or the word itself if it isn't a nickname.
 * Parameters:
 *   category - the category to look in
 *   word - what the player typed, in any capitals
 */
export function canonicalOf(category: Category, word: string): string {
  const w = word.toUpperCase();
  return category.aliases?.[w] ?? w;
}

/**
 * Behavior: Lists every word a player can type: main words plus nicknames. A nickname gets its main
 *   word's frequency, so it has the same rarity. Its length points still come from the name the
 *   player actually typed.
 * Exceptions: None.
 * Returns: Each word in capitals, with its frequency.
 * Parameters:
 *   category - the category
 */
export function playableWords(category: Category): Record<string, number> {
  const out: Record<string, number> = { ...category.words };
  for (const [alias, main] of Object.entries(category.aliases ?? {})) out[alias] = category.words[main];
  return out;
}
