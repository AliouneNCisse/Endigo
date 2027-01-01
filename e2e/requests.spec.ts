import { expect, test } from "@playwright/test";
import { open } from "./helpers";

// Every request counts toward the hosting plan, so nothing should be loaded that nobody asked for.
test("other pages are loaded when a link is reached for, not before", async ({ page }) => {
  const pages: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.searchParams.has("_rsc")) pages.push(url.pathname);
  });
  await open(page, "/");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(pages).toEqual([]);
  await page.getByRole("link", { name: "Privacy" }).focus();
  await expect.poll(() => pages).toContain("/privacy");
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "Privacy policy" })).toBeVisible();
});

test("the browser keeps the pictures", async ({ request }) => {
  for (const file of ["/backgrounds/fireflies-phone.svg", "/favicon.ico"]) {
    expect((await request.get(file)).headers()["cache-control"], file).toContain("max-age=86400");
  }
});
