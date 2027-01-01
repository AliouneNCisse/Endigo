"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isPartyCode, newPartyCode, normalizePartyCode } from "@/lib/partyCode";
import { MatchEngine } from "./engine";
import { MAX_PARTY, PLAYERS, makeBots, type MatchView, type Party, type Player } from "./rules";
import type { MatchStatus, RoundTable } from "./roundTable";

/**
 * Practice games: the game runs right here in the browser against bots, with no server.
 *
 * Parties work between tabs of this browser (open the game in another tab to join with the
 * code). The party leader's tab hosts: it runs the game and shares every update with the
 * other tabs, and their answers come back to it. Bots fill the empty seats.
 */
const CHANNEL = "endigo-round-table";
/** Every party code this browser has handed out, so a code is never used twice. */
const CODES_KEY = "endigo-party-codes";

type Msg =
  | { t: "party"; code: string; party: Party | null }
  | { t: "join"; code: string; player: Player }
  | { t: "joinError"; to: string; message: string }
  | { t: "leave"; code: string; id: string }
  | { t: "start"; code: string }
  | { t: "state"; code: string; view: MatchView }
  | { t: "submit"; code: string; id: string; word: string }
  | { t: "skip"; code: string; id: string }
  | { t: "back"; code: string; id: string }
  | { t: "abandon"; code: string; id: string }
  | { t: "reject"; to: string; message: string }
  | { t: "ended"; code: string; message: string };

/**
 * Behavior: Reads every party code this browser has handed out.
 * Exceptions: None.
 * Returns: The codes. Empty if storage is blocked.
 * Parameters: None.
 */
function issuedCodes(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(CODES_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Behavior: Makes a party code this browser has never used, and remembers it.
 * Exceptions: None.
 * Returns: The code.
 * Parameters: None.
 */
function claimCode(): string {
  const used = issuedCodes();
  const code = newPartyCode((c) => used.has(c));
  try {
    window.localStorage.setItem(CODES_KEY, JSON.stringify([...used, code]));
  } catch {
    // Storage blocked: the code is still random enough to be unique in practice.
  }
  return code;
}

/**
 * Behavior: Runs practice games in this browser, with no server: against bots, or with friends in
 *   other tabs. In a party, the leader's tab runs the game for everyone.
 * Exceptions: None. Problems are shown through `partyError` and `rejected`.
 * Returns: Everything the Round Table screens need: the state of the game, and what the player can
 *   do.
 * Parameters:
 *   me - this player's id and name
 */
export function useLocalMatch(me: { id: string; name: string }): RoundTable {
  const [status, setStatus] = useState<MatchStatus>({ stage: "idle" });
  const [view, setView] = useState<MatchView | null>(null);
  const [rejected, setRejected] = useState<{ message: string; at: number } | null>(null);
  const [party, setPartyState] = useState<Party | null>(null);
  const [partyError, setPartyError] = useState<string | null>(null);

  const partyRef = useRef<Party | null>(null);
  const engine = useRef<MatchEngine | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const inGame = useRef(false);
  const pendingJoin = useRef<{ code: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  });

  const post = useCallback((m: Msg) => channel.current?.postMessage(m), []);
  const isLeader = () => partyRef.current?.leaderId === meRef.current.id;

  const setParty = useCallback(
    (p: Party | null, share: boolean) => {
      const code = p?.code ?? partyRef.current?.code;
      partyRef.current = p;
      setPartyState(p);
      if (share && code) post({ t: "party", code, party: p });
    },
    [post]
  );

  const stopGame = useCallback(() => {
    engine.current?.stop();
    engine.current = null;
    inGame.current = false;
  }, []);

  /** Leave the current party (handing it to the next member if we led it). */
  const leaveParty = useCallback(() => {
    const p = partyRef.current;
    if (!p) return;
    const id = meRef.current.id;
    if (p.leaderId === id) {
      if (inGame.current) post({ t: "ended", code: p.code, message: "The party leader left, so the game ended." });
      stopGame();
      const rest = p.members.filter((m) => m.id !== id);
      post({ t: "party", code: p.code, party: rest.length > 0 ? { ...p, leaderId: rest[0].id, members: rest } : null });
    } else {
      post({ t: "leave", code: p.code, id });
    }
    partyRef.current = null;
    setPartyState(null);
  }, [post, stopGame]);

  /* --- messages from the other tabs --- */
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(CHANNEL);
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      const id = meRef.current.id;
      const p = partyRef.current;
      switch (m.t) {
        case "join": {
          // Only the leader answers for their party.
          if (!p || p.code !== m.code || p.leaderId !== id) return;
          if (p.members.some((x) => x.id === m.player.id)) return setParty(p, true);
          if (inGame.current) return post({ t: "joinError", to: m.player.id, message: "That party is in a game right now." });
          if (p.members.length >= MAX_PARTY) return post({ t: "joinError", to: m.player.id, message: "That party is full (4 players)." });
          return setParty({ ...p, members: [...p.members, m.player] }, true);
        }
        case "party": {
          const joining = pendingJoin.current?.code === m.code;
          if (!joining && p?.code !== m.code) return;
          if (m.party?.members.some((x) => x.id === id)) {
            if (joining) {
              clearTimeout(pendingJoin.current!.timer);
              pendingJoin.current = null;
              setPartyError(null);
            }
            return setParty(m.party, false);
          }
          if (p?.code === m.code) {
            setParty(null, false);
            setPartyError(m.party ? "You were removed from the party." : "The party was closed.");
          }
          return;
        }
        case "joinError":
          if (m.to !== id) return;
          if (pendingJoin.current) clearTimeout(pendingJoin.current.timer);
          pendingJoin.current = null;
          return setPartyError(m.message);
        case "leave": {
          if (!p || p.code !== m.code || p.leaderId !== id) return;
          engine.current?.leave(m.id);
          return setParty({ ...p, members: p.members.filter((x) => x.id !== m.id) }, true);
        }
        case "start":
          if (p?.code !== m.code || p.leaderId === id) return;
          setView(null);
          setRejected(null);
          return setStatus({ stage: "match", room: m.code });
        case "state":
          if (p?.code !== m.code || p.leaderId === id) return;
          setStatus({ stage: "match", room: m.code });
          return setView(m.view);
        case "submit":
        case "skip":
        case "back":
        case "abandon":
          if (!p || p.code !== m.code || p.leaderId !== id || !engine.current) return;
          if (m.t === "submit") return engine.current.submit(m.id, m.word);
          if (m.t === "abandon") return engine.current.abandon(m.id);
          return m.t === "skip" ? engine.current.skip(m.id) : engine.current.back(m.id);
        case "reject":
          if (m.to === id) setRejected({ message: m.message, at: Date.now() });
          return;
        case "ended":
          if (p?.code !== m.code || p.leaderId === id) return;
          setView(null);
          setStatus({ stage: "idle" });
          return setPartyError(m.message);
      }
    };
    // Closing or reloading the tab leaves the party.
    const onHide = () => leaveParty();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      // Going to another page leaves the party, and the game with it. The page is kept in the
      // background, so go back to the lobby or a frozen game would be waiting on return.
      if (partyRef.current) {
        leaveParty();
        setView(null);
        setStatus({ stage: "idle" });
      }
      ch.close();
      channel.current = null;
    };
  }, [leaveParty, post, setParty]);

  // Keep my name up to date in my party.
  useEffect(() => {
    const p = partyRef.current;
    if (!p || !isLeader()) return;
    const members = p.members.map((x) => (x.id === me.id ? { ...x, name: me.name } : x));
    if (members.some((x, i) => x.name !== p.members[i].name)) setParty({ ...p, members }, true);
  }, [me.name, me.id, setParty]);

  /* --- actions --- */

  const createParty = useCallback(() => {
    leaveParty();
    setPartyError(null);
    const { id, name } = meRef.current;
    setParty({ code: claimCode(), leaderId: id, members: [{ id, name }] }, true);
  }, [leaveParty, setParty]);

  const joinParty = useCallback(
    (raw: string) => {
      const code = normalizePartyCode(raw);
      if (!isPartyCode(code)) return setPartyError("Party codes are 6 letters and numbers.");
      if (partyRef.current?.code === code) return;
      if (typeof BroadcastChannel === "undefined") return setPartyError("This browser can't join practice parties.");
      leaveParty();
      setPartyError(null);
      if (pendingJoin.current) clearTimeout(pendingJoin.current.timer);
      const timer = setTimeout(() => {
        pendingJoin.current = null;
        setPartyError("No party with that code. (Practice parties work between tabs of this browser.)");
      }, 1200);
      pendingJoin.current = { code, timer };
      post({ t: "join", code, player: { id: meRef.current.id, name: meRef.current.name } });
    },
    [leaveParty, post]
  );

  const play = useCallback(() => {
    const p = partyRef.current;
    if (p && p.leaderId !== meRef.current.id) return; // only the leader starts
    stopGame();
    setView(null);
    setRejected(null);
    setPartyError(null);
    const humans = p ? p.members : [{ id: meRef.current.id, name: meRef.current.name }];
    const code = p?.code ?? "practice";
    const game = new MatchEngine([...humans, ...makeBots(PLAYERS - humans.length, code)], {
      state: (v) => {
        setView(v);
        if (p) post({ t: "state", code, view: v });
      },
      reject: (to, message) =>
        to === meRef.current.id ? setRejected({ message, at: Date.now() }) : post({ t: "reject", to, message }),
    });
    engine.current = game;
    inGame.current = true;
    setStatus({ stage: "match", room: code });
    if (p) post({ t: "start", code });
    for (const h of humans) game.join(h.id);
  }, [post, stopGame]);

  const backToLobby = useCallback(() => {
    if (!partyRef.current || isLeader()) stopGame();
    setView(null);
    setStatus({ stage: "idle" });
  }, [stopGame]);

  const send = useCallback(
    (kind: "submit" | "skip" | "back", word = "") => {
      const p = partyRef.current;
      const id = meRef.current.id;
      const game = engine.current;
      if (game) return kind === "submit" ? game.submit(id, word) : kind === "skip" ? game.skip(id) : game.back(id);
      if (p) post(kind === "submit" ? { t: "submit", code: p.code, id, word } : { t: kind, code: p.code, id });
    },
    [post]
  );
  const submit = useCallback((word: string) => send("submit", word), [send]);
  const skip = useCallback(() => send("skip"), [send]);
  const back = useCallback(() => send("back"), [send]);
  // The leader abandoning ends the game for the party, like leaving it.
  const abandon = useCallback(() => {
    const p = partyRef.current;
    const id = meRef.current.id;
    if (engine.current && (!p || p.leaderId === id)) {
      if (p) post({ t: "ended", code: p.code, message: "The party leader abandoned the game." });
      engine.current.stop();
      engine.current = null;
      inGame.current = false;
    } else if (p) post({ t: "abandon", code: p.code, id });
    setView(null);
    setStatus({ stage: "idle" });
  }, [post]);

  return {
    status,
    view,
    rejected,
    offset: 0,
    party,
    partyError,
    createParty,
    joinParty,
    leaveParty,
    play,
    cancel: backToLobby,
    backToLobby,
    submit,
    skip,
    back,
    abandon,
  };
}
