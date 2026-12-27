/**
 * Rules for Round Table, the multiplayer mode, shared by the game
 * server (party/server.ts) and the browser.
 *
 * Phase 1: 4 players, 5 rounds. Each round everyone gets the same category and starting word
 * (no category or word repeats across the 5 rounds). Players take turns left to right, one
 * entry each, 15 seconds a turn, answering with a word from the category that starts with the
 * starting word's last letter. No word can be used twice in the whole of phase 1 (answers or starting words). The player who
 * goes first moves one seat to the right each round, so nobody is always last. Better (longer,
 * rarer) words score more, with the same points as the Daily Challenge.
 *
 * Phase 2: one round for everyone at once. A 10-second countdown shows a category and a
 * starting word, then every player builds their own chain for 90 seconds, like the Daily
 * Challenge but with one clock for the whole race (each word starts with the last letter of their previous one). Its points add to
 * the phase 1 total, and at the end the players stand on podiums by total score.
 *
 * Skips: each player has 3 for the whole game. A skip swaps the letter you have to start with
 * for a new one (for your current phase 1 turn, or your next phase 2 word), and costs points:
 * 100 for the first, 150 for the second, 250 for the third.
 *
 * Dead ends: if no unused word in the category starts with a player's next chain letter
 * (KIDNEY in Body parts), they get a new letter for free.
 *
 * Bots: if a queue hasn't filled after a minute, bots take the empty seats. They're named Bot1,
 * Bot2… and always shown with 🤖, so nobody mistakes them for people.
 */
import { MATCH_CATEGORIES, canonicalOf, playableWords, type Category } from "@/features/categories";
import type { BackgroundId } from "@/lib/backgrounds";
import { CHAIN_SECONDS } from "@/lib/gameLength";
import { wordScore, type Tier } from "@/lib/scoring";
import { normalize, validateMove } from "@/lib/validate";

export const PLAYERS = 4;
export const ROUNDS = 5;
export const TURN_MS = 15_000;
/** The round's card (category and starting word) shows this long before the first turn. */
export const INTRO_MS = 4_000;
/** Everyone's answers stay up this long after a round ends. */
export const ROUND_END_MS = 5_000;
/** Phase 2: the countdown showing the category and starting word, then the chain itself. */
export const CHAIN_REVEAL_MS = 10_000;
export const CHAIN_MS = CHAIN_SECONDS * 1000;
/** How long a queue waits for real players before bots fill the empty seats. */
export const BOT_FILL_MS = 60_000;
/** Most players in a party (a full table). */
export const MAX_PARTY = PLAYERS;
/** What each of a player's 3 skips costs, in order. */
export const SKIP_COSTS = [100, 150, 250] as const;

export type Player = {
  id: string;
  name: string;
  bot?: boolean;
  /** A bot playing for someone who closed their tab: that player's name. */
  standIn?: string;
};

/** Turns in a row a player can let run out without trying anything before they're marked AFK. */
export const AFK_TURNS = 3;
export type Round = { categoryId: string; startWord: string };

/** One player's go in a round. word: null means they ran out of time (or left). */
export type Entry = {
  playerId: string;
  word: string | null;
  points: number;
  tier: Tier | null;
  /** Why there's no word: the player was AFK, or had abandoned the game, so their turn was skipped. */
  note?: "afk" | "abandoned";
};

export type Phase = "waiting" | "intro" | "turn" | "roundEnd" | "chainReveal" | "chain" | "done";

/** A word in a player's phase 2 chain. */
export type ChainWord = { word: string; points: number; tier: Tier };

/** Everything a player's screen needs, sent by the server whenever anything changes. */
export type MatchView = {
  phase: Phase;
  /** 1-based; 0 while waiting for everyone to connect. */
  round: number;
  rounds: number;
  /** The scenery this game is played on (the same for everyone in it). */
  background: BackgroundId;
  category: { name: string; singular: string } | null;
  startWord: string | null;
  /** Letter every answer this round must start with. */
  letter: string | null;
  /** Who goes in which order this round (player ids). */
  order: string[];
  activeId: string | null;
  /** When the current turn (or intro / round end) is over, in the server's clock (ms). */
  deadline: number | null;
  serverNow: number;
  players: (Player & { score: number; connected: boolean; skipsUsed: number; skipPoints: number; afk: boolean; abandoned: boolean })[];
  /** Letters players switched to with a skip (for the current turn, or their next chain word). */
  letters: Record<string, string>;
  entries: Entry[];
  history: { round: number; category: string; startWord: string; entries: Entry[] }[];
  /** Phase 2 (null until it starts): its category, starting word, and every player's chain. */
  chain: {
    category: { name: string; singular: string };
    startWord: string;
    words: Record<string, ChainWord[]>;
  } | null;
};

/** A party: friends who queue together. The leader starts the queue. */
export type Party = { code: string; leaderId: string; members: Player[] };

/** Messages from the server. */
export type ServerMessage =
  | { type: "party"; party: Party | null }
  | { type: "partyError"; message: string }
  /** botsIn: ms until bots fill the empty seats. */
  | { type: "queue"; waiting: number; needed: number; botsIn: number | null }
  /** Out of the queue without a game: the leader cancelled, or someone in the party left. */
  | { type: "unqueued" }
  | { type: "matched"; room: string }
  | { type: "state"; view: MatchView }
  | { type: "rejected"; message: string }
  | { type: "error"; message: string };

/** Messages from a player: a phase 1 answer, or the next word of their phase 2 chain. */
export type ClientMessage = { type: "submit"; word: string } | { type: "skip" } | { type: "back" } | { type: "abandon" };

/** Messages from a player in the lobby (to the matchmaker). */
export type LobbyMessage =
  | { type: "createParty" }
  | { type: "joinParty"; code: string }
  | { type: "leaveParty" }
  | { type: "queue" }
  | { type: "unqueue" };

const shuffle = <T,>(items: T[], rand: () => number): T[] => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * A good starting word: well known, 4–10 letters, and ending in a letter that plenty of the
 * category's words start with, so all four players have something to say.
 */
export function startWordFor(category: Category, rand: () => number): string {
  const main = Object.keys(category.words);
  const general = new Set(category.general ?? []);
  const startsWith = (l: string) => main.filter((w) => w[0] === l).length;
  for (const [minFreq, minChoices] of [[3, 10], [2.5, 8], [2, 6], [0, 5]] as const) {
    const pool = main.filter(
      (w) =>
        !general.has(w) &&
        w.length >= 4 &&
        w.length <= 10 &&
        category.words[w] >= minFreq &&
        startsWith(w[w.length - 1]) - (w[0] === w[w.length - 1] ? 1 : 0) >= minChoices
    );
    if (pool.length > 0) return pool[Math.floor(rand() * pool.length)];
  }
  return main[0];
}

/** A starting word for this category that hasn't been used (DRESSER is both a job and furniture). */
function unusedStart(categoryId: string, used: Set<string>, rand: () => number): string {
  const category = MATCH_CATEGORIES[categoryId];
  for (let tries = 0; tries < 50; tries++) {
    const word = startWordFor(category, rand);
    if (!used.has(word)) return word;
  }
  return Object.keys(category.words).find((w) => !used.has(w))!;
}

/** The 5 rounds: 5 different categories and 5 different starting words. */
export function planRounds(rand: () => number = Math.random): Round[] {
  const ids = shuffle(Object.keys(MATCH_CATEGORIES), rand).slice(0, ROUNDS);
  const used = new Set<string>();
  return ids.map((categoryId) => {
    const startWord = unusedStart(categoryId, used, rand);
    used.add(startWord);
    return { categoryId, startWord };
  });
}

/**
 * Phase 2's category and starting word: a category phase 1 didn't use (or any, if it used
 * them all), and never a starting word that phase 1 used.
 */
export function planChain(rounds: Round[], rand: () => number = Math.random): Round {
  const all = Object.keys(MATCH_CATEGORIES);
  const fresh = all.filter((id) => !rounds.some((r) => r.categoryId === id));
  const pool = fresh.length > 0 ? fresh : all;
  const categoryId = pool[Math.floor(rand() * pool.length)];
  return { categoryId, startWord: unusedStart(categoryId, new Set(rounds.map((r) => r.startWord)), rand) };
}

/** Who goes in which order in a round (0-based): left to right, starting one seat further right each round. */
export function turnOrder(seats: string[], round: number): string[] {
  return seats.map((_, i) => seats[(round + i) % seats.length]);
}

export type EntryCheck = { ok: true; word: string; points: number; tier: Tier } | { ok: false; message: string };

/**
 * Is this a good answer, given the words already used? In phase 1 it must follow the round's
 * starting word; in phase 2 (pass `previous`) it follows the player's own last word.
 */
export function checkEntry(
  round: Round,
  input: string,
  used: string[],
  previous: string = round.startWord,
  /** Phase 2 (a player's own chain) rather than phase 1. */
  inChain: boolean = previous !== round.startWord
): EntryCheck {
  const category = MATCH_CATEGORIES[round.categoryId];
  const playable = playableWords(category);
  const words = new Set(Object.keys(playable));
  const letter = previous[previous.length - 1];
  const word = normalize(input);
  if (category.general?.includes(word)) return { ok: false, message: "Be more specific" };
  const result = validateMove(word, previous, [round.startWord, ...used], words, (w) => canonicalOf(category, w));
  if (!result.ok) {
    const article = /^[aeiou]/i.test(category.singular) ? "an" : "a";
    const message = {
      "too-short": "Words need at least 3 letters",
      "wrong-letter": `It has to start with ${letter}`,
      repeat: inChain ? "Already in your chain" : "Already used this game",
      "not-in-category": `Not ${article} ${category.singular} we know`,
    }[result.reason];
    return { ok: false, message };
  }
  const score = wordScore(result.word, playable[result.word], category.top);
  return { ok: true, word: result.word, points: score.total, tier: score.tier };
}

/** The bots that fill the seats left empty: Bot1, Bot2, … */
export function makeBots(count: number, gameId: string): Player[] {
  return Array.from({ length: count }, (_, i) => ({ id: `bot-${gameId}-${i + 1}`, name: `Bot${i + 1}`, bot: true }));
}

/** Only bots may be called Bot1, Bot2, … */
export const isBotLikeName = (name: string) => /^bot\s*\d*$/i.test(name.trim());

/**
 * A bot's answer: a real word from the category that fits, usually a well-known one, sometimes
 * a rarer one. Null if it can't think of anything (or, now and then, it just runs out of time).
 */
export function botWord(round: Round, used: string[], previous: string = round.startWord, rand: () => number = Math.random): string | null {
  if (rand() < 0.08) return null;
  const category = MATCH_CATEGORIES[round.categoryId];
  const letter = previous[previous.length - 1];
  const words = Object.keys(playableWords(category)).filter((w) => w[0] === letter);
  const common = words.filter((w) => (category.words[w] ?? 0) >= 2.5);
  const pool = rand() < 0.7 && common.length > 0 ? common : words;
  // Its first choice of pool, then anything that fits.
  for (const w of [...shuffle(pool, rand), ...shuffle(words, rand)]) {
    if (checkEntry(round, w, used, previous).ok) return w;
  }
  return null;
}

/**
 * The letter a skip switches to: a different one, with plenty of unused words in the category
 * (so the skip actually helps). Null if there's no better letter.
 */
export function skipLetter(round: Round, used: string[], current: string, rand: () => number = Math.random): string | null {
  const category = MATCH_CATEGORIES[round.categoryId];
  const taken = new Set(used);
  const counts = new Map<string, number>();
  for (const w of Object.keys(playableWords(category))) {
    if (w[0] !== current && !taken.has(w) && !(category.general ?? []).includes(w)) counts.set(w[0], (counts.get(w[0]) ?? 0) + 1);
  }
  const best = Math.max(0, ...counts.values());
  const good = [...counts].filter(([, n]) => n >= Math.min(4, best)).map(([l]) => l);
  return good.length > 0 ? good[Math.floor(rand() * good.length)] : null;
}

/** Can the chain go on: is there an unused word that starts with this letter? */
export function hasNextWord(round: Round, used: string[], letter: string): boolean {
  return Object.keys(playableWords(MATCH_CATEGORIES[round.categoryId])).some(
    (w) => w[0] === letter && checkEntry(round, w, used, letter, true).ok
  );
}

/** How long a bot "thinks" before answering, in ms. */
export const botThinkMs = (rand: () => number = Math.random) => 2_500 + rand() * 6_500;

export function categoryLabel(categoryId: string): { name: string; singular: string } {
  const c = MATCH_CATEGORIES[categoryId];
  return { name: c.name, singular: c.singular };
}

/**
 * Final places by total score. Ties share a place (1, 2, 2, 4), and the podium shows places 1–3.
 */
export function standings(players: { id: string; name: string; score: number }[]) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return sorted.map((p) => ({ ...p, place: sorted.findIndex((q) => q.score === p.score) + 1 }));
}
