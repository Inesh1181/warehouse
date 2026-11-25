import { test, expect } from "@playwright/test";

test.describe("App Navigation", () => {
  test("sidebar navigation links work across all pages", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
          consoleErrors.push(text);
        }
      }
    });

    // Map of path to a text element that should be visible on that page
    const pages = [
      { path: "/", text: "Current Warehouse Activity" },
      { path: "/warehouse-simulation", text: "Warehouse Simulation" },
      { path: "/robot-fleet", text: "Robot Fleet Management" },
      { path: "/task-management", text: "Task Management" },
      { path: "/coordination-engine", text: "Live Coordination Activity" },
      { path: "/performance-analytics", text: "Performance Analytics" },
      { path: "/experiment-history", text: "Experiment History" },
      { path: "/system-settings", text: "System Settings" },
      { path: "/about", text: "About the Project" },
    ];

    for (const { path, text } of pages) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");

      // Verify page content is visible (scope to main to avoid sidebar link matches)
      await expect(page.locator(`main >> text=${text}`)).toBeVisible();

      // Verify sidebar navigation is present
      await expect(page.locator("nav")).toBeVisible();
    }

    // Verify no console errors across all page navigations
    expect(consoleErrors).toHaveLength(0);
  });

  test("404 page shows for unknown routes", async ({ page }) => {
    await page.goto("/nonexistent");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Page not found")).toBeVisible();
    await expect(page.locator("main >> text=Return to Dashboard")).toBeVisible();
  });

  test("backend connection status displays in header", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    await expect(
      page.locator("header >> text=/^(ONLINE|CHECKING|OFFLINE)$/")
    ).toBeVisible();
  });
});
