"use client";

import { useSyncExternalStore } from "react";
import { getAccount, getServerAccount, subscribeAccount, type Account } from "@/lib/account";

/**
 * Behavior: Gives a component who's logged in on this device, and redraws it when that changes.
 * Exceptions: None.
 * Returns: The account.
 * Parameters: None.
 */
export function useAccount(): Account {
  return useSyncExternalStore(subscribeAccount, getAccount, getServerAccount);
}
