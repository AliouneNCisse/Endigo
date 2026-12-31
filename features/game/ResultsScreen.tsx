"use client";

import Link from "next/link";
import { useState } from "react";
import type { Category } from "@/features/categories";
import { formatCountdown, msUntilNextPuzzle, nextPuzzleAt } from "@/lib/daily";
import { devToolsEnabled } from "@/lib/devDay";
import { SaveNote } from "@/shared/AccountButton";
import { InfinityIcon } from "@/shared/GameModes";
import { useNowSeconds } from "@/shared/useNow";
import { comboBonus, entryTotal, totalScore, type Entry } from "./reducer";
import { Chevron, WordMeaning, useMeanings } from "./WordMeaning";
import { TIER_EMOJI, TIER_LABEL, TIER_TEXT } from "./tiers";

type Props = {
  /** The daily puzzle's number, or null in Infinite. */
  puzzleNumber: number | null;
  category: Category;
  categoryId: string;
  chain: Entry[];
  /** The player ran out of words, not time. */
  usedEveryWord: boolean;
  /** The next daily came out while this page was open: go to it. */
  onNewPuzzle?: () => void;
  onPlayAgain: () => void;
};

const TIER_RANK: Record<Entry["tier"], number> = { start: -1, common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };

export function ResultsScreen({ puzzleNumber, category, categoryId, chain, usedEveryWord, onNewPuzzle, onPlayAgain }: Props) {
  const [copied, setCopied] = useState(false);
  const nowSec = useNowSeconds();
  const meanings = useMeanings(categoryId);

  const words = chain.slice(1);
  const total = totalScore(chain);
  const longest = words.reduce<Entry | null>((a, w) => (!a || w.word.length > a.word.length ? w : a), null);
  const rarest = words.reduce<Entry | null>(
    (a, w) => (!a || TIER_RANK[w.tier] > TIER_RANK[a.tier] || (w.tier === a.tier && w.points > a.points) ? w : a),
    null
  );
  const bestCombo = Math.max(0, ...words.map((w) => w.combo ?? 0));
  const comboTotal = words.reduce((sum, w) => sum + comboBonus(w.combo ?? 0), 0);
  const trapBonus = words.reduce((sum, w) => sum + w.bonus, 0);

  const shareText = [
    `Endigo ${puzzleNumber === null ? "Infinite" : `#${puzzleNumber}`} · ${category.name}`,
    words.map((w) => TIER_EMOJI[w.tier]).join("") || "—",
    `${words.length} ${words.length === 1 ? "word" : "words"} · ${total.toLocaleString()} pts${bestCombo > 1 ? ` · ${bestCombo} combo` : ""}`,
  ].join("\n");

  async function share() {
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ text: shareText });
      } else {
        await navigator.clipboard.writeText(shareText);
        setCopied(true);
      }
    } catch {
      // Share sheet was closed or clipboard was blocked; nothing to do.
    }
  }

  const now = new Date(nowSec * 1000);
  const countdown = nowSec ? formatCountdown(msUntilNextPuzzle(now)) : "--:--:--";
  const resetLocal = nowSec
    ? nextPuzzleAt(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : "";

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-8 px-5 py-8 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:px-8 md:py-12">
      <section className="min-w-0">
        <div className="text-sm font-semibold uppercase tracking-[0.1em] text-amber">{usedEveryWord ? "You used every word!" : "Time's up!"}</div>
        <div className="flex flex-wrap items-baseline gap-4">
          <div className="font-display text-7xl font-bold leading-none tabular-nums md:text-8xl">{total.toLocaleString()}</div>
          <div className="text-muted md:text-lg">points</div>
        </div>

        {puzzleNumber !== null && (
          <Link
            href="/infinite"
            className="group mt-6 flex min-h-16 items-center gap-3 rounded-2xl border border-amber bg-surface p-3 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-amber md:p-4"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber text-ink">
              <InfinityIcon />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-lg font-bold leading-tight text-paper">Keep going in Infinite</span>
              <span className="block text-sm text-soft">A random category every round</span>
            </span>
            <span className="shrink-0 rounded-xl bg-amber px-4 py-2 text-sm font-bold text-ink group-hover:brightness-105">Play</span>
          </Link>
        )}

        <div className="mt-6 grid grid-cols-3 gap-2 md:gap-3">
          <Stat label={words.length === 1 ? "word" : "words"} value={String(words.length)} />
          <Stat label="longest" value={longest?.word ?? "—"} small />
          <Stat label="rarest" value={rarest?.word ?? "—"} small className={rarest ? TIER_TEXT[rarest.tier] : ""} />
        </div>

        <div className="mt-8 mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Your words</h2>
          {words.length > 0 && <p className="text-sm text-soft">Tap a word to see what it means</p>}
        </div>
        {words.length === 0 ? (
          <p className="text-soft">No words this time. {puzzleNumber === null ? "The next one's a new chain!" : "Tomorrow's a new chain!"}</p>
        ) : (
          <ol className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-surface px-4">
            {words.map((w) => (
              <li key={w.word}>
                <button
                  type="button"
                  onClick={() => meanings.toggle(w.word)}
                  aria-expanded={meanings.open === w.word}
                  aria-controls={`meaning-${w.word}`}
                  className="group flex min-h-11 w-full items-center justify-between gap-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-amber"
                >
                  <span
                    className={`font-display text-lg font-bold tracking-[0.05em] underline decoration-dotted decoration-1 underline-offset-4 group-hover:decoration-solid ${TIER_TEXT[w.tier]}`}
                  >
                    {w.word}
                  </span>
                  <span className="flex min-w-0 items-center gap-3 text-right text-sm text-muted">
                    <span>
                      {w.aliasOf && <span className="text-soft">same as {w.aliasOf} · </span>}
                      {TIER_LABEL[w.tier]}
                      {w.bonus > 0 && <>{" "}<span className="whitespace-nowrap text-amber">· trap +{w.bonus}</span></>}
                      {comboBonus(w.combo ?? 0) > 0 && (
                        <>
                          {" "}
                          <span className="whitespace-nowrap text-amber">· combo +{comboBonus(w.combo ?? 0).toLocaleString()}</span>
                        </>
                      )}
                    </span>
                    <span className="min-w-12 shrink-0 font-semibold text-paper tabular-nums">+{entryTotal(w).toLocaleString()}</span>
                    <Chevron open={meanings.open === w.word} />
                  </span>
                </button>
                <WordMeaning
                  id={`meaning-${w.word}`}
                  open={meanings.open === w.word}
                  text={meanings.meaningOf(w)}
                  failed={meanings.failed}
                />
              </li>
            ))}
          </ol>
        )}
        {comboTotal > 0 && (
          <p className="mt-3 text-sm text-soft">
            Best combo: {bestCombo} {bestCombo === 1 ? "word" : "words"} · Combo bonus total: +{comboTotal.toLocaleString()}
          </p>
        )}
        {trapBonus > 0 && <p className="mt-3 text-sm text-soft">Trap bonus total: +{trapBonus}</p>}
      </section>

      <aside className="flex flex-col gap-4">
        {puzzleNumber === null && (
          <button
            type="button"
            onClick={onPlayAgain}
            className="h-14 rounded-2xl bg-amber text-lg font-bold text-ink hover:brightness-105"
          >
            Next category
          </button>
        )}
        <div className="rounded-2xl bg-paper p-4 text-ink">
          <pre className="whitespace-pre-wrap font-sans text-[15px] leading-relaxed">{shareText}</pre>
        </div>
        <button
          type="button"
          onClick={share}
          className={`h-14 rounded-2xl text-lg font-bold ${
            puzzleNumber === null
              ? "border border-line bg-surface text-paper hover:border-amber"
              : "bg-amber text-ink hover:brightness-105"
          }`}
        >
          {copied ? "Copied!" : "Share result"}
        </button>
        <SaveNote />
        {puzzleNumber !== null && (<>
        {onNewPuzzle ? (
          <button
            type="button"
            onClick={onNewPuzzle}
            className="h-14 rounded-2xl border border-amber bg-surface text-lg font-bold text-amber hover:brightness-110"
          >
            Play the new puzzle
          </button>
        ) : (
        <p className="text-center text-sm text-muted">
          Next puzzle in <span className="font-semibold text-paper tabular-nums">{countdown}</span>
          {resetLocal && <span className="block text-xs">New puzzles arrive daily at {resetLocal} your time</span>}
        </p>
        )}
        <div className="rounded-2xl border border-line bg-surface p-4 text-sm text-soft">
          Coming soon: see how you compare with everyone who played today, and search all of today&apos;s words.
        </div>
        {devToolsEnabled() && (
        <button
          type="button"
          onClick={onPlayAgain}
          className="h-11 rounded-xl border border-line text-sm font-semibold text-muted hover:text-paper"
        >
          Play again (testing only)
        </button>
        )}
        </>)}
      </aside>
    </main>
  );
}

function Stat({ label, value, small = false, className = "" }: { label: string; value: string; small?: boolean; className?: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface p-3 md:p-4">
      <div className={`truncate font-display font-bold ${small ? "text-sm leading-7 md:text-lg" : "text-2xl"} ${className}`}>
        {value}
      </div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
