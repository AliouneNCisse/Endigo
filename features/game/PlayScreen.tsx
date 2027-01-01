"use client";

import { useEffect, useRef, type Dispatch, type ReactNode } from "react";
import type { Category } from "@/features/categories";
import { Keyboard } from "@/shared/Keyboard";
import { useSettings } from "@/shared/useSettings";
import type { KeyboardMode } from "@/lib/settings";

/** Auto: hidden only on wide screens with a mouse. Tablets and phones, whichever way up, always need it. */
const KEYBOARD_CLASS: Record<KeyboardMode, string> = { auto: "lg:pointer-fine:hidden", always: "", never: "hidden" };
import { clockColor, clockInk, formatClock } from "@/lib/timer";
import { Combo, useComboScene } from "./Combo";
import { WORD_MS, SKIPS, entryTotal, msLeft, requiredLetter, totalScore, type Action, type GameState } from "./reducer";
import { CategoryPill, ChainList, Legend } from "./parts";
import { TIER_TEXT } from "./tiers";

type Props = {
  state: GameState;
  dispatch: Dispatch<Action>;
  category: Category;
};

export function PlayScreen({ state, dispatch, category }: Props) {
  const settings = useSettings();
  const left = msLeft(state);
  const secs = left / 1000;
  const color = clockColor(secs);
  const ink = clockInk(secs);
  const wholeSecs = Math.ceil(secs);
  /** Last 5 seconds: red digits and a pulse every second. */
  const finalSeconds = state.phase === "playing" && wholeSecs <= 5 && wholeSecs > 0;
  const letter = requiredLetter(state);
  const { sky, stage, layer, fire, letter: letterTile, counter } = useComboScene(state.combo);
  const skipsLeft = SKIPS - state.skipsUsed;
  const score = totalScore(state.chain);
  const last = state.chain[state.chain.length - 1];
  const words = state.chain.length - 1;
  const isError = state.messageKind === "error" && state.message;

  const lastWord =
    last.tier === "start" ? (
      <span className="text-muted">—</span>
    ) : (
      <span className={`font-display text-lg font-bold ${TIER_TEXT[last.tier]}`}>+{entryTotal(last).toLocaleString()}</span>
    );

  return (
    <main
      data-playing
      className="isolate mx-auto grid w-full max-w-6xl flex-1 content-start gap-6 overflow-x-clip px-4 py-4 short:py-2 tiny:py-1! tablet:py-4! sideways:py-1 md:px-8 md:py-10 lg:grid-cols-[250px_minmax(0,1fr)_230px]"
    >
      {/* The biggest combos send embers up here, behind everything */}
      <div ref={sky} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" />
      {/* Desktop: chain on the left */}
      <aside className="hidden self-start rounded-2xl border border-line bg-surface p-5 lg:block">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-muted">Your chain</h2>
        <LatestInView count={state.chain.length} className="max-h-[60vh]">
          <ChainList chain={state.chain} vertical />
        </LatestInView>
      </aside>

      {/* Center: timer, letter, input */}
      <section ref={stage} className="relative isolate flex min-w-0 flex-col items-center gap-4 short:gap-2 tiny:gap-1.5! tablet:gap-3! sideways:gap-1 md:gap-6">
        {/* The combo's fire, sparks and rings, behind the text, timer and buttons */}
        <div ref={layer} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <canvas ref={fire} className="absolute" />
        </div>
        <div className="flex items-center gap-2 text-sm text-muted sideways:hidden">
          Category <CategoryPill name={category.name} />
        </div>

        <div className="flex w-full items-center gap-3">
          <div
            role="progressbar"
            aria-label="Time left for this word"
            aria-valuemin={0}
            aria-valuemax={WORD_MS / 1000}
            aria-valuenow={Math.ceil(secs)}
            className="h-3 flex-1 overflow-hidden rounded-full bg-line md:h-4"
          >
            <div className="h-full rounded-full" style={{ width: `${(left / WORD_MS) * 100}%`, background: color }} />
          </div>
          <div
            data-wendy-avoid
            key={finalSeconds ? `t-${wholeSecs}` : "t"}
            className={`min-w-16 rounded-xl px-3 py-1 text-center font-display text-2xl font-bold tabular-nums md:min-w-28 md:text-4xl ${
              finalSeconds ? "motion-safe:animate-clock-pulse" : ""
            }`}
            style={
              finalSeconds
                ? // Red digits need a dark background to stay readable; the timer color moves to the border.
                  { background: "#1B1648", color: "#FF5A5F", boxShadow: `inset 0 0 0 3px ${color}` }
                : { background: color, color: ink }
            }
          >
            {formatClock(left)}
          </div>
        </div>

        {/* Mobile: score + chain */}
        <div className="flex w-full items-center justify-between text-sm text-muted sideways:hidden lg:hidden">
          <span>
            Score <span className="font-display text-xl font-bold text-paper">{score.toLocaleString()}</span>
          </span>
          <span className="flex items-center gap-1.5">Last word {lastWord}</span>
        </div>
        <div data-wendy-avoid className="w-full rounded-2xl border border-line bg-surface p-3 short:p-1.5 sideways:hidden lg:hidden">
          <LatestInView count={state.chain.length} className="max-h-[72px] short:max-h-8">
            <ChainList chain={state.chain} />
          </LatestInView>
        </div>

        {/* Brighter with a dark edge once the combo's flames reach it */}
        <p className={`text-sm ${state.combo >= 8 ? "font-semibold text-paper [text-shadow:0_0_3px_#1b1648,0_0_3px_#1b1648,0_0_8px_#1b1648]" : "text-muted"}`}>
          Next {category.singular} starts with
        </p>
        {/* The letter stays in the middle, with the combo to its right */}
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-3 md:gap-5">
          <div
            ref={letterTile}
            data-wendy-avoid
            className="col-start-2 flex h-16 w-16 short:h-14 short:w-14 sideways:h-11 sideways:w-11 sideways:text-2xl items-center justify-center rounded-2xl bg-amber font-display text-4xl font-bold text-ink md:h-28 md:w-28 md:text-7xl"
          >
            {letter}
          </div>
          <Combo ref={counter} count={state.combo} />
        </div>

        <div className="flex w-full max-w-xl gap-3">
          <div
            key={isError ? `err-${state.messageId}` : "input"}
            aria-label="Your word"
            data-wendy-avoid
            aria-live="polite"
            className={`flex h-14 short:h-12 sideways:h-10 min-w-0 flex-1 items-center overflow-hidden rounded-xl border-2 bg-surface px-4 font-display text-2xl font-bold tracking-[0.12em] md:h-16 md:text-3xl ${
              isError ? "animate-shake border-[#FF8A8A]" : "border-amber"
            }`}
          >
            <span className="text-amber">{letter}</span>
            <span>{state.input}</span>
            <span aria-hidden="true" className="ml-1 inline-block h-7 w-0.5 animate-pulse bg-paper" />
          </div>
          <button
            type="button"
            onClick={() => dispatch({ type: "submit", now: Date.now() })}
            className="h-14 rounded-xl bg-paper px-6 font-bold text-ink short:h-12 sideways:h-10 md:h-16"
          >
            Enter
          </button>
        </div>

        <p
          role="status"
          data-wendy-avoid
          className={`min-h-5 text-sm font-semibold ${isError ? "text-[#FF8A8A]" : "text-amber"}`}
        >
          {state.suggestion?.stage === "offered" ? (
            <>
              Did you mean <span className="font-display font-bold tracking-[0.05em] text-amber">{state.suggestion.word}</span>?{" "}
              <span className="text-soft">Press Enter to use it</span>
            </>
          ) : (
            state.message
          )}
        </p>

        <div className="hidden flex-wrap items-start justify-center gap-5 text-xs text-muted lg:flex tablet:hidden!">
          <span>Just start typing</span>
          <span><Kbd>Enter</Kbd> submit</span>
          <span><Kbd>Backspace</Kbd> delete</span>
          <span className="flex flex-col items-center">
            <span><Kbd>Tab</Kbd> skip</span>
            <span className="mt-1.5 text-[11px] font-semibold text-[#FF8A8A]">
              <SkipNote left={skipsLeft} deniedId={state.skipDeniedId} />
            </span>
          </span>
        </div>

        <Keyboard
          className={KEYBOARD_CLASS[settings.keyboard]}
          skipsLeft={skipsLeft}
          onLetter={(l) => dispatch({ type: "type", letter: l })}
          onBack={() => dispatch({ type: "back" })}
          onPass={() => dispatch({ type: "pass", now: Date.now(), roll: Math.random() })}
        />
      </section>

      {/* Desktop: score on the right */}
      <aside className="hidden flex-col gap-4 lg:flex">
        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="text-sm text-muted">Score</div>
          <div className="font-display text-5xl font-bold tabular-nums">{score.toLocaleString()}</div>
          <div className="mt-3 flex items-center justify-between text-sm text-muted">Last word {lastWord}</div>
          <div className="mt-1.5 flex justify-between text-sm text-muted">
            Words <span className="font-semibold text-paper">{words}</span>
          </div>
          <button
            type="button"
            onClick={() => dispatch({ type: "pass", now: Date.now(), roll: Math.random() })}
            aria-disabled={skipsLeft === 0}
            className={`mt-4 w-full rounded-xl border border-amber py-2 text-sm font-semibold text-amber ${
              skipsLeft === 0 ? "cursor-not-allowed opacity-40" : ""
            }`}
          >
            {skipsLeft === 0 ? "No skips left" : "Skip"}
          </button>
          <p className="mt-1.5 text-center text-xs font-semibold text-[#FF8A8A]">
            <SkipNote left={skipsLeft} deniedId={state.skipDeniedId} />
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-muted">Rarity</div>
          <Legend />
        </div>
      </aside>
    </main>
  );
}

/** Chains can get long, so they scroll in their own box (keeping the letter and keyboard in place), with the newest word showing. */
function LatestInView({ count, className, children }: { count: number; className: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count]);
  return (
    <div ref={box} className={`overflow-y-auto ${className}`}>
      {children}
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-md border border-[#443C8A] bg-key px-1.5 py-0.5 font-sans text-xs font-semibold text-paper">
      {children}
    </kbd>
  );
}

/** "2 of 3 left", or "All used" that grows and shakes on every extra skip attempt. */
function SkipNote({ left, deniedId }: { left: number; deniedId: number }) {
  if (left > 0) return <>{`${left} of ${SKIPS} left`}</>;
  return (
    <span
      key={deniedId}
      className={`inline-block ${deniedId > 0 ? "motion-safe:animate-nudge" : ""}`}
    >
      All used
    </span>
  );
}
