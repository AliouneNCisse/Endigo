/** What every part of the moving scenery shares: whether it stands still, and how things come and go. */
import { createContext, type CSSProperties, useContext, useEffect, useRef, useState } from "react";
import type { Tier } from "@/lib/scoring";
import { between } from "../sky";
import { whenVisible } from "../whenVisible";

/** The player's latest word: `id` changes with every new word. */
export type WordGust = { id: number; tier: Tier };

/** True when the scenery should stand still. */
export const Frozen = createContext(false);

/**
 * Behavior: Lets inline styles set CSS variables like --delay, which React's types don't know.
 * Exceptions: None.
 * Returns: The same variables, as a style.
 * Parameters:
 *   v - the variables and their values
 */
export function vars(v: Record<string, string>): CSSProperties {
  return v as CSSProperties;
}

/** Keys for spawned items, unique across the whole page so a restarted spawner never reuses one. */
let spawnKey = 0;

/**
 * Behavior: Makes a new item every so often and removes it again after a while. Nothing is made
 *   while the page is hidden or the scenery stands still.
 * Exceptions: None.
 * Returns: The items there are right now, each with its own key.
 * Parameters:
 *   gap - the shortest and longest wait between items, in milliseconds
 *   lifeMs - how long an item stays, or a function that works it out
 *   make - makes an item
 *   firstGap - the wait before the first one, if it's different
 */
export function useSpawner<T>(
  gap: [number, number],
  lifeMs: number | ((value: T) => number),
  make: () => T,
  firstGap: [number, number] = gap
) {
  const [items, setItems] = useState<{ key: number; value: T }[]>([]);
  const makeRef = useRef(make);
  const lifeRef = useRef(lifeMs);
  useEffect(() => {
    makeRef.current = make;
    lifeRef.current = lifeMs;
  });
  const [g0, g1] = gap;
  const [f0, f1] = firstGap;
  const frozen = useContext(Frozen);

  useEffect(() => {
    if (frozen) return;
    let alive = true;
    let stopWaiting = () => {};
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (ms: number, run: () => void) => {
      const t = setTimeout(() => {
        timers.delete(t);
        if (alive) run();
      }, ms);
      timers.add(t);
    };
    const spawn = () => {
      const k = ++spawnKey;
      const value = makeRef.current();
      setItems((list) => [...list, { key: k, value }]);
      const life = lifeRef.current;
      later(typeof life === "function" ? life(value) : life, () => setItems((list) => list.filter((item) => item.key !== k)));
      later(between(g0, g1), launch);
    };
    /** Nothing sets off while nobody is looking. */
    const launch = () => {
      stopWaiting = whenVisible(spawn);
    };
    later(between(f0, f1), launch);
    return () => {
      alive = false;
      stopWaiting();
      timers.forEach(clearTimeout);
      // Their removal timers are gone, so clear them out now rather than leave them stuck.
      setItems([]);
    };
  }, [g0, g1, f0, f1, frozen]);

  return items;
}
