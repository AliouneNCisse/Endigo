import { useEffect, useState } from "react";

/**
 * Behavior: Draws the screen again 10 times a second, so that countdowns move.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   on - whether something is counting down
 */
export function useTicker(on: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setTick((t) => t + 1), 100);
    return () => clearInterval(id);
  }, [on]);
}
