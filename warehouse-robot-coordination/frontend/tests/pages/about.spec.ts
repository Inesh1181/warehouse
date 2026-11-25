import { test, expect } from "@playwright/test";

test.describe("About Project", () => {
  test("loads project information", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
          consoleErrors.push(text);
        }
      }
    });

    await page.goto("/about");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("h2:has-text('About the Project')")).toBeVisible();
    await expect(page.locator("main >> .ant-tag:has-text('SIH26123')")).toBeVisible();
    await expect(
      page.locator("main >> div.ant-typography").filter({ hasText: /^Decentralised Warehouse Robot Fleet Coordination System$/ })
    ).toBeVisible();

    // Verify no console errors
    expect(consoleErrors).toHaveLength(0);
  });

  test("displays robot fleet section", async ({ page }) => {
    await page.goto("/about");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> h4:has-text('Robot Fleet')")).toBeVisible();
    await expect(page.locator("main >> .ant-card h5:has-text('R1')")).toBeVisible();
    await expect(page.locator("main >> .ant-card h5:has-text('R2')")).toBeVisible();
    await expect(page.locator("main >> .ant-card h5:has-text('R3')")).toBeVisible();
    await expect(page.locator("main >> .ant-card h5:has-text('R4')")).toBeVisible();
    await expect(page.locator("main >> .ant-card h5:has-text('R5')")).toBeVisible();
  });

  test("displays technology stack", async ({ page }) => {
    await page.goto("/about");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("h4:has-text('Technology Stack')")).toBeVisible();
    await expect(page.locator("main >> strong:has-text('Frontend')")).toBeVisible();
    await expect(page.locator("main >> strong:has-text('Backend')")).toBeVisible();
    await expect(page.locator("main >> strong:has-text('Simulation')")).toBeVisible();
    await expect(page.locator("main >> strong:has-text('Database')")).toBeVisible();
    await expect(page.locator("main >> strong:has-text('Algorithms')")).toBeVisible();
  });

  test("displays core features", async ({ page }) => {
    await page.goto("/about");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Core Features")).toBeVisible();
    await expect(page.locator("main >> text=Five-robot fleet")).toBeVisible();
    await expect(page.locator("main >> text=Deadlock detection and recovery")).toBeVisible();
  });

  test("displays network conditions", async ({ page }) => {
    await page.goto("/about");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> h4:has-text('Network Conditions')")).toBeVisible();
    await expect(page.locator("main >> .ant-tag:has-text('Communication Latency')")).toBeVisible();
    await expect(page.locator("main >> .ant-tag:has-text('Packet Loss')")).toBeVisible();
    await expect(page.locator("main >> .ant-tag:has-text('Communication Outages')")).toBeVisible();
  });
});
