"use client";

import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { getCategory } from "@/features/categories";
import { puzzleNumberFor } from "@/lib/daily";
import { getDayOffset, subscribeDayOffset } from "@/lib/devDay";
import { DevTools } from "@/shared/DevTools";
import { Background } from "@/shared/Background";
import { Wendy } from "@/shared/Wendy";
import { backgroundFor, backgroundName } from "@/lib/backgrounds";
import { createReducer, initialState } from "./reducer";
import { revealMsFor } from "@/lib/settings";
import { playErrorSound, playTick, playWordSound, vibrate } from "@/lib/sound";
import { useSettings } from "@/shared/useSettings";
import { puzzleFor } from "./puzzles";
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

  if (puzzleNumber === 0) {
    return <div className="flex flex-1 items-center justify-center text-muted">Loading…</div>;
  }

  return (
    <DailyGame
      key={`${puzzleNumber}-${round}`}
      puzzleNumber={puzzleNumber}
      onPlayAgain={() => setRound((r) => r + 1)}
    />
  );
}

function DailyGame({ puzzleNumber, onPlayAgain }: { puzzleNumber: number; onPlayAgain: () => void }) {
  const puzzle = useMemo(() => puzzleFor(puzzleNumber), [puzzleNumber]);
  const category = getCategory(puzzle.category);
  const background = backgroundFor(puzzleNumber);
  const settings = useSettings();
  const reducer = useMemo(
    () => createReducer(category, {
        autocorrect: settings.autocorrect,
        clearWrong: settings.clearWrong,
        revealMs: revealMsFor(settings) }),
    [category, settings]
  );
  const [state, dispatch] = useReducer(reducer, puzzle.start, initialState);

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
          dispatch({ type: state.phase === "ready" ? "reveal" : "start", now: performance.now() });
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
      <Background id={background} word={latestWord} />
      <Header puzzleNumber={puzzleNumber} />
      <Wendy />
      <DevTools
        puzzleNumber={puzzleNumber}
        categoryName={category.name}
        startWord={puzzle.start}
        backgroundName={backgroundName(background)}
        puzzleCount={TEST_MODE_RANGE}
      />
      {state.phase === "ready" && (
        <StartScreen
          puzzleNumber={puzzleNumber}
          onStart={() => dispatch({ type: "reveal", now: performance.now() })}
        />
      )}
      {state.phase === "reveal" && (
        <RevealScreen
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
          chain={state.chain}
          onPlayAgain={onPlayAgain}
        />
      )}
    </>
  );
}
