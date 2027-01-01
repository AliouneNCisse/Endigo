

/**
 * Live online games need the game server (party/README.md). Until it's switched on with
 * NEXT_PUBLIC_ROUND_TABLE_LIVE=1, Round Table runs as practice games against bots, right in the
 * browser, so it can be played and tested with no server.
 */
export const LIVE = process.env.NEXT_PUBLIC_ROUND_TABLE_LIVE === "1";
