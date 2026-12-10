/**
 * Wendy, the floating Endigo spirit: where the player has dragged her, and whether she has
 * already said hello. Both are saved in this browser (localStorage).
 */

/** Wendy's centre, as fractions of the screen's width and height (0 = left/top, 1 = right/bottom). */
export type WendySpot = { x: number; y: number };

export const DEFAULT_SPOT: WendySpot = { x: 0.9, y: 0.22 };

/** Wendy's size on screen, in px. */
export const WENDY_SIZE = 68;

/** Where Wendy's centre actually is on screen (px), kept fully on screen like her CSS does. */
export function wendyCenter(spot: WendySpot, vw: number, vh: number): { x: number; y: number } {
  const half = WENDY_SIZE / 2;
  const clampTo = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  return {
    x: clampTo(spot.x * vw, 8 + half, vw - 8 - half),
    y: clampTo(spot.y * vh, 8 + half, vh - 8 - half),
  };
}

const SPOT_KEY = "endigo-wendy-spot";
const GREETED_KEY = "endigo-wendy-greeted";
const EVENT = "endigo-wendy-change";
let cache: WendySpot | null = null;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Where Wendy floats (always the same object until she is moved). */
export function getWendySpot(): WendySpot {
  if (typeof window === "undefined") return DEFAULT_SPOT;
  if (cache) return cache;
  try {
    const saved = JSON.parse(window.localStorage.getItem(SPOT_KEY) ?? "null") as WendySpot | null;
    cache = saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)
      ? { x: clamp01(saved.x), y: clamp01(saved.y) }
      : DEFAULT_SPOT;
  } catch {
    cache = DEFAULT_SPOT;
  }
  return cache;
}

/** Move Wendy. Pass save = false while dragging, then true when she is let go. */
export function setWendySpot(spot: WendySpot, save = true): void {
  cache = { x: clamp01(spot.x), y: clamp01(spot.y) };
  if (save) {
    try {
      window.localStorage.setItem(SPOT_KEY, JSON.stringify(cache));
    } catch {
      // Storage blocked: she stays put until the page reloads.
    }
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeWendy(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** True the first time only: Wendy introduces herself once per browser. */
export function takeFirstGreeting(): boolean {
  try {
    if (window.localStorage.getItem(GREETED_KEY)) return false;
    window.localStorage.setItem(GREETED_KEY, "1");
    return true;
  } catch {
    return false;
  }
}
