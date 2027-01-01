import { expect, type Page } from "@playwright/test";
import { getCategory, playableWords } from "@/features/categories";

/**
 * Behavior: Opens a page and fails the test if anything breaks on it, even if it looks fine.
 * Exceptions: None.
 * Returns: The errors seen so far. Check it's empty at the end of the test.
 * Parameters:
 *   page - the browser tab
 *   path - the address to open
 */
export async function open(page: Page, path: string): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(path);
  return errors;
}

/**
 * Behavior: Presses Play and skips the countdown.
 * Exceptions: Fails the test if the round doesn't start.
 * Returns: The id of the round's category and its starting word.
 * Parameters:
 *   page - the browser tab, on a start screen
 */
export async function startRound(page: Page): Promise<{ category: string; start: string }> {
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const card = page.getByRole("region", { name: /^Definition of/ });
  const start = (await card.getAttribute("aria-label"))!.replace("Definition of ", "").toUpperCase();
  // The category's id is in what the game saves: Infinite's rounds are "animals:TIGER:…".
  const category = await page.evaluate(() => {
    const infinite = JSON.parse(localStorage.getItem("endigo-infinite-run") ?? "null") as { puzzle: string } | null;
    return infinite ? infinite.puzzle.split(":")[0] : (JSON.parse(localStorage.getItem("endigo-daily-puzzle")!) as { category: string }).category;
  });
  await page.getByRole("button", { name: "I'm ready, go now" }).click();
  await expect(page.getByLabel("Your word")).toHaveText(start.slice(-1));
  return { category, start };
}

/**
 * Behavior: Finds a word the game will accept.
 * Exceptions: Throws if the category has none left.
 * Returns: The word, in capitals.
 * Parameters:
 *   category - the category's id
 *   letter - what it has to start with
 *   used - words already played
 */
export function wordFor(category: string, letter: string, used: string[]): string {
  const word = Object.keys(playableWords(getCategory(category))).find((w) => w[0] === letter && !used.includes(w) && w.length < 12);
  if (!word) throw new Error(`No ${category} starts with ${letter}`);
  return word;
}

/**
 * Behavior: Types a word and sends it. The game has already filled in its first letter.
 * Exceptions: None.
 * Returns: A promise that's done when it has been sent.
 * Parameters:
 *   page - the browser tab, in a round
 *   word - the whole word
 */
export async function play(page: Page, word: string): Promise<void> {
  await page.keyboard.type(word.slice(1));
  await page.keyboard.press("Enter");
}
