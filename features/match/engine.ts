/**
 * Runs one Round Table game. It doesn't care how players are connected, so the same engine runs:
 * - in the browser, for practice games against bots (no server needed), and
 * - on the game server (party/matchRoom.ts), for live games between real people.
 */
import { randomMatchBackground, type BackgroundId } from "@/lib/backgrounds";
import { BotPlayers } from "./botPlayers";
import { GameTimers } from "./gameTimers";
import { Roster } from "./roster";
import {
  CHAIN_MS,
  CHAIN_REVEAL_MS,
  INTRO_MS,
  ROUND_END_MS,
  ROUNDS,
  SKIP_COSTS,
  TURN_MS,
  botWord,
  categoryLabel,
  checkEntry,
  hasNextWord,
  planChain,
  planRounds,
  skipLetter,
  turnOrder,
  type Entry,
  type MatchView,
  type Phase,
  type Player,
  type Round,
} from "./rules";
import { WordRecord } from "./wordRecord";

export type EngineEvents = {
  /** Something changed: show everyone the new state. */
  state: (view: MatchView) => void;
  /** A player's word didn't count. */
  reject: (playerId: string, message: string) => void;
};

/**
 * The course of one game: which part it's in, whose turn it is, and what each thing a player does
 * leads to. Each other job belongs to a class of its own: seats and scores (Roster), words played
 * (WordRecord), timers (GameTimers) and bots (BotPlayers). The rules themselves are in rules.ts.
 */
export class MatchEngine {
  rounds: Round[];
  chainRound: Round;
  readonly background: BackgroundId;

  private phase: Phase = "waiting";
  private round = 0; // 1-based once play starts
  private order: string[] = [];
  private turnIndex = 0;
  private deadline: number | null = null;
  /** Whether the player on turn has tried anything (an answer, right or wrong, or a skip). */
  private attempted = false;

  private roster: Roster;
  private words = new WordRecord();
  private timers = new GameTimers();
  private bots = new BotPlayers(this.timers, (playerId, word) => this.submit(playerId, word));

  /**
   * Behavior: Sets up a game and plans its categories, starting words and background. Nothing
   *   happens until the players join.
   * Exceptions: None.
   * Returns: The new game.
   * Parameters:
   *   players - the people and bots, in seating order
   *   events - told about every change, and every word that doesn't count
   *   rand - gives random numbers from 0 up to 1 (Math.random unless a test needs its own)
   */
  constructor(
    players: Player[],
    private events: EngineEvents,
    rand: () => number = Math.random
  ) {
    this.roster = new Roster(players);
    this.rounds = planRounds(rand);
    this.chainRound = planChain(this.rounds, rand);
    this.background = randomMatchBackground(rand);
  }

  /**
   * Behavior: Gives this round's answers so far.
   * Exceptions: None.
   * Returns: One entry for each turn that is over, in order.
   * Parameters: None.
   */
  get entries(): Entry[] {
    return this.words.entries;
  }

  /* --- players coming and going --- */

  /**
   * Behavior: Lets a player in, or back in. The game starts when the last real player arrives.
   * Exceptions: None.
   * Returns: True if they're in. False if this isn't their game, or they had abandoned it.
   * Parameters:
   *   playerId - who is joining
   */
  join(playerId: string): boolean {
    if (!this.roster.arrive(playerId)) return false;
    this.emit();
    if (this.phase === "waiting" && this.roster.everyoneIsHere()) this.startRound(1);
    return true;
  }

  /**
   * Behavior: Handles a player closing their tab. Once the game has begun, a bot takes over their
   *   seat until they return. The game stops if no real player is left.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who left
   */
  leave(playerId: string): void {
    this.roster.depart(playerId);
    const playing = this.phase !== "waiting" && this.phase !== "done";
    if (playing) this.roster.addStandIn(playerId);
    if (this.roster.onlyBotsLeft()) return this.stop();
    if (playing && this.roster.isBot(playerId)) {
      if (this.isOnTurn(playerId)) this.startBotTurn(playerId);
      if (this.phase === "chain") this.startBotChain(playerId);
    }
    this.emit();
  }

  /**
   * Behavior: A player marked AFK says they're back, and carries on from wherever the game is.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who is back
   */
  back(playerId: string): void {
    this.roster.markActive(playerId);
    this.emit();
  }

  /**
   * Behavior: A player gives up their seat for good. They're shown as "Abandoned" and their turns
   *   are skipped, including the one they may be on. The game stops if no real player is left.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who isn't coming back
   */
  abandon(playerId: string): void {
    if (!this.roster.abandon(playerId)) return;
    if (this.roster.onlyBotsLeft()) return this.stop();
    if (this.isOnTurn(playerId)) return this.finishTurn({ playerId, word: null, points: 0, tier: null, note: "abandoned" });
    this.emit();
  }

  /**
   * Behavior: Starts the game even if some players never turned up. Does nothing if it's already on.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  startNow(): void {
    if (this.phase === "waiting") this.startRound(1);
  }

  /**
   * Behavior: Ends the game where it is. Every timer stops, and nobody is told about anything more.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  stop(): void {
    this.timers.stop();
  }

  /* --- what players do --- */

  /**
   * Behavior: Swaps the letter a player has to start with, and charges them for it. In phase 1
   *   it's only for the turn they're on. In phase 2 it's for their next word. If they can't skip
   *   now, they're told why and it costs nothing.
   * Exceptions: None. Problems go to events.reject.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who is skipping
   */
  skip(playerId: string): void {
    const seat = this.roster.seat(playerId);
    if (this.timers.stopped || !seat) return;
    if (seat.skipsUsed >= SKIP_COSTS.length) return this.events.reject(playerId, "No skips left");

    let round: Round, used: string[];
    if (this.isOnTurn(playerId)) {
      this.attempted = true;
      round = this.currentRound();
      used = this.words.usedInRounds(this.rounds);
    } else if (this.isChainOpen()) {
      round = this.chainRound;
      used = this.words.chainOf(playerId);
    } else return this.events.reject(playerId, "You can only skip on your turn");

    const next = skipLetter(round, used, this.previousFor(playerId).slice(-1));
    if (!next) return this.events.reject(playerId, "No better letter to skip to");
    this.roster.chargeSkip(playerId);
    this.words.giveLetter(playerId, next);
    this.emit();
  }

  /**
   * Behavior: Takes a player's word. In phase 1 it's their answer, and only counts on their own
   *   turn. In phase 2 it's the next word of their chain. At any other time it's ignored.
   * Exceptions: None. A word that isn't allowed goes to events.reject.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who is answering
   *   input - what they typed, in any capitals
   */
  submit(playerId: string, input: string): void {
    if (this.timers.stopped || typeof input !== "string" || this.roster.seat(playerId)?.abandoned) return;
    if (this.isOnTurn(playerId)) this.answer(playerId, input);
    else if (this.isChainOpen()) this.extendChain(playerId, input);
  }

  /**
   * Behavior: Describes the game as it is now: everything a player's screen needs to draw it.
   * Exceptions: None.
   * Returns: A snapshot. It won't change as the game goes on.
   * Parameters: None.
   */
  view(): MatchView {
    const round = this.round >= 1 && this.round <= ROUNDS ? this.currentRound() : null;
    const chainStarted = this.phase === "chainReveal" || this.phase === "chain" || this.phase === "done";
    return {
      phase: this.phase,
      round: this.round,
      rounds: ROUNDS,
      background: this.background,
      category: round ? categoryLabel(round.categoryId) : null,
      startWord: round?.startWord ?? null,
      letter: round ? round.startWord.slice(-1) : null,
      order: this.order,
      activeId: this.phase === "turn" ? this.order[this.turnIndex] : null,
      deadline: this.deadline,
      serverNow: Date.now(),
      players: this.roster.seats.map((s) => ({ ...s, connected: this.roster.isHere(s.id) })),
      entries: this.words.entries,
      history: this.words.history,
      letters: this.words.letters,
      chain: chainStarted
        ? { category: categoryLabel(this.chainRound.categoryId), startWord: this.chainRound.startWord, words: this.words.chains }
        : null,
    };
  }

  /* --- the game's timeline --- */

  /**
   * Behavior: Shows a round's category and starting word, then starts its first turn.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   number - which round, from 1 to ROUNDS
   */
  private startRound(number: number): void {
    this.round = number;
    this.order = turnOrder(
      this.roster.seats.map((s) => s.id),
      number - 1
    );
    this.turnIndex = 0;
    this.words.startRound();
    this.enter("intro", INTRO_MS, () => this.startTurn());
  }

  /**
   * Behavior: Gives the next player their turn. A player who has abandoned the game, isn't here or
   *   is AFK loses it straight away.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  private startTurn(): void {
    const playerId = this.order[this.turnIndex];
    const seat = this.roster.seat(playerId);
    const noWord = { playerId, word: null, points: 0, tier: null };
    this.attempted = false;
    if (seat?.abandoned) return this.finishTurn({ ...noWord, note: "abandoned" });
    if (!this.roster.isHere(playerId)) return this.finishTurn(noWord);
    if (seat?.afk) return this.finishTurn({ ...noWord, note: "afk" });
    this.enter("turn", TURN_MS, () => this.finishTurn(noWord));
    if (this.roster.isBot(playerId)) this.startBotTurn(playerId);
  }

  /**
   * Behavior: Writes down how a turn went and moves on: to the next player, or when everyone has
   *   had a go, to the round's answers and then the next round or phase 2.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   entry - the player's answer, or why there is none
   */
  private finishTurn(entry: Entry): void {
    // A turn that was skipped for them says nothing about whether they're there.
    if (!entry.note) this.roster.recordTurn(entry.playerId, entry.word !== null || this.attempted);
    this.words.addEntry(entry);
    this.roster.addPoints(entry.playerId, entry.points);
    this.turnIndex += 1;
    if (this.turnIndex < this.order.length) return this.startTurn();
    const { categoryId, startWord } = this.currentRound();
    this.words.finishRound(this.round, categoryLabel(categoryId).name, startWord);
    this.enter("roundEnd", ROUND_END_MS, () => (this.round < ROUNDS ? this.startRound(this.round + 1) : this.startChain()));
  }

  /**
   * Behavior: Plays phase 2: everyone reads the category and word, then builds their own chain at
   *   the same time until the clock runs out and the game is over.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  private startChain(): void {
    this.round = ROUNDS + 1;
    this.order = [];
    this.words.startChains(this.roster.seats.map((s) => s.id));
    this.enter("chainReveal", CHAIN_REVEAL_MS, () => {
      this.enter("chain", CHAIN_MS, () => this.finish());
      for (const s of this.roster.seats) if (s.bot) this.startBotChain(s.id);
    });
  }

  /**
   * Behavior: Ends the game and shows the final scores.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  private finish(): void {
    this.phase = "done";
    this.deadline = null;
    this.timers.clearBots();
    this.emit();
  }

  /**
   * Behavior: Moves the game into a part that lasts a set time, and tells everyone.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   phase - the part that begins now
   *   ms - how long it lasts, in milliseconds
   *   next - what happens when that time is up
   */
  private enter(phase: Phase, ms: number, next: () => void): void {
    this.phase = phase;
    this.deadline = Date.now() + ms;
    this.emit();
    this.timers.setPhase(ms, next);
  }

  /* --- answers --- */

  /**
   * Behavior: Checks the answer of the player on turn. A good one ends their turn. A bad one can
   *   be tried again until the time is up.
   * Exceptions: None. A word that isn't allowed goes to events.reject.
   * Returns: Nothing.
   * Parameters:
   *   playerId - the player on turn
   *   input - what they typed
   */
  private answer(playerId: string, input: string): void {
    this.attempted = true;
    const used = this.words.usedInRounds(this.rounds);
    const result = checkEntry(this.currentRound(), input, used, this.previousFor(playerId), false);
    if (!result.ok) return this.events.reject(playerId, result.message);
    this.finishTurn({ playerId, word: result.word, points: result.points, tier: result.tier });
  }

  /**
   * Behavior: Adds a word to a player's chain and scores it. Typing again ends being AFK. If no
   *   unused word starts with its last letter, they get a new letter for free.
   * Exceptions: None. A word that isn't allowed goes to events.reject.
   * Returns: Nothing.
   * Parameters:
   *   playerId - whose chain
   *   input - what they typed
   */
  private extendChain(playerId: string, input: string): void {
    if (this.roster.seat(playerId)?.afk) this.back(playerId);
    const result = checkEntry(this.chainRound, input, this.words.chainOf(playerId), this.previousFor(playerId), true);
    if (!result.ok) return this.events.reject(playerId, result.message);
    this.words.addToChain(playerId, { word: result.word, points: result.points, tier: result.tier });
    const used = this.words.chainOf(playerId);
    const letter = result.word.slice(-1);
    const free = hasNextWord(this.chainRound, used, letter) ? null : skipLetter(this.chainRound, used, letter);
    if (free) this.words.giveLetter(playerId, free);
    this.roster.addPoints(playerId, result.points);
    this.emit();
  }

  /* --- bots --- */

  /**
   * Behavior: Has a bot play the turn it's on now.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - the bot
   */
  private startBotTurn(playerId: string): void {
    const round = this.round;
    this.bots.takeTurn(
      playerId,
      () => this.round === round && this.isOnTurn(playerId) && this.roster.isBot(playerId),
      () => botWord(this.currentRound(), this.words.usedInRounds(this.rounds), this.previousFor(playerId))
    );
  }

  /**
   * Behavior: Has a bot build its own chain for the rest of phase 2.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - the bot
   */
  private startBotChain(playerId: string): void {
    this.bots.buildChain(
      playerId,
      () => this.phase === "chain" && this.roster.isBot(playerId),
      () => botWord(this.chainRound, this.words.chainOf(playerId), this.previousFor(playerId))
    );
  }

  /* --- where the game is --- */

  /**
   * Behavior: Gives phase 1's current round.
   * Exceptions: None. Only call it from round 1 to ROUNDS: there is no such round at other times.
   * Returns: Its category and starting word.
   * Parameters: None.
   */
  private currentRound(): Round {
    return this.rounds[this.round - 1];
  }

  /**
   * Behavior: Says whether it's this player's turn in phase 1.
   * Exceptions: None.
   * Returns: True if they can answer now.
   * Parameters:
   *   playerId - who
   */
  private isOnTurn(playerId: string): boolean {
    return this.phase === "turn" && this.order[this.turnIndex] === playerId;
  }

  /**
   * Behavior: Says whether phase 2's race is on. Words that arrive after the time is up are late,
   *   even if the timer hasn't gone off yet.
   * Exceptions: None.
   * Returns: True while players can add to their chains.
   * Parameters: None.
   */
  private isChainOpen(): boolean {
    return this.phase === "chain" && this.deadline !== null && Date.now() < this.deadline;
  }

  /**
   * Behavior: Finds what a player's next word has to follow: the letter they skipped to, their
   *   chain's last word in phase 2, or else the starting word.
   * Exceptions: None.
   * Returns: A word or a single letter. Their next word starts with its last letter.
   * Parameters:
   *   playerId - who
   */
  private previousFor(playerId: string): string {
    const skippedTo = this.words.letters[playerId];
    if (skippedTo) return skippedTo;
    return this.phase === "chain" ? (this.words.chainOf(playerId).at(-1) ?? this.chainRound.startWord) : this.currentRound().startWord;
  }

  /**
   * Behavior: Sends everyone the game as it is now, unless it has been stopped.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  private emit(): void {
    if (!this.timers.stopped) this.events.state(this.view());
  }
}
