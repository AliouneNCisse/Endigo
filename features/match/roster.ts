import { AFK_TURNS, SKIP_COSTS, type Player } from "./rules";

/** A player's place at the table, and how they're doing. */
export type Seat = Player & { score: number; skipsUsed: number; skipPoints: number; afk: boolean; abandoned: boolean };

/**
 * Who is at the table in one Round Table game: each player's seat and score, who is here, AFK or
 * gone, and which bots are standing in. It knows nothing about turns, words or time.
 *
 * Seats are replaced, never changed in place, so a list that was already sent to the players'
 * screens stays as it was.
 */
export class Roster {
  /** Everyone, in seating order. */
  seats: Seat[];
  /** Real players who are here right now. Bots are always here. */
  private online = new Set<string>();
  /** Turns in a row each player let run out without trying anything. */
  private missed: Record<string, number> = {};

  /**
   * Behavior: Seats the players in the order given, each with no points and every skip left.
   *   Real players count as away until they arrive.
   * Exceptions: None.
   * Returns: The new roster.
   * Parameters:
   *   players - the people and bots in the game
   */
  constructor(players: Player[]) {
    this.seats = players.map((p) => ({ ...p, score: 0, skipsUsed: 0, skipPoints: 0, afk: false, abandoned: false }));
  }

  /**
   * Behavior: Finds a player's seat.
   * Exceptions: None.
   * Returns: The seat, or undefined if nobody in this game has that id.
   * Parameters:
   *   playerId - whose seat
   */
  seat(playerId: string): Seat | undefined {
    return this.seats.find((s) => s.id === playerId);
  }

  /**
   * Behavior: Says whether a bot is playing this seat, including one standing in for a person.
   * Exceptions: None.
   * Returns: True for a bot. False for a person, or an id that isn't in the game.
   * Parameters:
   *   playerId - whose seat
   */
  isBot(playerId: string): boolean {
    return this.seat(playerId)?.bot === true;
  }

  /**
   * Behavior: Says whether somebody can play this seat right now.
   * Exceptions: None.
   * Returns: True for every bot, and for a person who is connected.
   * Parameters:
   *   playerId - whose seat
   */
  isHere(playerId: string): boolean {
    return this.isBot(playerId) || this.online.has(playerId);
  }

  /**
   * Behavior: Says whether the whole table has turned up.
   * Exceptions: None.
   * Returns: True if every seat can be played.
   * Parameters: None.
   */
  everyoneIsHere(): boolean {
    return this.seats.every((s) => this.isHere(s.id));
  }

  /**
   * Behavior: Says whether there is still a real person to play for.
   * Exceptions: None.
   * Returns: True if no real player is connected.
   * Parameters: None.
   */
  onlyBotsLeft(): boolean {
    return this.seats.every((s) => s.bot || !this.online.has(s.id));
  }

  /**
   * Behavior: Marks a player as here. If a bot was standing in for them, they get their seat back
   *   with the score it has now.
   * Exceptions: None.
   * Returns: True if they're in. False if they aren't in this game, or had abandoned it.
   * Parameters:
   *   playerId - who arrived
   */
  arrive(playerId: string): boolean {
    const seat = this.seat(playerId);
    if (!seat || seat.abandoned) return false;
    if (seat.standIn) {
      const { id, standIn, score, skipsUsed, skipPoints } = seat;
      this.replace(playerId, () => ({ id, name: standIn, score, skipsUsed, skipPoints, afk: false, abandoned: false }));
    }
    this.missed[playerId] = 0;
    this.online.add(playerId);
    return true;
  }

  /**
   * Behavior: Marks a player as away. They keep their seat.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who left
   */
  depart(playerId: string): void {
    this.online.delete(playerId);
  }

  /**
   * Behavior: Puts a bot in a person's seat. It takes over their score and skips, and their name
   *   is kept for when they come back. Does nothing for a bot, or a player who abandoned the game.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - whose seat the bot takes
   */
  addStandIn(playerId: string): void {
    const seat = this.seat(playerId);
    if (!seat || seat.bot || seat.abandoned) return;
    const number = this.seats.filter((s) => s.bot).length + 1;
    this.replace(playerId, (s) => ({ ...s, bot: true, name: `Bot${number}`, standIn: s.name, afk: false }));
  }

  /**
   * Behavior: Takes a player out of the game for good: they're shown as "Abandoned" and can't
   *   come back. Does nothing for a bot, or someone who had already abandoned it.
   * Exceptions: None.
   * Returns: True if they were taken out by this call.
   * Parameters:
   *   playerId - who gave up their seat
   */
  abandon(playerId: string): boolean {
    const seat = this.seat(playerId);
    if (!seat || seat.bot || seat.abandoned) return false;
    this.replace(playerId, (s) => ({ ...s, afk: false, abandoned: true }));
    this.online.delete(playerId);
    return true;
  }

  /**
   * Behavior: Ends a player's AFK, and forgets the turns they missed.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who is playing again
   */
  markActive(playerId: string): void {
    this.missed[playerId] = 0;
    this.setAfk(playerId, false);
  }

  /**
   * Behavior: Keeps count of a person's turns. After AFK_TURNS in a row without trying anything
   *   they're marked AFK. One try starts the count again. Bots and abandoned seats aren't counted.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - whose turn it was
   *   tried - whether they answered, right or wrong, or skipped
   */
  recordTurn(playerId: string, tried: boolean): void {
    if (this.isBot(playerId) || this.seat(playerId)?.abandoned) return;
    this.missed[playerId] = tried ? 0 : (this.missed[playerId] ?? 0) + 1;
    if (this.missed[playerId] >= AFK_TURNS) this.setAfk(playerId, true);
  }

  /**
   * Behavior: Adds points to a player's score.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who earned them
   *   points - how many
   */
  addPoints(playerId: string, points: number): void {
    this.replace(playerId, (s) => ({ ...s, score: s.score + points }));
  }

  /**
   * Behavior: Uses up one of a player's skips and takes what it costs off their score. Each one
   *   costs more than the last. Does nothing if they have none left.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who skipped
   */
  chargeSkip(playerId: string): void {
    const cost = SKIP_COSTS[this.seat(playerId)?.skipsUsed ?? SKIP_COSTS.length];
    if (cost === undefined) return;
    this.replace(playerId, (s) => ({ ...s, score: s.score - cost, skipsUsed: s.skipsUsed + 1, skipPoints: s.skipPoints + cost }));
  }

  /**
   * Behavior: Marks a player AFK, or not.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - who
   *   afk - whether they're away from their keyboard
   */
  private setAfk(playerId: string, afk: boolean): void {
    this.replace(playerId, (s) => (s.afk === afk ? s : { ...s, afk }));
  }

  /**
   * Behavior: Swaps one player's seat for a changed copy and leaves the others alone.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   playerId - whose seat
   *   change - makes the new seat from the old one
   */
  private replace(playerId: string, change: (seat: Seat) => Seat): void {
    this.seats = this.seats.map((s) => (s.id === playerId ? change(s) : s));
  }
}
