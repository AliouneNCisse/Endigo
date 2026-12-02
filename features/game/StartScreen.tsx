import { Legend } from "./parts";

type Props = {
  puzzleNumber: number;
  onStart: () => void;
};

const RULES = [
  ["Link up", "Each word starts with the last letter of the one before."],
  ["Stay on topic", "Every word must fit today's category. Nicknames count, but shorter names score less. No repeats."],
  ["One skip", "Stuck on a hard letter? Skip it once for −5 seconds. One time use."],
  ["Go rare", "Every word has fixed points: longer and rarer words score more."],
];

/** First screen: how to play. Today's category and word stay hidden until Play is pressed. */
export function StartScreen({ puzzleNumber, onStart }: Props) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-5 py-8 text-center md:py-12">
      <p className="text-sm text-muted">Daily Puzzle #{puzzleNumber} · 60 seconds · one try a day</p>
      <h1 className="mt-2 font-display text-3xl font-bold leading-tight md:text-5xl">How long can your chain get?</h1>
      <p className="mt-3 max-w-md text-soft">
        Today&apos;s category and starting word are revealed when you press Play.
      </p>

      <ul className="mt-6 grid w-full max-w-xl gap-3 text-left sm:grid-cols-2">
        {RULES.map(([title, body]) => (
          <li key={title} className="rounded-2xl border border-line bg-surface p-4">
            <div className="font-bold">{title}</div>
            <div className="mt-1 text-sm leading-snug text-soft">{body}</div>
          </li>
        ))}
      </ul>

      <div className="mt-5 w-full max-w-xs">
        <Legend />
      </div>

      <button
        type="button"
        onClick={onStart}
        className="mt-8 flex h-14 items-center gap-2 rounded-2xl bg-amber px-12 text-lg font-bold text-ink hover:brightness-105"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M7 4.5v15l12-7.5z" />
        </svg>
        Play
      </button>
      <p className="mt-2 text-xs text-muted">
        You&apos;ll get 5 seconds to read the category and word before the clock starts
        <span className="hidden md:inline"> · or press Enter</span>
      </p>
    </main>
  );
}
