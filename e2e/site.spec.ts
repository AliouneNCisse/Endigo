import { expect, test } from "@playwright/test";
import { open } from "./helpers";

for (const path of ["/", "/infinite", "/multiplayer", "/privacy", "/stats"]) {
  test(`${path} opens without errors and fits the screen`, async ({ page }) => {
    const errors = await open(page, path);
    await expect(page.getByText("Loading…")).toHaveCount(0);
    await expect(page.getByRole("heading").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test("the server never gives out a puzzle that isn't live", async ({ request }) => {
  const today = (await (await request.get("/api/daily?n=1000000")).json()) as { number: number };
  const ahead = (await (await request.get(`/api/daily?n=${today.number + 5}`)).json()) as { number: number };
  expect(ahead.number).toBe(today.number);
  expect((await request.get("/api/daily?n=abc")).status()).toBe(400);
});

test("other sites can't put the game in a frame", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
});
