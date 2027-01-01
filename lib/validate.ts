export type MoveResult =
  | { ok: true; word: string }
  | { ok: false; reason: "too-short" | "wrong-letter" | "repeat" | "not-in-category" };

/**
 * Behavior: Tidies up a word so that it can be compared.
 * Exceptions: None.
 * Returns: The word in capitals, with no spaces around it.
 * Parameters:
 *   word - what was typed
 */
export function normalize(word: string): string {
  return word.trim().toUpperCase();
}

/**
 * Behavior: Checks a word against the rules of a chain: at least 3 letters, the right first letter,
 *   not used yet, and in the category.
 * Exceptions: None.
 * Returns: The tidied-up word, or the first rule it breaks.
 * Parameters:
 *   input - what the player typed
 *   previous - the word it has to follow
 *   used - words that can't be used again
 *   category - every word that counts, in capitals
 *   canonical - finds a nickname's main word, so RHINO and RHINOCEROS count as the same
 */
export function validateMove(
  input: string,
  previous: string,
  used: Iterable<string>,
  category: Set<string>,
  /** Maps a nickname to its main word so RHINO and RHINOCEROS count as the same. */
  canonical: (word: string) => string = (word) => word
): MoveResult {
  const word = normalize(input);
  const prev = normalize(previous);

  if (word.length < 3) return { ok: false, reason: "too-short" };
  if (word[0] !== prev[prev.length - 1]) return { ok: false, reason: "wrong-letter" };
  if (new Set([...used].map((u) => canonical(normalize(u)))).has(canonical(word))) {
    return { ok: false, reason: "repeat" };
  }
  if (!category.has(word)) return { ok: false, reason: "not-in-category" };

  return { ok: true, word };
}
