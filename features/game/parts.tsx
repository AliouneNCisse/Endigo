import { memo } from "react";
import { SettingsButtons } from "@/shared/SettingsMenu";
import { AccountButton } from "@/shared/AccountButton";
import { GameModesButton } from "@/shared/GameModes";
import { entryTotal, type Entry } from "./reducer";
import { LEGEND, TIER_CHIP, TIER_LABEL } from "./tiers";

/** `puzzleNumber` is the daily's number, or null in Infinite. */
/** Remembered (memo), so the clock's ticks don't draw it again. */
export const Header = memo(function Header({ puzzleNumber }: { puzzleNumber: number | null }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-8">
        <div className="font-display text-xl font-bold tracking-[0.06em] md:text-2xl">
          {puzzleNumber === null ? (
            <>
              <span className="hidden min-[480px]:inline">ENDIGO </span>
              <span className="font-medium text-muted">Infinite</span>
            </>
          ) : (
            <>
              ENDIGO <span className="hidden font-medium text-muted min-[420px]:inline">#{puzzleNumber}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <GameModesButton current={puzzleNumber === null ? "infinite" : "daily"} />
          <AccountButton />
          <SettingsButtons />
        </div>
      </div>
    </header>
  );
});

export function CategoryPill({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span
      className={`rounded-full border-2 border-amber px-3.5 py-0.5 font-display font-bold tracking-[0.08em] text-amber ${
        large ? "text-lg md:text-xl" : "text-sm"
      }`}
    >
      {name.toUpperCase()}
    </span>
  );
}

export function ChainList({ chain, vertical = false }: { chain: Entry[]; vertical?: boolean }) {
  return (
    <ol className={`flex gap-2 font-display font-bold tracking-[0.05em] ${vertical ? "flex-col text-base" : "flex-wrap text-sm"}`}>
      {chain.map((e) => (
        <li
          key={e.word}
          className={`flex items-center justify-between gap-3 rounded-lg px-3 py-1.5 ${TIER_CHIP[e.tier]}`}
        >
          {e.word}
          {vertical && (
            <span className="font-sans text-xs font-semibold tracking-normal">
              {e.tier === "start" ? "start" : `+${entryTotal(e).toLocaleString()}`}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** The rarity key. `column` stacks the five tiers in one column (used beside the rule cards). */
export function Legend({ column = false }: { column?: boolean }) {
  return (
    <div className={`grid text-soft ${column ? "grid-cols-1 gap-1 text-xs md:gap-2 md:text-sm" : "grid-cols-2 gap-2 text-sm"}`}>
      {LEGEND.map(({ tier, swatch }) => (
        <div key={tier} className="flex items-center gap-2">
          <span className={`h-3 w-3 rounded-[3px] ${swatch}`} />
          {TIER_LABEL[tier]}
        </div>
      ))}
    </div>
  );
}
