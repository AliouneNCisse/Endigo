import type { GameTimers } from "./gameTimers";
import { botThinkMs } from "./rules";

/** The pause before each word of a bot's chain: at least this long, plus up to BOT_CHAIN_EXTRA_MS. */
const BOT_CHAIN_MS = 3_000;
const BOT_CHAIN_EXTRA_MS = 5_000;

/**
 * Makes the bots play at a human pace: they think for a moment, then answer. Bots answer through
 * the same `submit` as people, so they follow the same rules. Which word they try is decided by
 * botWord() in rules.ts.
 */
export class BotPlayers {
  /**
   * Behavior: Prepares the bots of one game. They do nothing until told to.
   * Exceptions: None.
   * Returns: The bots' controller.
   * Parameters:
   *   timers - the game's timers, so the bots stop when the game does
   *   submit - gives a player's word to the game
   */
  constructor(
    private timers: GameTimers,
    private submit: (playerId: string, word: string) => void
  ) {}

  /**
   * Behavior: Has a bot think, then answer its turn. If it can't come up with a word it says
   *   nothing, and its turn runs out like a person's would.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - the bot
   *   stillOn - whether it's still this bot's turn by the time it has thought
   *   pick - chooses a word, or null if it has none
   */
  takeTurn(playerId: string, stillOn: () => boolean, pick: () => string | null): void {
    this.timers.addBot(botThinkMs(), () => {
      if (!stillOn()) return;
      const word = pick();
      if (word) this.submit(playerId, word);
    });
  }

  /**
   * Behavior: Has a bot add a word to its chain every few seconds until the chain race is over.
   *   When it can't think of one, it tries again after the next pause.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - the bot
   *   stillOn - whether the race is on and this seat is still a bot's
   *   pick - chooses a word, or null if it has none
   */
  buildChain(playerId: string, stillOn: () => boolean, pick: () => string | null): void {
    this.timers.addBot(BOT_CHAIN_MS + Math.random() * BOT_CHAIN_EXTRA_MS, () => {
      if (!stillOn()) return;
      const word = pick();
      if (word) this.submit(playerId, word);
      this.buildChain(playerId, stillOn, pick);
    });
  }
}
