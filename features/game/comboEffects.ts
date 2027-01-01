/**
 * What flies out when a word adds to the combo. A new effect joins at 3, 5, 10 and 15 words in a
 * row (the fire, in comboFire.ts, from 6), and they all grow until 15. After that they stay that
 * size: every word still sets them off again, but no bigger.
 */

/** The combo at which every effect is at its biggest. */
export const COMBO_FULL = 15;
/** When the counter's number hits (seconds): matches the combo animations in globals.css. */
export const COMBO_LANDS = 0.19;

const JUMP_FROM = 3;
const RING_FROM = 5;
const STREAKS_FROM = 10;
const EMBERS_FROM = 15;

/** The game's amber, the legendary orange, the rare blue and paper white. */
const COLORS = ["#FFB224", "#FFA15C", "#8DB8FF", "#F3F1EA"];

type Scene = {
  /** Covers the play area, behind its text and buttons. */
  layer: HTMLElement;
  /** Covers the whole screen, behind everything. */
  sky: HTMLElement;
  /** The play area, which shakes. */
  stage: HTMLElement;
  counter: HTMLElement;
  letter: HTMLElement;
};

/**
 * Behavior: Picks a random number in a range.
 * Exceptions: None.
 * Returns: A number from lo up to hi.
 * Parameters:
 *   lo - the smallest it can be
 *   hi - the largest it can be
 */
const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/**
 * Behavior: Adds a shape, moves it, and takes it away again when it's done.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   parent - the element it's drawn in
 *   style - how it looks and where it starts
 *   frames - the steps of its movement
 *   options - how long it takes, and when
 */
function fly(parent: HTMLElement, style: Partial<CSSStyleDeclaration>, frames: Keyframe[], options: KeyframeAnimationOptions) {
  const el = document.createElement("span");
  Object.assign(el.style, { position: "absolute", ...style });
  parent.appendChild(el);
  el.animate(frames, { fill: "both", ...options }).onfinish = () => el.remove();
}

/**
 * Behavior: Measures where an element is inside another.
 * Exceptions: None.
 * Returns: Its left and top edge (x, y) and its size (w, h), in px.
 * Parameters:
 *   parent - the outer element
 *   el - the element to measure
 */
export function boxIn(parent: HTMLElement, el: HTMLElement) {
  const p = parent.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: r.left - p.left, y: r.top - p.top, w: r.width, h: r.height };
}

/**
 * Behavior: Plays everything that flies out when a word adds to the combo. More effects join as the
 *   combo grows, and each gets bigger until COMBO_FULL. They clean up after themselves.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   combo - how many words in a row
 *   scene - the parts of the screen the effects use
 */
export function playComboEffects(combo: number, { layer, sky, stage, counter, letter }: Scene): void {
  const n = Math.min(combo, COMBO_FULL);
  const delay = COMBO_LANDS * 1000;
  const c = boxIn(layer, counter);
  const l = boxIn(layer, letter);
  /** Everything is bigger where the counter is: it's larger on wide screens. */
  const scale = c.h / 54;

  // Sparks, from the counter's edge
  const light = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
  const sparks = Math.round((8 + n * 2) * (light ? 0.6 : 1));
  for (let i = 0; i < sparks; i++) {
    const angle = (i / sparks) * Math.PI * 2 + Math.random() * 0.3;
    const reach = between(16, 30 + n * 6) * scale;
    const size = between(5, 8 + n * 0.3) * scale;
    const x = Math.cos(angle) * c.w * 0.45;
    const y = Math.sin(angle) * c.h * 0.45;
    fly(
      layer,
      { left: `${c.x + c.w / 2}px`, top: `${c.y + c.h / 2}px`, width: `${size}px`, height: `${size}px`, borderRadius: "50%", background: COLORS[i % 4] },
      [
        { transform: `translate(${x}px, ${y}px)`, opacity: 0 },
        { opacity: 1, offset: 0.02 },
        { opacity: 1, offset: 0.6 },
        { transform: `translate(${x + Math.cos(angle) * reach}px, ${y + Math.sin(angle) * reach}px) scale(0.3)`, opacity: 0 },
      ],
      { duration: between(600, 900) + n * 12, delay, easing: "cubic-bezier(0.15, 0.6, 0.4, 1)" }
    );
  }

  if (n >= JUMP_FROM) {
    letter.animate(
      [
        { transform: "none" },
        { transform: `translateY(-${(4 + n) * scale}px) scale(${1 + n * 0.008})` },
        { transform: "translateY(3px) scale(0.97)" },
        { transform: "none" },
      ],
      { duration: 380, delay, easing: "ease-out" }
    );
  }

  // Rings the shape of the counter, spreading out
  const rings = n >= EMBERS_FROM ? 3 : n >= STREAKS_FROM ? 2 : n >= RING_FROM ? 1 : 0;
  for (let i = 0; i < rings; i++) {
    fly(
      layer,
      { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px`, borderRadius: "16px", border: `3px solid ${i % 2 ? COLORS[2] : COLORS[0]}` },
      [
        { transform: "scale(1)", opacity: 0 },
        { transform: "scale(1)", opacity: 0.85, offset: 0.01 },
        { transform: `scale(${1.7 + n * 0.08}, ${2.4 + n * 0.14})`, opacity: 0 },
      ],
      { duration: 650 + n * 12, delay: delay + i * 120, easing: "ease-out" }
    );
  }

  if (n >= STREAKS_FROM) {
    const streaks = n + 2;
    for (let i = 0; i < streaks; i++) {
      const turn = `rotate(${(i / streaks) * 360 + Math.random() * 12}deg)`;
      fly(
        layer,
        { left: `${l.x + l.w / 2}px`, top: `${l.y + l.h / 2}px`, width: `${26 + n * 1.5}px`, height: "3px", borderRadius: "2px", transformOrigin: "0 50%", background: COLORS[i % 3] },
        [
          { transform: `${turn} translateX(40px) scaleX(0.2)`, opacity: 0 },
          { opacity: 0.9, offset: 0.15 },
          { transform: `${turn} translateX(${110 + n * 6}px) scaleX(1)`, opacity: 0 },
        ],
        { duration: 520, delay, easing: "ease-out" }
      );
    }
    // A small shake of the play area: enough to feel, not enough to lose your place
    const px = 1.5 + (n - 9) * 0.5;
    const shakes = [1, 0.8, 0.6, 0.4, 0.2].map((k, i) => ({
      transform: `translate(${(i % 2 ? -1 : 1) * px * k}px, ${between(-px, px) * k}px)`,
    }));
    stage.animate([{ transform: "none" }, ...shakes, { transform: "none" }], { duration: 320, delay });
  }

  if (n >= EMBERS_FROM) {
    const { innerWidth: w, innerHeight: h } = window;
    for (let i = 0; i < (light ? 16 : 32); i++) {
      const size = between(4, 10);
      fly(
        sky,
        { left: `${Math.random() * w}px`, top: `${h + 5}px`, width: `${size}px`, height: `${size}px`, borderRadius: "50%", background: COLORS[i % 2] },
        [
          { transform: "none", opacity: 0.95 },
          { transform: `translate(${between(-30, 30)}px, -${between(0.35, 0.8) * h}px) scale(0.2)`, opacity: 0 },
        ],
        { duration: between(1300, 2300), delay: between(150, 450), easing: "ease-out" }
      );
    }
  }
}
