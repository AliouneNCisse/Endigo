"use client";

import type { ReactNode } from "react";

/** A player's name, with 🤖 for bots so nobody mistakes them for a person. */
export function Name({ p }: { p?: { name: string; bot?: boolean } }) {
  if (!p) return null;
  return (
    <>
      {p.name}
      {p.bot && (
        <span className="ml-1" role="img" aria-label="bot">
          🤖
        </span>
      )}
    </>
  );
}

/** A red label for players who are AFK or have abandoned the game. */
export function StatusTag({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-md bg-[#FF5C5C]/15 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-[#FF8A8A]">{children}</span>
  );
}
