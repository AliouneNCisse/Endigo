"use client";

import Link from "@/shared/Link";
import { useEffect, useState } from "react";
import { askToJoin } from "@/lib/guestDaily";
import { loadBoard, showOnBoard, type Board } from "@/lib/leaderboard";
import { PlayerDialog } from "@/features/players/PlayerDialog";
import { useAccount } from "@/shared/useAccount";

/** Today's best scores, each checked by the server. Shows nothing if the leaderboard isn't set up. */
export function Leaderboard({ puzzleNumber }: { puzzleNumber: number }) {
  const { userId, status } = useAccount();
  const [board, setBoard] = useState<Board | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  /** The player whose profile is open. */
  const [open, setOpen] = useState<string | null>(null);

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
  const { rows, shown, waiting } = board;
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
              <button
                type="button"
                onClick={() => setOpen(r.username)}
                aria-haspopup="dialog"
                className="-my-1.5 min-h-11 min-w-0 flex-1 truncate text-left underline-offset-4 hover:underline"
              >
                {r.username}
              </button>
              <span className="shrink-0 tabular-nums">{r.score.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-3 text-sm text-muted">
        {shown === null ? (
          <>
            <p>
              {waiting && <b className="font-semibold text-paper">Your score is ready. Log in today and it still counts. </b>}
              If you join, everyone can see your username and daily scores.
            </p>
            <Link
              href="/account"
              // They've read what joining shows, so they join as soon as they're logged in.
              onClick={() => askToJoin(true)}
              className="mt-3 flex h-11 w-full items-center justify-center rounded-xl border border-amber text-sm font-semibold text-amber hover:bg-amber hover:text-ink"
            >
              Log in and join the leaderboard
            </Link>
          </>
        ) : (
          <>
            <p>
              {!shown
                ? "You're not on it. If you join, everyone can see your username and daily scores."
                : rows.some((r) => r.you)
                  ? "Everyone can see your username and daily scores."
                  : "Today's score isn't on it. A round counts if you finish it in one go, with a connection."}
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
      {open && <PlayerDialog name={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
