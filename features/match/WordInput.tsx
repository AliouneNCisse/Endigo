"use client";

import { type FormEvent, useState } from "react";
import { SKIP_COSTS } from "./rules";

export type SkipButton = { used: number; onSkip: () => void };

export function WordInput({
  letter,
  rejected,
  submit,
  skip,
  label,
}: {
  letter: string;
  rejected: { message: string; at: number } | null;
  submit: (w: string) => void;
  skip: SkipButton;
  label: string;
}) {
  const left = SKIP_COSTS.length - skip.used;
  const cost = left > 0 ? SKIP_COSTS[skip.used] : null;
  const [rest, setRest] = useState("");
  const [sentAt, setSentAt] = useState(0);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!rest.trim()) return;
    submit(letter + rest.trim());
    setSentAt(Date.now());
    setRest("");
  };
  const showRejected = rejected && rejected.at >= sentAt;
  return (
    <form onSubmit={onSubmit} className="mt-5 flex w-full max-w-sm flex-col items-center gap-2">
      <p className="text-sm font-bold text-amber">{label}</p>
      <div className="flex w-full items-center gap-2">
        <div className="flex h-12 flex-1 items-center rounded-xl border-2 border-amber bg-surface px-3 font-display text-xl font-bold tracking-[0.08em]">
          <span className="text-amber">{letter}</span>
          <input
            autoFocus
            value={rest}
            onChange={(e) => setRest(e.target.value.replace(/[^a-z]/gi, "").toUpperCase())}
            aria-label={`Word starting with ${letter}`}
            className="w-full bg-transparent text-paper outline-none"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </div>
        <button type="submit" className="h-12 rounded-xl bg-amber px-5 font-bold text-ink">
          Enter
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          setSentAt(Date.now());
          skip.onSkip();
        }}
        disabled={cost === null}
        className="h-9 rounded-lg border border-line px-3 text-sm font-semibold text-soft hover:border-amber hover:text-paper disabled:opacity-50 disabled:hover:border-line"
      >
        {cost === null ? "No skips left" : `Skip letter (−${cost} pts) · ${left} left`}
      </button>
      {showRejected && (
        <p className="text-sm text-[#FF8A8A]" role="alert">
          {rejected.message}
        </p>
      )}
    </form>
  );
}
