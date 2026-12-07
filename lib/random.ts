/**
 * Repeatable "random" numbers: the same seed always gives the same sequence.
 * Used so every player gets the same random puzzle on the same day.
 */

/** Turns any text into a 32-bit number (FNV-1a hash). */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Returns a function that gives numbers from 0 (inclusive) to 1 (exclusive), like Math.random(). */
export function seededRandom(seed: string): () => number {
  let a = hash(seed);
  return () => {
    // mulberry32
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Picks one item using the given random function. */
export function pickWith<T>(rand: () => number, items: T[]): T {
  return items[Math.floor(rand() * items.length)];
}
