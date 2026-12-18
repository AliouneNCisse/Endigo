import type { MatchView, Party } from "./rules";

export type MatchStatus =
  | { stage: "idle" }
  /** botsAt: when bots fill the empty seats, in our clock (ms). */
  | { stage: "queue"; waiting: number; needed: number; botsAt: number | null }
  | { stage: "match"; room: string }
  | { stage: "offline"; message: string };

/**
 * Everything the Round Table screens need, whether games are practice ones run in the browser
 * (useLocalMatch) or live ones on the game server (useMatchSocket).
 */
export type RoundTable = {
  status: MatchStatus;
  view: MatchView | null;
  rejected: { message: string; at: number } | null;
  /** Server clock minus ours, so everyone's timers agree. */
  offset: number;
  party: Party | null;
  partyError: string | null;
  createParty: () => void;
  joinParty: (code: string) => void;
  leaveParty: () => void;
  /** Start a game (solo, or the party leader for the whole party). */
  play: () => void;
  /** Stop looking for a game. */
  cancel: () => void;
  /** Leave the game screen and go back to the lobby (and your party). */
  backToLobby: () => void;
  submit: (word: string) => void;
  skip: () => void;
  /** "I'm back": stop being marked AFK. */
  back: () => void;
  /** Not coming back: leave the game for good (shown as "Abandoned") and go to the lobby. */
  abandon: () => void;
};
