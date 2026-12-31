"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { FORGOT_TITLES, ForgotForm, LogInForm, type Forgot } from "@/features/account/forms";
import { saveWaiting } from "@/lib/results";
import { useAccount } from "./useAccount";

/**
 * The account button, next to Game modes. Logged in it says "Account" and opens the account page;
 * logged out it says "Sign Up or Log in" and opens a log-in pop-up. Hidden while accounts aren't
 * set up.
 */
export function AccountButton({ locked = false }: { locked?: boolean }) {
  const { status, userId } = useAccount();
  // Logged in, on whichever page: add any games that were waiting for it.
  useEffect(() => {
    if (userId) void saveWaiting();
  }, [userId]);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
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
      </Link>
    );
  }
  return (
    <>
      <button
        ref={button}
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
      {open && (
        <LogInDialog
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}

/** The log-in pop-up. It closes by itself once you're logged in (the button becomes "Account"). */
function LogInDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [forgot, setForgot] = useState<Forgot | null>(null);

  // Kept in a ref so the pop-up doesn't set itself up again (and steal the cursor) on every redraw.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    // While it's open the game ignores typing, and Escape closes it.
    document.documentElement.dataset.dialog = "open";
    box.current?.querySelector("input")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      delete document.documentElement.dataset.dialog;
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[92vh] w-[min(92vw,26rem)] flex-col gap-4 overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-2xl md:p-6"
      >
        <div className="flex items-center justify-between">
          <h2 id={titleId} className="font-display text-2xl font-bold">
            {forgot ? FORGOT_TITLES[forgot] : "Log in"}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-xl text-paper hover:bg-key focus-visible:outline-2 focus-visible:outline-amber"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>
        {forgot ? (
          <ForgotForm what={forgot} email={email} setEmail={setEmail} onBack={() => setForgot(null)} />
        ) : (
          <LogInForm email={email} setEmail={setEmail} onForgot={setForgot} onSignUp={onClose} />
        )}
      </div>
    </div>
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
