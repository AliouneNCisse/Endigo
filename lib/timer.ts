import { WORD_SECONDS } from "./gameLength";

type RGB = [number, number, number];

/**
 * Behavior: Splits a color into its parts.
 * Exceptions: None.
 * Returns: Red, green and blue, each from 0 to 255.
 * Parameters:
 *   h - a color like "#A8DCFF"
 */
function hex(h: string): RGB {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

/**
 * Behavior: Blends two colors.
 * Exceptions: None.
 * Returns: The color, as CSS.
 * Parameters:
 *   a - the first color, like "#A8DCFF"
 *   b - the second color
 *   k - how much of the second, from 0 to 1
 */
function mix(a: string, b: string, k: number): string {
  const A = hex(a);
  const B = hex(b);
  const t = Math.min(1, Math.max(0, k));
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(", ")})`;
}

/**
 * Behavior: Picks the clock's color: light blue on a full clock, bright blue at 10 seconds, royal
 *   blue at 5, and indigo from 2 down.
 * Exceptions: None.
 * Returns: The color, as CSS.
 * Parameters:
 *   secondsLeft - seconds left for the word
 */
export function clockColor(secondsLeft: number): string {
  const t = secondsLeft;
  if (t >= 10) return mix("#A8DCFF", "#4DA3FF", (WORD_SECONDS - t) / (WORD_SECONDS - 10));
  if (t >= 5) return mix("#4DA3FF", "#2F5BEA", (10 - t) / 5);
  if (t >= 2) return mix("#2F5BEA", "#4B2FD6", (5 - t) / 3);
  return "rgb(75, 47, 214)";
}

/**
 * Behavior: Picks the color of the clock's digits: dark while the clock is light, white once it
 *   gets dark.
 * Exceptions: None.
 * Returns: The color, as CSS.
 * Parameters:
 *   secondsLeft - seconds left for the word
 */
export function clockInk(secondsLeft: number): string {
  return secondsLeft > 8 ? "#1B1648" : "#FFFFFF";
}

/**
 * Behavior: Writes the time left the way the clock shows it. Part of a second counts as a whole
 *   one.
 * Exceptions: None.
 * Returns: Minutes and seconds, like "0:05".
 * Parameters:
 *   msLeft - milliseconds left
 */
export function formatClock(msLeft: number): string {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
