"use client";

import { useSyncExternalStore } from "react";
import { getDayOffset, subscribeDayOffset } from "@/lib/devDay";
import { msUntilMidnight, seasonFor, subscribeSeasonOverride, type Season } from "@/lib/season";

const DAY_MS = 86_400_000;

/**
 * Behavior: Works out the season right now, or in a moment, on the player's clock. In test mode it
 *   follows the pretend day.
 * Exceptions: None.
 * Returns: The season.
 * Parameters:
 *   aheadMs - how far ahead to look, in milliseconds
 */
export function seasonNow(aheadMs = 0): Season {
  return seasonFor(new Date(Date.now() + aheadMs + getDayOffset() * DAY_MS));
}

/**
 * Behavior: Calls a function whenever the season may have changed: at midnight, on coming back to
 *   the page (a sleeping computer misses midnight), or in test mode.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters:
 *   onChange - what to call
 */
function subscribe(onChange: () => void): () => void {
  let timer = 0;
  const wait = () => {
    timer = window.setTimeout(() => {
      onChange();
      wait();
    }, msUntilMidnight(new Date()) + 20);
  };
  wait();
  document.addEventListener("visibilitychange", onChange);
  const stopOffset = subscribeDayOffset(onChange);
  const stopOverride = subscribeSeasonOverride(onChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onChange);
    stopOffset();
    stopOverride();
  };
}

/**
 * Behavior: Gives a component the season, and redraws it when that changes, even while the page is open.
 * Exceptions: None.
 * Returns: The season. "none" on the server.
 * Parameters: None.
 */
export function useSeason(): Season {
  return useSyncExternalStore(subscribe, () => seasonNow(), () => "none" as const);
}
