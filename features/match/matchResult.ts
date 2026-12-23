import type { GameResult } from "@/lib/results";
import { standings, type MatchView } from "./rules";

/** A finished Round Table game from one player's side, ready for their stats. */
export function matchResult(view: MatchView, me: string): GameResult {
  const mine = standings(view.players).find((p) => p.id === me);
  const answers = view.history.flatMap((h) => h.entries.filter((e) => e.playerId === me));
  return {
    mode: "round_table",
    // The six starting words tell one game from another, and stay the same if the screen redraws.
    gameKey: [...view.history.map((h) => h.startWord), view.chain?.startWord ?? ""].join("-").slice(0, 200),
    score: mine?.score ?? 0,
    category: null,
    place: mine?.place ?? null,
    words: [
      ...answers.flatMap((e) => (e.word && e.tier ? [{ word: e.word, points: e.points, tier: e.tier }] : [])),
      ...(view.chain?.words[me] ?? []).map(({ word, points, tier }) => ({ word, points, tier })),
    ],
  };
}
