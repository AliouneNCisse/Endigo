"use client";

import { useEffect } from "react";
import { wakeSoundOnTap } from "@/lib/sound";

/** Lets phones play the game's sounds (see lib/sound.ts). On every page. */
export function WakeSound() {
  useEffect(() => wakeSoundOnTap(), []);
  return null;
}
