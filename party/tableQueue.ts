import { BOT_FILL_MS, PLAYERS } from "../features/match/rules";

/** People queueing together: one person, or a whole party. `key` is their id, or the party's code. */
export type Group<Member> = { key: string; members: Member[]; joinedAt: number };

/**
 * The queue for a table of 4. It decides who plays together and when bots are due, and nothing
 * else: it doesn't talk to players or start games. Groups are never split up.
 */
export class TableQueue<Member> {
  private waiting: Group<Member>[] = [];

  /**
   * Behavior: Gives everyone who is waiting.
   * Exceptions: None.
   * Returns: The groups, longest wait first.
   * Parameters: None.
   */
  get groups(): readonly Group<Member>[] {
    return this.waiting;
  }

  /**
   * Behavior: Says whether a group is waiting.
   * Exceptions: None.
   * Returns: True if it's in the queue.
   * Parameters:
   *   key - the group's key
   */
  has(key: string): boolean {
    return this.waiting.some((g) => g.key === key);
  }

  /**
   * Behavior: Puts a group at the back of the queue. Does nothing if it's already waiting.
   * Exceptions: None.
   * Returns: Nothing.
   * Parameters:
   *   key - the player's id, or the party's code
   *   members - everyone in the group
   *   now - the time, in milliseconds
   */
  add(key: string, members: Member[], now: number): void {
    if (!this.has(key)) this.waiting.push({ key, members, joinedAt: now });
  }

  /**
   * Behavior: Takes a group out of the queue.
   * Exceptions: None.
   * Returns: Everyone who was in the group. Empty if it wasn't waiting.
   * Parameters:
   *   key - the group's key
   */
  remove(key: string): Member[] {
    const out = this.waiting.filter((g) => g.key === key);
    this.waiting = this.waiting.filter((g) => g.key !== key);
    return out.flatMap((g) => g.members);
  }

  /**
   * Behavior: Works out when bots fill the empty seats: BOT_FILL_MS after the group that has
   *   waited longest joined.
   * Exceptions: None.
   * Returns: The time, in milliseconds, or null if nobody is waiting.
   * Parameters: None.
   */
  botsAt(): number | null {
    return this.waiting.length > 0 ? this.waiting[0].joinedAt + BOT_FILL_MS : null;
  }

  /**
   * Behavior: Finds the table a group would sit at if it filled up now: the group, and the others
   *   that fit in the seats left, longest wait first.
   * Exceptions: None.
   * Returns: The groups at that table, with this one first.
   * Parameters:
   *   first - a group in the queue
   */
  tableFor(first: Group<Member>): Group<Member>[] {
    const table = [first];
    let seats = PLAYERS - first.members.length;
    for (const g of this.waiting) {
      if (g === first || g.members.length > seats) continue;
      table.push(g);
      seats -= g.members.length;
    }
    return table;
  }

  /**
   * Behavior: Takes the next table that can start out of the queue: a full one, or once bots are
   *   due, the table of the group that has waited longest, full or not.
   * Exceptions: None.
   * Returns: The people at the table, or null if none can start yet.
   * Parameters:
   *   now - the time, in milliseconds
   */
  takeTable(now: number): Member[] | null {
    for (const [i, group] of this.waiting.entries()) {
      const table = this.tableFor(group);
      const people = table.flatMap((g) => g.members);
      const botsDue = i === 0 && now >= (this.botsAt() ?? Infinity);
      if (people.length !== PLAYERS && !botsDue) continue;
      this.waiting = this.waiting.filter((g) => !table.includes(g));
      return people;
    }
    return null;
  }
}
