import type { Category } from "@/features/categories";
import type { Puzzle } from "./Game";
import { CategoryPill } from "./parts";

type Props = {
  /** "Today's category" in the daily, "Your category" in Infinite. */
  daily: boolean;
  puzzle: Puzzle;
  category: Category;
  /** Milliseconds until the clock starts on its own. */
  msUntilStart: number;
  onGo: () => void;
};

/** Shown right after the player presses Play: the category and word, then a short countdown. */
export function RevealScreen({ daily, puzzle, category, msUntilStart, onGo }: Props) {
  const letters = puzzle.start.toUpperCase().split("");
  const lastLetter = letters[letters.length - 1];
  const count = Math.max(1, Math.ceil(msUntilStart / 1000));

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-5 py-8 text-center md:py-12">
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted">{daily ? "Today's" : "Your"} category</span>
        <CategoryPill name={category.name} large />
      </div>

      <p className="mt-6 text-sm text-muted">{daily ? "Today's" : "Your"} starting word</p>
      {/* the tiles get narrower for long words, so they always fit a phone */}
      <div className="mt-2 flex w-full justify-center gap-1.5 md:gap-2.5">
        {letters.map((l, i) => (
          <span
            key={i}
            className={`flex h-14 min-w-0 max-w-12 flex-1 items-center justify-center rounded-xl font-display font-bold text-ink md:h-20 md:max-w-[70px] md:text-4xl ${letters.length > 8 ? "text-2xl" : "text-3xl"} ${
              i === letters.length - 1 ? "bg-amber" : "bg-paper"
            }`}
          >
            {l}
          </span>
        ))}
      </div>
      <p className="mt-2 text-sm text-amber">
        Your first {category.singular} starts with {lastLetter}
      </p>

      <section
        aria-label={`Definition of ${puzzle.start.toLowerCase()}`}
        className="mt-5 w-full max-w-xl rounded-2xl bg-white px-5 py-4 text-left text-ink"
      >
        <div className="flex items-baseline gap-2">
          <span className="font-display text-lg font-bold">{puzzle.start.toLowerCase()}</span>
          <span className="text-sm italic text-[#4A4F57]">{puzzle.partOfSpeech}</span>
        </div>
        <Pronunciation {...puzzle.pronunciation} />
        <p className="mt-1 text-[15px] leading-relaxed text-[#22262B]">{puzzle.definition}</p>
      </section>

      <p className="mt-8 text-sm text-muted">The clock starts in</p>
      <div
        key={count}
        role="timer"
        aria-live="assertive"
        className="mt-1 font-display text-7xl font-bold text-amber tabular-nums md:text-8xl"
      >
        {count}
      </div>
      <button
        type="button"
        onClick={onGo}
        className="mt-4 h-11 rounded-xl border border-amber px-6 text-sm font-semibold text-amber hover:bg-amber hover:text-ink"
      >
        I&apos;m ready, go now
      </button>
    </main>
  );
}

function Pronunciation({ syllables, stress, ipa }: Puzzle["pronunciation"]) {
  return (
    <p className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-[15px] text-[#22262B]">
      <span aria-label={`Pronounced ${syllables.join("-")}`}>
        [
        {syllables.map((syllable, i) => (
          <span key={i}>
            {i > 0 && "-"}
            {i === stress ? <strong className="font-bold text-ink">{syllable}</strong> : syllable}
          </span>
        ))}
        ]
      </span>
      <span className="text-[#4A4F57]">/{ipa}/</span>
    </p>
  );
}
