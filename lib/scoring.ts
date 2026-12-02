export type Tier = "common" | "uncommon" | "rare" | "epic" | "legendary";

/** 10 points per letter for the first 8 letters, 5 per letter after that. */
export function lengthPoints(word: string): number {
  const n = word.trim().length;
  return 10 * Math.min(n, 8) + 5 * Math.max(0, n - 8);
}

/**
 * Rarity is fixed in advance from word frequency, relative to the
 * most common word in the category. Lower frequency = rarer = more points.
 * Capped at 0..250.
 */
export function rarityPoints(frequency: number, categoryTop: number): number {
  const raw = Math.round((categoryTop - frequency) * 50);
  return Math.max(0, Math.min(250, raw));
}

/** Rarity points needed for each tier (rarity runs 0-250). */
export const TIER_THRESHOLDS = { uncommon: 50, rare: 100, epic: 150, legendary: 180 } as const;

export function tierFor(rarity: number): Tier {
  if (rarity >= TIER_THRESHOLDS.legendary) return "legendary";
  if (rarity >= TIER_THRESHOLDS.epic) return "epic";
  if (rarity >= TIER_THRESHOLDS.rare) return "rare";
  if (rarity >= TIER_THRESHOLDS.uncommon) return "uncommon";
  return "common";
}

export function wordScore(word: string, frequency: number, categoryTop: number) {
  const length = lengthPoints(word);
  const rarity = rarityPoints(frequency, categoryTop);
  return { length, rarity, total: length + rarity, tier: tierFor(rarity) };
}
