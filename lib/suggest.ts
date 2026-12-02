/**
 * Spelling suggestions ("did you mean…?") for words that aren't in the category.
 */

/**
 * Number of single-letter changes (add, remove, replace, or swap two
 * neighboring letters) needed to turn `a` into `b`.
 */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/** How many typos we forgive: 1 for short words (4 letters or fewer), 2 for longer ones. */
export function maxTyposFor(word: string): number {
  return word.length <= 4 ? 1 : 2;
}

type Options = {
  /** The suggestion must start with this letter (the required letter). */
  startsWith: string;
  /** Words that can't be suggested, e.g. ones already in the chain. */
  exclude: Iterable<string>;
};

/**
 * The closest category word to a misspelled input, or null if nothing is
 * within 1–2 typos. Ties go to the fewest typos, then the closest length,
 * then the more common word.
 */
export function nearestWord(input: string, words: Record<string, number>, { startsWith, exclude }: Options): string | null {
  const typed = input.trim().toUpperCase();
  const limit = maxTyposFor(typed);
  const excluded = new Set([...exclude].map((w) => w.toUpperCase()));

  let best: { word: string; distance: number; lengthGap: number; frequency: number } | null = null;

  for (const [word, frequency] of Object.entries(words)) {
    if (word === typed || word[0] !== startsWith || excluded.has(word)) continue;
    const lengthGap = Math.abs(word.length - typed.length);
    if (lengthGap > limit) continue;
    const distance = editDistance(typed, word);
    if (distance > limit) continue;
    const better =
      !best ||
      distance < best.distance ||
      (distance === best.distance && lengthGap < best.lengthGap) ||
      (distance === best.distance && lengthGap === best.lengthGap && frequency > best.frequency);
    if (better) best = { word, distance, lengthGap, frequency };
  }

  return best?.word ?? null;
}
