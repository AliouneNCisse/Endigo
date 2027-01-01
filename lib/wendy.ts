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

/**
 * Behavior: Works out where Wendy's center actually is, kept fully on screen like her CSS does.
 * Exceptions: None.
 * Returns: Her center, in px.
 * Parameters:
 *   spot - where she should be, as fractions of the screen
 *   vw - the screen's width, in px
 *   vh - the screen's height, in px
 */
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

/**
 * Behavior: Keeps a number between 0 and 1.
 * Exceptions: None.
 * Returns: The number, or the nearest end.
 * Parameters:
 *   n - any number
 */
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Behavior: Gives where Wendy floats.
 * Exceptions: None.
 * Returns: Her spot. Always the same object until she is moved.
 * Parameters: None.
 */
export function getWendySpot(): WendySpot {
  return cache ?? DEFAULT_SPOT;
}

/**
 * Behavior: Puts Wendy somewhere, and tells the page to draw her there.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   spot - where, as fractions of the screen
 */
function place(spot: WendySpot) {
  cache = { x: clamp01(spot.x), y: clamp01(spot.y) };
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Behavior: Says whether Wendy is still at her home spot beside the title.
 * Exceptions: None.
 * Returns: True if the player hasn't moved her.
 * Parameters: None.
 */
export function wendyAtHome(): boolean {
  return !moved;
}

/**
 * Behavior: Moves Wendy for the player (dragging, throwing or arrow keys). She stops returning to
 *   her home spot.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   spot - where, as fractions of the screen
 */
export function setWendySpot(spot: WendySpot): void {
  moved = true;
  place(spot);
}

/**
 * Behavior: Moves Wendy for the game, to keep clear of text. She still counts as unmoved by the
 *   player.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   spot - where, as fractions of the screen
 */
export function floatWendyTo(spot: WendySpot): void {
  place(spot);
}

/**
 * Behavior: Says whether she has been put anywhere since the page loaded.
 * Exceptions: None.
 * Returns: True if she has.
 * Parameters: None.
 */
export function wendyPlaced(): boolean {
  return cache !== null;
}

/**
 * Behavior: Finds Wendy's home spot: just right of the element marked with WENDY_HOME_ATTR (the "?"
 *   in "How long can your chain get?"), centered on it vertically.
 * Exceptions: None.
 * Returns: The spot in px, or null once the player has moved her, or if that element isn't on the
 *   page.
 * Parameters: None.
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

/**
 * Behavior: Calls a function whenever Wendy moves.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters:
 *   onChange - what to call
 */
export function subscribeWendy(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}
