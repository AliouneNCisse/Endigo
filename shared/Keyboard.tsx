"use client";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

type Props = {
  onLetter: (letter: string) => void;
  onBack: () => void;
  onPass: () => void;
  skipsLeft: number;
  className?: string;
};

const KEY = "h-12 short:h-11 tiny:h-10! sideways:h-9 flex-1 touch-manipulation rounded-md bg-key text-base font-semibold text-paper active:bg-line";

export function Keyboard({ onLetter, onBack, onPass, skipsLeft, className = "" }: Props) {
  return (
    <div role="group" aria-label="Keyboard" className={`flex w-full max-w-2xl flex-col gap-1.5 tiny:gap-1! sideways:gap-1 ${className}`}>
      {ROWS.map((row, i) => (
        <div key={row} className={`flex gap-1.5 ${i === 1 ? "px-[5%]" : ""}`}>
          {i === 2 && (
            <button
              type="button"
              onClick={onPass}
              disabled={skipsLeft === 0}
              aria-label={`Skip this letter, ${skipsLeft} left`}
              className="h-12 short:h-11 tiny:h-10! sideways:h-9 flex-[1.6] touch-manipulation rounded-md border border-amber text-xs font-semibold leading-tight text-amber disabled:opacity-40"
            >
              Skip
              <br />
              {skipsLeft} left
            </button>
          )}
          {row.split("").map((letter) => (
            <button key={letter} type="button" onClick={() => onLetter(letter)} className={KEY}>
              {letter}
            </button>
          ))}
          {i === 2 && (
            <button
              type="button"
              aria-label="Delete"
              onClick={onBack}
              className="flex h-12 short:h-11 tiny:h-10! sideways:h-9 flex-[1.6] touch-manipulation items-center justify-center rounded-md bg-key text-paper active:bg-line"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
                <path d="m18 9-6 6" />
                <path d="m12 9 6 6" />
              </svg>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
