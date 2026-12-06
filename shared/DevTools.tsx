"use client";

import type { ReactNode } from "react";
import { devToolsEnabled, getDayOffset, randomOffset, setDayOffset } from "@/lib/devDay";
import { BEAR_DIG_EVENT } from "@/shared/sky";

type Props = {
  puzzleNumber: number;
  categoryName: string;
  startWord: string;
  backgroundName: string;
  puzzleCount: number;
};

/** Small "test mode" panel for jumping between days. Hidden on the live site. */
export function DevTools({ puzzleNumber, categoryName, startWord, backgroundName, puzzleCount }: Props) {
  if (!devToolsEnabled()) return null;
  const offset = getDayOffset();

  return (
    <aside
      aria-label="Test mode"
      className="fixed bottom-3 right-3 z-50 w-60 rounded-xl border border-dashed border-amber bg-ink/95 p-3 text-xs text-soft shadow-lg"
    >
      <div className="font-bold uppercase tracking-[0.08em] text-amber">Test mode</div>
      <div className="mt-1">
        Puzzle #{puzzleNumber} · {categoryName} · {startWord}
      </div>
      <div>Background: {backgroundName}</div>
      <div className="text-muted">{offset === 0 ? "Today" : `Pretending it's ${offset > 0 ? "+" : ""}${offset} day${Math.abs(offset) === 1 ? "" : "s"}`}</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <DevButton onClick={() => setDayOffset(offset + 1)}>Next day</DevButton>
        <DevButton onClick={() => setDayOffset(randomOffset(offset, puzzleCount))}>Random day</DevButton>
        {offset !== 0 && <DevButton onClick={() => setDayOffset(0)}>Back to today</DevButton>}
        {backgroundName === "Aurora sky" && (
          <DevButton onClick={() => window.dispatchEvent(new Event(BEAR_DIG_EVENT))}>Bear digs</DevButton>
        )}
      </div>
    </aside>
  );
}

function DevButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-line bg-surface px-2 py-1 font-semibold text-paper hover:border-amber"
    >
      {children}
    </button>
  );
}
