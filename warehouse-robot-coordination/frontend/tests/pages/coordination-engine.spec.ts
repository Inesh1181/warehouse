import { test, expect } from "@playwright/test";

test.describe("Coordination Engine", () => {
  test("loads strategy selection and comparison controls", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
          consoleErrors.push(text);
        }
      }
    });

    await page.goto("/coordination-engine");
    await page.waitForLoadState("networkidle");

    // Check live monitoring section
    await expect(page.locator("h4:has-text('Live Coordination Activity')")).toBeVisible();
    await expect(page.locator("main >> text=Active Robots")).toBeVisible();
    await expect(page.locator("main >> text=Messages This Tick")).toBeVisible();
    await expect(page.locator("main >> text=Deadlocks Detected")).toBeVisible();
    await expect(page.locator("main >> text=Congestion Level")).toBeVisible();

    // Check comparison button
    await expect(page.locator("button:has-text('Run Comparison')")).toBeVisible();
    await expect(page.locator("button:has-text('Reset Comparison')")).toBeVisible();

    // Verify no console errors
    expect(consoleErrors).toHaveLength(0);
  });

  test("strategy select has three options", async ({ page }) => {
    await page.goto("/coordination-engine");
    await page.waitForLoadState("networkidle");

    // Ant Design Select renders as a div, not a native select
    const strategySelect = page.locator(".ant-select").first();
    await expect(strategySelect).toBeVisible();

    // Open the select and check options
    await strategySelect.click();
    await expect(page.locator("text=Centralized Planning")).toBeVisible();
    await expect(page.locator("text=Naive Collision Avoidance")).toBeVisible();
    await expect(page.locator("text=Decentralised Coordination")).toBeVisible();
  });

  test("robot count comparison options", async ({ page }) => {
    await page.goto("/coordination-engine");
    await page.waitForLoadState("networkidle");

    // Robot count select is the second .ant-select on the page
    const robotCountSelect = page.locator(".ant-select").nth(1);
    await expect(robotCountSelect).toBeVisible();

    await robotCountSelect.click();
    await expect(page.locator(".ant-select-item-option-content").filter({ hasText: /^5 Robots$/ }).first()).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content").filter({ hasText: /^10 Robots$/ }).first()).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content").filter({ hasText: /^15 Robots$/ }).first()).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content").filter({ hasText: /^20 Robots$/ }).first()).toBeVisible();
  });

  test("live monitoring section displays metrics", async ({ page }) => {
    await page.goto("/coordination-engine");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("h4:has-text('Live Coordination Activity')")).toBeVisible();
    await expect(page.locator("main >> text=Active Robots")).toBeVisible();
    await expect(page.locator("main >> text=Messages This Tick")).toBeVisible();
    await expect(page.locator("main >> text=Deadlocks Detected")).toBeVisible();
    await expect(page.locator("main >> text=Congestion Level")).toBeVisible();
  });
});
