"use client";

import { useEffect, type RefObject } from "react";
import { useMedia } from "./useMedia";

/** Phones and tablets: smaller graphics chips, and they slow down when they get hot. */
export const LIGHT_DEVICE = "(max-width: 767px), (pointer: coarse)";
/** How often the scenery moves on them. It's slow and far away, so this still looks smooth. */
const STEP_MS = 50;

/**
 * Behavior: Keeps the scenery light on phones. It's one big drawing, so anything that moves in it
 *   makes the browser draw all of it again. Left alone that's 60 times a second, which made phones
 *   slow and choppy. On them, this stops the scenery's animations and moves them all forward
 *   together 20 times a second instead. Does nothing on other devices.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   root - the element the scenery is in
 */
export function useSteppedScenery(root: RefObject<HTMLElement | null>): void {
  const light = useMedia(LIGHT_DEVICE);
  useEffect(() => {
    if (!light || typeof Element.prototype.getAnimations !== "function") return;
    const held = new Set<Animation>();
    let last = performance.now();
    const step = () => {
      // Time spent away still counts: everything that crosses the screen is removed by a timer, which
      // doesn't wait, so scenery that fell behind would vanish halfway.
      if (document.hidden) return;
      const now = performance.now();
      const passed = now - last;
      last = now;
      for (const svg of root.current?.querySelectorAll(":scope > svg") ?? []) {
        // Standing still to graze: its legs are paused by the stylesheet.
        const grazing = svg.querySelector(".amb-grazing") !== null;
        for (const a of svg.getAnimations({ subtree: true })) {
          if (a.playState === "running") {
            a.pause();
            held.add(a);
          }
          if (!held.has(a)) continue;
          if (grazing && (a.effect as KeyframeEffect | null)?.target?.closest(".amb-grazing .amb-hip, .amb-grazing .amb-rock")) continue;
          a.currentTime = Number(a.currentTime ?? 0) + passed;
        }
      }
      for (const a of held) if (a.playState === "idle") held.delete(a);
    };
    const id = setInterval(step, STEP_MS);
    return () => {
      clearInterval(id);
      for (const a of held) if (a.playState === "paused") a.play();
    };
  }, [light, root]);
}
