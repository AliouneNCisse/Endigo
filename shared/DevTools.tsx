"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { devToolsEnabled, getDayOffset, randomOffset, setDayOffset } from "@/lib/devDay";
import { getSeasonOverride, SEASON_OVERRIDES, setSeasonOverride, type Season } from "@/lib/season";
import { BEAR_DIG_EVENT } from "@/shared/sky";
import { useSeason } from "@/shared/useSeason";

type Props = {
  puzzleNumber: number;
  categoryName: string;
  startWord: string;
  backgroundName: string;
  puzzleCount: number;
};

const SEASON_NAMES: Record<Season, string> = { christmas: "Christmas", newYear: "New Year", fireworks: "Fireworks only", none: "Off" };

/** Where the panel was dragged to (its top-left corner, px), saved in this browser. */
type Pos = { x: number; y: number };
const POS_KEY = "endigo-devtools-pos";

function loadPos(): Pos | null {
  try {
    const p = JSON.parse(window.localStorage.getItem(POS_KEY) ?? "null") as Pos | null;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
  } catch {
    return null;
  }
}

function savePos(p: Pos | null) {
  try {
    if (p) window.localStorage.setItem(POS_KEY, JSON.stringify(p));
    else window.localStorage.removeItem(POS_KEY);
  } catch {
    // Storage blocked: it stays put until the page reloads.
  }
}

/**
 * Small "test mode" panel for jumping between days. Hidden on the live site.
 * Drag it by its "Test mode" title to move it out of the way (double-click the title to
 * put it back in the corner; arrow keys move it too).
 */
export function DevTools({ puzzleNumber, categoryName, startWord, backgroundName, puzzleCount }: Props) {
  const season = useSeason();
  const [pos, setPos] = useState<Pos | null>(() => (typeof window === "undefined" ? null : loadPos()));
  const panel = useRef<HTMLElement>(null);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);
  if (!devToolsEnabled()) return null;
  const offset = getDayOffset();
  const override = getSeasonOverride();

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !panel.current) return;
    const box = panel.current.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, dx: e.clientX - box.left, dy: e.clientY - box.top };
  };
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setPos({ x: e.clientX - d.dx, y: e.clientY - d.dy });
  };
  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const next = { x: e.clientX - d.dx, y: e.clientY - d.dy };
    setPos(next);
    savePos(next);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 40 : 10;
    const move: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const m = move[e.key];
    if (!m || !panel.current) return;
    e.preventDefault();
    e.stopPropagation();
    const box = panel.current.getBoundingClientRect();
    const next = { x: box.left + m[0], y: box.top + m[1] };
    setPos(next);
    savePos(next);
  };
  const reset = () => {
    setPos(null);
    savePos(null);
  };

  return (
    <aside
      ref={panel}
      aria-label="Test mode"
      // Until it's moved it sits in the bottom-right corner; once moved, it stays fully on screen.
      style={
        pos
          ? {
              left: `clamp(8px, ${pos.x}px, calc(100vw - 248px))`,
              top: `clamp(8px, ${pos.y}px, calc(100dvh - 72px))`,
            }
          : undefined
      }
      className={`fixed z-50 w-60 rounded-xl border border-dashed border-amber bg-ink/95 p-3 text-xs text-soft shadow-lg ${
        pos ? "" : "bottom-3 right-3"
      }`}
    >
      <button
        type="button"
        title="Drag to move · double-click to put back"
        aria-label="Test mode panel: drag or use arrow keys to move, double-click to put back in the corner"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={reset}
        onKeyDown={onKeyDown}
        className="-m-1 flex w-[calc(100%+0.5rem)] cursor-grab touch-none select-none items-center justify-between rounded-md p-1 text-left font-bold uppercase tracking-[0.08em] text-amber active:cursor-grabbing"
      >
        Test mode
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="opacity-70">
          {[6, 12, 18].flatMap((y) =>
            [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} />)
          )}
        </svg>
      </button>
      <div className="mt-1">
        Puzzle #{puzzleNumber} · {categoryName} · {startWord}
      </div>
      <div>Background: {backgroundName}</div>
      <div className="text-muted">{offset === 0 ? "Today" : `Pretending it's ${offset > 0 ? "+" : ""}${offset} day${Math.abs(offset) === 1 ? "" : "s"}`}</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <DevButton onClick={() => setDayOffset(offset + 1)}>Next day</DevButton>
        <DevButton onClick={() => setDayOffset(randomOffset(offset, puzzleCount))}>Random day</DevButton>
        {offset !== 0 && <DevButton onClick={() => setDayOffset(0)}>Back to today</DevButton>}
        {/* Preview the seasons any time: Auto (follow the calendar) → Christmas → New Year → Fireworks only → Off */}
        <DevButton onClick={() => setSeasonOverride(SEASON_OVERRIDES[(SEASON_OVERRIDES.indexOf(override) + 1) % SEASON_OVERRIDES.length])}>
          Season: {override === "auto" ? `Auto (${SEASON_NAMES[season]})` : SEASON_NAMES[season]}
        </DevButton>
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
