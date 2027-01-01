import Link from "@/shared/Link";
import { WORD_SECONDS } from "@/lib/gameLength";
import { revealMsFor } from "@/lib/settings";
import { WENDY_HOME_ATTR } from "@/lib/wendy";
import { useSettings } from "@/shared/useSettings";
import { Legend } from "./parts";
import { COMBO_MAX, SKIPS } from "./reducer";

type Props = {
  /** The daily puzzle's number, or null in Infinite. */
  puzzleNumber: number | null;
  onStart: () => void;
  /**
   * Firefly forest layout, so the campfire and the tree's star stay in view: the cards and
   * rarity key sit side by side near the top, and the Play button is at the bottom, below the fire.
   */
  campfire?: boolean;
};

/** Short on purpose: on the campfire map, taller cards would cover the fire and the star on the tree. */
const RULES = [
  ["Beat the clock", `${WORD_SECONDS} seconds a word. A valid word resets the clock.`],
  ["Link up", "Start with the last letter. Stay on topic, no repeats."],
  ["Build a combo", `Words in a row earn points doubling up to +${COMBO_MAX.toLocaleString("en-US")}. You have ${SKIPS} skips for a new letter and a fresh clock, but skipping ends your combo.`],
  ["Go rare", "Rare, long words score more. Nicknames less."],
];

/** First screen: how to play. The category and word stay hidden until Play is pressed. */
export function StartScreen({ puzzleNumber, onStart, campfire = false }: Props) {
  const settings = useSettings();
  const rules = (
    <ul className="grid w-full max-w-3xl grid-cols-2 gap-2 text-left md:gap-3">
      {RULES.map(([title, body], i) => (
        <li key={title} className="rounded-2xl border border-line bg-surface px-3 py-2.5 md:px-4 md:py-3">
          <div className="font-bold">{title}</div>
          <div className="mt-0.5 text-[13px] leading-snug text-soft md:text-sm">{body}</div>
          {/* Phones: the rarity key fits in the space under "Go rare" */}
          {campfire && i === RULES.length - 1 && (
            <div className="mt-2 md:hidden">
              <Legend column />
            </div>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <main
      className={`mx-auto flex w-full flex-1 flex-col items-center px-5 text-center ${
        campfire ? "max-w-5xl pt-6 pb-4 md:pt-10 md:pb-6 md:[@media(max-height:700px)]:pt-3" : "max-w-3xl py-8 md:py-12"
      }`}
    >
      <p className="text-sm text-muted">{puzzleNumber === null ? `Infinite · ${WORD_SECONDS}s a word · play as many as you like` : `Daily Puzzle #${puzzleNumber} · ${WORD_SECONDS}s a word · one try a day`}</p>
      <h1 className="mt-2 font-display text-3xl font-bold leading-tight md:text-5xl">
        {/* Wendy starts each visit just right of the "?" (or the end of the title) */}
        How long can your chain get<span {...{ [WENDY_HOME_ATTR]: "" }}>?</span>
      </h1>
      <p className={`mt-3 text-soft ${campfire ? "hidden md:block" : "max-w-md"}`}>
        {puzzleNumber === null
          ? "Every round is a random category and starting word, revealed when you press Play."
          : "Today's category and starting word are revealed when you press Play."}
      </p>

      {campfire ? (
        <div className="mt-4 flex w-full items-center justify-center gap-5 md:mt-5">
          {rules}
          {/* wider screens: the rarity key goes to the right of the cards */}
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
          Play
        </button>
        <p className="mt-2 text-xs text-muted">
          You&apos;ll get {revealMsFor(settings) / 1000} seconds to read the category and word. After that the clock never stops, even if you refresh
          <span className="hidden md:inline"> · or press Enter</span>
          {" · "}
          <Link href="/privacy" className="underline underline-offset-4 hover:text-paper">
            Privacy
          </Link>
        </p>
      </div>
    </main>
  );
}
