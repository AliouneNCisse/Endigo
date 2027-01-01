/**
 * Repeatable "random" numbers: the same seed always gives the same sequence.
 * Used so every player gets the same random puzzle on the same day.
 */

/**
 * Behavior: Turns any text into a number (the FNV-1a hash).
 * Exceptions: None.
 * Returns: A whole number from 0 to 4,294,967,295. Always the same for the same text.
 * Parameters:
 *   text - any text
 */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Behavior: Makes a source of repeatable "random" numbers (mulberry32). Not for anything secret.
 * Exceptions: None.
 * Returns: A function that gives numbers from 0 up to 1, like Math.random(). The same seed always
 *   gives the same sequence.
 * Parameters:
 *   seed - any text
 */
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

/**
 * Behavior: Picks one item from a list.
 * Exceptions: None.
 * Returns: The item. Undefined if the list is empty.
 * Parameters:
 *   rand - gives random numbers from 0 up to 1
 *   items - the list
 */
export function pickWith<T>(rand: () => number, items: T[]): T {
  return items[Math.floor(rand() * items.length)];
}
