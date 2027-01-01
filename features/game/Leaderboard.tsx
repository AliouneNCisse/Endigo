"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadBoard, showOnBoard, type Board } from "@/lib/leaderboard";
import { useAccount } from "@/shared/useAccount";

/** Today's best scores, each checked by the server. Shows nothing if the leaderboard isn't set up. */
export function Leaderboard({ puzzleNumber }: { puzzleNumber: number }) {
  const { userId, status } = useAccount();
  const [board, setBoard] = useState<Board | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === "loading" || status === "off") return;
    let stopped = false;
    void loadBoard(puzzleNumber).then((b) => {
      if (stopped) return;
      setBoard(b);
      setBusy(false);
    });
    return () => {
      stopped = true;
    };
  }, [puzzleNumber, status, userId, version]);

  if (!board) return null;
  const { rows, shown } = board;
  const change = async () => {
    setBusy(true);
    if (await showOnBoard(!shown)) setVersion((v) => v + 1);
    else setBusy(false);
  };

  return (
    <section aria-labelledby="leaderboard-title" className="rounded-2xl border border-line bg-surface p-4">
      <h2 id="leaderboard-title" className="font-display text-lg font-bold">
        Today&apos;s leaderboard
      </h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-soft">Nobody&apos;s on it yet. Be the first!</p>
      ) : (
        <ol className="mt-3 flex max-h-72 flex-col gap-1 overflow-y-auto" tabIndex={0} aria-label="Scores">
          {rows.map((r) => (
            <li
              key={r.username}
              aria-current={r.you || undefined}
              className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${r.you ? "bg-amber font-bold text-ink" : "text-soft"}`}
            >
              <span className="w-7 shrink-0 text-right tabular-nums">{r.place}</span>
              <span className="min-w-0 flex-1 truncate">{r.username}</span>
              <span className="shrink-0 tabular-nums">{r.score.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-3 text-sm text-muted">
        {shown === null ? (
          <p>
            <Link href="/account" className="text-amber underline-offset-4 hover:underline">
              Log in
            </Link>{" "}
            before you play to get your score on it.
          </p>
        ) : (
          <>
            <p>
              {!shown
                ? "You're not on it. If you join, everyone can see your username and daily scores."
                : rows.some((r) => r.you)
                  ? "Everyone can see your username and daily scores."
                  : "Today's score isn't on it. Be logged in before you start, and finish in one go."}
            </p>
            <button
              type="button"
              onClick={change}
              disabled={busy}
              className={`mt-3 h-11 w-full rounded-xl border text-sm font-semibold disabled:opacity-50 ${
                shown ? "border-line text-muted hover:text-paper" : "border-amber text-amber hover:bg-amber hover:text-ink"
              }`}
            >
              {shown ? "Take me off the leaderboard" : "Join the leaderboard"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
