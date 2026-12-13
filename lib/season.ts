/**
 * The holiday season: from December 1 to January 6 the maps (all but the Firefly forest)
 * turn wintry and festive: snow, lights, a decorated tree, a snowman and Santa's sleigh.
 *
 * Test mode can force it on or off to preview it any time of year (saved in this browser).
 */
import { devToolsEnabled } from "./devDay";

/** Is this date in the holiday season (Dec 1 – Jan 6, in the player's own time zone)? */
export function isHolidaySeason(date: Date): boolean {
  const month = date.getMonth(); // 0 = January
  const day = date.getDate();
  return (month === 11 && day >= 1) || (month === 0 && day <= 6);
}

export type HolidayOverride = "auto" | "on" | "off";

const KEY = "endigo-holiday";
const EVENT = "endigo-holiday-change";

/** Test mode's choice: follow the calendar ("auto"), or always/never show the winter maps. */
export function getHolidayOverride(): HolidayOverride {
  if (typeof window === "undefined" || !devToolsEnabled()) return "auto";
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "on" || v === "off" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function setHolidayOverride(v: HolidayOverride): void {
  try {
    if (v === "auto") window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, v);
  } catch {
    // Storage blocked: the change won't stick, which is fine for testing.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeHoliday(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** Should the winter maps show for this date, taking test mode's choice into account? */
export function holidayFor(date: Date, override: HolidayOverride = getHolidayOverride()): boolean {
  if (override === "on") return true;
  if (override === "off") return false;
  return isHolidaySeason(date);
}
