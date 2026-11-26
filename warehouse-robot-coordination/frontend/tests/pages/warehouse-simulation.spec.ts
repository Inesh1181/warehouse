import { test, expect } from "@playwright/test";

test.describe("Warehouse Simulation", () => {
  test("loads canvas and displays warehouse grid", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
          consoleErrors.push(text);
        }
      }
    });

    await page.goto("/warehouse-simulation");
    await page.waitForLoadState("networkidle");

    // Wait for canvas to be visible
    await expect(page.locator("canvas")).toBeVisible();

    // Check page title (h2 heading, not sidebar link)
    await expect(page.locator("h2:has-text('Warehouse Simulation')")).toBeVisible();

    // Check control buttons
    await expect(page.locator("button:has-text('Start')")).toBeVisible();
    await expect(page.locator("button:has-text('Step')")).toBeVisible();
    await expect(page.locator("button:has-text('Reset')")).toBeVisible();

    // Verify no console errors
    expect(consoleErrors).toHaveLength(0);
  });

  test("play/pause button toggles simulation", async ({ page, request }) => {
    await request.post("http://127.0.0.1:8000/api/simulation/reset");
    await page.goto("/warehouse-simulation");
    await page.waitForLoadState("networkidle");

    const startButton = page.locator("button:has-text('Start')");
    await expect(startButton).toBeVisible();

    await startButton.click();

    // Button should change to Pause
    await expect(page.locator("button:has-text('Pause')")).toBeVisible();
    await request.post("http://127.0.0.1:8000/api/simulation/pause");
  });

  test("robot count stays within 5-robot limit", async ({ page }) => {
    await page.goto("/warehouse-simulation");
    await page.waitForLoadState("networkidle");

    // Check fleet display shows current count / 5
    await expect(page.locator("main >> text=/\\d \\/ 5 Robots/")).toBeVisible();

    const addButton = page.locator("button:has-text('+')").first();
    const removeButton = page.locator("button:has-text('-')").first();

    // Add robots up to limit
    for (let i = 0; i < 5; i++) {
      if ((await addButton.isEnabled())) {
        await addButton.click();
      }
    }

    // Should not be able to add more than 5
    await expect(addButton).toBeDisabled();
  });

  test("network condition selector works", async ({ page }) => {
    await page.goto("/warehouse-simulation");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> text=Network Conditions")).toBeVisible();
    await expect(page.locator("main >> text=Normal")).toBeVisible();

    // Network condition select options render in a portal outside main
    const networkSelect = page.locator(".ant-select").last();
    await networkSelect.click();
    await expect(page.locator(".ant-select-item-option-content:has-text('Latency')")).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content:has-text('Packet Loss')")).toBeVisible();
    await expect(page.locator(".ant-select-item-option-content:has-text('Outage')")).toBeVisible();
  });

  test("grid toggle controls work", async ({ page }) => {
    await page.goto("/warehouse-simulation");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> span:has-text('Grid')")).toBeVisible();
    await expect(page.locator("main >> span:has-text('Labels')")).toBeVisible();
    await expect(page.locator("main >> span:has-text('Charging')")).toBeVisible();
    await expect(page.locator("main >> span:has-text('Routes')")).toBeVisible();
  });

  test("displays task statistics", async ({ page }) => {
    await page.goto("/warehouse-simulation");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("main >> p.text-sm.text-muted:has-text('Total Tasks')")).toBeVisible();
    await expect(page.locator("main >> p.text-sm.text-muted:has-text('Completed')")).toBeVisible();
    await expect(page.locator("main >> p.text-sm.text-muted:has-text('Pending')")).toBeVisible();
    await expect(page.locator("main >> p.text-sm.text-muted:has-text('Active')")).toBeVisible();
  });
});
