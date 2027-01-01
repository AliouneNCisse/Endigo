type Timer = ReturnType<typeof setTimeout>;

/**
 * The timers of one Round Table game, and nothing else: one for the part of the game that's on
 * now, and one for each bot that's thinking. Keeping them together means stopping a game can't
 * leave one running.
 */
export class GameTimers {
  private phase: Timer | null = null;
  private bots = new Set<Timer>();
  private isStopped = false;

  /**
   * Behavior: Says whether the game's timers have been stopped for good.
   * Exceptions: None.
   * Returns: True once stop() has been called.
   * Parameters: None.
   */
  get stopped(): boolean {
    return this.isStopped;
  }

  /**
   * Behavior: Sets when the next part of the game begins. Replaces the last one that was set,
   *   because a game is only ever in one part at a time. Does nothing once stopped.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   ms - how long to wait, in milliseconds
   *   next - what to do then
   */
  setPhase(ms: number, next: () => void): void {
    if (this.isStopped) return;
    if (this.phase) clearTimeout(this.phase);
    this.phase = setTimeout(next, ms);
  }

  /**
   * Behavior: Has a bot do something after a pause. Any number of bots can be waiting at once.
   *   Does nothing once stopped.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   ms - how long the bot waits, in milliseconds
   *   act - what it does then
   */
  addBot(ms: number, act: () => void): void {
    if (this.isStopped) return;
    const timer = setTimeout(() => {
      this.bots.delete(timer);
      act();
    }, ms);
    this.bots.add(timer);
  }

  /**
   * Behavior: Cancels everything the bots were about to do. The game's own timer keeps going.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  clearBots(): void {
    for (const timer of this.bots) clearTimeout(timer);
    this.bots.clear();
  }

  /**
   * Behavior: Cancels every timer for good. New ones are ignored from now on.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters: None.
   */
  stop(): void {
    this.isStopped = true;
    if (this.phase) clearTimeout(this.phase);
    this.phase = null;
    this.clearBots();
  }
}
