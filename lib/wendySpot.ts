/** Finding Wendy a place where she isn't in the way of any text or button. */
import { WENDY_SIZE } from "./wendy";

export type Box = { left: number; top: number; right: number; bottom: number };
type Point = { x: number; y: number };

/** Breathing room (px) between her and whatever she's keeping clear of. */
const GAP = 5;
/** How finely the screen is searched (px). */
const STEP = 8;
/** Her drawing is wider than it is tall: this much (px) at the bottom of her square is empty. */
const EMPTY_BELOW = 10;

/**
 * Behavior: Works out how much of the boxes Wendy would cover.
 * Exceptions: None.
 * Returns: The area in square px. 0 if she's in nobody's way.
 * Parameters:
 *   p - where her center would be
 *   boxes - what she shouldn't cover
 */
export function covered(p: Point, boxes: Box[]): number {
  const half = WENDY_SIZE / 2;
  const l = p.x - half - GAP;
  const r = p.x + half + GAP;
  const t = p.y - half - GAP;
  const b = p.y + half + GAP - EMPTY_BELOW;
  let sum = 0;
  for (const o of boxes) {
    const w = Math.min(r, o.right) - Math.max(l, o.left);
    const h = Math.min(b, o.bottom) - Math.max(t, o.top);
    if (w > 0 && h > 0) sum += w * h;
  }
  return sum;
}

/**
 * Behavior: Finds the nearest spot where Wendy covers nothing. If the screen is that full, it's the
 *   one that covers least.
 * Exceptions: None.
 * Returns: Where her center should go, in px.
 * Parameters:
 *   from - where she is now
 *   boxes - what she shouldn't cover
 *   vw - the screen's width, in px
 *   vh - the screen's height, in px
 */
export function clearSpot(from: Point, boxes: Box[], vw: number, vh: number): Point {
  let best = { p: from, cover: covered(from, boxes), far: 0 };
  if (best.cover === 0) return from;
  const edge = WENDY_SIZE / 2 + 8;
  for (let y = edge; y <= vh - edge; y += STEP) {
    for (let x = edge; x <= vw - edge; x += STEP) {
      const far = Math.hypot(x - from.x, y - from.y);
      if (best.cover === 0 && far >= best.far) continue;
      const cover = covered({ x, y }, boxes);
      if (cover < best.cover || (cover === best.cover && far < best.far)) best = { p: { x, y }, cover, far };
    }
  }
  return best.p;
}

/**
 * Behavior: Finds everything on screen Wendy shouldn't cover: each line of text, and every button,
 *   link and marked area.
 * Exceptions: None.
 * Returns: Where they are, in px.
 * Parameters: None.
 */
export function thingsToAvoid(): Box[] {
  const { innerWidth: vw, innerHeight: vh } = window;
  const boxes: Box[] = [];
  const add = (r: DOMRect) => {
    // Skips hidden pages, screen-reader-only text and anything scrolled out of view.
    if (r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw) boxes.push(r);
  };
  const range = document.createRange();
  for (const area of document.querySelectorAll("header, main")) {
    const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!walker.currentNode.nodeValue?.trim()) continue;
      range.selectNodeContents(walker.currentNode);
      for (const line of range.getClientRects()) add(line);
    }
    for (const el of area.querySelectorAll("button, a, input, [role=progressbar], [data-wendy-avoid]")) add(el.getBoundingClientRect());
  }
  return boxes;
}
