"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Background } from "@/shared/Background";
import { AccountButton, SaveNote } from "@/shared/AccountButton";
import { GameModesButton } from "@/shared/GameModes";
import { SettingsButtons } from "@/shared/SettingsMenu";
import { randomMatchBackground } from "@/lib/backgrounds";
import { CHAIN_SECONDS } from "@/lib/gameLength";
import { holidayFor } from "@/lib/season";
import { getPlayer, setPlayerName, subscribePlayer } from "@/lib/player";
import { nameProblem } from "@/lib/nameFilter";
import { TIER_CHIP } from "@/features/game/tiers";
import { AFK_TURNS, CHAIN_MS, MAX_PARTY, ROUNDS, SKIP_COSTS, isBotLikeName, standings, type MatchView } from "./rules";
import type { RoundTable } from "./roundTable";
import { useLocalMatch } from "./useLocalMatch";
import { useMatchSocket } from "./useMatchSocket";
import { matchResult } from "./matchResult";
import { recordResult } from "@/lib/results";
import { useAccount } from "@/shared/useAccount";

/**
 * Live online games need the game server (party/README.md). Until it's switched on with
 * NEXT_PUBLIC_ROUND_TABLE_LIVE=1, Round Table runs as practice games against bots, right in the
 * browser, so it can be played and tested with no server.
 */
const LIVE = process.env.NEXT_PUBLIC_ROUND_TABLE_LIVE === "1";
const useMatch = LIVE ? useMatchSocket : useLocalMatch;

/**
 * Round Table, the multiplayer mode: 4-player games, each on a random background (never the
 * Daily Challenge's campfire). See features/match/rules.ts for the rules.
 */
export default function MatchGame() {
  const me = useSyncExternalStore(subscribePlayer, getPlayer, () => null);
  const holiday = useSyncExternalStore(noop, holidayNow, () => null);
  if (!me || holiday === null) return <div className="flex flex-1 items-center justify-center text-muted">Loading…</div>;
  return <Lobby me={me} holiday={holiday} />;
}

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

const noop = () => () => {};
const holidayNow = () => holidayFor(new Date());

function Lobby({ me, holiday }: { me: { id: string; name: string }; holiday: boolean }) {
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
  useLeaveWarning(status.stage === "match" && view !== null && view.phase !== "done");
  const background = <Background id={inGame ? view.background : lobbyBackground} holiday={holiday} />;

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

/** The box on the left: make a party or join one, and once in one, its members and code. */
function PartyPanel({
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

/** A player's name, with 🤖 for bots so nobody mistakes them for a person. */
function Name({ p }: { p?: { name: string; bot?: boolean } }) {
  if (!p) return null;
  return (
    <>
      {p.name}
      {p.bot && (
        <span className="ml-1" role="img" aria-label="bot">
          🤖
        </span>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ match */

function useTicker(on: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setTick((t) => t + 1), 100);
    return () => clearInterval(id);
  }, [on]);
}

function Match({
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

type SkipButton = { used: number; onSkip: () => void };

function WordInput({
  letter,
  rejected,
  submit,
  skip,
  label,
}: {
  letter: string;
  rejected: { message: string; at: number } | null;
  submit: (w: string) => void;
  skip: SkipButton;
  label: string;
}) {
  const left = SKIP_COSTS.length - skip.used;
  const cost = left > 0 ? SKIP_COSTS[skip.used] : null;
  const [rest, setRest] = useState("");
  const [sentAt, setSentAt] = useState(0);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!rest.trim()) return;
    submit(letter + rest.trim());
    setSentAt(Date.now());
    setRest("");
  };
  const showRejected = rejected && rejected.at >= sentAt;
  return (
    <form onSubmit={onSubmit} className="mt-5 flex w-full max-w-sm flex-col items-center gap-2">
      <p className="text-sm font-bold text-amber">{label}</p>
      <div className="flex w-full items-center gap-2">
        <div className="flex h-12 flex-1 items-center rounded-xl border-2 border-amber bg-surface px-3 font-display text-xl font-bold tracking-[0.08em]">
          <span className="text-amber">{letter}</span>
          <input
            autoFocus
            value={rest}
            onChange={(e) => setRest(e.target.value.replace(/[^a-z]/gi, "").toUpperCase())}
            aria-label={`Word starting with ${letter}`}
            className="w-full bg-transparent text-paper outline-none"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </div>
        <button type="submit" className="h-12 rounded-xl bg-amber px-5 font-bold text-ink">
          Enter
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          setSentAt(Date.now());
          skip.onSkip();
        }}
        disabled={cost === null}
        className="h-9 rounded-lg border border-line px-3 text-sm font-semibold text-soft hover:border-amber hover:text-paper disabled:opacity-50 disabled:hover:border-line"
      >
        {cost === null ? "No skips left" : `Skip letter (−${cost} pts) · ${left} left`}
      </button>
      {showRejected && (
        <p className="text-sm text-[#FF8A8A]" role="alert">
          {rejected.message}
        </p>
      )}
    </form>
  );
}

/** A red label for players who are AFK or have abandoned the game. */
function StatusTag({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-md bg-[#FF5C5C]/15 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-[#FF8A8A]">{children}</span>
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

/* ----------------------------------------------------------------- podium */

function Podium({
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
