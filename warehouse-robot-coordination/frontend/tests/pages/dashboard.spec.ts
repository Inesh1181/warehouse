import { test, expect } from "@playwright/test";

test.describe("Overview Dashboard", () => {
  test("loads without errors and displays key metrics", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
          consoleErrors.push(text);
        }
      }
    });

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Check KPI cards are visible
    await expect(page.locator("main >> text=Total Robots")).toBeVisible();
    await expect(page.locator("main >> text=Active Robots")).toBeVisible();
    await expect(page.locator("main >> text=Idle Robots")).toBeVisible();
    await expect(page.locator("main >> text=Charging Robots")).toBeVisible();
    await expect(page.locator("main >> text=Total Tasks")).toBeVisible();
    await expect(page.locator("main >> span").filter({ hasText: /^Completed Tasks$/ })).toBeVisible();
    await expect(page.locator("main >> text=Pending Tasks")).toBeVisible();
    await expect(page.locator("main >> span:has-text('Active Alerts')")).toBeVisible();

    // Check connection status indicator
    await expect(
      page.locator("header >> text=/^(ONLINE|CHECKING|OFFLINE)$/")
    ).toBeVisible();

    // Verify no console errors
    expect(consoleErrors).toHaveLength(0);
  });

  test("displays warehouse activity card", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Current Warehouse Activity")).toBeVisible();
    await expect(page.locator("main >> text=Congestion Level")).toBeVisible();
    await expect(page.locator("main >> text=Communication Status")).toBeVisible();
    await expect(page.locator("main >> text=Active Delivery Tasks")).toBeVisible();
  });

  test("displays system alerts section", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> .ant-card-head-title:has-text('System Alerts')")).toBeVisible();
  });

  test("displays task statistics cards", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Tasks Completed")).toBeVisible();
    await expect(page.locator("main >> text=Robot Utilization")).toBeVisible();
    await expect(page.locator("main >> text=Fleet Battery")).toBeVisible();
    await expect(page.locator("main >> text=Conflict Monitoring")).toBeVisible();
  });
});
