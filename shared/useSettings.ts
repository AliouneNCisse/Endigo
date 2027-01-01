"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_SETTINGS, getSettings, subscribeSettings, type Settings } from "@/lib/settings";

/**
 * Behavior: Gives a component the player's settings, and redraws it when any of them change.
 * Exceptions: None.
 * Returns: The settings.
 * Parameters: None.
 */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, () => DEFAULT_SETTINGS);
}
