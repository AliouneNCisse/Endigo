export type Tier = "common" | "uncommon" | "rare" | "veryRare";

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

export function tierFor(rarity: number): Tier {
  if (rarity >= 150) return "veryRare";
  if (rarity >= 100) return "rare";
  if (rarity >= 50) return "uncommon";
  return "common";
}

export function wordScore(word: string, frequency: number, categoryTop: number) {
  const length = lengthPoints(word);
  const rarity = rarityPoints(frequency, categoryTop);
  return { length, rarity, total: length + rarity, tier: tierFor(rarity) };
}
