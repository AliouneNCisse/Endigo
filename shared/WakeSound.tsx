"use client";

import { useEffect } from "react";
import { runMusic } from "@/lib/music";
import { wakeSoundOnTap } from "@/lib/sound";

/** Lets phones play the game's sounds (see lib/sound.ts) and plays the background music. On every page. */
export function WakeSound() {
  useEffect(() => wakeSoundOnTap(), []);
  useEffect(() => runMusic(), []);
  return null;
}
