"use client";

import { useSyncExternalStore } from "react";
import { holidayFor } from "@/lib/season";
import { getPlayer, subscribePlayer } from "@/lib/player";
import { Lobby } from "./Lobby";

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

const noop = () => () => {};
const holidayNow = () => holidayFor(new Date());
