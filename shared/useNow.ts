import { useSyncExternalStore } from "react";

/**
 * Behavior: Calls a function every second.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters:
 *   onChange - what to call
 */
function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 1000);
  return () => clearInterval(id);
}

/**
 * Behavior: Gives a component the current time, and redraws it every second.
 * Exceptions: None.
 * Returns: Whole seconds since 1970. 0 on the server.
 * Parameters: None.
 */
export function useNowSeconds(): number {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 1000),
    () => 0
  );
}
