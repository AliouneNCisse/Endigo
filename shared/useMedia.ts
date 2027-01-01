"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Behavior: Tells a component whether a CSS media query matches, and redraws it when that changes.
 * Exceptions: None.
 * Returns: True if it matches right now. False on the server.
 * Parameters:
 *   query - the media query, like "(max-width: 767px)"
 */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
