"use client";

import Link from "@/shared/Link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { decideName, loadOwnerStats, type OwnerStats } from "@/lib/ownerStats";
import { useAccount } from "@/shared/useAccount";

const REFRESH_MS = 30_000;

/** The owner's private page: who's playing, totals, reported names and recent problems. Nobody else gets any of it. */
export default function StatsPage() {
  const { status, userId } = useAccount();
  const [stats, setStats] = useState<OwnerStats | "loading" | "failed" | null>("loading");
  const [updated, setUpdated] = useState<Date | null>(null);
  const load = useCallback(
    () =>
      loadOwnerStats().then(
        (s) => {
          setStats(s);
          setUpdated(new Date());
        },
        // A missed refresh keeps the last numbers on screen.
        () => setStats((old) => (old === "loading" || old === null ? "failed" : old))
      ),
    []
  );
  useEffect(() => {
    if (!userId) return;
    void load();
    const id = setInterval(() => {
      if (!document.hidden) void load();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [userId, load]);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-5 py-6 md:py-10">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold md:text-3xl">Endigo stats</h1>
        <Link href="/" className="flex h-11 items-center rounded-xl border border-line px-4 text-sm font-bold hover:border-amber">
          Play
        </Link>
      </header>
      {status === "loading" || (status === "in" && stats === "loading") ? (
        <p role="status" className="text-soft">
          Loading…
        </p>
      ) : status !== "in" ? (
        <p className="text-soft">
          There&apos;s nothing to see here. If this is your page,{" "}
          <Link href="/account" className="font-semibold text-amber underline-offset-4 hover:underline">
            log in
          </Link>{" "}
          first.
        </p>
      ) : stats === "failed" || stats === "loading" ? (
        <p role="alert" className="text-soft">
          The numbers didn&apos;t load. Refresh the page to try again.
        </p>
      ) : stats === null ? (
        <p className="text-soft">There&apos;s nothing to see here.</p>
      ) : (
        <Numbers stats={stats} updated={updated} reload={load} />
      )}
    </main>
  );
}

function Numbers({ stats, updated, reload }: { stats: OwnerStats; updated: Date | null; reload: () => Promise<void> }) {
  const { now, totals, days } = stats;
  const playing = now.daily + now.infinite + now.round_table;
  const today = days[0];
  const since = totals.since && new Date(`${totals.since}T00:00`).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
  return (
    <>
      <Box title="Right now" note={updated && `Updated ${updated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}>
        <div className="grid grid-cols-2 gap-4">
          <Big label="Playing a round" value={playing} bright />
          <Big label="On the site" value={playing + now.looking} />
        </div>
        <p className="mt-3 text-sm text-soft">
          Daily {now.daily} · Infinite {now.infinite} · Round Table {now.round_table}
        </p>
      </Box>

      <Box title="Today" note="Starts at midnight UTC">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Big label="Plays" value={today.games} />
          <Big label="Players" value={today.players} />
          <Big label="First-time players" value={today.new_players} />
          <Big label="New accounts" value={stats.new_accounts} />
        </div>
      </Box>

      <Box title="All time" note={since && `Since ${since}`}>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          <Big label="Total plays" value={totals.games} />
          <Big label="Unique players" value={totals.players} />
          <Big label="Accounts" value={stats.accounts} />
        </div>
        <p className="mt-3 text-sm text-soft">
          Daily {totals.daily.toLocaleString()} · Infinite {totals.infinite.toLocaleString()} · Round Table {totals.round_table.toLocaleString()}
        </p>
        <p className="mt-1 text-sm text-muted">Plays are finished games. A player is a browser, so a phone and a laptop count as two.</p>
      </Box>

      <Reports list={stats.reports} reload={reload} />
      <Days days={days} />

      <Box title="Problems in the last 7 days">
        {stats.problems.length === 0 ? (
          <p className="text-soft">None. Nothing broke for anyone.</p>
        ) : (
          <ul className="divide-y divide-line">
            {stats.problems.map((p) => (
              <li key={p.message + p.place} className="py-2.5 text-sm">
                <p className="break-words">{p.message}</p>
                <p className="break-words text-muted">
                  {p.total.toLocaleString()} {p.total === 1 ? "time" : "times"} · {p.place}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Box>
    </>
  );
}

/** Reported names, each waiting for a decision. Renaming asks once more. */
function Reports({ list, reload }: { list: OwnerStats["reports"]; reload: () => Promise<void> }) {
  const [sure, setSure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const decide = async (name: string, keep: boolean) => {
    setBusy(true);
    setProblem(false);
    try {
      await decideName(name, keep);
      await reload();
    } catch {
      setProblem(true);
    }
    setSure(null);
    setBusy(false);
  };
  const quiet = "h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:border-amber disabled:opacity-60";
  return (
    <Box title="Reported names">
      {list.length === 0 ? (
        <p className="text-soft">No names are waiting.</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((r) => (
            <li key={r.username} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-24 flex-1">
                <b className="break-all">{r.username}</b>
                <span className="block text-sm text-muted">
                  {r.reports} {r.reports === 1 ? "report" : "reports"}
                </span>
              </span>
              <button type="button" disabled={busy} onClick={() => (sure === r.username ? setSure(null) : void decide(r.username, true))} className={quiet}>
                {sure === r.username ? "Cancel" : "Keep"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => (sure === r.username ? void decide(r.username, false) : setSure(r.username))}
                className={sure === r.username ? "h-11 rounded-xl bg-amber px-4 text-sm font-bold text-ink disabled:opacity-60" : quiet}
              >
                {sure === r.username ? "Yes, rename" : "Rename"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p role="alert" className="mt-2 text-sm text-[#FF8A8A]">
          That didn&apos;t work. Try again.
        </p>
      )}
    </Box>
  );
}

/** Plays and players for each of the last 30 days, from the first day there's anything to show. */
function Days({ days }: { days: OwnerStats["days"] }) {
  const first = days.findLastIndex((d) => d.games > 0 || d.players > 0);
  const shown = days.slice(0, Math.max(first, 0) + 1);
  const most = Math.max(1, ...shown.map((d) => d.games));
  return (
    <Box title="Day by day" note="Last 30 days, UTC">
      <table className="w-full text-sm">
        <thead className="text-left text-muted">
          <tr>
            <th className="w-16 pb-2 font-normal">Day</th>
            <th className="pb-2 font-normal">Plays</th>
            <th className="w-16 pb-2 text-right font-normal">Players</th>
            <th className="w-16 pb-2 text-right font-normal">New</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {shown.map((d) => (
            <tr key={d.day}>
              <th className="py-1 text-left font-normal text-soft">{new Date(`${d.day}T00:00`).toLocaleDateString([], { month: "short", day: "numeric" })}</th>
              <td className="py-1">
                <span className="flex items-center gap-2">
                  {/* leaves room for the number after the longest bar */}
                  <span aria-hidden="true" className="h-3 rounded-r bg-amber" style={{ width: `calc((100% - 3.5rem) * ${d.games / most})` }} />
                  {d.games.toLocaleString()}
                </span>
              </td>
              <td className="py-1 text-right">{d.players.toLocaleString()}</td>
              <td className="py-1 text-right">{d.new_players.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Box>
  );
}

function Box({ title, note, children }: { title: string; note?: string | null; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-line bg-surface p-5 md:p-6">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-bold">{title}</h2>
        {note && <span className="text-right text-xs text-muted">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function Big({ label, value, bright = false }: { label: string; value: number; bright?: boolean }) {
  return (
    <div>
      <div className={`font-display text-4xl font-bold tabular-nums ${bright ? "text-amber" : ""}`}>{value.toLocaleString()}</div>
      <div className="text-sm text-muted">{label}</div>
    </div>
  );
}
