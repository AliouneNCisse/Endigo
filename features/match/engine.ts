/**
 * Runs one Round Table game: the turns, timers, scores and bots. It doesn't care how players
 * are connected, so the same engine runs:
 * - in the browser, for practice games against bots (no server needed), and
 * - on the game server (party/server.ts), for live games between real people.
 */
import { randomMatchBackground, type BackgroundId } from "@/lib/backgrounds";
import {
  AFK_TURNS,
  CHAIN_MS,
  CHAIN_REVEAL_MS,
  INTRO_MS,
  ROUND_END_MS,
  ROUNDS,
  SKIP_COSTS,
  TURN_MS,
  botThinkMs,
  botWord,
  categoryLabel,
  checkEntry,
  planChain,
  hasNextWord,
  planRounds,
  skipLetter,
  turnOrder,
  type ChainWord,
  type Entry,
  type MatchView,
  type Phase,
  type Player,
  type Round,
} from "./rules";

export type EngineEvents = {
  /** Something changed: show everyone the new state. */
  state: (view: MatchView) => void;
  /** A player's word didn't count. */
  reject: (playerId: string, message: string) => void;
};

type Timer = ReturnType<typeof setTimeout>;

export class MatchEngine {
  players: (Player & { score: number; skipsUsed: number; skipPoints: number; afk: boolean; abandoned: boolean })[];
  rounds: Round[];
  chainRound: Round;
  background: BackgroundId;

  phase: Phase = "waiting";
  round = 0; // 1-based once play starts
  order: string[] = [];
  turnIndex = 0;
  deadline: number | null = null;
  entries: Entry[] = [];
  history: MatchView["history"] = [];
  chainWords: Record<string, ChainWord[]> = {};
  /** Letters players switched to with a skip. */
  letters: Record<string, string> = {};

  /** Phase 1 turns in a row each player let run out without trying anything. */
  private missed: Record<string, number> = {};
  /** Whether the player on turn has tried anything (an answer, right or wrong, or a skip). */
  private attempted = false;
  /** Real players who are here right now. Bots are always here. */
  private online = new Set<string>();
  private timer: Timer | null = null;
  private botTimers = new Set<Timer>();
  private stopped = false;

  constructor(
    players: Player[],
    private events: EngineEvents,
    rand: () => number = Math.random
  ) {
    this.players = players.map((p) => ({ ...p, score: 0, skipsUsed: 0, skipPoints: 0, afk: false, abandoned: false }));
    this.rounds = planRounds(rand);
    this.chainRound = planChain(this.rounds, rand);
    this.background = randomMatchBackground(rand);
  }

  /* --- players coming and going --- */

  join(playerId: string) {
    if (!this.players.some((p) => p.id === playerId && !p.abandoned)) return false;
    // Back after closing the tab (live games): take your seat back from the bot.
    this.players = this.players.map((p) =>
      p.id === playerId && p.standIn
        ? { id: p.id, name: p.standIn, score: p.score, skipsUsed: p.skipsUsed, skipPoints: p.skipPoints, afk: false, abandoned: false }
        : p
    );
    this.missed[playerId] = 0;
    this.online.add(playerId);
    this.emit();
    // Start as soon as every real player is here.
    if (this.phase === "waiting" && this.players.every((p) => this.isHere(p.id))) this.startRound(1);
    return true;
  }

  leave(playerId: string) {
    this.online.delete(playerId);
    const playing = this.phase !== "waiting" && this.phase !== "done";
    const player = this.players.find((p) => p.id === playerId);
    // Mid-game, a bot takes over their seat (and keeps their score going).
    if (playing && player && !player.bot && !player.abandoned) {
      const n = this.players.filter((p) => p.bot).length + 1;
      this.players = this.players.map((p) => (p.id === playerId ? { ...p, bot: true, name: `Bot${n}`, standIn: p.name, afk: false } : p));
    }
    // Only bots left: stop the game.
    if (this.players.every((p) => p.bot || !this.online.has(p.id))) return this.stop();
    if (playing && this.isBot(playerId)) {
      if (this.phase === "turn" && this.order[this.turnIndex] === playerId) this.botTurn(playerId);
      if (this.phase === "chain") this.botChain(playerId);
    }
    this.emit();
  }

  /** A player marked AFK says they're back: they carry on from wherever the game is. */
  back(playerId: string) {
    this.missed[playerId] = 0;
    this.setAfk(playerId, false);
    this.emit();
  }

  /** A player marked AFK chooses not to return: they're out, shown as "Abandoned", and their turns are skipped. */
  abandon(playerId: string) {
    const player = this.players.find((p) => p.id === playerId);
    if (!player || player.bot || player.abandoned) return;
    this.players = this.players.map((p) => (p.id === playerId ? { ...p, afk: false, abandoned: true } : p));
    this.online.delete(playerId);
    if (this.players.every((p) => p.bot || !this.online.has(p.id))) return this.stop();
    if (this.phase === "turn" && this.order[this.turnIndex] === playerId) {
      return this.finishTurn({ playerId, word: null, points: 0, tier: null, note: "abandoned" });
    }
    this.emit();
  }

  /** Start even if some players never turned up. */
  startNow() {
    if (this.phase === "waiting") this.startRound(1);
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.clearBots();
  }

  /* --- skips --- */

  /**
   * Swap the letter this player has to start with, for points. Phase 1: only on their own turn,
   * for that turn. Phase 2: for their next chain word.
   */
  skip(playerId: string) {
    if (this.stopped) return;
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return;
    if (player.skipsUsed >= SKIP_COSTS.length) return this.events.reject(playerId, "No skips left");

    let round: Round, used: string[], current: string;
    if (this.phase === "turn" && this.order[this.turnIndex] === playerId) {
      this.attempted = true;
      round = this.rounds[this.round - 1];
      used = this.usedSoFar();
      current = this.letters[playerId] ?? round.startWord[round.startWord.length - 1];
    } else if (this.phase === "chain" && this.deadline && Date.now() < this.deadline) {
      round = this.chainRound;
      const mine = this.chainWords[playerId] ?? [];
      used = mine.map((w) => w.word);
      current = this.letters[playerId] ?? (mine.length > 0 ? mine[mine.length - 1].word : round.startWord).slice(-1);
    } else return this.events.reject(playerId, "You can only skip on your turn");

    const next = skipLetter(round, used, current);
    if (!next) return this.events.reject(playerId, "No better letter to skip to");
    const cost = SKIP_COSTS[player.skipsUsed];
    this.players = this.players.map((p) =>
      p.id === playerId ? { ...p, score: p.score - cost, skipsUsed: p.skipsUsed + 1, skipPoints: p.skipPoints + cost } : p
    );
    this.letters = { ...this.letters, [playerId]: next };
    this.emit();
  }

  /* --- answers --- */

  submit(playerId: string, input: string) {
    if (this.stopped || typeof input !== "string") return;
    if (this.players.some((p) => p.id === playerId && p.abandoned)) return;

    // Phase 1: only the player whose turn it is may answer.
    if (this.phase === "turn" && this.order[this.turnIndex] === playerId) {
      this.attempted = true;
      const round = this.rounds[this.round - 1];
      const used = this.usedSoFar();
      const result = checkEntry(round, input, used, this.letters[playerId] ?? round.startWord, false);
      if (!result.ok) return this.events.reject(playerId, result.message);
      return this.finishTurn({ playerId, word: result.word, points: result.points, tier: result.tier });
    }

    // Phase 2: everyone builds their own chain at once.
    if (this.phase === "chain" && this.deadline && Date.now() < this.deadline) {
      if (this.players.some((p) => p.id === playerId && p.afk)) this.back(playerId); // typing again: not AFK
      const mine = this.chainWords[playerId] ?? [];
      const previous = mine.length > 0 ? mine[mine.length - 1].word : this.chainRound.startWord;
      const result = checkEntry(this.chainRound, input, mine.map((w) => w.word), this.letters[playerId] ?? previous, true);
      if (!result.ok) return this.events.reject(playerId, result.message);
      this.chainWords[playerId] = [...mine, { word: result.word, points: result.points, tier: result.tier }];
      // The chain carries on from this word's last letter, so a skip's letter is used up.
      this.letters = Object.fromEntries(Object.entries(this.letters).filter(([id]) => id !== playerId));
      // Nothing left that starts with it? Then nobody could go on, so they get a new letter for free.
      const used = this.chainWords[playerId].map((w) => w.word);
      const letter = result.word.slice(-1);
      const next = hasNextWord(this.chainRound, used, letter) ? null : skipLetter(this.chainRound, used, letter);
      if (next) this.letters = { ...this.letters, [playerId]: next };
      this.addPoints(playerId, result.points);
      this.emit();
    }
  }

  /* --- the game's timeline --- */

  private startRound(n: number) {
    this.round = n;
    this.phase = "intro";
    this.order = turnOrder(
      this.players.map((p) => p.id),
      n - 1
    );
    this.turnIndex = 0;
    this.entries = [];
    this.deadline = Date.now() + INTRO_MS;
    this.emit();
    this.later(INTRO_MS, () => this.startTurn());
  }

  private startTurn(): void {
    const id = this.order[this.turnIndex];
    this.attempted = false;
    // A player who has abandoned, left, or is AFK loses their turn.
    const seat = this.players.find((p) => p.id === id);
    if (seat?.abandoned) return this.finishTurn({ playerId: id, word: null, points: 0, tier: null, note: "abandoned" });
    if (!this.isHere(id)) return this.timeOut(id);
    if (seat?.afk) return this.finishTurn({ playerId: id, word: null, points: 0, tier: null, note: "afk" });
    this.phase = "turn";
    this.deadline = Date.now() + TURN_MS;
    this.emit();
    this.later(TURN_MS, () => this.timeOut(id));
    if (this.isBot(id)) this.botTurn(id);
  }

  /** A bot thinks for a moment, then answers (or, now and then, runs out of time like a person). */
  private botTurn(id: string) {
    const round = this.round;
    this.botLater(botThinkMs(), () => {
      if (this.phase !== "turn" || this.round !== round || this.order[this.turnIndex] !== id || !this.isBot(id)) return;
      const word = botWord(this.rounds[round - 1], this.usedSoFar());
      if (word) this.submit(id, word);
    });
  }

  private setAfk(playerId: string, afk: boolean) {
    this.players = this.players.map((p) => (p.id === playerId && p.afk !== afk ? { ...p, afk } : p));
  }

  /** Out of time (or gone): the turn ends with no word. */
  private timeOut(playerId: string) {
    this.finishTurn({ playerId, word: null, points: 0, tier: null });
  }

  private finishTurn(entry: Entry): void {
    // Three turns in a row with no answer and no attempt: AFK, and their turns get skipped.
    if (!this.isBot(entry.playerId) && !entry.note && !this.players.some((p) => p.id === entry.playerId && p.abandoned)) {
      const id = entry.playerId;
      this.missed[id] = entry.word || this.attempted ? 0 : (this.missed[id] ?? 0) + 1;
      if (this.missed[id] >= AFK_TURNS) this.setAfk(id, true);
    }
    this.entries = [...this.entries, entry];
    this.letters = {}; // a phase 1 skip only lasts for that turn
    this.addPoints(entry.playerId, entry.points);
    this.turnIndex += 1;
    if (this.turnIndex < this.order.length) return this.startTurn();
    // Everyone has had a go: show the round's answers, then move on.
    const round = this.rounds[this.round - 1];
    this.history = [
      ...this.history,
      { round: this.round, category: categoryLabel(round.categoryId).name, startWord: round.startWord, entries: this.entries },
    ];
    this.phase = "roundEnd";
    this.deadline = Date.now() + ROUND_END_MS;
    this.emit();
    this.later(ROUND_END_MS, () => (this.round < ROUNDS ? this.startRound(this.round + 1) : this.startChain()));
  }

  /** Phase 2: a 10-second look at the category and word, then 60 seconds of chaining. */
  private startChain() {
    this.phase = "chainReveal";
    this.round = ROUNDS + 1;
    this.entries = [];
    this.order = [];
    this.chainWords = Object.fromEntries(this.players.map((p) => [p.id, []]));
    this.letters = {};
    this.deadline = Date.now() + CHAIN_REVEAL_MS;
    this.emit();
    this.later(CHAIN_REVEAL_MS, () => {
      this.phase = "chain";
      this.deadline = Date.now() + CHAIN_MS;
      this.emit();
      for (const p of this.players) if (p.bot) this.botChain(p.id);
      this.later(CHAIN_MS, () => {
        this.phase = "done";
        this.deadline = null;
        this.clearBots();
        this.emit();
      });
    });
  }

  /** A bot adds a word to its chain every few seconds until time runs out. */
  private botChain(id: string) {
    this.botLater(3_000 + Math.random() * 5_000, () => {
      if (this.phase !== "chain" || !this.isBot(id)) return;
      const mine = this.chainWords[id] ?? [];
      const previous = this.letters[id] ?? (mine.length > 0 ? mine[mine.length - 1].word : this.chainRound.startWord);
      const word = botWord(this.chainRound, mine.map((w) => w.word), previous);
      if (word) this.submit(id, word);
      this.botChain(id); // a miss is just a slow moment; try again
    });
  }

  /* --- helpers --- */

  /** Phase 1: every word played in any round so far, plus every round's starting word. No repeats, ever. */
  private usedSoFar() {
    const played = [...this.history.flatMap((h) => h.entries), ...this.entries].flatMap((e) => (e.word ? [e.word] : []));
    return [...this.rounds.map((r) => r.startWord), ...played];
  }

  isBot(playerId: string) {
    return this.players.some((p) => p.id === playerId && p.bot);
  }

  isHere(playerId: string) {
    return this.isBot(playerId) || this.online.has(playerId);
  }

  private later(ms: number, fn: () => void) {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(fn, ms);
  }

  private botLater(ms: number, fn: () => void) {
    if (this.stopped) return;
    const t = setTimeout(() => {
      this.botTimers.delete(t);
      fn();
    }, ms);
    this.botTimers.add(t);
  }

  private clearBots() {
    for (const t of this.botTimers) clearTimeout(t);
    this.botTimers.clear();
  }

  private addPoints(playerId: string, points: number) {
    this.players = this.players.map((p) => (p.id === playerId ? { ...p, score: p.score + points } : p));
  }

  private emit() {
    if (!this.stopped) this.events.state(this.view());
  }

  view(): MatchView {
    const inPhase1 = this.round >= 1 && this.round <= ROUNDS;
    const round = inPhase1 ? this.rounds[this.round - 1] : null;
    const chainStarted = this.phase === "chainReveal" || this.phase === "chain" || this.phase === "done";
    return {
      phase: this.phase,
      round: this.round,
      rounds: ROUNDS,
      background: this.background,
      category: round ? categoryLabel(round.categoryId) : null,
      startWord: round?.startWord ?? null,
      letter: round ? round.startWord[round.startWord.length - 1] : null,
      order: this.order,
      activeId: this.phase === "turn" ? this.order[this.turnIndex] : null,
      deadline: this.deadline,
      serverNow: Date.now(),
      players: this.players.map((p) => ({ ...p, connected: this.isHere(p.id) })),
      entries: this.entries,
      history: this.history,
      letters: this.letters,
      chain: chainStarted
        ? { category: categoryLabel(this.chainRound.categoryId), startWord: this.chainRound.startWord, words: this.chainWords }
        : null,
    };
  }
}
