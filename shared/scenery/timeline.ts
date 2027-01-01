import { useEffect } from "react";

/**
 * Behavior: Runs a list of animations on one shared clock. Mounting again picks up where it was.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   startedAt - when the clock started, as performance.now()
 *   total - how long it runs, in seconds
 *   parts - what moves, each with its steps: seconds since the start, and the CSS from then on
 */
export function useClock(startedAt: number, total: number, parts: [React.RefObject<SVGElement | null>, [number, Keyframe][]][]) {
  useEffect(() => {
    const anims = parts.flatMap(([ref, steps]) => {
      const el = ref.current;
      if (!el) return [];
      const frames = steps.map(([t, k]) => ({ ...k, offset: Math.min(1, Math.max(0, t / total)) }));
      const a = el.animate(frames, { duration: total * 1000, fill: "both" });
      a.currentTime = performance.now() - startedAt;
      return [a];
    });
    return () => anims.forEach((a) => a.cancel());
    // The parts are fixed for one run of the clock; it only restarts when the clock does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAt, total]);
}

/** Seconds for a near-instant switch between two states. */
export const STEP = 0.01;

/**
 * Behavior: Makes the steps that show something only at certain times.
 * Exceptions: None.
 * Returns: The steps for useClock, in order.
 * Parameters:
 *   ranges - when it's visible, each from and to in seconds
 *   total - how long the clock runs, in seconds
 */
export const showWhen = (ranges: [number, number][], total: number): [number, Keyframe][] => {
  const steps: [number, Keyframe][] = [[0, { opacity: 0 }]];
  for (const [a, b] of ranges) {
    steps.push([a, { opacity: 0 }], [a + STEP, { opacity: 1 }], [b, { opacity: 1 }], [b + STEP, { opacity: 0 }]);
  }
  steps.push([total, { opacity: 0 }]);
  return steps.sort((x, y) => x[0] - y[0]);
};

/**
 * Behavior: Writes a size as CSS.
 * Exceptions: None.
 * Returns: The style.
 * Parameters:
 *   k - the size, where 1 is normal
 */
export const sc = (k: number) => ({ transform: `scale(${k})` });
