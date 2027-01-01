/**
 * What the time of year adds to the maps, in the player's own time zone. It repeats every year:
 *
 * - December 1 – 31, "christmas": snow, lights, a decorated tree, a snowman and Santa's sleigh.
 * - January 1 – 6, "newYear": the snow and decorations stay, Santa has gone home, and fireworks go off.
 * - January 7 – 14, "fireworks": the snow is gone and the fireworks go on.
 *
 * Test mode can pick any of them to preview it any time of year (saved in this browser).
 */
import { devToolsEnabled } from "./devDay";

export type Season = "none" | "christmas" | "newYear" | "fireworks";

/** The last days of January with snow, and with fireworks. */
const LAST_SNOW = 6;
const LAST_FIREWORKS = 14;

/**
 * Behavior: Works out the season on a date, by the clock of the device it runs on.
 * Exceptions: None.
 * Returns: The season.
 * Parameters:
 *   date - the date and time
 */
export function seasonOn(date: Date): Season {
  const month = date.getMonth(); // 0 = January
  const day = date.getDate();
  if (month === 11) return "christmas";
  if (month !== 0 || day > LAST_FIREWORKS) return "none";
  return day <= LAST_SNOW ? "newYear" : "fireworks";
}

/**
 * Behavior: Says whether the maps have snow and decorations.
 * Exceptions: None.
 * Returns: True if they do.
 * Parameters:
 *   season - the season
 */
export const isSnowy = (season: Season): boolean => season === "christmas" || season === "newYear";

/**
 * Behavior: Says whether there are fireworks. Santa only flies at Christmas, so never both.
 * Exceptions: None.
 * Returns: True if there are.
 * Parameters:
 *   season - the season
 */
export const hasFireworks = (season: Season): boolean => season === "newYear" || season === "fireworks";

/** Test mode's choice: follow the calendar ("auto"), or always show one season. */
export type SeasonOverride = "auto" | Season;
export const SEASON_OVERRIDES: SeasonOverride[] = ["auto", "christmas", "newYear", "fireworks", "none"];

const KEY = "endigo-season";
const EVENT = "endigo-season-change";

/**
 * Behavior: Gets test mode's choice of season.
 * Exceptions: None.
 * Returns: The choice. Always "auto" on the live site.
 * Parameters: None.
 */
export function getSeasonOverride(): SeasonOverride {
  if (typeof window === "undefined" || !devToolsEnabled()) return "auto";
  try {
    const v = window.localStorage.getItem(KEY) as SeasonOverride;
    return SEASON_OVERRIDES.includes(v) ? v : "auto";
  } catch {
    return "auto";
  }
}

/**
 * Behavior: Changes test mode's choice, and tells every part of the page that cares.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   v - the choice
 */
export function setSeasonOverride(v: SeasonOverride): void {
  try {
    if (v === "auto") window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, v);
  } catch {
    // Storage blocked: the change won't stick, which is fine for testing.
  }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Behavior: Calls a function whenever test mode's choice changes in this tab.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters:
 *   onChange - what to call
 */
export function subscribeSeasonOverride(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/**
 * Behavior: Works out the season to show on a date, taking test mode's choice into account.
 * Exceptions: None.
 * Returns: The season.
 * Parameters:
 *   date - the date and time
 *   override - test mode's choice
 */
export function seasonFor(date: Date, override: SeasonOverride = getSeasonOverride()): Season {
  return override === "auto" ? seasonOn(date) : override;
}

/**
 * Behavior: Works out how long until the next midnight on the player's clock, when the season can change.
 * Exceptions: None.
 * Returns: Milliseconds, always more than 0.
 * Parameters:
 *   now - the time now
 */
export function msUntilMidnight(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}
