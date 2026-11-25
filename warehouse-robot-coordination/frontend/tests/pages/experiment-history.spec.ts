import { test, expect } from "@playwright/test";

test.describe("Experiment History", () => {
  test("loads experiment list page", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
          consoleErrors.push(text);
        }
      }
    });

    await page.goto("/experiment-history");
    await page.waitForLoadState("networkidle");

    await expect(page.locator(".ant-card-head-title:has-text('Experiment History')")).toBeVisible();

    // Verify no console errors
    expect(consoleErrors).toHaveLength(0);
  });

  test("experiment table columns display", async ({ page }) => {
    await page.goto("/experiment-history");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> th[scope='col']:has-text('ID')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Date')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Strategy')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Robots')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Tasks')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Completed')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Actions')")).toBeVisible();
  });
});
