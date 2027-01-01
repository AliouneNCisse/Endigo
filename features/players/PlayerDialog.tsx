"use client";

import Link from "@/shared/Link";
import { useCallback, useEffect, useState } from "react";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { actOn, addFriend, friendAnswer, loadPlayer, type PlayerAction, type PlayerProfile } from "@/lib/friends";
import { Dialog } from "@/shared/Dialog";
import { useAccount } from "@/shared/useAccount";

const MODE_NAMES = { daily: "Daily Challenge", infinite: "Infinite", round_table: "Round Table" };

const MAIN = "h-12 w-full rounded-xl bg-amber font-bold text-ink hover:brightness-105 disabled:opacity-60";
const QUIET = "h-11 flex-1 rounded-xl border border-line px-3 text-sm font-semibold text-soft hover:border-amber hover:text-paper disabled:opacity-60";

/** Another player: what they let you see, and adding, blocking or reporting them. */
export function PlayerDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const { status } = useAccount();
  const [player, setPlayer] = useState<PlayerProfile | "loading" | "failed" | null>("loading");
  const load = useCallback(() => loadPlayer(name).then(setPlayer, () => setPlayer("failed")), [name]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Dialog title={name} onClose={onClose}>
      {player === "loading" ? (
        <p role="status" className="py-6 text-center text-soft">
          Loading…
        </p>
      ) : player === "failed" ? (
        <p role="alert" className="py-4 text-soft">
          This profile didn&apos;t load. Close it and try again.
        </p>
      ) : !player ? (
        <p className="py-4 text-soft">There&apos;s no profile to show for {name}.</p>
      ) : (
        <>
          <Scores player={player} />
          {player.standing === "self" ? (
            <Link href="/account" className="flex h-11 items-center justify-center rounded-xl border border-line text-sm font-semibold hover:border-amber">
              This is you. Go to your account
            </Link>
          ) : status === "in" ? (
            <Actions player={player} reload={load} />
          ) : (
            <p className="text-sm text-soft">
              <Link href="/account" className="font-semibold text-amber underline-offset-4 hover:underline">
                Log in
              </Link>{" "}
              to add {player.username} as a friend or report the name. You can also report it to{" "}
              <a href={`mailto:${SUPPORT_EMAIL}?subject=Report%20a%20username`} className="text-amber underline-offset-4 hover:underline">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}

function Scores({ player }: { player: PlayerProfile }) {
  const { daily, modes, joined, standing } = player;
  const games = modes?.filter((m) => m.mode !== "daily") ?? [];
  return (
    <div className="flex flex-col gap-4">
      <p className="-mt-3 text-sm text-muted">
        Playing since {new Date(joined).toLocaleDateString([], { month: "long", year: "numeric" })}
        {standing === "friends" && " · Friend"}
      </p>
      {daily ? (
        <div className="rounded-2xl border border-line bg-ink/40 p-4">
          <h3 className="font-semibold">Daily Challenge</h3>
          {daily.played === 0 ? (
            <p className="mt-1 text-sm text-soft">No checked scores yet</p>
          ) : (
            <dl className="mt-3 grid grid-cols-3 gap-2">
              <Number label="Today" value={daily.today} />
              <Number label="Best" value={daily.best} />
              <Number label="Average" value={daily.average} />
            </dl>
          )}
        </div>
      ) : (
        <p className="text-sm text-soft">Add {player.username} as a friend to see each other&apos;s scores.</p>
      )}
      {games.map((m) => (
        <div key={m.mode} className="rounded-2xl border border-line bg-ink/40 p-4">
          <h3 className="font-semibold">{MODE_NAMES[m.mode]}</h3>
          <dl className="mt-3 grid grid-cols-3 gap-2">
            <Number label={m.games === 1 ? "Game" : "Games"} value={m.games} />
            <Number label="Best" value={m.best} />
            {m.mode === "round_table" ? <Number label="Won" value={m.wins} /> : <Number label="Average" value={m.average} />}
          </dl>
        </div>
      ))}
    </div>
  );
}

function Number({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="truncate font-display text-2xl font-bold tabular-nums">{value === null ? "—" : value.toLocaleString()}</dd>
    </div>
  );
}

function Actions({ player, reload }: { player: PlayerProfile; reload: () => Promise<void> }) {
  const { username, standing } = player;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  /** The one that needs a second tap. */
  const [sure, setSure] = useState<PlayerAction | null>(null);

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setSure(null);
    try {
      setNote(await work());
      await reload();
    } catch {
      setNote("That didn't work. Check your connection and try again.");
    }
    setBusy(false);
  };
  const act = (action: PlayerAction, done: string) =>
    run(async () => {
      await actOn(action, username);
      return done;
    });
  const add = () => run(async () => friendAnswer(await addFriend(username), username));

  return (
    <div className="flex flex-col gap-3">
      {sure ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber p-4">
          <p className="text-sm">
            {sure === "block_player"
              ? `Block ${username}? You won't be friends, and they won't be able to open your profile or ask again. They aren't told.`
              : sure === "report_name"
                ? `Report "${username}" as an inappropriate name? A person will look at it. ${username} isn't told.`
                : `Remove ${username} from your friends? They aren't told.`}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setSure(null)} className={QUIET}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                act(sure, sure === "block_player" ? `${username} is blocked` : sure === "report_name" ? "Thanks. We'll take a look at that name." : `${username} isn't your friend any more`)
              }
              className="h-11 flex-1 rounded-xl bg-amber px-3 text-sm font-bold text-ink hover:brightness-105"
            >
              {sure === "block_player" ? "Block" : sure === "report_name" ? "Report" : "Remove"}
            </button>
          </div>
        </div>
      ) : (
        <>
          {standing === "none" && (
            <button type="button" onClick={add} disabled={busy} className={MAIN}>
              Add friend
            </button>
          )}
          {standing === "received" && (
            <button type="button" onClick={add} disabled={busy} className={MAIN}>
              Accept friend request
            </button>
          )}
          {standing === "blocked" && (
            <button type="button" onClick={() => act("unblock_player", `${username} is unblocked`)} disabled={busy} className={MAIN}>
              Unblock
            </button>
          )}
          <div className="flex flex-wrap gap-2">
            {standing === "friends" && (
              <button type="button" onClick={() => setSure("remove_friend")} disabled={busy} className={QUIET}>
                Remove friend
              </button>
            )}
            {standing === "sent" && (
              <button type="button" onClick={() => act("remove_friend", "Request taken back")} disabled={busy} className={QUIET}>
                Take back request
              </button>
            )}
            {standing === "received" && (
              <button type="button" onClick={() => act("remove_friend", "Request turned down")} disabled={busy} className={QUIET}>
                Decline
              </button>
            )}
            {standing !== "blocked" && (
              <button type="button" onClick={() => setSure("block_player")} disabled={busy} className={QUIET}>
                Block
              </button>
            )}
            <button type="button" onClick={() => setSure("report_name")} disabled={busy} className={QUIET}>
              Report name
            </button>
          </div>
        </>
      )}
      <p role="status" className="text-sm text-amber empty:hidden">
        {note}
      </p>
    </div>
  );
}
