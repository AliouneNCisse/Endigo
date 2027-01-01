import { expect, test } from "@playwright/test";
import { open } from "./helpers";

// Midnight comes at a different moment for each of them, and each sees it by their own clock.
for (const [timezoneId, beforeMidnight] of [
  ["America/Los_Angeles", "2027-12-31T23:59:50-08:00"],
  ["Asia/Tokyo", "2027-12-31T23:59:50+09:00"],
]) {
  test.describe(timezoneId, () => {
    test.use({ timezoneId });

    test("the fireworks start at midnight on New Year's, with the page open", async ({ page }) => {
      await page.clock.install({ time: new Date(beforeMidnight) });
      const errors = await open(page, "/infinite");
      await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
      await expect(page.locator("canvas[data-fireworks]")).toHaveCount(0);
      await page.clock.runFor(15_000);
      await expect(page.locator("canvas[data-fireworks]")).toHaveCount(1);
      expect(errors).toEqual([]);
    });
  });
}

test("the fireworks end after January 14", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2028, 0, 14, 12));
  await open(page, "/infinite");
  await expect(page.locator("canvas[data-fireworks]")).toHaveCount(1);
  await page.clock.setFixedTime(new Date(2028, 0, 15, 12));
  await page.reload();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.locator("canvas[data-fireworks]")).toHaveCount(0);
});

test("there are none when the player asks for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date(2028, 0, 2, 12));
  await open(page, "/infinite");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.locator("canvas[data-fireworks]")).toHaveCount(0);
});

test("Santa flies in December but is gone before the fireworks", async ({ page }) => {
  test.slow(); // over a minute of scenery, played on a fast-forwarded clock
  const santa = page.locator(".wn-cross");
  await page.clock.install({ time: new Date(2027, 11, 20, 20) });
  await open(page, "/");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await page.clock.runFor(25_000); // his first trip is 14 to 24 seconds in
  await expect(santa).toHaveCount(1);

  await page.clock.setSystemTime(new Date(2027, 11, 31, 23, 59, 40));
  await page.reload();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await page.clock.runFor(19_000);
  await expect(santa).toHaveCount(0);
  await expect(page.locator("canvas[data-fireworks]")).toHaveCount(0);
  await page.clock.runFor(40_000);
  await expect(santa).toHaveCount(0);
  await expect(page.locator("canvas[data-fireworks]")).toHaveCount(1);
});
