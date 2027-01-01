import { MAX_PARTY, type Party, type Player } from "../features/match/rules";
import { isPartyCode, newPartyCode } from "../lib/partyCode";

/** Where used codes are remembered. Cloudflare's storage fits this, and so does a Map in tests. */
export type CodeStore = {
  get: (key: string) => Promise<unknown>;
  put: (key: string, value: number) => Promise<void>;
};

/**
 * The parties: who is in each one, who leads it, and its code. It knows nothing about connections
 * or the queue, so whoever changes a party has to tell its members.
 */
export class PartyRegistry {
  private parties = new Map<string, Party>(); // by code
  private codes = new Map<string, string>(); // player id -> party code

  /**
   * Behavior: Starts with no parties. Codes from earlier parties are still remembered.
   * Exceptions: None.
   * Returns: The new registry.
   * Parameters:
   *   usedCodes - remembers every code ever handed out
   */
  constructor(private usedCodes: CodeStore) {}

  /**
   * Behavior: Finds the party a player is in.
   * Exceptions: None.
   * Returns: The party, or undefined if they aren't in one.
   * Parameters:
   *   playerId - who
   */
  partyOf(playerId: string): Party | undefined {
    return this.parties.get(this.codes.get(playerId) ?? "");
  }

  /**
   * Behavior: Makes a party with this player as its leader and only member. They must have left
   *   any other party first.
   * Exceptions: Rejects if the store of used codes can't be read or written.
   * Returns: The new party.
   * Parameters:
   *   leader - who is making it
   */
  async create(leader: Player): Promise<Party> {
    const party: Party = { code: await this.claimCode(), leaderId: leader.id, members: [leader] };
    this.parties.set(party.code, party);
    this.codes.set(leader.id, party.code);
    return party;
  }

  /**
   * Behavior: Checks whether a party can take one more player.
   * Exceptions: None.
   * Returns: What to tell the player if they can't join, or null if they can.
   * Parameters:
   *   code - the party's code, already tidied up with normalizePartyCode
   */
  problemJoining(code: string): string | null {
    const party = this.parties.get(code);
    if (!isPartyCode(code) || !party) return "No party with that code.";
    return party.members.length >= MAX_PARTY ? "That party is full (4 players)." : null;
  }

  /**
   * Behavior: Adds a player to a party. They must have left any other party first. Does nothing
   *   if problemJoining() finds a problem.
   * Exceptions: None.
   * Returns: The party they joined, or undefined if they couldn't.
   * Parameters:
   *   code - the party's code
   *   player - who is joining
   */
  join(code: string, player: Player): Party | undefined {
    const party = this.parties.get(code);
    if (!party || this.problemJoining(code)) return undefined;
    party.members.push(player);
    this.codes.set(player.id, code);
    return party;
  }

  /**
   * Behavior: Takes a player out of their party. If they led it, the member who has been there
   *   longest leads it now. An empty party is closed, and its code is never used again.
   * Exceptions: None.
   * Returns: The party they left, with the members who stayed (possibly none), or undefined if
   *   they weren't in one.
   * Parameters:
   *   playerId - who is leaving
   */
  leave(playerId: string): Party | undefined {
    const party = this.partyOf(playerId);
    this.codes.delete(playerId);
    if (!party) return undefined;
    party.members = party.members.filter((m) => m.id !== playerId);
    if (party.members.length === 0) this.parties.delete(party.code);
    else if (party.leaderId === playerId) party.leaderId = party.members[0].id;
    return party;
  }

  /**
   * Behavior: Makes a code that no party has ever had, and remembers it for good.
   * Exceptions: Rejects if the store of used codes can't be read or written.
   * Returns: The code.
   * Parameters: None.
   */
  private async claimCode(): Promise<string> {
    for (;;) {
      const code = newPartyCode(() => false);
      if (await this.usedCodes.get(`code:${code}`)) continue;
      await this.usedCodes.put(`code:${code}`, Date.now());
      return code;
    }
  }
}
