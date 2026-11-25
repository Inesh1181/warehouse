import { test, expect } from "@playwright/test";

test.describe("Performance Analytics", () => {
  test("loads charts and metrics", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
          consoleErrors.push(text);
        }
      }
    });

    await page.goto("/performance-analytics");
    await page.waitForLoadState("networkidle");

    await expect(page.locator(".ant-card-head-title:has-text('Performance Analytics')")).toBeVisible();
    await expect(page.locator(".ant-card-head-title").filter({ hasText: /^Throughput$/ })).toBeVisible();
    await expect(page.locator("main >> text=Deadlock Rate")).toBeVisible();
    await expect(page.locator("main >> text=Average Waiting Time")).toBeVisible();
    await expect(page.locator("main >> text=Robot Utilization")).toBeVisible();

    // Verify no console errors
    expect(consoleErrors).toHaveLength(0);
  });

  test("chart type selector works", async ({ page }) => {
    await page.goto("/performance-analytics");
    await page.waitForLoadState("networkidle");

    const chartSelect = page.locator(".ant-select").first();
    await chartSelect.click();
    await expect(page.locator(".ant-select-item-option-content:has-text('Line Chart')")).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content:has-text('Bar Chart')")).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content:has-text('Area Chart')")).toBeVisible();
  });

  test("export CSV button works", async ({ page }) => {
    await page.goto("/performance-analytics");
    await page.waitForLoadState("networkidle");

    const exportButton = page.locator("button:has-text('Export CSV')");
    await expect(exportButton).toBeVisible();

    // Click export and verify it triggers download
    const downloadPromise = page.waitForEvent("download");
    await exportButton.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain("warehouse_metrics");
  });

  test("refresh button works", async ({ page }) => {
    await page.goto("/performance-analytics");
    await page.waitForLoadState("networkidle");

    const refreshButton = page.locator("button:has-text('Refresh')");
    await expect(refreshButton).toBeVisible();
  });

  test("experiment results table displays", async ({ page }) => {
    await page.goto("/performance-analytics");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Recent Experiment Results")).toBeVisible();
    await expect(page.locator("main >> th:has-text('Experiment')")).toBeVisible();
    await expect(page.locator("main >> th:has-text('Strategy')")).toBeVisible();
    await expect(page.locator("main >> th:has-text('Robots')")).toBeVisible();
    await expect(page.locator("main >> th:has-text('Tasks')")).toBeVisible();
    await expect(page.locator("main >> th:has-text('Completed')")).toBeVisible();
  });
});
