"use client";

import { useContext } from "react";
import type { BackgroundId } from "@/lib/backgrounds";
import { Sleigh, SLEIGH } from "./Winter";
import { useSettings } from "./useSettings";
import { DESKTOP, PHONE, SKIES } from "./sky";
import { useMedia } from "./useMedia";
import { Frozen, type WordGust } from "./scenery/scene";
import { Tapestry } from "./scenery/Tapestry";
import { StarrySky } from "./scenery/StarrySky";
import { BatColony } from "./scenery/Bats";
import { Forest } from "./scenery/Forest";
import { ChimneySmoke, LitWindows } from "./scenery/Cabin";
import { NightWalkers } from "./scenery/NightWalkers";

/**
 * The moving layer of the day's background: twinkling stars, shooting stars,
 * constellations that form and get a name, swaying trees, a drifting aurora
 * and chimney smoke. Each kind of event runs on its own random timer, so two
 * of them only line up by coincidence.
 *
 * When the device asks for reduced motion, or the player switches off "Moving background" in
 * Settings, the same trees, stars and campfire are there but stand still, and nothing passes by.
 */
export function Ambient({ id, word, snowy, santa }: { id: BackgroundId; word?: WordGust; snowy: boolean; santa: boolean }) {
  const wide = useMedia("(min-width: 768px)");
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const { motion } = useSettings();
  const frozen = still || !motion;
  // Remount when the layout changes so every timer starts fresh.
  return (
    <Frozen value={frozen}>
      <Scene key={`${id}-${wide}`} id={id} wide={wide} word={frozen ? undefined : word} snowy={snowy} santa={santa} />
    </Frozen>
  );
}

function Scene({ id, wide, word, snowy, santa }: { id: BackgroundId; wide: boolean; word?: WordGust; snowy: boolean; santa: boolean }) {
  const frozen = useContext(Frozen);
  const size = wide ? DESKTOP : PHONE;
  const sky = SKIES[id]?.[wide ? "desktop" : "phone"];

  return (
    <svg
      viewBox={`0 0 ${size.w} ${size.h}`}
      preserveAspectRatio="xMidYMax slice"
      className={`absolute inset-0 h-full w-full will-change-transform ${frozen ? "amb-frozen" : ""}`}
    >
      {id === "tapestry" && <Tapestry size={size} />}
      {sky && <StarrySky id={id} size={size} sky={sky} festive={snowy} santa={santa} />}
      {(id === "fireflies" || id === "storybook" || id === "aurora") && <BatColony size={size} />}
      {/* In December Santa's sleigh flies far off behind the firefly forest's trees */}
      {santa && !frozen && id === "fireflies" && <Sleigh {...SLEIGH.fireflies![wide ? "desktop" : "phone"]} />}
      {id === "fireflies" && <Forest size={size} word={word} snowy={snowy} />}
      {id === "storybook" && <LitWindows wide={wide} />}
      {id === "storybook" && <ChimneySmoke wide={wide} />}
      {id === "aurora" && <NightWalkers size={size} wide={wide} />}
    </svg>
  );
}
