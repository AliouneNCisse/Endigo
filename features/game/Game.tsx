"use client";

import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { getCategory } from "@/features/categories";
import { puzzleNumberFor } from "@/lib/daily";
import { getDayOffset, subscribeDayOffset } from "@/lib/devDay";
import { DevTools } from "@/shared/DevTools";
import { Background } from "@/shared/Background";
import { Wendy } from "@/shared/Wendy";
import { recordResult } from "@/lib/results";
import { DAILY_BACKGROUND, backgroundName, type BackgroundId } from "@/lib/backgrounds";
import { createReducer, initialState, totalScore } from "./reducer";
import { DAILY_RUN, INFINITE_RUN, clearRun, loadRun, saveRun } from "@/lib/savedRun";
import { revealMsFor } from "@/lib/settings";
import { getHolidayOverride, holidayFor, subscribeHoliday } from "@/lib/season";
import { playErrorSound, playTick, playWordSound, vibrate } from "@/lib/sound";
import { useSettings } from "@/shared/useSettings";
import { puzzleFor, type Puzzle } from "./puzzles";
import { Header } from "./parts";
import { StartScreen } from "./StartScreen";
import { RevealScreen } from "./RevealScreen";
import { PlayScreen } from "./PlayScreen";
import { ResultsScreen } from "./ResultsScreen";

export type { Puzzle } from "./puzzles";

/** Puzzle count used by Test mode's "Random day" (any jump gives a new random puzzle). */
const TEST_MODE_RANGE = 365;

/**
 * Picks today's puzzle in the browser (0 while rendering on the server).
 * In test mode, the day offset lets you jump ahead to other puzzles.
 */
export default function Game() {
  const puzzleNumber = useSyncExternalStore(
    subscribeDayOffset,
    () => Math.max(1, puzzleNumberFor(new Date()) + getDayOffset()),
    () => 0
  );
  const [round, setRound] = useState(0);
  const puzzle = useMemo(() => (puzzleNumber === 0 ? null : puzzleFor(puzzleNumber)), [puzzleNumber]);

  if (!puzzle) {
    return <div className="flex flex-1 items-center justify-center text-muted">Loading…</div>;
  }

  return (
    <ChainGame
      key={`${puzzleNumber}-${round}`}
      mode="daily"
      puzzleNumber={puzzleNumber}
      puzzle={puzzle}
      background={DAILY_BACKGROUND}
      onPlayAgain={() => setRound((r) => r + 1)}
    />
  );
}

type ChainGameProps = {
  puzzle: Puzzle;
  background: BackgroundId;
  onPlayAgain: () => void;
  /** Skip the start screen and go straight to the countdown. */
  startNow?: boolean;
} & ({ mode: "daily"; puzzleNumber: number } | { mode: "infinite"; runId: string });

/** One 60-second round, from the start screen to the results. The Daily Challenge and Infinite both use it. */
export function ChainGame(props: ChainGameProps) {
  const { mode, puzzle, background, onPlayAgain, startNow = false } = props;
  /** The daily puzzle's number, or null in Infinite. */
  const puzzleNumber = props.mode === "daily" ? props.puzzleNumber : null;
  const runId = props.mode === "daily" ? props.puzzleNumber : props.runId;
  const slot = mode === "daily" ? DAILY_RUN : INFINITE_RUN;
  const category = getCategory(puzzle.category);
  // Dec 1 – Jan 6 the maps get snow and decorations (test mode can force it on or off).
  const holidayOverride = useSyncExternalStore(subscribeHoliday, getHolidayOverride, () => "auto" as const);
  const [today] = useState(() => new Date(Date.now() + getDayOffset() * 86_400_000));
  const holiday = holidayFor(today, holidayOverride);
  const settings = useSettings();
  const reducer = useMemo(
    () => createReducer(category, {
        autocorrect: settings.autocorrect,
        clearWrong: settings.clearWrong,
        revealMs: revealMsFor(settings) }),
    [category, settings]
  );
  const [state, dispatch] = useReducer(reducer, puzzle.start, initialState);

  // A round left unfinished by a refresh: offered on the start screen as "Continue".
  // A refresh during the countdown picks the countdown up again straight away, where it was.
  const [saved] = useState(() => loadRun(slot, runId));
  const savedRound = saved && saved.phase !== "reveal" ? saved : null;
  useEffect(() => {
    if (saved?.phase === "reveal") dispatch({ type: "resumeReveal", now: performance.now(), msLeft: saved.msLeft });
    else if (startNow && !saved) dispatch({ type: "reveal", now: performance.now() });
  }, [saved, startNow]);
  const begin = () => {
    const now = performance.now();
    if (savedRound) dispatch({ type: "resume", now, run: savedRound });
    else dispatch({ type: "reveal", now });
  };
  const beginRef = useRef(begin);
  useEffect(() => {
    beginRef.current = begin;
  });

  // Keep the run saved during the countdown (to the tenth of a second) and while playing
  // (every word, the skip, and each second of the clock), and forget it once the round is over.
  const msLeftNow =
    state.phase === "playing"
      ? Math.max(0, state.endAt - state.now)
      : state.phase === "reveal"
        ? Math.max(0, state.revealEndsAt - state.now)
        : 0;
  const savedMs = state.phase === "reveal" ? Math.ceil(msLeftNow / 100) * 100 : Math.ceil(msLeftNow / 1000) * 1000;
  useEffect(() => {
    if (state.phase === "done") clearRun(slot);
    if (state.phase !== "playing" && state.phase !== "reveal") return;
    saveRun(slot, {
      puzzle: runId,
      phase: state.phase,
      chain: state.chain,
      passUsed: state.passUsed,
      letterOverride: state.letterOverride,
      msLeft: savedMs,
    });
  }, [state.phase, state.chain, state.passUsed, state.letterOverride, savedMs, slot, runId]);

  // The round's over: add it to the player's stats. Days reached with the test panel don't count.
  useEffect(() => {
    if (state.phase !== "done" || (mode === "daily" && getDayOffset() !== 0)) return;
    recordResult({
      mode,
      gameKey: mode === "daily" ? `daily-${runId}` : String(runId),
      score: totalScore(state.chain),
      category: category.name,
      place: null,
      words: state.chain.flatMap((e) => (e.tier === "start" ? [] : [{ word: e.word, points: e.points, tier: e.tier }])),
    });
  }, [state.phase, state.chain, mode, runId, category.name]);

  // Clock: tick 10 times a second during the reveal countdown and while playing.
  useEffect(() => {
    if (state.phase !== "reveal" && state.phase !== "playing") return;
    const id = setInterval(() => dispatch({ type: "tick", now: performance.now() }), 100);
    return () => clearInterval(id);
  }, [state.phase]);

  // Sounds: a chime for each accepted word (richer for rarer words), a "nope" and a buzz for a
  // word that isn't accepted, and a tick each second in the last 10 seconds.
  const chainLength = useRef(state.chain.length);
  useEffect(() => {
    const last = state.chain[state.chain.length - 1];
    if (state.chain.length > chainLength.current && last.tier !== "start" && settings.sound) playWordSound(last.tier);
    chainLength.current = state.chain.length;
  }, [state.chain, settings.sound]);
  useEffect(() => {
    if (state.messageKind !== "error" || !state.message) return;
    if (settings.sound) playErrorSound();
    if (settings.vibration) vibrate(60);
  }, [state.messageId, state.messageKind, state.message, settings.sound, settings.vibration]);
  const secondsLeft = state.phase === "playing" ? Math.ceil((state.endAt - state.now) / 1000) : null;
  useEffect(() => {
    if (secondsLeft !== null && secondsLeft > 0 && secondsLeft <= 10 && settings.sound && settings.tick) playTick();
  }, [secondsLeft, settings.sound, settings.tick]);

  // Physical keyboard (desktop).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Settings (or any other dialog) is open: typing goes there, not into the game.
      if (document.documentElement.dataset.dialog === "open") return;
      if (state.phase === "ready" || state.phase === "reveal") {
        if (e.key === "Enter") {
          e.preventDefault();
          if (state.phase === "ready") beginRef.current();
          else dispatch({ type: "start", now: performance.now() });
        }
        return;
      }
      if (state.phase !== "playing") return;
      if (e.key === "Enter") {
        e.preventDefault();
        dispatch({ type: "submit" });
      } else if (e.key === "Backspace") {
        e.preventDefault();
        dispatch({ type: "back" });
      } else if (e.key === "Tab") {
        e.preventDefault();
        dispatch({ type: "pass" });
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        dispatch({ type: "type", letter: e.key });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.phase]);

  // The latest accepted word (not the starting word) makes the trees sway; rarer words blow harder.
  const last = state.chain[state.chain.length - 1];
  const latestWord = last.tier === "start" ? undefined : { id: state.chain.length, tier: last.tier };

  return (
    <>
      <Background id={background} word={latestWord} holiday={holiday} />
      <Header puzzleNumber={puzzleNumber} />
      {/* Wendy keeps her facts to herself while a round is on */}
      <Wendy quiet={state.phase === "reveal" || state.phase === "playing"} />
      {puzzleNumber !== null && <DevTools
        puzzleNumber={puzzleNumber}
        categoryName={category.name}
        startWord={puzzle.start}
        backgroundName={backgroundName(background)}
        holiday={holiday}
        puzzleCount={TEST_MODE_RANGE}
      />}
      {state.phase === "ready" && (
        <StartScreen
          puzzleNumber={puzzleNumber}
          onStart={begin}
          campfire={background === "fireflies"}
          resume={
            savedRound
              ? {
                  words: savedRound.chain.length - 1,
                  score: totalScore(savedRound.chain),
                  secondsLeft: Math.ceil(savedRound.msLeft / 1000),
                }
              : undefined
          }
        />
      )}
      {state.phase === "reveal" && (
        <RevealScreen
          daily={mode === "daily"}
          puzzle={puzzle}
          category={category}
          msUntilStart={state.revealEndsAt - state.now}
          onGo={() => dispatch({ type: "start", now: performance.now() })}
        />
      )}
      {state.phase === "playing" && <PlayScreen state={state} dispatch={dispatch} category={category} />}
      {state.phase === "done" && (
        <ResultsScreen
          puzzleNumber={puzzleNumber}
          category={category}
          categoryId={puzzle.category}
          chain={state.chain}
          onPlayAgain={onPlayAgain}
        />
      )}
    </>
  );
}
