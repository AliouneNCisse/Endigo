"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/usage";

/** Shown instead of a blank page if something in the game breaks. */
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="font-display text-3xl font-bold">Something went wrong</h1>
      <p className="text-soft">Sorry about that. Trying again usually fixes it.</p>
      <button type="button" onClick={reset} className="h-14 rounded-2xl bg-amber px-8 text-lg font-bold text-ink hover:brightness-105">
        Try again
      </button>
      {/* A full reload, in case the page itself is stuck */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="text-sm text-muted underline">
        Back to the Daily Challenge
      </a>
    </main>
  );
}
