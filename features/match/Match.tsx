"use client";

import { useEffect, useRef } from "react";
import { TIER_CHIP } from "@/features/game/tiers";
import { AFK_TURNS, CHAIN_MS, type MatchView, ROUNDS } from "./rules";
import { useTicker } from "./useTicker";
import { Podium } from "./Podium";
import { Name, StatusTag } from "./players";
import { type SkipButton, WordInput } from "./WordInput";

export function Match({
  me,
  view,
  offset,
  rejected,
  submit,
  skip,
  back,
  abandon,
  canStart,
  onAgain,
  onLeave,
}: {
  me: string;
  view: MatchView;
  offset: number;
  rejected: { message: string; at: number } | null;
  submit: (word: string) => void;
  skip: () => void;
  back: () => void;
  abandon: () => void;
  canStart: boolean;
  onAgain: () => void;
  onLeave: () => void;
}) {
  useTicker(view.deadline !== null);
  // eslint-disable-next-line react-hooks/purity -- the countdown is meant to follow the clock
  const now = Date.now() + offset;
  const msLeft = view.deadline ? Math.max(0, view.deadline - now) : 0;
  const secs = Math.ceil(msLeft / 1000);

  if (view.phase === "done") return <Podium me={me} view={view} canStart={canStart} onAgain={onAgain} onLeave={onLeave} />;

  const chainPhase = view.phase === "chainReveal" || view.phase === "chain";
  const myTurn = view.phase === "turn" && view.activeId === me;
  const myChain = view.chain?.words[me] ?? [];
  const chainLetter = view.chain
    ? (view.letters[me] ?? (myChain.length ? myChain[myChain.length - 1].word : view.chain.startWord).slice(-1))
    : null;
  // The letter this turn's answer starts with: the round's, unless the player on turn skipped.
  const turnLetter = (view.activeId && view.letters[view.activeId]) || view.letter;
  const turnSkipped = Boolean(view.activeId && view.letters[view.activeId]);
  const mySkips = view.players.find((p) => p.id === me)?.skipsUsed ?? 0;
  const skipButton = { used: mySkips, onSkip: skip };

  const meNow = view.players.find((p) => p.id === me);
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center px-4 py-6 text-center md:py-8">
      {meNow?.afk && <ReturnPrompt onYes={back} onNo={abandon} />}
      <p className="text-sm text-muted">
        {view.phase === "waiting"
          ? "Waiting for everyone to join…"
          : chainPhase
            ? "Phase 2 · Chain race"
            : `Phase 1 · Round ${view.round} of ${ROUNDS}`}
      </p>

      {/* the four players, left to right, with their scores right under their names */}
      <ol className="mt-4 grid w-full grid-cols-2 gap-2 md:grid-cols-4">
        {view.players.map((p) => {
          const active = view.activeId === p.id;
          const chainLen = view.chain?.words[p.id]?.length ?? 0;
          return (
            <li
              key={p.id}
              className={`rounded-2xl border bg-surface px-3 py-3 transition-colors ${active ? "border-amber shadow-[0_0_0_2px_#FFB224]" : "border-line"} ${p.abandoned ? "opacity-60" : ""}`}
            >
              <div className="truncate text-sm font-bold">
                <Name p={p} />
                {p.id === me && <span className="ml-1 text-xs font-semibold text-amber">(you)</span>}
              </div>
              {p.standIn && <div className="truncate text-xs text-muted">playing for {p.standIn}</div>}
              <div key={p.score} className="font-display text-2xl font-bold tabular-nums text-paper motion-safe:animate-[pop_0.35s_ease-out]">
                {p.score}
              </div>
              <div className="text-xs text-muted">
                {p.abandoned ? (
                  <StatusTag>Abandoned</StatusTag>
                ) : p.afk ? (
                  <StatusTag>AFK</StatusTag>
                ) : active ? (
                  `answering… ${secs}s`
                ) : chainPhase ? (
                  `${chainLen} words`
                ) : (
                  "\u00a0"
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {view.deadline !== null && (
        <div className="mt-4 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-key" aria-hidden="true">
          <div className="h-full rounded-full bg-amber" style={{ width: `${Math.min(100, (msLeft / totalFor(view)) * 100)}%` }} />
        </div>
      )}

      {chainPhase && view.chain ? (
        <ChainPanel
          view={view}
          secs={secs}
          myChain={myChain}
          letter={chainLetter}
          rejected={rejected}
          submit={submit}
          skip={skipButton}
        />
      ) : view.category && view.startWord ? (
        <section className="mt-6 flex w-full max-w-xl flex-col items-center">
          <span className="rounded-full border-2 border-amber px-3.5 py-0.5 font-display text-sm font-bold tracking-[0.08em] text-amber">
            {view.category.name.toUpperCase()}
          </span>
          <div className="mt-3 font-display text-4xl font-bold tracking-[0.06em] md:text-5xl">{view.startWord}</div>
          <p className="mt-2 text-soft">
            Answer with {/^[aeiou]/i.test(view.category.singular) ? "an" : "a"} {view.category.singular} starting with <b className="text-amber">{turnLetter}</b>
            {turnSkipped && <span className="ml-1 text-xs text-muted">(skipped)</span>}
          </p>
          {view.phase === "intro" && <p className="mt-3 text-sm text-muted">First turn in {secs}…</p>}

          {/* this round's answers so far, in turn order */}
          <ul className="mt-5 flex w-full flex-col gap-2">
            {view.order.map((id) => {
              const p = view.players.find((x) => x.id === id);
              const e = view.entries.find((x) => x.playerId === id);
              return (
                <li key={id} className="flex items-center justify-between rounded-xl border border-line bg-surface/80 px-4 py-2 text-left">
                  <span className="text-sm text-soft">
                    <Name p={p} />
                  </span>
                  {e ? (
                    e.word ? (
                      <span className={`rounded-lg px-2.5 py-1 font-display text-sm font-bold ${TIER_CHIP[e.tier ?? "common"]}`}>
                        {e.word} <span className="font-sans text-xs">+{e.points}</span>
                      </span>
                    ) : e.note === "abandoned" ? (
                      <StatusTag>Abandoned · skipped</StatusTag>
                    ) : e.note === "afk" ? (
                      <StatusTag>AFK · skipped</StatusTag>
                    ) : (
                      <span className="text-sm text-muted">out of time</span>
                    )
                  ) : view.activeId === id ? (
                    <span className="text-sm text-amber">thinking… {secs}s</span>
                  ) : (
                    <span className="text-sm text-muted">waiting</span>
                  )}
                </li>
              );
            })}
          </ul>

          {myTurn && <WordInput letter={turnLetter ?? ""} rejected={rejected} submit={submit} skip={skipButton} label="Your turn!" />}
          {view.phase === "roundEnd" && <p className="mt-4 text-sm text-muted">Next round in {secs}…</p>}
        </section>
      ) : null}
    </main>
  );
}

const totalFor = (v: MatchView) =>
  v.phase === "turn" ? 15_000 : v.phase === "chain" ? CHAIN_MS : v.phase === "chainReveal" ? 10_000 : v.phase === "intro" ? 4_000 : 5_000;

function ChainPanel({
  view,
  secs,
  myChain,
  letter,
  rejected,
  submit,
  skip,
}: {
  view: MatchView;
  secs: number;
  myChain: { word: string; points: number; tier: keyof typeof TIER_CHIP }[];
  letter: string | null;
  rejected: { message: string; at: number } | null;
  submit: (w: string) => void;
  skip: SkipButton;
}) {
  const c = view.chain!;
  return (
    <section className="mt-6 flex w-full max-w-xl flex-col items-center">
      <span className="rounded-full border-2 border-amber px-3.5 py-0.5 font-display text-sm font-bold tracking-[0.08em] text-amber">
        {c.category.name.toUpperCase()}
      </span>
      <div className="mt-3 font-display text-4xl font-bold tracking-[0.06em] md:text-5xl">{c.startWord}</div>
      {view.phase === "chainReveal" ? (
        <>
          <p className="mt-2 text-soft">Build the longest chain of {c.category.name.toLowerCase()} you can. Each word starts with the last letter of the one before.</p>
          <div className="mt-4 font-display text-6xl font-bold text-amber" role="timer">{secs}</div>
        </>
      ) : (
        <>
          <p className="mt-2 text-soft">
            {secs}s left · next {c.category.singular} starts with <b className="text-amber">{letter}</b>
          </p>
          <ol className="mt-4 flex flex-wrap justify-center gap-2">
            {myChain.map((w) => (
              <li key={w.word} className={`rounded-lg px-2.5 py-1 font-display text-sm font-bold ${TIER_CHIP[w.tier]}`}>
                {w.word} <span className="font-sans text-xs">+{w.points}</span>
              </li>
            ))}
          </ol>
          <WordInput letter={letter ?? ""} rejected={rejected} submit={submit} skip={skip} label="Keep going!" />
        </>
      )}
    </section>
  );
}

/** Shown to a player who's been marked AFK: come back, or leave the game for good. */
function ReturnPrompt({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => yes.current?.focus(), []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="return-title"
        aria-describedby="return-desc"
        className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 text-center shadow-2xl"
      >
        <h2 id="return-title" className="font-display text-3xl font-bold">
          Return?
        </h2>
        <p id="return-desc" className="mt-2 text-sm text-soft">
          You&apos;ve missed {AFK_TURNS} turns in a row, so you&apos;re marked AFK and your turns are being skipped. Choosing No
          abandons the game.
        </p>
        <div className="mt-6 flex gap-3">
          <button ref={yes} type="button" onClick={onYes} className="h-12 flex-1 rounded-2xl bg-amber font-bold text-ink hover:brightness-105">
            Yes
          </button>
          <button
            type="button"
            onClick={onNo}
            className="h-12 flex-1 rounded-2xl border border-line font-bold text-soft hover:border-[#FF8A8A] hover:text-paper"
          >
            No
          </button>
        </div>
      </div>
    </div>
  );
}
