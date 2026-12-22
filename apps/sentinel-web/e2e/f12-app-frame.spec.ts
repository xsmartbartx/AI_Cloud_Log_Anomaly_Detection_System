import { test, expect } from "@playwright/test";
import { a11y, guard } from "./helpers";

test.describe("F12 the frame around the signed-in pages", () => {
  test("F12-H1 the sidebar marks the current page and the NEXORA theme switch is kept", async ({ page }) => {
    const done = guard(page);
    await page.goto("/app/scans");
    const nav = page.getByRole("navigation", { name: "App" });
    await expect(nav.locator("[aria-current=page]")).toHaveText("History");
    const background = () => page.locator(".nexora-app").evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(await background()).toBe("rgb(255, 255, 255)");
    await page.getByRole("radio", { name: /dark/i }).or(page.getByRole("button", { name: /dark/i })).first().click();
    await expect.poll(background).not.toBe("rgb(255, 255, 255)");
    await page.reload();
    await expect.poll(background).not.toBe("rgb(255, 255, 255)");
    done();
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("F12-H2 the menu opens, navigates, and closes on Escape", async ({ page }) => {
      await page.goto("/app");
      const open = page.getByRole("button", { name: "Open menu" });
      const menu = page.getByRole("dialog", { name: "Menu" });
      await open.click();
      await expect(menu).toBeVisible();
      await a11y(page);
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(open).toBeFocused();
      await open.click();
      await menu.getByRole("link", { name: "API keys" }).click();
      await expect(page).toHaveURL(/\/app\/keys$/);
      await expect(menu).toBeHidden();
    });

    test("F12-A1 no page scrolls sideways", async ({ page }) => {
      for (const p of ["/app", "/app/scan", "/app/scans", "/app/rules", "/app/usage", "/app/keys", "/app/settings"]) {
        await page.goto(p);
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(extra, p).toBeLessThanOrEqual(0);
      }
    });
  });
});
