import { test, expect } from "@playwright/test";

test.describe("System Settings", () => {
  test("loads settings form", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
          consoleErrors.push(text);
        }
      }
    });

    await page.goto("/system-settings");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("h3:has-text('System Settings')")).toBeVisible();
    await expect(page.locator("button:has-text('Save Settings')")).toBeVisible();
    await expect(page.locator("button:has-text('Reset Defaults')")).toBeVisible();

    // Verify no console errors
    expect(consoleErrors).toHaveLength(0);
  });

  test("warehouse configuration section", async ({ page }) => {
    await page.goto("/system-settings");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Warehouse Configuration")).toBeVisible();
    await expect(page.locator("main >> text=Warehouse Width")).toBeVisible();
    await expect(page.locator("main >> text=Warehouse Height")).toBeVisible();
    await expect(page.locator("main >> text=Robot Fleet Size")).toBeVisible();
    await expect(page.locator("main >> text=Default Task Count")).toBeVisible();
  });

  test("simulation configuration section", async ({ page }) => {
    await page.goto("/system-settings");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Simulation Configuration")).toBeVisible();
    await expect(page.locator("main >> text=Simulation Speed")).toBeVisible();
    await expect(page.locator("main >> text=Battery Depletion Rate")).toBeVisible();
    await expect(page.locator("main >> text=Battery Charge Rate")).toBeVisible();
  });

  test("communication configuration section", async ({ page }) => {
    await page.goto("/system-settings");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Communication Configuration")).toBeVisible();
    await expect(page.locator("main >> text=Communication Latency (ms)")).toBeVisible();
    await expect(page.locator("main >> text=Packet Loss (%)")).toBeVisible();
  });

  test("coordination configuration section", async ({ page }) => {
    await page.goto("/system-settings");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Coordination Configuration")).toBeVisible();
    await expect(page.locator("main >> text=Coordination Strategy")).toBeVisible();
    await expect(page.locator("main >> text=Enable Deadlock Detection")).toBeVisible();
  });

  test("connection status displays", async ({ page }) => {
    await page.goto("/system-settings");
    await page.waitForLoadState("networkidle");

    await expect(
      page.locator("main >> text=Connected").or(page.locator("main >> text=Disconnected"))
    ).toBeVisible();
  });
});
