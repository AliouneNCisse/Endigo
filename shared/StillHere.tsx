"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { startStillHere } from "@/lib/usage";

/** Counts this tab among the people who have the game open. The owner looking at /stats doesn't count. */
export function StillHere() {
  const stats = usePathname() === "/stats";
  useEffect(() => (stats ? undefined : startStillHere()), [stats]);
  return null;
}
