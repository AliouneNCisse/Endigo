"use client";

import { memo, useRef } from "react";
import type { BackgroundId } from "@/lib/backgrounds";
import { hasFireworks, isSnowy } from "@/lib/season";
import { Ambient } from "./Ambient";
import { AuroraRibbons } from "./scenery/Aurora";
import { Fireworks } from "./scenery/Fireworks";
import type { Mood } from "./scenery/sparks";
import type { WordGust } from "./scenery/scene";
import { useMedia } from "./useMedia";
import { useSeason } from "./useSeason";
import { useSettings } from "./useSettings";
import { useSteppedScenery } from "./useSteppedScenery";
import { WendyGlow } from "./WendyLight";
import { Snowfall, Winter } from "./Winter";

/**
 * The day's scenery, fixed behind the whole page.
 * Phones get a tall picture; tablets and computers (768px and wider) get a wide one.
 * Both are anchored to the bottom so the hills, forest or mountains always show.
 * On top of the still picture, <Ambient> adds the moving parts, and the time of year adds its own
 * (see lib/season.ts): <Winter> snow and decorations, <Fireworks> the New Year's fireworks.
 *
 * Each part is its own layer, so when one changes the others (and the game) aren't drawn again.
 * It's remembered (memo), so the game's clock doesn't redraw it either.
 */
export const Background = memo(function Background({ id, word, mood = "full" }: { id: BackgroundId; word?: WordGust; mood?: Mood }) {
  const scenery = useRef<HTMLDivElement>(null);
  useSteppedScenery(scenery);
  const season = useSeason();
  const snowy = isSnowy(season);
  const santa = season === "christmas";
  const wide = useMedia("(min-width: 768px)");
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const { motion } = useSettings();
  const fireworks = hasFireworks(season) && motion && !still && <Fireworks id={id} wide={wide} mood={mood} />;
  return (
    <div ref={scenery} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-ink">
      <picture className="block h-full w-full">
        <source media="(min-width: 768px)" srcSet={`/backgrounds/${id}-desktop.svg`} />
        <img src={`/backgrounds/${id}-phone.svg`} alt="" className="h-full w-full object-cover object-bottom" />
      </picture>
      {id === "aurora" && <AuroraRibbons />}
      {/* Behind the trees and the night's animals, but the tapestry is a cloth with nothing behind it */}
      {id !== "tapestry" && fireworks}
      <Ambient id={id} word={word} snowy={snowy} santa={santa} />
      {id === "tapestry" && fireworks}
      {/* Wendy's faint light, over the scenery only */}
      <WendyGlow id={id} />
      {/* Dec 1 – Jan 6: snow, lights, a tree and a snowman, with Santa's sleigh until New Year */}
      {snowy && <Winter id={id} santa={santa} />}
      {snowy && <Snowfall stitched={id === "tapestry"} />}
    </div>
  );
});
