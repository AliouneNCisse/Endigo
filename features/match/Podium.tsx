"use client";

import { SaveNote } from "@/shared/AccountButton";
import { TIER_CHIP } from "@/features/game/tiers";
import { type MatchView, standings } from "./rules";
import { Name } from "./players";

export function Podium({
  me,
  view,
  canStart,
  onAgain,
  onLeave,
}: {
  me: string;
  view: MatchView;
  /** Solo players and party leaders can start the next game; party members wait for the leader. */
  canStart: boolean;
  onAgain: () => void;
  onLeave: () => void;
}) {
  const ranked = standings(view.players);
  const byPlace = (place: number) => ranked.filter((p) => p.place === place);
  // Podium order on screen: 2nd, 1st, 3rd.
  const steps = [
    { place: 2, height: "h-24", color: "bg-[#C9C6E6]" },
    { place: 1, height: "h-36", color: "bg-amber" },
    { place: 3, height: "h-16", color: "bg-[#E0A26B]" },
  ];
  const rest = ranked.filter((p) => p.place > 3);
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-4 py-8 text-center">
      <p className="text-sm text-muted">Game over</p>
      <h1 className="mt-1 font-display text-3xl font-bold md:text-4xl">Final standings</h1>
      <div className="mt-10 flex w-full max-w-2xl items-end justify-center gap-3">
        {steps.map(({ place, height, color }) => {
          const who = byPlace(place);
          return (
            <div key={place} className="flex w-1/3 max-w-[11rem] flex-col items-center">
              {who.map((p) => (
                <div key={p.id} className="mb-1">
                  <div className="truncate text-sm font-bold">
                    <Name p={view.players.find((x) => x.id === p.id)} />
                    {p.id === me && <span className="ml-1 text-xs text-amber">(you)</span>}
                  </div>
                  <div className="font-display text-xl font-bold tabular-nums">{p.score}</div>
                </div>
              ))}
              <div className={`flex w-full items-start justify-center rounded-t-xl ${height} ${color} pt-2 font-display text-2xl font-bold text-ink`}>
                {who.length > 0 ? place : ""}
              </div>
            </div>
          );
        })}
      </div>
      {rest.length > 0 && (
        <ul className="mt-4 w-full max-w-sm">
          {rest.map((p) => (
            <li key={p.id} className="flex justify-between rounded-xl border border-line bg-surface px-4 py-2 text-sm">
              <span>
                {p.place}. <Name p={view.players.find((x) => x.id === p.id)} />
                {p.id === me && <span className="ml-1 text-xs text-amber">(you)</span>}
              </span>
              <span className="font-bold tabular-nums">{p.score}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {canStart && (
          <button type="button" onClick={onAgain} className="h-12 rounded-2xl bg-amber px-8 font-bold text-ink">
            Play again
          </button>
        )}
        <button type="button" onClick={onLeave} className="h-12 rounded-2xl border border-line px-6 font-bold">
          Back to lobby
        </button>
      </div>
      <div className="mt-5">
        <SaveNote />
      </div>
      <EveryonesWords me={me} view={view} ranked={ranked} />
    </main>
  );
}

/** Every player's words from both phases, listed under their name, in final order. */
function EveryonesWords({ me, view, ranked }: { me: string; view: MatchView; ranked: { id: string; place: number; score: number }[] }) {
  return (
    <section className="mt-10 w-full text-left" aria-labelledby="words-heading">
      <h2 id="words-heading" className="text-center font-display text-xl font-bold">
        Everyone&apos;s words
      </h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ranked.map((r) => {
          const p = view.players.find((x) => x.id === r.id);
          const answers = view.history.map((h) => ({ ...h, entry: h.entries.find((e) => e.playerId === r.id) }));
          const phase1 = answers.reduce((sum, a) => sum + (a.entry?.points ?? 0), 0);
          const chain = view.chain?.words[r.id] ?? [];
          const phase2 = chain.reduce((sum, w) => sum + w.points, 0);
          return (
            <article
              key={r.id}
              className={`rounded-2xl border bg-surface/90 p-4 ${r.id === me ? "border-amber" : "border-line"}`}
            >
              <header className="flex items-baseline justify-between gap-2">
                <h3 className="truncate font-bold">
                  {r.place}. <Name p={p} />
                  {r.id === me && <span className="ml-1 text-xs text-amber">(you)</span>}
                </h3>
                <span className="font-display text-lg font-bold tabular-nums">{r.score}</span>
              </header>

              <h4 className="mt-3 flex justify-between text-xs font-bold uppercase tracking-wider text-muted">
                <span>Phase 1</span>
                <span className="tabular-nums">+{phase1}</span>
              </h4>
              <ol className="mt-1.5 flex flex-col gap-1.5">
                {answers.map((a) => (
                  <li key={a.round} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate text-muted">
                      {a.round}. {a.category}
                    </span>
                    {a.entry?.word ? (
                      <span className={`shrink-0 rounded-md px-2 py-0.5 font-display text-xs font-bold ${TIER_CHIP[a.entry.tier ?? "common"]}`}>
                        {a.entry.word} <span className="font-sans">+{a.entry.points}</span>
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs text-muted">out of time</span>
                    )}
                  </li>
                ))}
              </ol>

              <h4 className="mt-4 flex justify-between text-xs font-bold uppercase tracking-wider text-muted">
                <span>
                  Phase 2 · {chain.length} {chain.length === 1 ? "word" : "words"}
                </span>
                <span className="tabular-nums">+{phase2}</span>
              </h4>
              {chain.length > 0 ? (
                <ol className="mt-1.5 flex flex-wrap gap-1.5">
                  {chain.map((w) => (
                    <li key={w.word} className={`rounded-md px-2 py-0.5 font-display text-xs font-bold ${TIER_CHIP[w.tier]}`}>
                      {w.word} <span className="font-sans">+{w.points}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-1.5 text-xs text-muted">No words</p>
              )}

              {p && p.skipsUsed > 0 && (
                <p className="mt-4 flex justify-between text-xs font-bold uppercase tracking-wider text-muted">
                  <span>
                    Skips · {p.skipsUsed} used
                  </span>
                  <span className="tabular-nums text-[#FF8A8A]">−{p.skipPoints}</span>
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
