export type MoveResult =
  | { ok: true; word: string }
  | { ok: false; reason: "too-short" | "wrong-letter" | "repeat" | "not-in-category" };

export function normalize(word: string): string {
  return word.trim().toUpperCase();
}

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
