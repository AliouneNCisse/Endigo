/**
 * Wendy, the floating Endigo spirit: where she is. Each time the game loads she starts beside
 * the "?" of the start screen's title and says hello; the player can then drag her anywhere
 * for that visit. When the screen changes she floats out of the way of the text (wendySpot.ts).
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

const EVENT = "endigo-wendy-change";
/** Marks the element Wendy starts beside (she sits just to its right). */
export const WENDY_HOME_ATTR = "data-wendy-home";
let cache: WendySpot | null = null;
/** Has the player moved her since the page loaded? Then she stops returning to her home spot. */
let moved = false;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Where Wendy floats (always the same object until she is moved). */
export function getWendySpot(): WendySpot {
  return cache ?? DEFAULT_SPOT;
}

function place(spot: WendySpot) {
  cache = { x: clamp01(spot.x), y: clamp01(spot.y) };
  window.dispatchEvent(new Event(EVENT));
}

/** True while Wendy is still at her home spot beside the title (the player hasn't moved her). */
export function wendyAtHome(): boolean {
  return !moved;
}

/** The player moved Wendy (dragging, throwing or arrow keys). */
export function setWendySpot(spot: WendySpot): void {
  moved = true;
  place(spot);
}

/** The game moved her (keeping clear of text). She still counts as unmoved by the player. */
export function floatWendyTo(spot: WendySpot): void {
  place(spot);
}

/** Has she been put anywhere yet since the page loaded? */
export function wendyPlaced(): boolean {
  return cache !== null;
}

/**
 * Wendy's home spot (px): just right of the element marked with WENDY_HOME_ATTR (the "?" in
 * "How long can your chain get?"), vertically centred on it. Null once the player has moved
 * her, or if that element isn't on the page.
 */
export function wendyHome(): { x: number; y: number } | null {
  if (moved) return null;
  const home = document.querySelector(`[${WENDY_HOME_ATTR}]`);
  if (!home) return null;
  const box = home.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return null;
  const gap = 6;
  return wendyCenter(
    { x: (box.right + gap + WENDY_SIZE / 2) / window.innerWidth, y: (box.top + box.height / 2) / window.innerHeight },
    window.innerWidth,
    window.innerHeight
  );
}

export function subscribeWendy(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}
