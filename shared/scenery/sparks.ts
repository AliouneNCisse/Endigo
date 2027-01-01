/**
 * How the New Year fireworks look and move, without drawing them (see Fireworks.tsx).
 *
 * Every spark's place is worked out from its age alone, so each frame is drawn from scratch on a
 * clear sky. Nothing is left over from the frame before: no smoke and no grey trails.
 *
 * Distances are in the same coordinates as the background pictures, times are in seconds.
 */
import type { BackgroundId } from "@/lib/backgrounds";
import type { Size } from "../sky";

type Rgb = readonly [number, number, number];
const C = {
  gold: [255, 200, 87],
  red: [255, 82, 82],
  pink: [255, 110, 180],
  violet: [165, 120, 255],
  blue: [80, 160, 255],
  cyan: [90, 235, 235],
  green: [110, 235, 130],
  orange: [255, 145, 60],
  white: [255, 248, 225],
} satisfies Record<string, Rgb>;
export const COLORS: Rgb[] = Object.values(C);
/** What the color changers turn into as they spread. */
export const FADES: Rgb[][] = [
  [C.gold, C.red, C.violet],
  [C.cyan, C.blue, C.pink],
  [C.white, C.green, C.gold],
  [C.pink, C.violet, C.cyan],
  [C.orange, C.pink, C.blue],
  [C.green, C.cyan, C.violet],
];

/** change: turns from color to color. willow: long golden strands that droop. crackle: ends in little pops. */
export type Kind = "round" | "change" | "ring" | "double" | "willow" | "crackle";
/** How often each kind comes up: a color changer about every third time. */
const MIX: Kind[] = ["change", "change", "change", "round", "round", "ring", "double", "willow", "crackle"];

/** Sparks that burn out together, so each group is drawn in one go. */
export type Group = {
  colors: Rgb[];
  life: number;
  /** How thick the sparks are, and how many seconds of their path glows behind them. */
  width: number;
  tail: number;
  drag: number;
  gravity: number;
  crackle: boolean;
  /** Starting speeds: x, y, x, y… */
  speeds: number[];
};

export type Firework = {
  /** Where the rocket leaves from, and where it bursts. */
  from: { x: number; y: number };
  at: { x: number; y: number };
  rise: number;
  kind: Kind;
  /** How far it spreads. */
  radius: number;
  groups: Group[];
  /** From setting off until the last spark is out. */
  seconds: number;
};

const GROUPS = 3;

/**
 * Behavior: Plans one firework: its kind, colors and every spark.
 * Exceptions: None.
 * Returns: The firework.
 * Parameters:
 *   from - where the rocket leaves from
 *   at - where it bursts
 *   radius - how far it spreads
 *   detail - how many sparks, where 1 is a computer's and less is lighter to draw
 *   rand - gives random numbers from 0 up to 1
 *   kind - which kind, if not a random one
 */
export function makeFirework(
  from: { x: number; y: number },
  at: { x: number; y: number },
  radius: number,
  detail: number,
  rand: () => number,
  kind: Kind = MIX[Math.floor(rand() * MIX.length)]
): Firework {
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const between = (a: number, b: number) => a + rand() * (b - a);
  const willow = kind === "willow";
  const ring = kind === "ring" || kind === "double";
  const colors = kind === "change" ? pick(FADES) : willow ? [C.white, C.gold, C.orange] : [pick(COLORS)];
  const life = willow ? 2.9 : kind === "change" ? 2.3 : 1.8;
  const drag = willow ? 1.25 : 1.7;
  // A spark that starts at this speed ends up one radius away.
  const speed = (radius * drag) / (1 - Math.exp(-drag * life));
  const count = Math.round((34 + radius * 0.45) * detail);
  const group = (i: number, look: Partial<Group> = {}): Group => ({
    colors,
    life: life * (0.8 + (0.2 * i) / (GROUPS - 1)),
    width: 1.5 + radius / 130,
    tail: willow ? 0.42 : 0.16,
    drag,
    gravity: radius * (willow ? 0.42 : 0.24),
    crackle: kind === "crackle",
    speeds: [],
    ...look,
  });

  const groups = Array.from({ length: GROUPS }, (_, i) => group(i));
  const [tilt, turn] = [between(0.35, 1), between(0, Math.PI)];
  for (let i = 0; i < count; i++) {
    const angle = ((i + between(-0.3, 0.3)) / count) * Math.PI * 2;
    let [x, y] = [Math.cos(angle) * speed, Math.sin(angle) * speed];
    if (ring) {
      // A hoop seen from the side
      y *= tilt;
      [x, y] = [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
    } else {
      // A ball: the sparks coming toward you don't look like they go far
      const spread = between(0.25, 1) ** 0.6;
      [x, y] = [x * spread, y * spread];
    }
    groups[i % GROUPS].speeds.push(x, y);
  }
  if (kind === "double") {
    const heart = group(0, { colors: [pick(COLORS)] });
    for (let i = 0; i < count / 2; i++) {
      const angle = rand() * Math.PI * 2;
      const s = speed * 0.45 * Math.sqrt(rand());
      heart.speeds.push(Math.cos(angle) * s, Math.sin(angle) * s);
    }
    groups.push(heart);
  }
  const rise = between(0.9, 1.25);
  return { from, at, rise, kind, radius, groups, seconds: rise + life };
}

/**
 * Behavior: Works out where a spark is. It slows down in the air and sinks a little.
 * Exceptions: None.
 * Returns: How far it is from the burst, across and down.
 * Parameters:
 *   vx - its starting speed across
 *   vy - its starting speed down
 *   g - the group it's in
 *   age - seconds since the burst
 */
export function sparkAt(vx: number, vy: number, g: Pick<Group, "drag" | "gravity">, age: number): [number, number] {
  const slowed = (1 - Math.exp(-g.drag * age)) / g.drag;
  return [vx * slowed, vy * slowed + (g.gravity / g.drag) * (age - slowed)];
}

/**
 * Behavior: Works out a group's color. Color changers hold each color for a moment and blend into the next.
 * Exceptions: None.
 * Returns: Red, green and blue, 0 to 255.
 * Parameters:
 *   colors - the colors it goes through
 *   progress - how far through its life it is, 0 to 1
 */
export function colorAt(colors: Rgb[], progress: number): Rgb {
  // The last color gets time to show before the sparks go out.
  const place = Math.min(1, progress * 1.3) * (colors.length - 1);
  const i = Math.min(colors.length - 1, Math.floor(place));
  const next = colors[Math.min(colors.length - 1, i + 1)];
  const blend = Math.min(1, Math.max(0, (place - i - 0.2) / 0.6));
  return [0, 1, 2].map((c) => Math.round(colors[i][c] + (next[c] - colors[i][c]) * blend)) as unknown as Rgb;
}

/**
 * Behavior: Works out how bright a group is: full at first, then fading out completely.
 * Exceptions: None.
 * Returns: 1 for full, down to 0 for gone.
 * Parameters:
 *   progress - how far through its life it is, 0 to 1
 */
export function glowAt(progress: number): number {
  if (progress >= 1) return 0;
  return progress < 0.5 ? 1 : ((1 - progress) / 0.5) ** 1.4;
}

/** The part of the picture that's on screen. */
export type View = { left: number; right: number; top: number; scale: number };

/**
 * Behavior: Works out which part of the picture shows. It fills the window and is pinned to the
 *   bottom, so some of its top or sides can be cut off.
 * Exceptions: None.
 * Returns: The edges, in the picture's coordinates, and how much bigger it's drawn.
 * Parameters:
 *   size - the picture's size
 *   width - the window's width
 *   height - the window's height
 */
export function viewOf(size: Size, width: number, height: number): View {
  const scale = Math.max(width / size.w, height / size.h);
  const side = (size.w - width / scale) / 2;
  return { left: side, right: size.w - side, top: size.h - height / scale, scale };
}

/** How low a firework may burst on each map (phone, computer): above its trees, hills or mountains. */
const LOWEST: Record<BackgroundId, [number, number]> = {
  fireflies: [290, 360],
  storybook: [440, 480],
  aurora: [450, 480],
  constellations: [560, 600],
  tapestry: [560, 600],
};

/** calm: a round is on, so they're smaller, farther apart and out of the way. finale: the round is over. */
export type Mood = "full" | "calm" | "finale";

/** Seconds between fireworks. */
export const GAPS: Record<"full" | "calm", [number, number]> = { full: [0.8, 2.2], calm: [4, 8] };

/**
 * Behavior: Plans the next firework for a map: a random size and a random place in the open sky.
 * Exceptions: None.
 * Returns: The firework.
 * Parameters:
 *   id - the map
 *   size - the picture's size
 *   view - the part of it on screen
 *   calm - whether a round is on
 *   detail - how many sparks, where 1 is a computer's
 *   rand - gives random numbers from 0 up to 1
 */
export function planFirework(id: BackgroundId, size: Size, view: View, calm: boolean, detail: number, rand: () => number): Firework {
  const phone = size.w < 1000;
  const [small, big] = phone ? [34, 115] : [50, 200];
  // A short, wide window shows little sky, so they're smaller there.
  const open = Math.max(small * 2, LOWEST[id][phone ? 0 : 1] - view.top);
  // Mostly small and middling, now and then a giant
  const radius = Math.min(open * 0.5, (small + (big - small) * rand() ** 1.3) * (calm ? 0.65 : 1));
  const wide = view.right - view.left;
  let along = 0.08 + rand() * 0.84;
  // On a computer the game is in the middle, so they mostly go off beside it.
  if (!phone && (calm || rand() < 0.85)) along = rand() < 0.5 ? 0.06 + rand() * 0.2 : 0.74 + rand() * 0.2;
  const highest = view.top + radius * 0.8 + 16;
  const lowest = Math.max(highest, LOWEST[id][phone ? 0 : 1] - radius * 0.3);
  const at = { x: view.left + wide * along, y: highest + rand() * (lowest - highest) };
  const from = { x: at.x + (rand() - 0.5) * (phone ? 50 : 120), y: size.h * 0.8 };
  return makeFirework(from, at, radius, detail, rand);
}
