"use client";

import Link from "@/shared/Link";
import { useEffect, useState } from "react";
import { Background } from "@/shared/Background";
import { AccountButton } from "@/shared/AccountButton";
import { GameModesButton } from "@/shared/GameModes";
import { SettingsButtons } from "@/shared/SettingsMenu";
import { randomMatchBackground } from "@/lib/backgrounds";
import { CHAIN_SECONDS } from "@/lib/gameLength";
import { setPlayerName } from "@/lib/player";
import { nameProblem } from "@/lib/nameFilter";
import { nowPlaying } from "@/lib/usage";
import { recordResult } from "@/lib/results";
import { useAccount } from "@/shared/useAccount";
import { isBotLikeName } from "./rules";
import { useLocalMatch } from "./useLocalMatch";
import { useMatchSocket } from "./useMatchSocket";
import { matchResult } from "./matchResult";
import { LIVE } from "./live";
import { Match } from "./Match";
import { PartyPanel } from "./PartyPanel";
import { useTicker } from "./useTicker";

const useMatch = LIVE ? useMatchSocket : useLocalMatch;

/** The top bar. During a game the mode switcher is locked until the game is over. */
function Header({ locked }: { locked: boolean }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-8">
        <div className="font-display text-base min-[380px]:text-xl font-bold tracking-[0.06em] md:text-2xl">
          <span className="hidden min-[480px]:inline">ENDIGO </span>
          <span className="font-medium text-muted">Round Table</span>
        </div>
        <div className="flex items-center gap-2">
          <GameModesButton current="mode2" locked={locked} />
          <AccountButton locked={locked} />
          <SettingsButtons />
        </div>
      </div>
    </header>
  );
}

/** While a game is on, closing or reloading the tab asks first (a bot takes your seat if you go). */
function useLeaveWarning(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [on]);
}

export function Lobby({ me }: { me: { id: string; name: string } }) {
  const rt = useMatch(me);
  const { status, view, rejected, offset, party, submit, skip } = rt;
  const nameIssue = isBotLikeName(me.name) ? "That name is saved for bots" : nameProblem(me.name);
  const account = useAccount();
  // The game's over: add it to the player's stats (only the first time it's seen).
  const finished = view?.phase === "done" ? view : null;
  useEffect(() => {
    if (finished) recordResult(matchResult(finished, me.id));
  }, [finished, me.id]);
  const isLeader = !party || party.leaderId === me.id;
  const leaderName = party?.members.find((m) => m.id === party.leaderId)?.name;
  // A fresh random background each time you queue; in a game, the game's own background.
  const [lobbyBackground, setLobbyBackground] = useState(() => randomMatchBackground());
  const play = () => {
    setLobbyBackground((last) => randomMatchBackground(Math.random, last));
    rt.play();
  };
  const inGame = status.stage === "match" && view;
  // From queueing until the podium, you're committed to this game.
  const locked = status.stage === "queue" || (status.stage === "match" && view?.phase !== "done");
  const playing = status.stage === "match" && view !== null && view.phase !== "done";
  useLeaveWarning(playing);
  useEffect(() => {
    if (!playing) return;
    nowPlaying("round_table");
    return () => nowPlaying(null);
  }, [playing]);
  const mood = !inGame ? "full" : view.phase === "done" ? "finale" : "calm";
  const background = <Background id={inGame ? view.background : lobbyBackground} mood={mood} />;

  if (inGame) {
    return (
      <>
        <Header locked={locked} />
        {background}
        <Match
          me={me.id}
          view={view}
          offset={offset}
          rejected={rejected}
          submit={submit}
          skip={skip}
          back={rt.back}
          abandon={rt.abandon}
          canStart={isLeader}
          onAgain={play}
          onLeave={rt.backToLobby}
        />
      </>
    );
  }

  const idle = status.stage === "idle" || status.stage === "offline";
  return (
    <>
      <Header locked={locked} />
      {background}
      <main className="mx-auto grid w-full max-w-5xl flex-1 items-start gap-6 px-5 py-8 md:grid-cols-[18rem_1fr] md:py-10">
        <PartyPanel me={me} rt={rt} locked={!idle} nameIssue={nameIssue} />

        <section className="flex flex-col items-center text-center">
          <p className="text-sm text-muted">
            {LIVE
              ? "4 players · 5 quick rounds, then a chain race"
              : "Practice · bots fill the empty seats · 5 quick rounds, then a chain race"}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold leading-tight md:text-5xl">Round Table</h1>

          {idle ? (
            <>
              <ul className="mt-6 grid w-full max-w-xl gap-2 text-left text-sm text-soft">
                <li className="rounded-2xl border border-line bg-surface p-4">
                  <b className="text-paper">Phase 1 · 5 rounds.</b> Everyone gets the same category and word. Take turns left to
                  right: 15 seconds to answer with a word starting with its last letter. No word can be used twice.
                </li>
                <li className="rounded-2xl border border-line bg-surface p-4">
                  <b className="text-paper">Phase 2 · chain race.</b> 10 seconds to read a category and word, then {CHAIN_SECONDS} seconds
                  to build the longest chain you can, all at once.
                </li>
                <li className="rounded-2xl border border-line bg-surface p-4">
                  <b className="text-paper">Better words score more.</b> Longer, rarer words earn more points. 3 skips each (−100,
                  −150, −250). Highest total takes the top of the podium.
                </li>
                {LIVE ? (
                  <li className="rounded-2xl border border-line bg-surface p-4">
                    <b className="text-paper">No one around?</b> If your table isn&apos;t full after a minute, bots (🤖 Bot1,
                    Bot2…) take the empty seats.
                  </li>
                ) : (
                  <li className="rounded-2xl border border-line bg-surface p-4">
                    <b className="text-paper">Practice mode.</b> Play solo against 3 bots (🤖), or make a party and have friends
                    join from other tabs of this browser. Matches against strangers are coming soon.
                  </li>
                )}
              </ul>
              <label className="mt-6 flex w-full max-w-xs flex-col gap-1 text-left text-sm text-soft">
                Your name
                <input
                  value={me.name}
                  onChange={(e) => setPlayerName(e.target.value)}
                  maxLength={16}
                  readOnly={account.status === "in" && account.username !== null}
                  aria-invalid={nameIssue !== null}
                  aria-describedby="name-issue"
                  className={`h-11 rounded-xl border bg-surface px-3 text-base text-paper outline-none ${nameIssue ? "border-[#FF8A8A]" : "border-line focus:border-amber"}`}
                />
                {account.status === "in" && account.username && !nameIssue && <span className="text-muted">Your account username</span>}
                {nameIssue && (
                  <span id="name-issue" className="text-sm text-[#FF8A8A]" role="alert">
                    {nameIssue}
                  </span>
                )}
              </label>
              {status.stage === "offline" && <p className="mt-4 text-sm text-[#FF8A8A]">{status.message} Try again in a moment.</p>}
              {isLeader ? (
                <button
                  type="button"
                  onClick={play}
                  disabled={nameIssue !== null}
                  className="mt-6 h-14 rounded-2xl bg-amber px-12 text-lg font-bold text-ink hover:brightness-105 disabled:opacity-50"
                >
                  {party
                    ? LIVE
                      ? `Find a game for ${party.members.length}`
                      : `Start with ${party.members.length} ${party.members.length === 1 ? "player" : "players"}`
                    : LIVE
                      ? "Find a game"
                      : "Play vs bots"}
                </button>
              ) : (
                <p className="mt-6 rounded-2xl border border-line bg-surface px-6 py-4 text-soft" role="status">
                  Waiting for <b className="text-paper">{leaderName}</b> to start the game…
                </p>
              )}
              <Link href="/" className="mt-3 text-sm text-muted underline-offset-4 hover:underline">
                Back to the Daily Challenge
              </Link>
              <Link href="/privacy" className="mt-1 px-3 py-1 text-xs text-muted underline-offset-4 hover:underline">
                Privacy
              </Link>
            </>
          ) : status.stage === "queue" ? (
            <div className="mt-10 flex flex-col items-center gap-4">
              <div className="flex gap-3" aria-hidden="true">
                {Array.from({ length: status.needed }, (_, i) => (
                  <span
                    key={i}
                    className={`h-12 w-12 rounded-full border-2 ${i < status.waiting ? "border-amber bg-amber/20" : "animate-pulse border-line"}`}
                  />
                ))}
              </div>
              <p className="text-lg font-bold" role="status">
                Finding players… {status.waiting} of {status.needed}
              </p>
              {status.botsAt !== null && <BotCountdown at={status.botsAt} />}
              <button
                type="button"
                onClick={isLeader ? rt.cancel : rt.leaveParty}
                className="text-sm text-muted underline-offset-4 hover:underline"
              >
                {isLeader ? "Cancel" : "Leave party"}
              </button>
            </div>
          ) : (
            <div className="mt-10 flex flex-col items-center gap-4">
              <p className="text-muted">Joining your game…</p>
              <button type="button" onClick={rt.abandon} className="text-sm text-muted underline-offset-4 hover:underline">
                Leave
              </button>
            </div>
          )}
        </section>
      </main>
    </>
  );
}

function BotCountdown({ at }: { at: number }) {
  useTicker(true);
  // eslint-disable-next-line react-hooks/purity -- the countdown is meant to follow the clock
  const secs = Math.max(0, Math.ceil((at - Date.now()) / 1000));
  return (
    <p className="text-sm text-muted">
      {secs > 0 ? `Bots fill the empty seats in 0:${String(secs).padStart(2, "0")}` : "Bringing in bots…"}
    </p>
  );
}
