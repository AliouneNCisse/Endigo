"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { GAME_MODES, type GameModeId } from "@/lib/modes";

/**
 * The "Game modes" button in the header. It opens a panel in the middle of the screen listing
 * the modes to choose from: the Daily Challenge, and the next mode (still a placeholder).
 */
export function GameModesButton({
  current = "daily",
  locked = false,
}: {
  current?: GameModeId;
  /** During a Round Table game: you can't switch modes until it's over. */
  locked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  // Your party started a game while this was open: it closes, like the button locks.
  if (locked && open) setOpen(false);
  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        disabled={locked}
        aria-label="Game modes"
        title={locked ? "Finish your game to switch modes" : undefined}
        className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm font-bold text-paper transition-colors hover:border-amber hover:bg-key focus-visible:outline-2 focus-visible:outline-amber disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line disabled:hover:bg-transparent"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
        </svg>
        {/* short on phones, where the header is narrow, and just the icon on small ones */}
        <span className="hidden min-[440px]:inline sm:hidden">Modes</span>
        <span className="hidden sm:inline">Game modes</span>
      </button>
      {open && (
        <GameModesDialog
          current={current}
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}

function GameModesDialog({ current, onClose }: { current: GameModeId; onClose: () => void }) {
  const titleId = useId();
  const router = useRouter();
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // While it's open the game ignores typing, and Escape closes it.
    document.documentElement.dataset.dialog = "open";
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      delete document.documentElement.dataset.dialog;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[92vh] w-[min(92vw,27rem)] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 id={titleId} className="font-display text-xl font-bold tracking-[0.04em]">
            Game modes
          </h2>
          <button
            ref={closeButton}
            type="button"
            aria-label="Close game modes"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-paper transition-colors hover:bg-key focus-visible:outline-2 focus-visible:outline-amber"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <ul className="flex flex-col gap-3 overflow-y-auto p-5">
          {GAME_MODES.map((mode) => {
            const selected = mode.id === current;
            return (
              <li key={mode.id}>
                <button
                  type="button"
                  disabled={!mode.available}
                  aria-current={selected ? "true" : undefined}
                  onClick={() => {
                    if (!mode.available) return;
                    onClose();
                    if (!selected) router.push(mode.href);
                  }}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber ${
                    selected
                      ? "border-amber bg-ink/40"
                      : mode.available
                        ? "border-line hover:border-amber hover:bg-key"
                        : "cursor-not-allowed border-dashed border-line opacity-70"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      mode.available ? "bg-amber text-ink" : "bg-key text-muted"
                    }`}
                  >
                    {mode.id === "daily" ? <CalendarIcon /> : mode.id === "infinite" ? <InfinityIcon /> : mode.available ? <PeopleIcon /> : <LockIcon />}
                  </span>
                  <span className="flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-display text-lg font-bold">{mode.name}</span>
                      {selected && (
                        <span className="rounded-full bg-[#2FB457] px-2 py-0.5 text-xs font-bold text-ink">Playing</span>
                      )}
                      {!mode.available && (
                        <span className="rounded-full border border-line px-2 py-0.5 text-xs font-bold text-muted">Coming soon</span>
                      )}
                    </span>
                    <span className="mt-1 block text-sm leading-snug text-soft">{mode.description}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function CalendarIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  );
}

export function InfinityIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 12c-2-3-3.6-4.5-5.5-4.5a4.5 4.5 0 0 0 0 9C8.4 16.5 10 15 12 12s3.6-4.5 5.5-4.5a4.5 4.5 0 0 1 0 9C15.6 16.5 14 15 12 12Z" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <circle cx="17" cy="9" r="2.6" />
      <path d="M16.5 14.2c2.6.3 4.5 2.6 4.5 5.3" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="11" width="14" height="9.5" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
