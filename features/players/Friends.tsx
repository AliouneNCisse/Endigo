"use client";

import { useEffect, useState, type FormEvent } from "react";
import { addFriend, friendAnswer, loadFriends, subscribeFriends, type Friend } from "@/lib/friends";
import { PlayerDialog } from "./PlayerDialog";

/** The friends box on the account page: add someone, answer requests, and see how friends did today. */
export function Friends() {
  const [list, setList] = useState<Friend[] | "loading" | "failed">("loading");
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const load = () => void loadFriends().then(setList, () => setList("failed"));
    load();
    return subscribeFriends(load);
  }, []);

  const ask = async (who: string) => {
    setBusy(true);
    try {
      const answer = await addFriend(who);
      setNote(friendAnswer(answer, who));
      if (answer === "sent" || answer === "friends") setName("");
    } catch {
      setNote("That didn't work. Check your connection and try again.");
    }
    setBusy(false);
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) void ask(name.trim());
  };
  const people = (standing: Friend["standing"]) => (Array.isArray(list) ? list.filter((f) => f.standing === standing) : []);

  return (
    <section aria-labelledby="friends-title" className="flex flex-col gap-5 rounded-3xl border border-line bg-surface p-5 md:p-6">
      <div>
        <h2 id="friends-title" className="font-display text-xl font-bold">
          Friends
        </h2>
        <p className="text-sm text-muted">Friends can see each other&apos;s scores and stats.</p>
      </div>
      <form onSubmit={onSubmit} className="flex flex-col gap-2">
        <label htmlFor="friend-name" className="text-sm font-semibold text-soft">
          Add a friend by username
        </label>
        <div className="flex gap-2">
          <input
            id="friend-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={16}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-ink/50 px-3.5 text-base text-paper outline-none focus:border-amber"
          />
          <button type="submit" disabled={busy} className="h-12 rounded-xl bg-amber px-5 font-bold text-ink hover:brightness-105 disabled:opacity-60">
            Add
          </button>
        </div>
        <p role="status" className="text-sm text-amber empty:hidden">
          {note}
        </p>
      </form>

      {list === "failed" ? (
        <p className="text-soft">Your friends didn&apos;t load. Refresh the page to try again.</p>
      ) : list === "loading" ? (
        <p className="text-soft">Loading…</p>
      ) : (
        <>
          {people("received").length > 0 && (
            <div>
              <h3 className="text-sm text-muted">Want to be your friend</h3>
              <ul className="mt-1 divide-y divide-line">
                {people("received").map((f) => (
                  <li key={f.username} className="flex items-center gap-2 py-1.5">
                    <NameButton name={f.username} onOpen={setOpen} />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void ask(f.username)}
                      aria-label={`Accept ${f.username}`}
                      className="h-11 rounded-xl bg-amber px-4 text-sm font-bold text-ink hover:brightness-105 disabled:opacity-60"
                    >
                      Accept
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <div className="flex justify-between text-sm text-muted">
              <h3>Your friends</h3>
              {people("friends").length > 0 && <span>Today&apos;s daily</span>}
            </div>
            {people("friends").length === 0 ? (
              <p className="mt-1 text-soft">Nobody yet. Add someone by username, or tap a name on the leaderboard.</p>
            ) : (
              <ul className="mt-1 divide-y divide-line">
                {people("friends").map((f) => (
                  <li key={f.username} className="flex items-center gap-2 py-1.5">
                    <NameButton name={f.username} onOpen={setOpen} />
                    <span className="tabular-nums text-soft">{f.today === null ? "—" : f.today.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {people("sent").length > 0 && <Names title="Waiting for an answer" list={people("sent")} onOpen={setOpen} />}
          {people("blocked").length > 0 && <Names title="Blocked" list={people("blocked")} onOpen={setOpen} />}
        </>
      )}
      {open && <PlayerDialog name={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function NameButton({ name, onOpen }: { name: string; onOpen: (name: string) => void }) {
  return (
    <button type="button" onClick={() => onOpen(name)} aria-haspopup="dialog" className="min-h-11 min-w-0 flex-1 truncate text-left font-semibold underline-offset-4 hover:text-amber hover:underline">
      {name}
    </button>
  );
}

function Names({ title, list, onOpen }: { title: string; list: Friend[]; onOpen: (name: string) => void }) {
  return (
    <div>
      <h3 className="text-sm text-muted">{title}</h3>
      <ul className="mt-1 divide-y divide-line">
        {list.map((f) => (
          <li key={f.username} className="flex py-0.5">
            <NameButton name={f.username} onOpen={onOpen} />
          </li>
        ))}
      </ul>
    </div>
  );
}
