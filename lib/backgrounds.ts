/**
 * The game's backgrounds. Pictures live in public/backgrounds/<id>-phone.svg and <id>-desktop.svg.
 *
 * - The Daily Challenge is always played at the campfire (Firefly forest).
 * - Every Round Table game gets one of the other backgrounds, picked at random.
 */
export const BACKGROUNDS = [
  { id: "constellations", name: "Creature constellations" },
  { id: "storybook", name: "Storybook night hills" },
  { id: "fireflies", name: "Firefly forest" },
  { id: "tapestry", name: "Folklore tapestry" },
  { id: "aurora", name: "Aurora sky" },
] as const;

export type BackgroundId = (typeof BACKGROUNDS)[number]["id"];

/** The Daily Challenge's background. It never changes. */
export const DAILY_BACKGROUND: BackgroundId = "fireflies";

/** The backgrounds Round Table games are played on: all but the daily one. */
export const MATCH_BACKGROUNDS: BackgroundId[] = BACKGROUNDS.map((b) => b.id).filter((id) => id !== DAILY_BACKGROUND);

/** A random Round Table background, never the same as `last` so it always feels fresh. */
export function randomMatchBackground(rand: () => number = Math.random, last: BackgroundId | null = null): BackgroundId {
  const pool = MATCH_BACKGROUNDS.filter((id) => id !== last);
  return pool[Math.floor(rand() * pool.length)] ?? MATCH_BACKGROUNDS[0];
}

export function backgroundName(id: BackgroundId): string {
  return BACKGROUNDS.find((b) => b.id === id)?.name ?? id;
}
