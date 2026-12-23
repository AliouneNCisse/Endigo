import { WENDY_HOME_ATTR } from "@/lib/wendy";
import { Legend } from "./parts";

type Props = {
  /** The daily puzzle's number, or null in Infinite. */
  puzzleNumber: number | null;
  onStart: () => void;
  /**
   * Firefly forest layout, so the campfire stays in view: the rarity key goes in a column
   * to the right of the rule cards (on wider screens), and the Play button drops to the
   * bottom of the screen, below the fire.
   */
  campfire?: boolean;
  /** A round that was in progress when the page was refreshed: Play continues it. */
  resume?: { words: number; score: number; secondsLeft: number };
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const RULES = [
  ["Link up", "Each word starts with the last letter of the one before."],
  ["Stay on topic", "Every word must fit the category. Nicknames count, but shorter names score less. No repeats."],
  ["One skip", "Stuck on a hard letter? Skip it once for −5 seconds. One time use."],
  ["Go rare", "Every word has fixed points: longer and rarer words score more."],
];

/** First screen: how to play. The category and word stay hidden until Play is pressed. */
export function StartScreen({ puzzleNumber, onStart, campfire = false, resume }: Props) {
  const rules = (
    <ul className="grid w-full max-w-xl gap-3 text-left sm:grid-cols-2">
      {RULES.map(([title, body]) => (
        <li key={title} className="rounded-2xl border border-line bg-surface p-4">
          <div className="font-bold">{title}</div>
          <div className="mt-1 text-sm leading-snug text-soft">{body}</div>
        </li>
      ))}
    </ul>
  );

  return (
    <main
      className={`mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-5 text-center ${
        campfire ? "pt-8 pb-4 md:pt-12 md:pb-6" : "py-8 md:py-12"
      }`}
    >
      <p className="text-sm text-muted">{puzzleNumber === null ? "Infinite · 60 seconds a round · play as many as you like" : `Daily Puzzle #${puzzleNumber} · 60 seconds · one try a day`}</p>
      <h1 className="mt-2 font-display text-3xl font-bold leading-tight md:text-5xl">
        {/* Wendy starts each visit just right of the "?" (or the end of the title) */}
        {resume ? (
          <>
            Your chain is waitin<span {...{ [WENDY_HOME_ATTR]: "" }}>g</span>
          </>
        ) : (
          <>
            How long can your chain get<span {...{ [WENDY_HOME_ATTR]: "" }}>?</span>
          </>
        )}
      </h1>
      {resume ? (
        <p className="mt-3 max-w-md text-soft">
          Your round was paused. You have{" "}
          <span className="font-bold text-paper">
            {resume.words} {resume.words === 1 ? "word" : "words"}
          </span>
          , <span className="font-bold text-paper">{resume.score} points</span> and{" "}
          <span className="font-bold text-amber">{clock(resume.secondsLeft)}</span> left on the clock.
        </p>
      ) : (
        <p className="mt-3 max-w-md text-soft">
          {puzzleNumber === null
            ? "Every round is a random category and starting word, revealed when you press Play."
            : "Today's category and starting word are revealed when you press Play."}
        </p>
      )}

      {campfire ? (
        <div className="mt-6 flex w-full flex-col items-center gap-5 md:flex-row md:items-center md:justify-center md:gap-6">
          {rules}
          {/* phones: underneath as usual; wider screens: a column to the right of the cards */}
          <div className="w-full max-w-xs md:hidden">
            <Legend />
          </div>
          <div className="hidden shrink-0 rounded-2xl border border-line bg-surface px-4 py-3 text-left md:block">
            <Legend column />
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6 flex w-full justify-center">{rules}</div>
          <div className="mt-5 w-full max-w-xs">
            <Legend />
          </div>
        </>
      )}

      {/* On the Firefly forest the gap above the button grows to fill the screen, leaving the campfire clear */}
      <div className={`flex flex-col items-center ${campfire ? "mt-auto pt-8" : ""}`}>
        <button
          type="button"
          onClick={onStart}
          className={`${campfire ? "" : "mt-8 "}flex h-14 items-center gap-2 rounded-2xl bg-amber px-12 text-lg font-bold text-ink hover:brightness-105`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7 4.5v15l12-7.5z" />
          </svg>
          {resume ? "Continue" : "Play"}
        </button>
        <p className="mt-2 text-xs text-muted">
          {resume
            ? "The clock picks up right where you left off"
            : "You'll get 5 seconds to read the category and word before the clock starts"}
          <span className="hidden md:inline"> · or press Enter</span>
        </p>
      </div>
    </main>
  );
}
