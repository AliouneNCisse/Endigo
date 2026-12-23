"use client";

import { useState } from "react";
import type { Definition } from "@/lib/define";

type Lookup = { state: "loading" } | { state: "failed"; message: string } | { state: "ready"; definition: Definition };

/** Looks words up as the player taps them. Each word is asked for once per results screen. */
export function useMeanings(categoryId: string) {
  const [open, setOpen] = useState<string | null>(null);
  const [lookups, setLookups] = useState<Record<string, Lookup>>({});

  async function toggle(word: string) {
    if (open === word) return setOpen(null);
    setOpen(word);
    const known = lookups[word];
    if (known && known.state !== "failed") return;
    const save = (l: Lookup) => setLookups((all) => ({ ...all, [word]: l }));
    save({ state: "loading" });
    try {
      const res = await fetch(`/api/define?${new URLSearchParams({ category: categoryId, word })}`);
      const body = (await res.json()) as Definition | { error: string };
      save("error" in body ? { state: "failed", message: body.error } : { state: "ready", definition: body });
    } catch {
      save({ state: "failed", message: "Couldn't reach the dictionary" });
    }
  }

  return { open, lookups, toggle };
}

/** The panel that opens under a tapped word. */
export function WordMeaning({ id, lookup }: { id: string; lookup?: Lookup }) {
  return (
    <div id={id} role="status" className="pb-3 text-[15px] leading-relaxed text-soft">
      {!lookup || lookup.state === "loading" ? (
        <p className="text-muted">Looking it up…</p>
      ) : lookup.state === "failed" ? (
        <p>{lookup.message}. Tap the word twice to try again.</p>
      ) : lookup.definition.meanings.length === 0 ? (
        <p>Merriam-Webster doesn&apos;t have an entry for this one.</p>
      ) : (
        <>
          {lookup.definition.partOfSpeech && <p className="text-sm italic text-muted">{lookup.definition.partOfSpeech}</p>}
          {lookup.definition.meanings.map((m) => (
            <p key={m} className="text-paper">
              {m}
            </p>
          ))}
          {lookup.definition.similar.length > 0 && (
            <p className="mt-1.5 text-sm">
              <span className="text-muted">Similar:</span> {lookup.definition.similar.join(", ")}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Merriam-Webster asks every app that uses its API to show its logo, unedited, at 50, 100 or
 * 125 px. The file is theirs, so download it from dictionaryapi.com/info/branding-guidelines
 * and save it as public/merriam-webster.png. Until then this shows their name.
 */
export function MerriamWebsterCredit() {
  const [noLogo, setNoLogo] = useState(false);
  return (
    <div className="mt-3 flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 text-sm text-soft">
      {!noLogo && (
        // eslint-disable-next-line @next/next/no-img-element -- must be shown exactly as supplied
        <img src="/merriam-webster.png" alt="Merriam-Webster" width={50} height={50} onError={() => setNoLogo(true)} />
      )}
      <span>Tap a word to see what it means. Definitions from Merriam-Webster.</span>
    </div>
  );
}
