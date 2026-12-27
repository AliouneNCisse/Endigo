"use client";

import { useEffect, useState } from "react";
import { loadDefinitions, type Definitions } from "./definitions";

/** The meanings of this category's words (loaded with the results), and which one is unfolded. */
export function useMeanings(categoryId: string) {
  const [open, setOpen] = useState<string | null>(null);
  const [definitions, setDefinitions] = useState<Definitions | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stale = false;
    loadDefinitions(categoryId).then(
      (d) => !stale && setDefinitions(d),
      () => !stale && setFailed(true)
    );
    return () => {
      stale = true;
    };
  }, [categoryId]);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  /** A nickname (RHINO) has its main word's meaning. */
  const meaningOf = (w: { word: string; aliasOf?: string }) => definitions?.[w.aliasOf ?? w.word];

  return { open, failed, meaningOf, toggle: (word: string) => setOpen(open === word ? null : word) };
}

/** The card that unfolds under a tapped word. */
export function WordMeaning({ id, open, text, failed }: { id: string; open: boolean; text?: string; failed: boolean }) {
  return (
    <div
      id={id}
      inert={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <div className="overflow-hidden">
        <p className="mb-3 rounded-xl border border-line bg-ink/40 px-3.5 py-2.5 text-[15px] leading-relaxed text-paper">
          {text ?? (failed ? "The meanings didn't load. Check your connection and refresh the page." : "Loading…")}
        </p>
      </div>
    </div>
  );
}

/** Points down when folded, up when open. */
export function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`size-4 shrink-0 text-muted transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
    >
      <path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
