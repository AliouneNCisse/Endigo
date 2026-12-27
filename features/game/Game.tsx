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
import { playComboSound, playErrorSound, playTick, playWordSound, vibrate } from "@/lib/sound";
import { useSettings } from "@/shared/useSettings";
import { puzzleFor, type Puzzle } from "./puzzles";
import { COMBO_LANDS } from "./comboEffects";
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

/** One round, from the start screen to the results: 15 seconds for each word, until they run out. The Daily Challenge and Infinite both use it. */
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
  // A round cut short by a refresh carries on by itself, with the clock where it would have been
  // anyway. If its time ran out meanwhile, it opens on the results.
  const [state, dispatch] = useReducer(reducer, null, () => {
    const ready = initialState(puzzle.start);
    const saved = loadRun(slot, runId);
    if (saved) return reducer(ready, { type: "resume", now: Date.now(), run: saved });
    return startNow ? reducer(ready, { type: "reveal", now: Date.now() }) : ready;
  });
  const begin = () => dispatch({ type: "reveal", now: Date.now() });

  // Keep the run saved during the countdown and while playing (every word and skip, and when
  // the time runs out), and forget it once the round is over.
  const endsAt = state.phase === "reveal" ? state.revealEndsAt : state.endAt;
  useEffect(() => {
    if (state.phase === "done") clearRun(slot);
    if (state.phase !== "playing" && state.phase !== "reveal") return;
    saveRun(slot, {
      puzzle: runId,
      phase: state.phase,
      chain: state.chain,
      skipsUsed: state.skipsUsed,
      combo: state.combo,
      letterOverride: state.letterOverride,
      endsAt,
    });
  }, [state.phase, state.chain, state.skipsUsed, state.combo, state.letterOverride, endsAt, slot, runId]);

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
  // It reads the real time, so a hidden tab or a sleeping computer doesn't hold it up.
  useEffect(() => {
    if (state.phase !== "reveal" && state.phase !== "playing") return;
    const id = setInterval(() => dispatch({ type: "tick", now: Date.now() }), 100);
    return () => clearInterval(id);
  }, [state.phase]);

  // Sounds: a chime for each accepted word (richer for rarer words) under the combo's drums, a "nope" and a buzz for a
  // word that isn't accepted, and a tick each second in the last 5 seconds.
  const chainLength = useRef(state.chain.length);
  useEffect(() => {
    const last = state.chain[state.chain.length - 1];
    if (state.chain.length > chainLength.current && last.tier !== "start" && settings.sound) {
      playWordSound(last.tier, true);
      // The drums land with the combo counter's stamp (or right away when it isn't animated).
      const still = !settings.motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      playComboSound(last.combo ?? 1, still ? 0 : COMBO_LANDS);
    }
    chainLength.current = state.chain.length;
  }, [state.chain, settings.sound, settings.motion]);
  useEffect(() => {
    if (state.messageKind !== "error" || !state.message) return;
    if (settings.sound) playErrorSound();
    if (settings.vibration) vibrate(60);
  }, [state.messageId, state.messageKind, state.message, settings.sound, settings.vibration]);
  const secondsLeft = state.phase === "playing" ? Math.ceil((state.endAt - state.now) / 1000) : null;
  useEffect(() => {
    if (secondsLeft !== null && secondsLeft > 0 && secondsLeft <= 5 && settings.sound && settings.tick) playTick();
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
          if (state.phase === "ready") dispatch({ type: "reveal", now: Date.now() });
          else dispatch({ type: "start", now: Date.now() });
        }
        return;
      }
      if (state.phase !== "playing") return;
      if (e.key === "Enter") {
        e.preventDefault();
        dispatch({ type: "submit", now: Date.now() });
      } else if (e.key === "Backspace") {
        e.preventDefault();
        dispatch({ type: "back" });
      } else if (e.key === "Tab") {
        e.preventDefault();
        dispatch({ type: "pass", now: Date.now() });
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
      <Wendy
        quiet={state.phase === "reveal" || state.phase === "playing"}
        // Every word and skip changes the text too: a new letter, a longer chain
        screen={`${state.phase}-${state.chain.length}-${state.skipsUsed}`}
      />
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
        />
      )}
      {state.phase === "reveal" && (
        <RevealScreen
          daily={mode === "daily"}
          puzzle={puzzle}
          category={category}
          msUntilStart={state.revealEndsAt - state.now}
          onGo={() => dispatch({ type: "start", now: Date.now() })}
        />
      )}
      {state.phase === "playing" && <PlayScreen state={state} dispatch={dispatch} category={category} />}
      {state.phase === "done" && (
        <ResultsScreen
          puzzleNumber={puzzleNumber}
          category={category}
          categoryId={puzzle.category}
          chain={state.chain}
          // Over with time still on the clock: there were no words left to play
          usedEveryWord={state.now < state.endAt}
          onPlayAgain={onPlayAgain}
        />
      )}
    </>
  );
}
