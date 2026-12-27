"use client";

import { useState, useSyncExternalStore } from "react";
import { randomMatchBackground, type BackgroundId } from "@/lib/backgrounds";
import { puzzleNumberFor } from "@/lib/daily";
import { INFINITE_RUN, loadSavedRun } from "@/lib/savedRun";
import { savedPuzzle } from "./dailyPuzzle";
import { ChainGame } from "./Game";
import { loadRecent, randomRound, rememberRound, roundFromId, type InfiniteRound } from "./infinite";

const noop = () => () => {};

/** Round after round, each with a random category and one of the other maps (never the daily's campfire). */
export default function InfiniteGame() {
  // Random picks can only happen in the browser, or the server's page wouldn't match.
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  return inBrowser ? <Rounds /> : <div className="flex flex-1 items-center justify-center text-muted">Loading…</div>;
}

type Now = { round: InfiniteRound; background: BackgroundId; first: boolean };

function Rounds() {
  const [now, setNow] = useState<Now>(() => ({
    // A round cut short by a refresh comes back; otherwise a new one.
    round: roundFromId(loadSavedRun(INFINITE_RUN)?.puzzle) ?? randomRound(loadRecent(), savedPuzzle(puzzleNumberFor(new Date()))),
    background: randomMatchBackground(),
    first: true,
  }));
  const next = () => {
    rememberRound(now.round);
    setNow({
      round: randomRound(loadRecent(), savedPuzzle(puzzleNumberFor(new Date()))),
      background: randomMatchBackground(Math.random, now.background),
      first: false,
    });
  };
  return (
    <ChainGame
      key={now.round.id}
      mode="infinite"
      runId={now.round.id}
      puzzle={now.round.puzzle}
      background={now.background}
      // After the first round, "Next category" goes straight to the countdown.
      startNow={!now.first}
      onPlayAgain={next}
    />
  );
}
