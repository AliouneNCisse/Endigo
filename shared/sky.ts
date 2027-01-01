/**
 * Everything the living backgrounds need that isn't drawing code:
 * where stars and trees go, the constellation shapes, and where random
 * events (shooting stars, new constellations) may appear.
 *
 * Positions use the same coordinate space as the background pictures:
 * 390×844 on phones and 1440×900 on wider screens.
 */
import type { BackgroundId } from "@/lib/backgrounds";
import { seededRandom } from "@/lib/random";
import type { Tier } from "@/lib/scoring";

export type Size = { w: number; h: number };
export const PHONE: Size = { w: 390, h: 844 };
export const DESKTOP: Size = { w: 1440, h: 900 };

/** [left x from, left x to, top y from, top y to]: where a constellation's top-left corner may go. */
export type Box = [x0: number, x1: number, y0: number, y1: number];
/** [x, y, radius]: keep stars out of this circle (e.g. the moon). */
type Circle = [x: number, y: number, r: number];

export type Sky = {
  /** How many background stars. */
  stars: number;
  /** Stars stay above this line (hills, trees or mountains are below it). */
  maxY: number;
  avoid?: Circle[];
  /** Open patches of sky where a constellation can form. */
  regions: Box[];
  /** Width of a constellation drawing (it is 0.7 times as tall, plus its label). */
  shapeWidth: number;
};

/** Backgrounds with a starry sky. The tapestry has none. */
export const SKIES: Partial<Record<BackgroundId, { phone: Sky; desktop: Sky }>> = {
  constellations: {
    phone: { stars: 48, maxY: 820, regions: [[10, 290, 60, 680]], shapeWidth: 90 },
    desktop: {
      stars: 160,
      maxY: 880,
      regions: [[10, 22, 120, 470], [1328, 1338, 120, 470], [150, 1190, 600, 780]],
      shapeWidth: 100,
    },
  },
  storybook: {
    phone: { stars: 30, maxY: 520, avoid: [[300, 122, 44]], regions: [[10, 160, 60, 190], [10, 290, 200, 400]], shapeWidth: 90 },
    desktop: {
      stars: 130,
      maxY: 560,
      avoid: [[1374, 150, 44]],
      regions: [[10, 22, 120, 450], [1328, 1338, 220, 450]],
      shapeWidth: 100,
    },
  },
  aurora: {
    phone: { stars: 40, maxY: 560, regions: [[10, 290, 60, 460]], shapeWidth: 90 },
    desktop: { stars: 120, maxY: 590, regions: [[10, 22, 120, 480], [1328, 1338, 120, 480]], shapeWidth: 100 },
  },
  fireflies: {
    phone: { stars: 14, maxY: 300, regions: [[90, 200, 30, 200]], shapeWidth: 90 },
    desktop: { stars: 60, maxY: 380, regions: [[10, 22, 110, 200], [1328, 1338, 110, 200]], shapeWidth: 100 },
  },
};

export type Star = { x: number; y: number; r: number; o: number };

/**
 * Behavior: Rounds a number to one decimal.
 * Exceptions: None.
 * Returns: The rounded number.
 * Parameters:
 *   n - any number
 */
const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Behavior: Scatters stars over the sky, away from places like the moon.
 * Exceptions: None.
 * Returns: The stars. The same ones every time for the same seed.
 * Parameters:
 *   seed - any text
 *   size - the size of the picture
 *   sky - how many, and where they can go
 */
export function makeStars(seed: string, size: Size, sky: Sky): Star[] {
  const rand = seededRandom(seed);
  const stars: Star[] = [];
  for (let tries = 0; stars.length < sky.stars && tries < sky.stars * 20; tries++) {
    const x = 4 + rand() * (size.w - 8);
    const y = 4 + rand() * (sky.maxY - 8);
    const r = [0.6, 0.8, 1, 1.2, 1.4][Math.floor(rand() * 5)];
    const o = 0.3 + rand() * 0.55;
    if (sky.avoid?.some(([cx, cy, cr]) => Math.hypot(x - cx, y - cy) < cr)) continue;
    stars.push({ x: round(x), y: round(y), r, o: Math.round(o * 100) / 100 });
  }
  return stars;
}

/** A constellation drawing: lines through points in a 100×70 box. */
export type Template = { name: string; lines: [number, number][][] };

/** Friendly folklore creatures made up for Endigo. */
export const FOLKLORE: Template[] = [
  {
    name: "The Kitsune",
    lines: [
      [[10, 50], [25, 40], [45, 42], [65, 38], [75, 25], [80, 15], [85, 25], [90, 20], [92, 32], [82, 40], [65, 38]],
      [[10, 50], [2, 35], [8, 25]],
      [[25, 40], [22, 58]],
      [[45, 42], [48, 60]],
    ],
  },
  {
    name: "The Moon Owl",
    lines: [
      [[50, 5], [30, 15], [25, 40], [35, 60], [50, 66], [65, 60], [75, 40], [70, 15], [50, 5]],
      [[30, 15], [28, 2]],
      [[70, 15], [72, 2]],
      [[40, 26]],
      [[60, 26]],
    ],
  },
  {
    name: "The Sky Whale",
    lines: [
      [[5, 38], [20, 25], [45, 21], [70, 28], [85, 40], [70, 50], [40, 53], [15, 48], [5, 38]],
      [[85, 40], [97, 30]],
      [[85, 40], [97, 50]],
      [[30, 21], [26, 6]],
      [[30, 21], [38, 7]],
    ],
  },
  {
    name: "The Teapot",
    lines: [
      [[20, 30], [80, 30], [85, 50], [70, 65], [30, 65], [15, 50], [20, 30]],
      [[38, 30], [50, 16], [62, 30]],
      [[85, 40], [98, 24]],
      [[16, 36], [3, 45], [15, 56]],
    ],
  },
  {
    name: "The Unicorn",
    lines: [
      [[20, 66], [30, 42], [45, 32], [65, 30], [80, 37], [86, 47], [75, 50], [60, 47], [50, 57], [45, 68]],
      [[65, 30], [86, 4]],
      [[54, 31], [50, 18]],
    ],
  },
  {
    name: "The Hare",
    lines: [
      [[18, 4], [24, 26], [28, 38], [58, 52], [88, 46], [98, 34]],
      [[6, 16], [24, 26]],
      [[58, 52], [66, 70]],
      [[88, 46], [90, 68]],
    ],
  },
  {
    name: "The Lantern",
    lines: [
      [[50, 0], [50, 10]],
      [[38, 10], [62, 10], [70, 38], [60, 58], [40, 58], [30, 38], [38, 10]],
      [[45, 58], [50, 68], [55, 58]],
    ],
  },
  {
    name: "The Griffin",
    lines: [
      [[8, 60], [30, 46], [55, 46], [70, 36], [80, 22], [92, 26], [86, 36], [70, 36]],
      [[35, 46], [40, 16], [55, 4], [60, 26], [55, 46]],
      [[30, 46], [25, 66]],
      [[55, 46], [58, 66]],
    ],
  },
  {
    name: "The Sleeping Cat",
    lines: [
      [[10, 55], [30, 40], [60, 38], [78, 45], [85, 35], [88, 25], [92, 35], [96, 28], [95, 42], [85, 52], [60, 58], [30, 58], [10, 55]],
      [[10, 55], [3, 40], [12, 32]],
    ],
  },
  {
    name: "The Little Dragon",
    lines: [
      [[5, 52], [20, 42], [35, 50], [50, 40], [65, 32], [76, 22], [88, 24], [82, 34], [65, 32]],
      [[40, 46], [48, 14], [60, 38]],
      [[5, 52], [2, 64], [12, 66]],
    ],
  },
];

export type PlacedConstellation = {
  name: string;
  /** SVG polyline points, one string per line. */
  lines: string[];
  stars: { x: number; y: number }[];
  label: { x: number; y: number; size: number };
};

/** The 12 zodiac constellations (simplified stick figures of the real star patterns). */
export const ZODIAC: Template[] = [
  { name: "Aries", lines: [[[10, 42], [45, 30], [62, 33], [72, 42]]] },
  { name: "Taurus", lines: [[[50, 45], [40, 35], [20, 20], [8, 10]], [[50, 45], [58, 35], [78, 22], [92, 12]], [[50, 45], [56, 58], [60, 68]]] },
  { name: "Gemini", lines: [[[20, 5], [22, 30], [25, 55], [20, 68]], [[45, 8], [48, 32], [52, 55], [56, 68]], [[22, 30], [48, 32]]] },
  { name: "Cancer", lines: [[[50, 35], [50, 8]], [[50, 35], [30, 60]], [[50, 35], [72, 62]]] },
  { name: "Leo", lines: [[[22, 30], [16, 15], [26, 5], [36, 10], [36, 25], [30, 38]], [[30, 38], [60, 42], [92, 50]], [[30, 38], [55, 56], [92, 50]]] },
  { name: "Virgo", lines: [[[8, 20], [30, 25], [45, 35], [60, 30], [86, 20]], [[45, 35], [50, 55], [40, 68]], [[45, 35], [70, 55], [92, 64]]] },
  { name: "Libra", lines: [[[50, 5], [25, 30], [75, 30], [50, 5]], [[25, 30], [20, 55]], [[75, 30], [80, 55]]] },
  { name: "Scorpius", lines: [[[10, 15], [15, 25], [12, 36]], [[15, 25], [30, 28], [40, 36], [45, 48], [50, 60], [62, 67], [75, 65], [85, 56], [82, 46]]] },
  { name: "Sagittarius", lines: [[[20, 30], [45, 25], [50, 45], [25, 50], [20, 30]], [[45, 25], [55, 10]], [[50, 45], [75, 40], [92, 30]], [[45, 25], [75, 40]]] },
  { name: "Capricornus", lines: [[[5, 15], [20, 24], [45, 50], [70, 45], [95, 20]], [[5, 15], [40, 25], [95, 20]]] },
  { name: "Aquarius", lines: [[[10, 20], [30, 15], [45, 25], [55, 20]], [[45, 25], [50, 45], [40, 62]], [[50, 45], [70, 55], [92, 50]]] },
  { name: "Pisces", lines: [[[10, 5], [30, 25], [60, 62]], [[60, 62], [90, 45]], [[90, 45], [96, 34], [86, 30], [80, 40], [90, 45]]] },
];

/** Famous constellations from the night sky and its myths. */
export const CLASSIC: Template[] = [
  { name: "Orion", lines: [[[50, 5], [35, 18], [42, 40], [35, 66]], [[50, 5], [65, 15], [58, 36], [68, 62]], [[42, 40], [50, 38], [58, 36]], [[65, 15], [82, 4]]] },
  { name: "The Big Dipper", lines: [[[5, 20], [22, 22], [35, 28], [48, 35], [50, 55], [78, 58], [82, 38], [48, 35]]] },
  { name: "The Little Dipper", lines: [[[5, 10], [25, 15], [40, 25], [52, 35], [58, 55], [85, 58], [82, 40], [52, 35]]] },
  { name: "Cassiopeia", lines: [[[5, 20], [25, 50], [45, 30], [70, 55], [95, 25]]] },
  { name: "Cygnus", lines: [[[50, 0], [50, 70]], [[15, 32], [50, 26], [85, 20]]] },
  { name: "Lyra", lines: [[[50, 5], [45, 25]], [[45, 25], [60, 28], [65, 55], [50, 52], [45, 25]]] },
  { name: "Pegasus", lines: [[[30, 20], [70, 20], [70, 55], [30, 55], [30, 20]], [[70, 55], [85, 62], [96, 55]], [[30, 20], [10, 10]]] },
  { name: "Canis Major", lines: [[[50, 5], [45, 15], [60, 22], [58, 45], [40, 55], [30, 68]], [[58, 45], [80, 58]], [[45, 15], [30, 18]]] },
  { name: "Corona Borealis", lines: [[[10, 30], [22, 45], [40, 55], [60, 55], [78, 45], [90, 30]]] },
  { name: "Delphinus", lines: [[[20, 20], [35, 10], [45, 25], [30, 32], [20, 20]], [[30, 32], [60, 55], [86, 60]]] },
  { name: "Draco", lines: [[[5, 10], [18, 5], [22, 18], [10, 20], [5, 10]], [[22, 18], [40, 30], [45, 50], [60, 60], [80, 50], [85, 35], [95, 30]]] },
  { name: "Andromeda", lines: [[[5, 60], [30, 45], [55, 35], [85, 15]], [[30, 45], [40, 25], [52, 10]]] },
];

/** Every constellation that can appear: folklore, zodiac and classic. */
export const CONSTELLATIONS: Template[] = [...FOLKLORE, ...ZODIAC, ...CLASSIC];

/**
 * Behavior: Puts a constellation in a random open patch of sky.
 * Exceptions: None.
 * Returns: Its lines, stars and label, ready to draw.
 * Parameters:
 *   t - the constellation's shape
 *   sky - where there is room
 *   rand - gives random numbers from 0 up to 1
 */
export function placeConstellation(t: Template, sky: Sky, rand: () => number): PlacedConstellation {
  const [x0, x1, y0, y1] = sky.regions[Math.floor(rand() * sky.regions.length)];
  const left = x0 + rand() * (x1 - x0);
  const top = y0 + rand() * (y1 - y0);
  const scale = sky.shapeWidth / 100;
  const at = ([x, y]: [number, number]) => ({ x: round(left + x * scale), y: round(top + y * scale) });

  const seen = new Set<string>();
  const stars: { x: number; y: number }[] = [];
  for (const line of t.lines) {
    for (const p of line) {
      const key = p.join(",");
      if (!seen.has(key)) {
        seen.add(key);
        stars.push(at(p));
      }
    }
  }
  const size = sky.shapeWidth >= 100 ? 12 : 10;
  return {
    name: t.name,
    lines: t.lines.filter((l) => l.length > 1).map((l) => l.map((p) => { const s = at(p); return `${s.x},${s.y}`; }).join(" ")),
    stars,
    label: { x: round(left + 50 * scale), y: round(top + 70 * scale + size + 4), size },
  };
}

/** Festive constellations that join the sky in the holiday season (Dec 1 – Jan 6). */
export const HOLIDAY_CONSTELLATIONS: Template[] = [
  {
    name: "The Winter Tree",
    lines: [
      [[50, 2], [32, 26], [42, 26], [22, 50], [78, 50], [58, 26], [68, 26], [50, 2]],
      [[45, 50], [45, 64], [55, 64], [55, 50]],
    ],
  },
  {
    name: "The Reindeer",
    lines: [
      [[18, 40], [58, 40], [68, 28], [76, 18]],
      [[76, 18], [70, 4]],
      [[76, 18], [90, 8]],
      [[24, 40], [20, 66]],
      [[54, 40], [58, 66]],
      [[18, 40], [10, 32]],
    ],
  },
  { name: "The Sleigh", lines: [[[8, 48], [82, 48], [94, 36]], [[18, 48], [16, 22], [58, 22], [70, 48]]] },
  { name: "The Snowflake", lines: [[[50, 0], [50, 70]], [[20, 17], [80, 53]], [[20, 53], [80, 17]]] },
  {
    name: "The Snowman",
    lines: [
      [[50, 2], [60, 8], [60, 18], [50, 24], [40, 18], [40, 8], [50, 2]],
      [[50, 24], [64, 32], [68, 48], [60, 62], [40, 62], [32, 48], [36, 32], [50, 24]],
    ],
  },
  {
    name: "The Winter Star",
    lines: [[[50, 2], [61, 26], [88, 28], [67, 44], [74, 68], [50, 54], [26, 68], [33, 44], [12, 28], [39, 26], [50, 2]]],
  },
];

/** The ones that belong to Santa. */
const SANTAS = ["The Reindeer", "The Sleigh"];

/**
 * Behavior: Picks a different constellation from last time. In the holiday season it's a festive
 *   one half the time, but the sleigh and reindeer leave with Santa at New Year.
 * Exceptions: None.
 * Returns: The constellation's shape.
 * Parameters:
 *   previous - the name of the last one, or null
 *   rand - gives random numbers from 0 up to 1
 *   holiday - whether it's the holiday season
 *   santa - whether Santa is still around
 */
export function nextTemplate(previous: string | null, rand: () => number, holiday = false, santa = holiday): Template {
  const pool = holiday && rand() < 0.5 ? HOLIDAY_CONSTELLATIONS : CONSTELLATIONS;
  const choices = pool.filter((c) => c.name !== previous && (santa || !SANTAS.includes(c.name)));
  return choices[Math.floor(rand() * choices.length)];
}

export type ShootingStar = { x: number; y: number; dx: number; dy: number; tailX: number; tailY: number };

/**
 * Behavior: Plans a shooting star that starts in the upper part of the sky and streaks down and to
 *   the left.
 * Exceptions: None.
 * Returns: Where it starts, how far it goes, and where its tail ends.
 * Parameters:
 *   size - the size of the picture
 *   sky - the sky it crosses
 *   rand - gives random numbers from 0 up to 1
 */
export function makeShootingStar(size: Size, sky: Sky, rand: () => number): ShootingStar {
  const wide = size.w > 1000;
  const x = size.w * (0.35 + rand() * 0.6);
  const y = rand() * sky.maxY * 0.35;
  const length = wide ? 320 + rand() * 220 : 160 + rand() * 110;
  const angle = ((148 + rand() * 18) * Math.PI) / 180;
  const tail = wide ? 46 : 32;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  return { x: round(x), y: round(y), dx: round(ux * length), dy: round(uy * length), tailX: round(x - ux * tail), tailY: round(y - uy * tail) };
}

/** One pine tree: three stacked triangles and a little trunk. */
export type Tree = { x: number; base: number; h: number; tiers: string[]; trunk: { x: number; y: number; w: number; h: number }; sway: number; delay: number };

/**
 * Behavior: Draws one pine tree: three stacked triangles and a little trunk.
 * Exceptions: None.
 * Returns: The tree, with its own slow sway.
 * Parameters:
 *   x - its middle
 *   base - where it stands
 *   h - its height
 *   rand - gives random numbers from 0 up to 1
 */
function pine(x: number, base: number, h: number, rand: () => number): Tree {
  const w = h * 0.42;
  const tiers = [0, 1, 2].map((k) => {
    const apex = base - h + k * 0.26 * h;
    const bottom = base - h * (0.5 - k * 0.22);
    const half = w * (0.5 + k * 0.25);
    return `${round(x)},${round(apex)} ${round(x - half)},${round(bottom)} ${round(x + half)},${round(bottom)}`;
  });
  return {
    x,
    base,
    h,
    tiers,
    trunk: { x: round(x - h * 0.03), y: round(base - h * 0.08), w: round(h * 0.06), h: round(h * 0.08) },
    sway: round(5 + rand() * 3), // seconds for one gentle back-and-forth
    delay: round(-rand() * 8), // negative: every tree is already mid-sway, so they never move in step
  };
}

/**
 * Behavior: Plants the firefly forest: a far row of trees, and taller ones framing the edges.
 * Exceptions: None.
 * Returns: The trees. The same ones every time for the same size.
 * Parameters:
 *   size - the size of the picture
 */
export function makeForest(size: Size): { far: Tree[]; near: Tree[] } {
  const rand = seededRandom(`endigo-forest-${size.w}`);
  const span = (a: number, b: number) => a + rand() * (b - a);
  if (size.w < 1000) {
    const far = [130, 165, 200, 235, 270].map((x) => pine(x, span(640, 652), span(90, 120), rand));
    const near = [-8, 24, 58, 92, 298, 332, 366, 398].map((x) => pine(x, span(610, 660), span(200, 320), rand));
    return { far, near };
  }
  const far: Tree[] = [];
  for (let x = 150; x <= 1300; x += 46) far.push(pine(x, span(690, 710), span(90, 130), rand));
  const near: Tree[] = [];
  for (let x = -20; x <= 150; x += 38) near.push(pine(x, span(760, 880), span(240, 420), rand));
  for (let x = 1300; x <= 1470; x += 38) near.push(pine(x, span(760, 880), span(240, 420), rand));
  return { far, near };
}

/* ---------- The owl that visits the firefly forest ---------- */

/** Seconds for each part of a visit. */
export const OWL_SECONDS = { flyIn: 4, settle: 1.8, turn: 0.7, stare: 7, flyOut: 4 };

/**
 * Behavior: Works out when each part of an owl's visit starts.
 * Exceptions: None.
 * Returns: Seconds from the moment the owl appears.
 * Parameters: None.
 */
export function owlTimeline() {
  const land = OWL_SECONDS.flyIn;
  const turnStart = land + OWL_SECONDS.settle;
  const staring = turnStart + OWL_SECONDS.turn;
  const turnBack = staring + OWL_SECONDS.stare;
  const takeoff = turnBack + OWL_SECONDS.turn + 0.4;
  return { land, turnStart, staring, turnBack, takeoff, end: takeoff + OWL_SECONDS.flyOut, hoos: [staring + 2.2, staring + 4] };
}

export type OwlVisit = {
  /** Which of the forest's near trees it lands on. */
  tree: number;
  /** Where it perches: on the upper half of the tree, on the side facing the middle of the screen. */
  x: number;
  y: number;
  /** Which way it faces while perched (1 = right, toward the middle). */
  face: 1 | -1;
  scale: number;
  /** Where it flies in from and away to (off screen, up high). */
  from: [number, number];
  to: [number, number];
};

/**
 * Behavior: Finds a spot on a tree's outline: the edge of whichever layer of branches reaches out
 *   furthest at that height.
 * Exceptions: None.
 * Returns: The spot as [x, y], just inside the edge so its feet are on the branches.
 * Parameters:
 *   t - the tree
 *   side - -1 for its left side, 1 for its right
 *   height - from 0 (the ground) to 1 (the treetop)
 */
export function owlPerch(t: Tree, side: 1 | -1, height: number): [number, number] {
  const w = t.h * 0.42;
  const y = t.base - t.h * height;
  let half = 0;
  for (let k = 0; k < 3; k++) {
    const apex = t.base - t.h + k * 0.26 * t.h;
    const bottom = t.base - t.h * (0.5 - k * 0.22);
    if (y >= apex && y <= bottom) half = Math.max(half, w * (0.5 + k * 0.25) * ((y - apex) / (bottom - apex)));
  }
  // Just inside the edge, so its feet are on the branches.
  return [tenth(t.x + side * half * 0.85), tenth(y)];
}

/**
 * Behavior: Plans an owl's visit: which tree it lands on, and where it flies in from and away to.
 * Exceptions: None.
 * Returns: The visit, or null if no tree has a good spot.
 * Parameters:
 *   size - the size of the picture
 *   near - the forest's near trees
 *   rand - gives random numbers from 0 up to 1
 */
export function makeOwlVisit(size: Size, near: Tree[], rand: () => number): OwlVisit | null {
  const scale = size.w > 1000 ? 1.4 : 1;
  const spots = near
    .map((t, i) => {
      const side: 1 | -1 = t.x < size.w / 2 ? 1 : -1;
      // Anywhere from halfway up the tree to the very top.
      const [x, y] = owlPerch(t, side, 0.5 + rand() * 0.47);
      return { tree: i, x, y, face: side };
    })
    .filter((p) => p.x > 20 && p.x < size.w - 20 && p.y > 90);
  if (spots.length === 0) return null;
  const spot = spots[Math.floor(rand() * spots.length)];
  // It arrives from high on the far side and leaves high on its own side.
  const high = -40 * scale;
  const from: [number, number] = [spot.face === 1 ? size.w + 40 : -40, high + rand() * 60];
  const to: [number, number] = [spot.face === 1 ? -40 : size.w + 40, high + rand() * 60];
  return { ...spot, scale, from, to };
}

/** The campsite in the middle of the firefly forest: where the fire sits on the ground, and how big it is drawn. */
export const CAMPFIRE: Record<"phone" | "desktop", { x: number; y: number; scale: number }> = {
  phone: { x: 195, y: 660, scale: 1 },
  desktop: { x: 720, y: 742, scale: 1.4 },
};

export type Firefly = { x: number; y: number; dx: number; dy: number; d: number; delay: number };

/**
 * Behavior: Scatters the fireflies and gives each its own path.
 * Exceptions: None.
 * Returns: The fireflies. The same ones every time for the same size.
 * Parameters:
 *   size - the size of the picture
 */
export function makeFireflies(size: Size): Firefly[] {
  const rand = seededRandom(`endigo-fireflies-${size.w}`);
  const wide = size.w > 1000;
  return Array.from({ length: wide ? 40 : 14 }, () => ({
    x: round(wide ? 30 + rand() * 1380 : 20 + rand() * 350),
    y: round(wide ? 520 + rand() * 340 : 380 + rand() * 300),
    dx: round((rand() - 0.5) * 40),
    dy: round((rand() - 0.5) * 30),
    d: round(5 + rand() * 4),
    delay: round(-rand() * 9),
  }));
}

/** Storybook house and castle windows, always lit: [x, y, width, height]. */
export const WINDOWS: Record<"phone" | "desktop", [number, number, number, number][]> = {
  phone: [[56, 560, 3, 5], [75, 570, 3, 5], [91, 564, 3, 5], [306, 684, 4, 5], [316, 684, 4, 5]],
  desktop: [[136.4, 614, 4, 7], [163, 628, 4, 7], [185.4, 619.6, 4, 7], [1186, 724, 4, 6], [1196, 724, 4, 6], [646, 742, 4, 6], [656, 742, 4, 6]],
};

/** Where the chimney smoke rises from (top of each chimney). */
export const CHIMNEYS: Record<"phone" | "desktop", [number, number][]> = {
  phone: [[321, 656], [82.5, 548]],
  desktop: [[1201, 698], [661, 716]],
};

/**
 * Behavior: Picks a random number in a range. Uses Math.random, so only call it from timers, never
 *   while rendering.
 * Exceptions: None.
 * Returns: A number from a up to b.
 * Parameters:
 *   a - the smallest it can be
 *   b - the largest it can be
 */
export function between(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

/**
 * How hard the wind blows through the trees after a word of each rarity.
 * 1 = a normal breeze; a Legendary word bends the trees about 3.6 times as far.
 */
export const WIND: Record<Tier, number> = { common: 1, uncommon: 1.5, rare: 2.1, epic: 2.8, legendary: 3.6 };

/**
 * Behavior: Works out how hard the random breezes blow. They pick up after rarer words, at half the
 *   strength of a word's own gust.
 * Exceptions: None.
 * Returns: 1 for a normal breeze, more for a stronger one.
 * Parameters:
 *   lastTier - how rare the last word was, or null if there isn't one
 */
export function breezeStrength(lastTier: Tier | null): number {
  return lastTier ? 1 + (WIND[lastTier] - 1) * 0.5 : 1;
}

/* ---------- Night animals that walk along the aurora's foreground ridge ---------- */

export type AnimalKind = "fox" | "hare" | "hedgehog" | "fawn" | "raccoon" | "bear";

/** Which leg: back or front, on the near or far side of the body. */
export type LegRole = "hindNear" | "hindFar" | "frontNear" | "frontFar";

/** One leg, hanging straight down from its hip at (x, y) to the ground (y = 0). */
export type Leg = { x: number; y: number; upper: number; lower: number; role: LegRole };

/**
 * How the legs move at each pace. `phase` is when in the stride each leg steps (0–1).
 * - walk: one leg at a time (back-near, front-near, back-far, front-far)
 * - trot: diagonal pairs together, a little bounce
 * - gallop: both back legs push, then both front legs reach; big strides, the body rocks
 * - hop: both back legs together, then both front legs (hares)
 */
export type Gait = "walk" | "trot" | "gallop" | "hop";

export const GAITS: Record<Gait, { phase: Record<LegRole, number>; bobsPerStride: 1 | 2; rocks: boolean }> = {
  walk: { phase: { hindNear: 0, frontNear: 0.25, hindFar: 0.5, frontFar: 0.75 }, bobsPerStride: 2, rocks: false },
  trot: { phase: { hindNear: 0, frontFar: 0, hindFar: 0.5, frontNear: 0.5 }, bobsPerStride: 2, rocks: false },
  gallop: { phase: { hindFar: 0, hindNear: 0.08, frontFar: 0.32, frontNear: 0.4 }, bobsPerStride: 1, rocks: true },
  hop: { phase: { hindNear: 0, hindFar: 0, frontNear: 0.5, frontFar: 0.5 }, bobsPerStride: 1, rocks: false },
};

/** One way an animal can travel: its gait, speed on a phone (px/s), seconds per stride, body bob (px), and how often it's picked. */
export type Pace = { gait: Gait; speed: number; cycle: number; bob: number; weight: number };

export type AnimalArt = {
  paces: Pace[];
  /** Herbivores stop now and then to graze. */
  grazes: boolean;
  legWidth: number;
  legs: Leg[];
  /** Body silhouette (SVG path), facing right, feet on y = 0. */
  body: string;
  /** Height of the middle of the body, which a galloping body rocks around. */
  bodyY: number;
  /** Lighter markings (tail tip, spots, rings). */
  marks?: string;
  /** Lines drawn on top, like a hedgehog's spines. */
  spines?: string;
  /** The head turns around `pivot` (the neck) when grazing. */
  head: { pivot: [number, number]; d: string; marks?: string; eye: [number, number]; graze?: number };
  /** Where its mouth reaches when grazing: x ahead of its middle (the tuft it eats sits here). */
  mouthX?: number;
};

/**
 * Behavior: Draws an ellipse as an SVG path, so a whole silhouette can be one path.
 * Exceptions: None.
 * Returns: The path.
 * Parameters:
 *   cx - the middle, across
 *   cy - the middle, down
 *   rx - half its width
 *   ry - half its height
 */
function ell(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
}

/**
 * Behavior: Places an animal's four legs.
 * Exceptions: None.
 * Returns: The legs, far ones first so the near ones are drawn on top.
 * Parameters:
 *   back - where the back legs are, as [far, near]
 *   front - where the front legs are, as [far, near]
 *   y - the height of the hips
 *   upper - the length of the upper leg
 *   lower - the length of the lower leg
 */
function legs4(back: [number, number], front: [number, number], y: number, upper: number, lower: number): Leg[] {
  return [
    { x: back[0], y, upper, lower, role: "hindFar" },
    { x: front[0], y, upper, lower, role: "frontFar" },
    { x: back[1], y, upper, lower, role: "hindNear" },
    { x: front[1], y, upper, lower, role: "frontNear" },
  ];
}

export const ANIMALS: Record<AnimalKind, AnimalArt> = {
  fox: {
    paces: [
      { gait: "walk", speed: 20, cycle: 0.8, bob: 0.5, weight: 1 },
      { gait: "trot", speed: 40, cycle: 0.5, bob: 1.2, weight: 2 },
    ],
    grazes: false, legWidth: 1.5, bodyY: -9,
    legs: legs4([-7, -5], [6, 8], -7, 3.6, 3.4),
    body: "M-9 -9 C-16 -12 -22 -10 -24 -6 C-20 -5 -14 -5 -9 -7 Z " + ell(0, -9, 10, 4.5),
    marks: "M-21 -9.6 C-23 -8.6 -24 -7 -24 -6 C-22.4 -5.6 -21 -5.6 -19.6 -6 Z",
    head: { pivot: [8, -10], d: "M8 -11 L16 -9.5 L20 -8.5 L16 -6 L9 -6 Z M10 -11 L11 -16 L13 -11 Z M13 -11 L15 -15.5 L16 -10 Z", eye: [14, -9.5] },
  },
  hare: {
    paces: [{ gait: "hop", speed: 34, cycle: 0.5, bob: 5, weight: 1 }],
    grazes: true, legWidth: 1.4, bodyY: -7,
    legs: [
      { x: -5, y: -4, upper: 2, lower: 2, role: "hindFar" },
      { x: 3.5, y: -4.5, upper: 2.3, lower: 2.2, role: "frontFar" },
      { x: -3, y: -4, upper: 2, lower: 2, role: "hindNear" },
      { x: 5, y: -4.5, upper: 2.3, lower: 2.2, role: "frontNear" },
    ],
    body: ell(-4, -4, 4, 2.6) + " " + ell(-1, -7.5, 7, 5),
    marks: ell(-8, -8.5, 2, 2),
    head: { pivot: [5, -9], d: ell(7, -11, 3.3, 3.3) + " M6 -13 L4 -22 L6.8 -14 Z M8 -13.5 L8.6 -22 L9.6 -13.5 Z", eye: [8.6, -11.5], graze: 48 },
    mouthX: 11,
  },
  hedgehog: {
    paces: [{ gait: "walk", speed: 12, cycle: 0.36, bob: 0.3, weight: 1 }],
    grazes: false, legWidth: 1.2, bodyY: -4,
    legs: legs4([-6, -4], [4, 6], -2, 1, 1),
    body: "M-10 -1 C-10 -10 8 -12 10 -3 L10 -0.8 Z",
    spines: "M-8.5 -4 l2 -2.5 l1 1.5 l2 -2.5 l1 1.5 l2 -2 l1 1.5 l2 -1.5 l1 1.5 l2 -1",
    head: { pivot: [9, -3], d: "M8 -4.6 C10 -4.2 12 -3 13.5 -2 L10 -0.6 L8 -1 Z", eye: [9.4, -3.6] },
  },
  fawn: {
    paces: [
      { gait: "walk", speed: 16, cycle: 0.9, bob: 0.5, weight: 1 },
      { gait: "gallop", speed: 72, cycle: 0.42, bob: 3, weight: 3 },
    ],
    grazes: true, legWidth: 1.3, bodyY: -17,
    legs: legs4([-9, -7], [6, 8], -14, 7.5, 6.5),
    body: ell(0, -17, 11, 4.5) + " M-11 -19 L-14 -20 L-12 -17 Z",
    marks: ell(-4, -18.5, 0.8, 0.8) + " " + ell(0, -19.5, 0.8, 0.8) + " " + ell(3.5, -18, 0.8, 0.8),
    head: { pivot: [9, -18], d: "M8 -19 L13 -27 L16 -26 L12 -16.5 Z M12 -28 L20 -26 L19 -24 L13 -24 Z M13 -28 L11 -32 L15 -28 Z", eye: [17, -26], graze: 100 },
    mouthX: 16,
  },
  raccoon: {
    paces: [
      { gait: "walk", speed: 18, cycle: 0.6, bob: 0.5, weight: 2 },
      { gait: "trot", speed: 30, cycle: 0.42, bob: 1, weight: 1 },
    ],
    grazes: false, legWidth: 1.4, bodyY: -7,
    legs: legs4([-6, -4], [4, 6], -4, 2, 2),
    body: "M-8 -8 C-14 -9 -18 -7 -19 -3 L-16 -3 C-15 -5 -12 -6 -8 -5 Z " + ell(0, -7, 9, 5),
    spines: "M-13.5 -7.5 L-12.5 -4.8 M-16.5 -5.8 L-15 -3.6",
    head: { pivot: [7, -8], d: "M7 -10 C9 -14 14 -13 17 -8 L13 -6 L8 -6 Z M9 -12 L9.5 -15 L11.5 -12.5 Z", marks: "M10 -10 L15.2 -9.4 L15.2 -8.1 L10 -8.6 Z", eye: [13, -8.9] },
  },
  bear: {
    paces: [
      { gait: "walk", speed: 15, cycle: 0.95, bob: 0.7, weight: 3 },
      { gait: "trot", speed: 28, cycle: 0.62, bob: 1.4, weight: 1 },
    ],
    grazes: false, legWidth: 3, bodyY: -13,
    legs: legs4([-12, -9], [7, 10], -8, 4.2, 3.8),
    body: ell(-1, -12, 15, 7) + " " + ell(5, -16, 6.5, 5) + " " + ell(-16, -14, 1.5, 1.2),
    head: { pivot: [12, -14], d: ell(17, -13, 5, 4) + " " + ell(21.5, -11.5, 3, 2.2) + " " + ell(14, -17, 1.7, 1.7) + " " + ell(17.5, -17.5, 1.5, 1.5), eye: [19, -13.6] },
  },
};

/**
 * Behavior: Picks one of an animal's paces, more often the ones with a higher weight.
 * Exceptions: None.
 * Returns: The pace.
 * Parameters:
 *   art - the animal
 *   rand - gives random numbers from 0 up to 1
 */
export function pickPace(art: AnimalArt, rand: () => number): Pace {
  const total = art.paces.reduce((sum, p) => sum + p.weight, 0);
  let roll = rand() * total;
  for (const p of art.paces) {
    roll -= p.weight;
    if (roll < 0) return p;
  }
  return art.paces[art.paces.length - 1];
}

/** The ridge the animals walk on: where their feet touch, and how big they are drawn. */
export const RIDGE: Record<"phone" | "desktop", { path: string; groundY: number; scale: number; speedUp: number }> = {
  // On phones the ridge sits well above the on-screen keyboard, so a den dug into it (24 px deep) stays in view.
  phone: { path: "M0 616 Q100 608 195 612 T390 610 L390 844 L0 844 Z", groundY: 612, scale: 1, speedUp: 1 },
  desktop: { path: "M0 792 Q360 784 720 790 T1440 788 L1440 900 L0 900 Z", groundY: 790, scale: 1.35, speedUp: 1.7 },
};

/**
 * Behavior: Rounds a number to one decimal.
 * Exceptions: None.
 * Returns: The rounded number.
 * Parameters:
 *   n - any number
 */
const tenth = (n: number) => Math.round(n * 10) / 10;

/** Clumps of grass growing along the ridge. Always there; grazers walk to one and eat. */
export type Tuft = { x: number; h: number };

/**
 * Behavior: Grows clumps of grass along the ridge. They're always there, and grazers walk to one
 *   and eat.
 * Exceptions: None.
 * Returns: The clumps. The same ones every time for the same size.
 * Parameters:
 *   size - the size of the picture
 */
export function makeTufts(size: Size): Tuft[] {
  const rand = seededRandom(`endigo-grass-${size.w}`);
  const wide = size.w > 1000;
  const tufts: Tuft[] = [];
  for (let x = wide ? 40 : 18; x < size.w - 10; x += wide ? 90 + rand() * 90 : 40 + rand() * 45) {
    tufts.push({ x: tenth(x), h: tenth(wide ? 8 + rand() * 6 : 6 + rand() * 4) });
  }
  return tufts;
}

export type Walker = {
  kind: AnimalKind;
  pace: Pace;
  leftward: boolean;
  from: number;
  to: number;
  /** Total time on screen, including any grazing stop. */
  seconds: number;
  /** A grazing stop: where (x), when it arrives (s), and how long it grazes (s). */
  graze?: { x: number; start: number; seconds: number };
};

/**
 * Behavior: Plans a random animal crossing the screen from a random side. Grazers stop at a clump
 *   of grass in the middle half of the screen about 60% of the time.
 * Exceptions: None.
 * Returns: The animal, its route and how long it takes.
 * Parameters:
 *   size - the size of the picture
 *   rand - gives random numbers from 0 up to 1
 *   tufts - the clumps of grass
 *   kinds - which animals can appear (no second bear while one is in its den)
 */
export function makeWalker(
  size: Size,
  rand: () => number,
  tufts: Tuft[] = makeTufts(size),
  kinds: AnimalKind[] = Object.keys(ANIMALS) as AnimalKind[]
): Walker {
  const kind = kinds[Math.floor(rand() * kinds.length)];
  const art = ANIMALS[kind];
  const pace = pickPace(art, rand);
  const leftward = rand() < 0.5;
  const ridge = RIDGE[size.w > 1000 ? "desktop" : "phone"];
  const margin = 40 * ridge.scale;
  const [from, to] = leftward ? [size.w + margin, -margin] : [-margin, size.w + margin];
  const walk = (size.w + 2 * margin) / (pace.speed * ridge.speedUp);
  const middle = tufts.filter((t) => t.x > size.w * 0.25 && t.x < size.w * 0.75);
  const stops = art.grazes && middle.length > 0 && rand() < 0.6;
  if (!stops) return { kind, pace, leftward, from, to, seconds: tenth(walk) };
  // Stop with its mouth right over the chosen clump (the animal faces the way it walks).
  const tuft = middle[Math.floor(rand() * middle.length)];
  const x = tuft.x - (art.mouthX ?? 0) * ridge.scale * (leftward ? -1 : 1);
  const part = (x - from) / (to - from);
  const graze = { x: tenth(x), start: tenth(walk * part), seconds: tenth(3 + rand() * 4) };
  return { kind, pace, leftward, from, to, seconds: tenth(walk + graze.seconds), graze };
}

/* ---------- The bear that (very rarely) digs a den and hibernates ---------- */

/** Test mode's "Bear digs" button sends this event. */
export const BEAR_DIG_EVENT = "endigo-bear-dig";

/** Seconds for each stage after the bear reaches its spot. */
/**
 * wake: eyes open, head up, gets to its feet and stretches; climb: turn round and climb up the tunnel,
 * kicking it full behind; cover: seal the opening from the dirt pile.
 */
export const DIG_SECONDS = { tunnel: 12, den: 8, sleep: 300, wake: 3, climb: 10, cover: 6 };

/**
 * The burrow's shape, in the bear's own units (multiply by the ridge scale), measured from the
 * entrance: forward (the way the bear faces) and down. A sloping tunnel leads to a round den.
 */
export const BURROW = {
  /** Half the width of the opening at the surface. */
  entranceHalf: 18,
  /** How steeply the tunnel goes down (degrees); the bear digs nose-down at this angle. */
  slope: 31,
  /** Middle line of the tunnel, from just above the entrance down into the den. */
  tunnel: "M-10 -14 L5 -9 L61 25 L80 30",
  tunnelWidth: 24,
  /** Where the bear's feet are at the bottom of the tunnel, and while digging out the den. */
  tunnelEnd: [56, 34] as [number, number],
  denDigAt: [66, 42] as [number, number],
  /** The round den at the end of the tunnel. */
  den: { cx: 80, cy: 30, rx: 28, ry: 17 },
  /** Where it sleeps, curled on the den floor. */
  sleepAt: [76, 46] as [number, number],
  /** After climbing out it stands here, facing the dirt pile: front paws scrape it, back legs kick it into the opening. */
  coverAt: -24,
  /** The middle of the dirt pile (behind the entrance). */
  pileAt: -40,
  /** How much of the tunnel (0–1, from the top) is still open when the bear reaches the surface: just the opening. */
  openingLeft: 0.4,
  /** How far forward the burrow reaches (to keep it on screen). */
  reach: 110,
};

export type DigPlan = {
  /** Which way it digs. It leaves the way it came, head first. */
  leftward: boolean;
  from: number;
  /** The tunnel entrance. */
  holeX: number;
  groundY: number;
  scale: number;
  /** Half the opening's width, in screen units. */
  holeHalf: number;
  /** Seconds to walk to the spot, and from it off screen. */
  walkIn: number;
  walkOut: number;
};

/** Burrows must be at least this far apart (bear units), measured between their outer edges. */
export const BURROW_GAP = 80;

/**
 * Behavior: Works out the stretch of ground a burrow uses, from its dirt pile to the far side of
 *   its den.
 * Exceptions: None.
 * Returns: Its left and right ends on screen.
 * Parameters:
 *   p - the burrow's plan
 */
export function burrowSpan(p: DigPlan): [number, number] {
  const d = p.leftward ? -1 : 1;
  const a = p.holeX + d * (BURROW.pileAt - 14) * p.scale;
  const b = p.holeX + d * BURROW.reach * p.scale;
  return a < b ? [a, b] : [b, a];
}

/**
 * Behavior: Picks a spot where a bear's burrow and dirt pile fit on screen, well away from every
 *   other burrow.
 * Exceptions: None.
 * Returns: The plan, or null if it found no room in 30 tries.
 * Parameters:
 *   size - the size of the picture
 *   rand - gives random numbers from 0 up to 1
 *   others - the burrows that are already there
 */
export function makeDigPlan(size: Size, rand: () => number, others: DigPlan[] = []): DigPlan | null {
  const ridge = RIDGE[size.w > 1000 ? "desktop" : "phone"];
  const scale = ridge.scale;
  const speed = ANIMALS.bear.paces[0].speed * ridge.speedUp;
  const margin = 40 * scale;
  for (let attempt = 0; attempt < 30; attempt++) {
    const leftward = rand() < 0.5;
    const from = leftward ? size.w + margin : -margin;
    const ahead = BURROW.reach * scale;
    const behind = (-BURROW.pileAt + 14) * scale;
    const lo = leftward ? ahead : behind;
    const hi = size.w - (leftward ? behind : ahead);
    const holeX = tenth(lo + rand() * (hi - lo));
    const coverX = holeX + (leftward ? -1 : 1) * BURROW.coverAt * scale;
    const plan: DigPlan = {
      leftward,
      from,
      holeX,
      groundY: ridge.groundY,
      scale,
      holeHalf: BURROW.entranceHalf * scale,
      walkIn: tenth(Math.abs(holeX - from) / speed),
      walkOut: tenth(Math.abs(from - coverX) / speed),
    };
    const [a, b] = burrowSpan(plan);
    const gap = BURROW_GAP * scale;
    const clear = others.every((o) => {
      const [c, d] = burrowSpan(o);
      return b + gap <= c || d + gap <= a;
    });
    if (clear) return plan;
  }
  return null;
}

/**
 * Behavior: Works out when each stage of a bear's stay starts.
 * Exceptions: None.
 * Returns: Seconds from the moment the bear appears.
 * Parameters:
 *   p - the burrow's plan
 */
export function digTimeline(p: DigPlan) {
  const digStart = p.walkIn;
  const tunnelEnd = digStart + DIG_SECONDS.tunnel;
  const sleepStart = tunnelEnd + DIG_SECONDS.den;
  const wakeStart = sleepStart + DIG_SECONDS.sleep;
  const climbStart = wakeStart + DIG_SECONDS.wake;
  const coverStart = climbStart + DIG_SECONDS.climb;
  const coverEnd = coverStart + DIG_SECONDS.cover;
  return { digStart, tunnelEnd, sleepStart, wakeStart, climbStart, coverStart, coverEnd, end: coverEnd + p.walkOut };
}

/**
 * How another animal gets past the den:
 * - "behind": the bear is at the surface (digging, climbing out or filling the hole), so it walks behind it
 * - "jump": the bear is asleep (or just waking) down the hole, so it leaps over the open hole
 * - "normal": the bear isn't at the den when it passes
 */
export type Crossing = { mode: "normal" } | { mode: "behind" } | { mode: "jump"; start: number; end: number };

/**
 * Behavior: Works out how another animal gets past a bear's den.
 * Exceptions: None.
 * Returns: Whether it walks as normal, walks behind the bear, or jumps over the hole, and when.
 * Parameters:
 *   w - the animal
 *   p - the burrow's plan
 *   elapsed - seconds since the bear appeared, at the moment this animal sets off
 */
export function crossingFor(w: Walker, p: DigPlan, elapsed: number): Crossing {
  if (w.graze) return { mode: "normal" };
  const at = (x: number) => ((x - w.from) / (w.to - w.from)) * w.seconds;
  const t = digTimeline(p);
  const passes = elapsed + at(p.holeX);
  if (passes >= t.sleepStart && passes < t.climbStart) {
    const edge = p.holeHalf + 8 * p.scale;
    const [a, b] = [at(p.holeX - edge), at(p.holeX + edge)].sort((m, n) => m - n);
    return { mode: "jump", start: tenth(Math.max(0, a)), end: tenth(Math.min(w.seconds, b)) };
  }
  if (passes >= t.digStart && passes < t.coverEnd) return { mode: "behind" };
  return { mode: "normal" };
}

/* ---------- A colony of bats that flies round in a circle: past in front, then back behind ---------- */

export type Bat = { dx: number; dy: number; size: number; flap: number; bob: number; delay: number };

/** One crossing of the screen: heights at each end, how long it takes, size (distance) and opacity. */
export type BatPass = { y0: number; y1: number; seconds: number; scale: number; opacity: number };

/**
 * The colony loops round in a circle seen from the side: first it sweeps across the near side
 * of the circle (bigger, lower, quicker), turns off screen, then crosses back the other way along
 * the far side (smaller, higher, fainter and slower, as things further away look).
 */
export type BatFlock = {
  bats: Bat[];
  /** 1 = the front pass goes left to right; the back pass returns the other way. */
  dir: 1 | -1;
  front: BatPass;
  back: BatPass;
  /** Seconds off screen while it turns round. */
  turn: number;
  /** How wide the cloud of bats is at scale 1. */
  spread: number;
};

/**
 * Behavior: Plans a colony of bats flying round in a circle: the main one, or the smaller wave that
 *   follows it. That one has fewer bats on a wider circle further away, so it always looks more
 *   distant.
 * Exceptions: None.
 * Returns: The bats and their two passes across the screen.
 * Parameters:
 *   size - the size of the picture
 *   rand - gives random numbers from 0 up to 1
 *   trailing - true for the smaller wave
 */
export function makeBatFlock(size: Size, rand: () => number, trailing = false): BatFlock {
  const wide = size.w > 1000;
  const count = trailing ? 5 + Math.floor(rand() * 4) : 12 + Math.floor(rand() * 11);
  const spread = (wide ? 150 : 90) * (trailing ? 0.6 : 1);
  const bats = Array.from({ length: count }, () => ({
    dx: tenth((rand() - 0.5) * spread),
    dy: tenth((rand() - 0.5) * spread * 0.4),
    size: tenth((wide ? 1.2 : 0.95) * (0.75 + rand() * 0.5)),
    flap: tenth(0.2 + rand() * 0.1),
    bob: tenth(1.4 + rand() * 1.6),
    delay: tenth(-rand() * 3),
  }));
  const span = (lo: number, hi: number) => lo + rand() * (hi - lo);
  // The far side of the circle is higher up the sky than the near side.
  const frontY = trailing ? (wide ? span(170, 260) : span(200, 280)) : wide ? span(220, 340) : span(250, 350);
  const backY = frontY - (wide ? span(110, 160) : span(90, 130));
  const k = trailing ? 0.6 : 1;
  return {
    bats,
    dir: rand() < 0.5 ? 1 : -1,
    front: {
      y0: tenth(frontY),
      y1: tenth(frontY + span(-30, 20)),
      seconds: tenth((wide ? span(11, 14) : span(7, 9)) / Math.sqrt(k)),
      scale: tenth(1.5 * k),
      opacity: trailing ? 0.8 : 1,
    },
    back: {
      y0: tenth(backY),
      y1: tenth(backY + span(-20, 20)),
      seconds: tenth((wide ? span(22, 28) : span(14, 18)) / Math.sqrt(k)),
      scale: tenth(0.6 * k + 0.05),
      opacity: trailing ? 0.45 : 0.6,
    },
    turn: tenth(span(2, 3.5)),
    spread,
  };
}

/** A colony visit: the main flock, plus a smaller, more distant wave following it round a few seconds later. */
export type BatColonyVisit = { main: BatFlock; back: BatFlock; lag: number };

/**
 * Behavior: Plans a whole visit: the main flock, and the smaller wave following it round a few
 *   seconds later.
 * Exceptions: None.
 * Returns: Both flocks, and how many seconds are between them.
 * Parameters:
 *   size - the size of the picture
 *   rand - gives random numbers from 0 up to 1
 */
export function makeBatColonyVisit(size: Size, rand: () => number): BatColonyVisit {
  const main = makeBatFlock(size, rand);
  const back = { ...makeBatFlock(size, rand, true), dir: main.dir };
  return { main, back, lag: tenth(3 + rand() * 4) };
}

/**
 * Behavior: Works out how long it takes until both waves have gone.
 * Exceptions: None.
 * Returns: Seconds.
 * Parameters:
 *   v - the visit
 */
export function batColonySeconds(v: BatColonyVisit): number {
  return Math.max(batFlockSeconds(v.main), v.lag + batFlockSeconds(v.back));
}

/**
 * Behavior: Works out how long one flock's whole loop takes.
 * Exceptions: None.
 * Returns: Seconds.
 * Parameters:
 *   f - the flock
 */
export function batFlockSeconds(f: BatFlock): number {
  return f.front.seconds + f.turn + f.back.seconds;
}
