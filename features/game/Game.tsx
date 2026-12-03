"use client";

import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from "react";
import puzzlesJson from "@/data/puzzles.json";
import { getCategory } from "@/features/categories";
import { pickPuzzle, puzzleNumberFor } from "@/lib/daily";
import { getDayOffset, subscribeDayOffset } from "@/lib/devDay";
import { DevTools } from "@/shared/DevTools";
import { createReducer, initialState } from "./reducer";
import { Header } from "./parts";
import { StartScreen } from "./StartScreen";
import { RevealScreen } from "./RevealScreen";
import { PlayScreen } from "./PlayScreen";
import { ResultsScreen } from "./ResultsScreen";

export type Puzzle = {
  category: string;
  start: string;
  partOfSpeech: string;
  /** How the word sounds, e.g. [tahy-ger] /ˈtaɪ ɡər/ */
  pronunciation: {
    /** Syllables in plain spelling, e.g. ["tahy", "ger"] */
    syllables: string[];
    /** Which syllable is stressed (shown in bold) */
    stress: number;
    /** International Phonetic Alphabet, without the slashes */
    ipa: string;
  };
  definition: string;
};

const puzzles = puzzlesJson as Puzzle[];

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
  const puzzle = pickPuzzle(puzzles, puzzleNumber);
  const category = getCategory(puzzle.category);
  const reducer = useMemo(() => createReducer(category), [category]);
  const [state, dispatch] = useReducer(reducer, puzzle.start, initialState);

  // Clock: tick 10 times a second during the reveal countdown and while playing.
  useEffect(() => {
    if (state.phase !== "reveal" && state.phase !== "playing") return;
    const id = setInterval(() => dispatch({ type: "tick", now: performance.now() }), 100);
    return () => clearInterval(id);
  }, [state.phase]);

  // Physical keyboard (desktop).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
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

  return (
    <>
      <Header puzzleNumber={puzzleNumber} />
      <DevTools
        puzzleNumber={puzzleNumber}
        categoryName={category.name}
        startWord={puzzle.start}
        puzzleCount={puzzles.length}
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
