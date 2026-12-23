/**
 * The game modes players can choose from in the "Game modes" panel (shared/GameModes.tsx).
 * Add a new mode here; set `available: false` to show it as "Coming soon".
 */
export type GameModeId = "daily" | "infinite" | "mode2";

export type GameMode = {
  id: GameModeId;
  name: string;
  description: string;
  available: boolean;
  /** The page it lives on. */
  href: string;
};

export const GAME_MODES: GameMode[] = [
  {
    id: "daily",
    name: "Daily Challenge",
    description: "One puzzle a day, the same for everyone. 60 seconds to build the longest chain.",
    available: true,
    href: "/",
  },
  {
    id: "infinite",
    name: "Infinite",
    description: "The daily's 60-second round, as many times as you like, with a random category every time.",
    available: true,
    href: "/infinite",
  },
  {
    // The multiplayer mode.
    id: "mode2",
    name: "Round Table",
    description: "Queue up with 3 other players: 5 quick rounds taking turns on the same word, then a 60-second chain race. Top score wins.",
    available: true,
    href: "/multiplayer",
  },
];
