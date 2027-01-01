/**
 * The holiday season: from December 1 to January 6 the maps (all but the Firefly forest)
 * turn wintry and festive: snow, lights, a decorated tree, a snowman and Santa's sleigh.
 *
 * Test mode can force it on or off to preview it any time of year (saved in this browser).
 */
import { devToolsEnabled } from "./devDay";

/**
 * Behavior: Says whether a date is in the holiday season, December 1 to January 6, in the player's
 *   own time zone.
 * Exceptions: None.
 * Returns: True if it is.
 * Parameters:
 *   date - the date
 */
export function isHolidaySeason(date: Date): boolean {
  const month = date.getMonth(); // 0 = January
  const day = date.getDate();
  return (month === 11 && day >= 1) || (month === 0 && day <= 6);
}

export type HolidayOverride = "auto" | "on" | "off";

const KEY = "endigo-holiday";
const EVENT = "endigo-holiday-change";

/**
 * Behavior: Gets test mode's choice for the winter maps: follow the calendar ("auto"), or always or
 *   never show them.
 * Exceptions: None.
 * Returns: The choice. Always "auto" on the live site.
 * Parameters: None.
 */
export function getHolidayOverride(): HolidayOverride {
  if (typeof window === "undefined" || !devToolsEnabled()) return "auto";
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "on" || v === "off" ? v : "auto";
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
export function setHolidayOverride(v: HolidayOverride): void {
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
export function subscribeHoliday(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/**
 * Behavior: Says whether the winter maps show on a date, taking test mode's choice into account.
 * Exceptions: None.
 * Returns: True if they do.
 * Parameters:
 *   date - the date
 *   override - test mode's choice
 */
export function holidayFor(date: Date, override: HolidayOverride = getHolidayOverride()): boolean {
  if (override === "on") return true;
  if (override === "off") return false;
  return isHolidaySeason(date);
}
