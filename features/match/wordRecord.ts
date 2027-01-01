import type { ChainWord, Entry, MatchView, Round } from "./rules";

/**
 * Every word played in one Round Table game: this round's answers, the finished rounds, the
 * chains of phase 2, and the letters players have skipped to. It only remembers. Whether a word
 * is allowed is decided by rules.ts.
 */
export class WordRecord {
  /** This round's answers so far. */
  entries: Entry[] = [];
  /** The rounds that are over. */
  history: MatchView["history"] = [];
  /** Phase 2: each player's chain. */
  chains: Record<string, ChainWord[]> = {};
  /** The letter a player has to start with instead, after a skip or a dead end. */
  letters: Record<string, string> = {};

  /**
   * Behavior: Lists the words nobody can play any more in phase 1: every answer so far, and the
   *   starting word of every round, including the rounds still to come.
   * Exceptions: None.
   * Returns: The words, in capitals.
   * Parameters:
   *   rounds - all of phase 1's rounds
   */
  usedInRounds(rounds: Round[]): string[] {
    const played = [...this.history.flatMap((h) => h.entries), ...this.entries].flatMap((e) => (e.word ? [e.word] : []));
    return [...rounds.map((r) => r.startWord), ...played];
  }

  /**
   * Behavior: Lists the words in a player's phase 2 chain.
   * Exceptions: None.
   * Returns: The words, oldest first. Empty if they have none yet.
   * Parameters:
   *   playerId - whose chain
   */
  chainOf(playerId: string): string[] {
    return (this.chains[playerId] ?? []).map((w) => w.word);
  }

  /**
   * Behavior: Clears the last round's answers, ready for a new round.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  startRound(): void {
    this.entries = [];
  }

  /**
   * Behavior: Adds the result of a turn. Letters from skips are dropped, since in phase 1 they
   *   only last for that turn.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   entry - what the player answered, or why there is no answer
   */
  addEntry(entry: Entry): void {
    this.entries = [...this.entries, entry];
    this.letters = {};
  }

  /**
   * Behavior: Moves this round's answers into the history.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   round - the round's number, from 1
   *   category - its category's display name
   *   startWord - its starting word
   */
  finishRound(round: number, category: string, startWord: string): void {
    this.history = [...this.history, { round, category, startWord, entries: this.entries }];
  }

  /**
   * Behavior: Gets ready for phase 2: an empty chain for everyone, and no letters from skips.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerIds - everyone in the game
   */
  startChains(playerIds: string[]): void {
    this.entries = [];
    this.letters = {};
    this.chains = Object.fromEntries(playerIds.map((id) => [id, []]));
  }

  /**
   * Behavior: Adds a word to a player's chain. Their skip letter is used up, because the chain
   *   carries on from this word's last letter.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - whose chain
   *   word - the word and what it earned
   */
  addToChain(playerId: string, word: ChainWord): void {
    this.chains = { ...this.chains, [playerId]: [...(this.chains[playerId] ?? []), word] };
    this.letters = Object.fromEntries(Object.entries(this.letters).filter(([id]) => id !== playerId));
  }

  /**
   * Behavior: Gives a player a different letter to start their next word with.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who gets it
   *   letter - one capital letter
   */
  giveLetter(playerId: string, letter: string): void {
    this.letters = { ...this.letters, [playerId]: letter };
  }
}
