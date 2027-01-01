"use client";

import Link from "@/shared/Link";
import { useEffect, useState } from "react";
import { FORGOT_TITLES, ForgotForm, LogInForm, type Forgot } from "@/features/account/forms";
import { claimGuestDaily } from "@/lib/leaderboard";
import { saveWaiting } from "@/lib/results";
import { countRequests, subscribeFriends } from "@/lib/friends";
import { Dialog } from "./Dialog";
import { useAccount } from "./useAccount";

/**
 * The account button, next to Game modes. Logged in it says "Account" and opens the account page;
 * logged out it says "Sign Up or Log in" and opens a log-in pop-up. Hidden while accounts aren't
 * set up.
 */
export function AccountButton({ locked = false }: { locked?: boolean }) {
  const { status, userId } = useAccount();
  // Logged in, on whichever page: add any games that were waiting for it, and today's leaderboard score.
  useEffect(() => {
    if (!userId) return;
    void saveWaiting();
    void claimGuestDaily();
  }, [userId]);
  // Friend requests waiting for an answer
  const [requests, setRequests] = useState<{ for: string; count: number } | null>(null);
  useEffect(() => {
    if (!userId) return;
    const count = () => void countRequests().then((n) => setRequests({ for: userId, count: n }));
    count();
    return subscribeFriends(count);
  }, [userId]);
  const waiting = requests && requests.for === userId ? requests.count : 0;
  const [open, setOpen] = useState(false);
  // Your party started a game while this was open: it closes, like the button locks.
  if (locked && open) setOpen(false);
  if (status === "off") return null;
  const look =
    "flex h-11 items-center whitespace-nowrap rounded-xl border border-line px-2.5 text-xs font-bold text-paper transition-colors hover:border-amber hover:bg-key focus-visible:outline-2 focus-visible:outline-amber sm:px-3 sm:text-sm disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line disabled:hover:bg-transparent";
  const lockedTitle = locked ? "Finish your game first" : undefined;

  if (status !== "out") {
    return locked ? (
      <button type="button" disabled title={lockedTitle} className={look}>
        Account
      </button>
    ) : (
      <Link href="/account" className={look}>
        Account
        {waiting > 0 && (
          <span className="ml-1.5 min-w-5 rounded-full bg-amber px-1.5 text-center text-xs font-bold leading-5 text-ink">
            {waiting > 9 ? "9+" : waiting}
            <span className="sr-only">{waiting === 1 ? " friend request" : " friend requests"}</span>
          </span>
        )}
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={locked}
        title={lockedTitle}
        aria-haspopup="dialog"
        aria-label="Sign Up or Log in"
        className={look}
      >
        {/* phones only have room for the short one */}
        <span className="sm:hidden">Log in</span>
        <span className="hidden sm:inline">Sign Up or Log in</span>
      </button>
      {open && <LogInDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** The log-in pop-up. It closes by itself once you're logged in (the button becomes "Account"). */
function LogInDialog({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [forgot, setForgot] = useState<Forgot | null>(null);
  return (
    <Dialog title={forgot ? FORGOT_TITLES[forgot] : "Log in"} onClose={onClose}>
      {forgot ? (
        <ForgotForm what={forgot} email={email} setEmail={setEmail} onBack={() => setForgot(null)} />
      ) : (
        <LogInForm email={email} setEmail={setEmail} onForgot={setForgot} onSignUp={onClose} />
      )}
    </Dialog>
  );
}

/** Under a finished game: whether it counts toward your stats. */
export function SaveNote() {
  const { status, username } = useAccount();
  if (status === "in") return <p className="text-center text-sm text-soft">Added to {username ? `${username}'s` : "your"} stats</p>;
  if (status !== "out") return null;
  return (
    <p className="text-center text-sm text-soft">
      <Link href="/account" className="font-semibold text-amber underline-offset-4 hover:underline">
        Log in or sign up
      </Link>{" "}
      today to add this game to your stats
    </p>
  );
}
