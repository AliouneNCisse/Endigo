"use client";

import Link from "@/shared/Link";
import { useCallback, useEffect, useState } from "react";
import { logOut } from "@/lib/account";
import { Friends } from "@/features/players/Friends";
import { DeleteAccount } from "./DeleteAccount";
import { TextButton } from "./fields";
import { UsernameForm } from "./forms";
import { claimGuestDaily } from "@/lib/leaderboard";
import { loadStats, type ModeKey, type ModeStats } from "@/lib/results";
import { TIER_CHIP } from "@/features/game/tiers";

const MODES: { key: ModeKey; name: string; href: string }[] = [
  { key: "daily", name: "Daily Challenge", href: "/" },
  { key: "infinite", name: "Infinite", href: "/infinite" },
  { key: "round_table", name: "Round Table", href: "/multiplayer" },
];

export function Profile({ username, email }: { username: string | null; email: string | null }) {
  const [stats, setStats] = useState<ModeStats[] | "loading" | "failed">("loading");
  const [problem, setProblem] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const load = useCallback(() => loadStats().then((s) => setStats(s ?? "failed")), []);
  useEffect(() => {
    void load();
    // This is the page people log in on, so a daily they played just before joins the leaderboard here.
    void claimGuestDaily();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-line bg-surface p-5 md:p-6">
        <div className="min-w-0">
          <h1 className="truncate font-display text-3xl font-bold md:text-4xl">{username ?? "Your account"}</h1>
          <p className="truncate text-sm text-muted">{email}</p>
          {!renaming && <TextButton onClick={() => setRenaming(true)}>Change username</TextButton>}
        </div>
        <button
          type="button"
          onClick={() => void logOut().then(setProblem)}
          className="h-11 rounded-xl bg-[#C62F3B] px-6 font-bold text-white hover:bg-[#D93C49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
        >
          Log out
        </button>
        {renaming && (
          <div className="flex w-full max-w-md flex-col gap-2">
            <UsernameForm current={username} onDone={() => setRenaming(false)} />
            <TextButton onClick={() => setRenaming(false)}>Cancel</TextButton>
          </div>
        )}
        {problem && (
          <p role="alert" className="w-full text-sm text-[#FF8A8A]">
            {problem}
          </p>
        )}
      </section>

      <Friends />

      {stats === "loading" ? (
        <p role="status" className="rounded-2xl bg-surface px-4 py-3 text-center text-soft">
          Loading your stats…
        </p>
      ) : stats === "failed" ? (
        <div className="rounded-2xl border border-line bg-surface p-5 text-center">
          <p className="text-soft">Your stats didn&apos;t load.</p>
          <button type="button" onClick={() => void load()} className="mt-2 min-h-11 font-semibold text-amber hover:underline">
            Try again
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {MODES.map((m) => (
            <ModeCard key={m.key} name={m.name} href={m.href} stats={stats.find((s) => s.mode === m.key)} />
          ))}
        </div>
      )}

      <DeleteAccount />
    </div>
  );
}

function ModeCard({ name, href, stats }: { name: string; href: string; stats?: ModeStats }) {
  return (
    <section className="flex flex-col gap-5 rounded-3xl border border-line bg-surface p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl font-bold">{name}</h2>
        {stats && (
          <span className="text-sm text-muted">
            {stats.games.toLocaleString()} {stats.games === 1 ? "game" : "games"}
            {stats.wins > 0 && ` · ${stats.wins.toLocaleString()} won`}
          </span>
        )}
      </div>
      {!stats ? (
        <p className="text-soft">
          No games yet.{" "}
          <Link href={href} className="font-semibold text-amber underline-offset-4 hover:underline">
            Play one
          </Link>{" "}
          to start your stats.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="text-sm text-muted">Average score</dt>
              <dd className="font-display text-4xl font-bold tabular-nums">{stats.average.toLocaleString()}</dd>
            </div>
            {stats.best && (
              <div>
                <dt className="text-sm text-muted">Best run</dt>
                <dd>
                  <span className="font-display text-4xl font-bold tabular-nums text-amber">{stats.best.score.toLocaleString()}</span>
                  <span className="mt-1 block text-sm text-soft">
                    {[
                      stats.best.category,
                      `${stats.best.words} ${stats.best.words === 1 ? "word" : "words"}`,
                      new Date(stats.best.playedAt).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </dd>
              </div>
            )}
          </dl>
          <div>
            <h3 className="text-sm text-muted">Best words</h3>
            {stats.bestWords.length > 0 ? (
              <ol className="mt-2 flex flex-wrap gap-2">
                {stats.bestWords.map((w) => (
                  <li key={w.word} className={`rounded-lg px-2.5 py-1 font-display text-sm font-bold ${TIER_CHIP[w.tier] ?? TIER_CHIP.common}`}>
                    {w.word} <span className="font-sans text-xs">+{w.points}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-1 text-soft">None yet</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
