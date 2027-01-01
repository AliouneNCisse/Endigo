"use client";

import { useSyncExternalStore } from "react";
import { getPlayer, subscribePlayer } from "@/lib/player";
import { Lobby } from "./Lobby";

/**
 * Round Table, the multiplayer mode: 4-player games, each on a random background (never the
 * Daily Challenge's campfire). See features/match/rules.ts for the rules.
 */
export default function MatchGame() {
  const me = useSyncExternalStore(subscribePlayer, getPlayer, () => null);
  if (!me) return <div className="flex flex-1 items-center justify-center text-muted">Loading…</div>;
  return <Lobby me={me} />;
}
