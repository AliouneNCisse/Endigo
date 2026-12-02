import type { Entry } from "./reducer";

type TierKey = Entry["tier"];

/** Chip colors for each rarity tier (background + text). */
export const TIER_CHIP: Record<TierKey, string> = {
  start: "bg-paper text-ink",
  common: "bg-key text-soft",
  uncommon: "bg-[#1E3F45] text-[#6EE7B7]",
  rare: "bg-[#24336E] text-[#8DB8FF]",
  epic: "bg-[#3B2B7E] text-[#C4A3FF]",
  legendary: "bg-[#4A2A3A] text-[#FFA15C]",
};

/** Text color for each tier. */
export const TIER_TEXT: Record<TierKey, string> = {
  start: "text-paper",
  common: "text-soft",
  uncommon: "text-[#6EE7B7]",
  rare: "text-[#8DB8FF]",
  epic: "text-[#C4A3FF]",
  legendary: "text-[#FFA15C]",
};

export const TIER_LABEL: Record<TierKey, string> = {
  start: "Start",
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

/** Squares used in the shareable result. */
export const TIER_EMOJI: Record<TierKey, string> = {
  start: "",
  common: "⬜",
  uncommon: "🟩",
  rare: "🟦",
  epic: "🟪",
  legendary: "🟧",
};

export const LEGEND: { tier: TierKey; swatch: string }[] = [
  { tier: "common", swatch: "bg-[#7C76B0]" },
  { tier: "uncommon", swatch: "bg-[#6EE7B7]" },
  { tier: "rare", swatch: "bg-[#8DB8FF]" },
  { tier: "epic", swatch: "bg-[#C4A3FF]" },
  { tier: "legendary", swatch: "bg-[#FFA15C]" },
];
