"use client";

import { memo, useRef } from "react";
import type { BackgroundId } from "@/lib/backgrounds";
import { Ambient } from "./Ambient";
import { AuroraRibbons } from "./scenery/Aurora";
import type { WordGust } from "./scenery/scene";
import { useSteppedScenery } from "./useSteppedScenery";
import { WendyGlow } from "./WendyLight";
import { Snowfall, Winter } from "./Winter";

/**
 * The day's scenery, fixed behind the whole page.
 * Phones get a tall picture; tablets and computers (768px and wider) get a wide one.
 * Both are anchored to the bottom so the hills, forest or mountains always show.
 * On top of the still picture, <Ambient> adds the moving parts, and in the holiday season
 * <Winter> adds snow and decorations.
 *
 * Each part is its own layer, so when one changes the others (and the game) aren't drawn again.
 * It's remembered (memo), so the game's clock doesn't redraw it either.
 */
export const Background = memo(function Background({ id, word, holiday = false }: { id: BackgroundId; word?: WordGust; holiday?: boolean }) {
  const scenery = useRef<HTMLDivElement>(null);
  useSteppedScenery(scenery);
  return (
    <div ref={scenery} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-ink">
      <picture className="block h-full w-full">
        <source media="(min-width: 768px)" srcSet={`/backgrounds/${id}-desktop.svg`} />
        <img src={`/backgrounds/${id}-phone.svg`} alt="" className="h-full w-full object-cover object-bottom" />
      </picture>
      {id === "aurora" && <AuroraRibbons />}
      <Ambient id={id} word={word} holiday={holiday} />
      {/* Wendy's faint light, over the scenery only */}
      <WendyGlow id={id} />
      {/* Dec 1 – Jan 6: snow, lights, a tree, a snowman and Santa's sleigh */}
      {holiday && <Winter id={id} />}
      {holiday && <Snowfall stitched={id === "tapestry"} />}
    </div>
  );
});
