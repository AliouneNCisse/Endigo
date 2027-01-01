"use client";

import { type FormEvent, useState } from "react";
import { MAX_PARTY } from "./rules";
import type { RoundTable } from "./roundTable";
import { LIVE } from "./live";

/** The box on the left: make a party or join one, and once in one, its members and code. */
export function PartyPanel({
  me,
  rt,
  locked,
  nameIssue,
}: {
  me: { id: string; name: string };
  rt: RoundTable;
  locked: boolean;
  nameIssue: string | null;
}) {
  const { party, partyError } = rt;
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!party) return;
    try {
      await navigator.clipboard.writeText(party.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the code is on screen to read out.
    }
  };
  const onJoin = (e: FormEvent) => {
    e.preventDefault();
    rt.joinParty(code);
  };

  return (
    <aside className="w-full rounded-2xl border border-line bg-surface/90 p-4 text-left md:sticky md:top-6" aria-label="Party">
      {party ? (
        <>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Party</h2>
            <span className="text-xs text-muted">
              {party.members.length}/{MAX_PARTY}
            </span>
          </div>
          <p className="mt-3 text-xs font-bold uppercase tracking-wider text-muted">Party code</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="flex-1 rounded-xl border-2 border-dashed border-amber/70 px-3 py-2 text-center font-display text-2xl font-bold tracking-[0.25em] text-amber">
              {party.code}
            </span>
            <button
              type="button"
              onClick={copy}
              className="h-11 rounded-xl border border-line px-3 text-sm font-semibold hover:border-amber"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-1.5 text-xs text-muted">
            {LIVE ? "Friends enter this code under “Join a party”." : "Open Round Table in another tab and join with this code."}
          </p>

          <ul className="mt-4 flex flex-col gap-1.5">
            {Array.from({ length: MAX_PARTY }, (_, i) => party.members[i]).map((m, i) =>
              m ? (
                <li key={m.id} className="flex items-center gap-2 rounded-xl border border-line bg-ink/40 px-3 py-2 text-sm">
                  <span className="truncate font-semibold">{m.name}</span>
                  {m.id === party.leaderId && (
                    <span className="text-xs text-amber" title="Party leader">
                      👑 leader
                    </span>
                  )}
                  {m.id === me.id && <span className="ml-auto text-xs text-muted">you</span>}
                </li>
              ) : (
                <li key={`open-${i}`} className="rounded-xl border border-dashed border-line px-3 py-2 text-sm text-muted">
                  Open seat
                </li>
              )
            )}
          </ul>
          <button
            type="button"
            onClick={rt.leaveParty}
            disabled={locked}
            className="mt-4 h-10 w-full rounded-xl border border-line text-sm font-semibold text-soft hover:border-[#FF8A8A] hover:text-paper disabled:opacity-50"
          >
            Leave party
          </button>
        </>
      ) : (
        <>
          <h2 className="font-display text-lg font-bold">Play with friends</h2>
          <p className="mt-1 text-sm text-soft">Make a party of up to {MAX_PARTY} and queue together.</p>
          <button
            type="button"
            onClick={rt.createParty}
            disabled={locked || nameIssue !== null}
            className="mt-3 h-11 w-full rounded-xl bg-amber font-bold text-ink hover:brightness-105 disabled:opacity-50"
          >
            Create party
          </button>
          <form onSubmit={onJoin} className="mt-4">
            <label className="text-xs font-bold uppercase tracking-wider text-muted" htmlFor="party-code">
              Join a party
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="party-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
                placeholder="CODE"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="h-11 w-full min-w-0 rounded-xl border border-line bg-ink/40 px-3 font-display text-lg font-bold tracking-[0.2em] text-paper outline-none focus:border-amber"
              />
              <button
                type="submit"
                disabled={locked || code.length !== 6 || nameIssue !== null}
                className="h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:border-amber disabled:opacity-50"
              >
                Join
              </button>
            </div>
          </form>
        </>
      )}
      {partyError && (
        <p className="mt-3 text-sm text-[#FF8A8A]" role="alert">
          {partyError}
        </p>
      )}
    </aside>
  );
}
