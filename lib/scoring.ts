export type Tier = "common" | "uncommon" | "rare" | "epic" | "legendary";

/**
 * Behavior: Works out the points for a word's length: 10 a letter for the first 8 letters, 5 a
 *   letter after that.
 * Exceptions: None.
 * Returns: The points.
 * Parameters:
 *   word - the word
 */
export function lengthPoints(word: string): number {
  const n = word.trim().length;
  return 10 * Math.min(n, 8) + 5 * Math.max(0, n - 8);
}

/**
 * Behavior: Works out the points for how rare a word is. Rarity is fixed in advance from word
 *   frequency, compared with the category's most common word.
 * Exceptions: None.
 * Returns: A whole number from 0 to 250.
 * Parameters:
 *   frequency - how common the word is, higher for more common
 *   categoryTop - the frequency of the category's most common word
 */
export function rarityPoints(frequency: number, categoryTop: number): number {
  const raw = Math.round((categoryTop - frequency) * 50);
  return Math.max(0, Math.min(250, raw));
}

/** Rarity points needed for each tier (rarity runs 0-250). */
export const TIER_THRESHOLDS = { uncommon: 50, rare: 100, epic: 150, legendary: 180 } as const;

/**
 * Behavior: Finds the tier for a word's rarity.
 * Exceptions: None.
 * Returns: The tier, from "common" to "legendary".
 * Parameters:
 *   rarity - the rarity points, from 0 to 250
 */
export function tierFor(rarity: number): Tier {
  if (rarity >= TIER_THRESHOLDS.legendary) return "legendary";
  if (rarity >= TIER_THRESHOLDS.epic) return "epic";
  if (rarity >= TIER_THRESHOLDS.rare) return "rare";
  if (rarity >= TIER_THRESHOLDS.uncommon) return "uncommon";
  return "common";
}

/**
 * Behavior: Scores a word, before any combo or trap bonus.
 * Exceptions: None.
 * Returns: Its length points, rarity points, total and tier.
 * Parameters:
 *   word - the word
 *   frequency - how common it is
 *   categoryTop - the frequency of the category's most common word
 */
export function wordScore(word: string, frequency: number, categoryTop: number) {
  const length = lengthPoints(word);
  const rarity = rarityPoints(frequency, categoryTop);
  return { length, rarity, total: length + rarity, tier: tierFor(rarity) };
}
