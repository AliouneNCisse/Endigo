import { seededRandom } from "@/lib/random";

/**
 * The game's backgrounds. One is picked for each day, the same for every player.
 * Pictures live in public/backgrounds/<id>-phone.svg and <id>-desktop.svg.
 */
export const BACKGROUNDS = [
  { id: "constellations", name: "Creature constellations" },
  { id: "storybook", name: "Storybook night hills" },
  { id: "fireflies", name: "Firefly forest" },
  { id: "tapestry", name: "Folklore tapestry" },
  { id: "aurora", name: "Aurora sky" },
] as const;

export type BackgroundId = (typeof BACKGROUNDS)[number]["id"];

/**
 * Yesterday's background is 1/4 less likely than each of the others:
 * it gets a weight of 0.75 and every other background gets 1.
 * With 5 backgrounds that is about a 16% chance of a repeat and 21% for each other one.
 */
export const REPEAT_WEIGHT = 0.75;

/** Chance of each background for a day, given yesterday's (none on day 1). */
export function backgroundChances(yesterday: BackgroundId | null): Record<BackgroundId, number> {
  const weights = BACKGROUNDS.map((b) => (b.id === yesterday ? REPEAT_WEIGHT : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  return Object.fromEntries(BACKGROUNDS.map((b, i) => [b.id, weights[i] / total])) as Record<BackgroundId, number>;
}

function pickWeighted(rand: () => number, yesterday: BackgroundId | null): BackgroundId {
  const chances = backgroundChances(yesterday);
  let roll = rand();
  for (const b of BACKGROUNDS) {
    roll -= chances[b.id];
    if (roll < 0) return b.id;
  }
  return BACKGROUNDS[BACKGROUNDS.length - 1].id; // rounding safety
}

/** Days worked out so far (each day depends on the one before, so we walk forward from day 1). */
const history: BackgroundId[] = [];

/** The background for a puzzle number (1 = launch day). The same for everyone. */
export function backgroundFor(puzzleNumber: number): BackgroundId {
  const day = Math.max(1, Math.floor(puzzleNumber));
  while (history.length < day) {
    const n = history.length + 1;
    const yesterday = history.length > 0 ? history[history.length - 1] : null;
    history.push(pickWeighted(seededRandom(`endigo-background-${n}`), yesterday));
  }
  return history[day - 1];
}

export function backgroundName(id: BackgroundId): string {
  return BACKGROUNDS.find((b) => b.id === id)?.name ?? id;
}
