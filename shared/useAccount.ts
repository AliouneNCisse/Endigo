"use client";

import { useSyncExternalStore } from "react";
import { getAccount, getServerAccount, subscribeAccount, type Account } from "@/lib/account";

/** Who's logged in on this device; the component re-renders when that changes. */
export function useAccount(): Account {
  return useSyncExternalStore(subscribeAccount, getAccount, getServerAccount);
}
