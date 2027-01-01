import { expect, test } from "@playwright/test";
import { open, play, startRound, wordFor } from "./helpers";

test("plays the daily from start to results, once a day", async ({ page }) => {
  await page.clock.install();
  const errors = await open(page, "/");
  const { category, start } = await startRound(page);

  const first = wordFor(category, start.slice(-1), [start]);
  await play(page, first);
  await expect(page.getByLabel("Your word")).not.toContainText(first.slice(1));

  // A word that isn't one is refused, and the round goes on.
  await play(page, "XQZQZQZ");
  await expect(page.getByRole("status").filter({ hasText: /we know|Did you mean/ })).toBeVisible();

  await page.clock.fastForward(16_000);
  await expect(page.getByText("Time's up!")).toBeVisible();
  const word = page.getByRole("button", { name: new RegExp(`^${first}`) });
  await word.click();
  await expect(word).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(`#meaning-${first}`)).toContainText(/\w+ \w+/);

  // One try a day: coming back shows the same result.
  await page.reload();
  await expect(page.getByText("Time's up!")).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(`^${first}`) })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a refresh returns to the same round, without extra time", async ({ page }) => {
  const errors = await open(page, "/infinite");
  const { category, start } = await startRound(page);
  const first = wordFor(category, start.slice(-1), [start]);
  await play(page, first);
  await page.waitForTimeout(2_500);
  await page.reload();
  await expect(page.getByText("Welcome back! The clock kept running")).toBeVisible();
  const left = Number(await page.getByRole("progressbar", { name: "Time left for this word" }).getAttribute("aria-valuenow"));
  expect(left).toBeLessThanOrEqual(13);
  expect(errors).toEqual([]);
});

test("three skips, each with a new letter and a full clock", async ({ page }) => {
  await open(page, "/infinite");
  const { start } = await startRound(page);
  const seen = [start.slice(-1)];
  for (let n = 0; n < 3; n++) {
    await page.keyboard.press("Tab");
    const message = page.getByRole("status").filter({ hasText: "Skipped: now starts with" });
    await expect(message).not.toContainText(`starts with ${seen[seen.length - 1]}`);
    seen.push((await message.innerText()).match(/starts with (\w)/)![1]);
  }
  expect(new Set(seen).size).toBe(4);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Your word")).toHaveText(seen[3]);
});

test("Round Table starts a practice game against three bots", async ({ page }) => {
  const errors = await open(page, "/multiplayer");
  await page.getByRole("button", { name: "Play vs bots" }).click();
  await expect(page.getByText("Phase 1 · Round 1 of 5")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("(you)")).toBeVisible();
  await expect(page.getByRole("img", { name: "bot" }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
