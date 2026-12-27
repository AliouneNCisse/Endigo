"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, LobbyMessage, MatchView, Party, ServerMessage } from "./rules";
import type { MatchStatus, RoundTable } from "./roundTable";

export type { MatchStatus } from "./roundTable";

/**
 * Where the game server lives: NEXT_PUBLIC_PARTY_HOST (e.g. endigo-match.yourname.workers.dev),
 * or the local one started with `npm run party:dev`.
 */
const HOST = process.env.NEXT_PUBLIC_PARTY_HOST || "localhost:8787";
const url = (path: string, params: Record<string, string>) => {
  const secure = !HOST.startsWith("localhost") && !HOST.startsWith("127.0.0.1");
  return `${secure ? "wss" : "ws"}://${HOST}/parties/${path}?${new URLSearchParams(params)}`;
};

/**
 * Live games. Two connections: the lobby (parties and the queue, kept open while you're in a
 * party or queueing) and, during a game, the game room.
 */
export function useMatchSocket(me: { id: string; name: string }): RoundTable {
  const [status, setStatus] = useState<MatchStatus>({ stage: "idle" });
  const [view, setView] = useState<MatchView | null>(null);
  const [rejected, setRejected] = useState<{ message: string; at: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [party, setParty] = useState<Party | null>(null);
  const [partyError, setPartyError] = useState<string | null>(null);
  const lobby = useRef<WebSocket | null>(null);
  const room = useRef<WebSocket | null>(null);

  const closeRoom = useCallback(() => {
    const s = room.current;
    room.current = null;
    if (s) {
      s.onclose = null;
      s.close();
    }
  }, []);

  const connectRoom = useCallback(
    (name: string) => {
      closeRoom();
      setView(null);
      setRejected(null);
      setStatus({ stage: "match", room: name });
      const open = () => {
        const s = new WebSocket(url(`match-room/${name}`, { id: me.id }));
        room.current = s;
        s.onmessage = (e) => {
          const msg = JSON.parse(String(e.data)) as ServerMessage;
          if (msg.type === "state") {
            setOffset(msg.view.serverNow - Date.now());
            setView(msg.view);
            // Nothing more to come: don't keep reconnecting to a finished game.
            if (msg.view.phase === "done") closeRoom();
          } else if (msg.type === "rejected") setRejected({ message: msg.message, at: Date.now() });
          else if (msg.type === "error") {
            closeRoom();
            setStatus({ stage: "offline", message: msg.message });
          }
        };
        // Lost connection mid-game: try again in a moment (the game keeps going without them).
        s.onclose = () => {
          if (room.current === s) setTimeout(() => room.current === s && open(), 1500);
        };
      };
      open();
    },
    [closeRoom, me.id]
  );

  /** Send to the lobby, connecting first if needed. */
  const toLobby = useCallback(
    (msg: LobbyMessage) => {
      const s = lobby.current;
      if (s && s.readyState === WebSocket.OPEN) return s.send(JSON.stringify(msg));
      if (s && s.readyState === WebSocket.CONNECTING) {
        s.addEventListener("open", () => s.send(JSON.stringify(msg)), { once: true });
        return;
      }
      const fresh = new WebSocket(url("matchmaker/global", { id: me.id, name: me.name }));
      lobby.current = fresh;
      fresh.onopen = () => fresh.send(JSON.stringify(msg));
      fresh.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as ServerMessage;
        if (m.type === "party") {
          setParty(m.party);
          setPartyError(null);
        } else if (m.type === "partyError") setPartyError(m.message);
        else if (m.type === "queue")
          setStatus({
            stage: "queue",
            waiting: m.waiting,
            needed: m.needed,
            botsAt: m.botsIn === null ? null : Date.now() + m.botsIn,
          });
        else if (m.type === "unqueued") setStatus((s) => (s.stage === "queue" ? { stage: "idle" } : s));
        else if (m.type === "matched") connectRoom(m.room);
      };
      fresh.onerror = () => setStatus({ stage: "offline", message: "Couldn't reach the game server." });
      fresh.onclose = () => {
        if (lobby.current !== fresh) return;
        lobby.current = null;
        setParty(null);
        setStatus((s) => (s.stage === "queue" ? { stage: "offline", message: "Lost the connection to the game server." } : s));
      };
    },
    [connectRoom, me.id, me.name]
  );

  const closeLobby = useCallback(() => {
    const s = lobby.current;
    lobby.current = null;
    if (s) {
      s.onclose = null;
      s.close();
    }
  }, []);

  const createParty = useCallback(() => toLobby({ type: "createParty" }), [toLobby]);
  const joinParty = useCallback((code: string) => toLobby({ type: "joinParty", code }), [toLobby]);
  const leaveParty = useCallback(() => {
    setParty(null);
    setStatus((s) => (s.stage === "queue" ? { stage: "idle" } : s));
    closeLobby();
  }, [closeLobby]);

  const play = useCallback(() => {
    closeRoom();
    setView(null);
    setStatus({ stage: "queue", waiting: party?.members.length ?? 1, needed: 4, botsAt: null });
    toLobby({ type: "queue" });
  }, [closeRoom, party, toLobby]);

  const cancel = useCallback(() => {
    toLobby({ type: "unqueue" });
    setStatus({ stage: "idle" });
  }, [toLobby]);

  const backToLobby = useCallback(() => {
    closeRoom();
    setView(null);
    setStatus({ stage: "idle" });
    // Not in a party: nothing to keep the lobby open for.
    if (!party) closeLobby();
  }, [closeLobby, closeRoom, party]);

  /** Send to the game, unless it's reconnecting right now (sending then would crash). */
  const toRoom = useCallback((msg: ClientMessage) => {
    if (room.current?.readyState === WebSocket.OPEN) room.current.send(JSON.stringify(msg));
  }, []);
  const submit = useCallback((word: string) => toRoom({ type: "submit", word }), [toRoom]);
  const skip = useCallback(() => toRoom({ type: "skip" }), [toRoom]);
  const back = useCallback(() => toRoom({ type: "back" }), [toRoom]);
  const abandon = useCallback(() => {
    toRoom({ type: "abandon" });
    closeRoom();
    setView(null);
    setStatus({ stage: "idle" });
  }, [closeRoom, toRoom]);

  // Going to another page leaves the queue, the party or the game. The page is kept in the
  // background, so it also has to start fresh, or coming back would show a queue that isn't there.
  useEffect(
    () => () => {
      closeRoom();
      closeLobby();
      setParty(null);
      setView(null);
      setStatus({ stage: "idle" });
    },
    [closeLobby, closeRoom]
  );

  return {
    status,
    view,
    rejected,
    offset,
    party,
    partyError,
    createParty,
    joinParty,
    leaveParty,
    play,
    cancel,
    backToLobby,
    submit,
    skip,
    back,
    abandon,
  };
}
