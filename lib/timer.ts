import { WORD_SECONDS } from "./gameLength";

type RGB = [number, number, number];

function hex(h: string): RGB {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

function mix(a: string, b: string, k: number): string {
  const A = hex(a);
  const B = hex(b);
  const t = Math.min(1, Math.max(0, k));
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(", ")})`;
}

/**
 * Timer color for the seconds left on a word:
 * light blue (full clock) -> bright blue (10s) -> royal blue (5s) -> indigo (2s and below).
 */
export function clockColor(secondsLeft: number): string {
  const t = secondsLeft;
  if (t >= 10) return mix("#A8DCFF", "#4DA3FF", (WORD_SECONDS - t) / (WORD_SECONDS - 10));
  if (t >= 5) return mix("#4DA3FF", "#2F5BEA", (10 - t) / 5);
  if (t >= 2) return mix("#2F5BEA", "#4B2FD6", (5 - t) / 3);
  return "rgb(75, 47, 214)";
}

/** Dark digits while the color is light, white once it gets dark. */
export function clockInk(secondsLeft: number): string {
  return secondsLeft > 8 ? "#1B1648" : "#FFFFFF";
}

/** "0:15", "0:05" */
export function formatClock(msLeft: number): string {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
