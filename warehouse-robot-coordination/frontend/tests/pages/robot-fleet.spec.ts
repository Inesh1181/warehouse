import { test, expect } from "@playwright/test";

test.describe("Robot Fleet", () => {
  test("loads robot fleet table", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
          consoleErrors.push(text);
        }
      }
    });

    await page.goto("/robot-fleet");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("h3:has-text('Robot Fleet Management')")).toBeVisible();
    await expect(page.locator("main >> text=Total Robots")).toBeVisible();
    await expect(page.locator("main >> text=Moving Robots")).toBeVisible();
    await expect(page.locator("main >> text=Idle Robots")).toBeVisible();

    // Verify no console errors
    expect(consoleErrors).toHaveLength(0);
  });

  test("displays robot table with columns", async ({ page }) => {
    await page.goto("/robot-fleet");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> th[scope='col']:has-text('Robot ID')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Position')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Destination')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Battery')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Status')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Assigned Task')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Distance Travelled')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Deliveries')")).toBeVisible();
    await expect(page.locator("main >> th[scope='col']:has-text('Waiting Time')")).toBeVisible();
  });

  test("search and filter controls work", async ({ page }) => {
    await page.goto("/robot-fleet");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("input[placeholder='Search by Robot ID...']")).toBeAttached();
    await expect(page.locator("main >> text=All Statuses")).toBeVisible();
    await expect(page.locator("main >> text=Robot ID: Ascending")).toBeVisible();
  });

  test("status filter options are available", async ({ page }) => {
    await page.goto("/robot-fleet");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Moving").first()).toBeVisible();
    await expect(page.locator("main >> text=Idle").first()).toBeVisible();

    // Status select dropdown options render in a portal outside main
    const statusSelect = page.locator(".ant-select").first();
    await statusSelect.click();
    await expect(page.locator(".ant-select-item-option-content:has-text('Charging')")).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content:has-text('Negotiating')")).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content:has-text('Waiting')")).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content:has-text('Error')")).toBeVisible();
  });
});
