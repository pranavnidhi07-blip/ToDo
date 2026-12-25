import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Public, Auth Redirect & WCAG 2.2 AA Checks", () => {
  test("landing, login, register, and reset-password render cleanly without WCAG AA violations", async ({
    page,
  }) => {
    for (const route of ["/", "/login", "/register", "/reset-password"]) {
      await page.goto(route);
      await expect(page.locator("h1")).toBeVisible();

      const a11yResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();

      expect(a11yResults.violations).toEqual([]);
    }
  });

  test("private routes redirect unauthenticated visitors to login preserving intended route (AUTH-04)", async ({
    page,
  }) => {
    await page.goto("/tasks");
    await expect(page).toHaveURL(/\/login\?next=%2Ftasks/);
  });
});
