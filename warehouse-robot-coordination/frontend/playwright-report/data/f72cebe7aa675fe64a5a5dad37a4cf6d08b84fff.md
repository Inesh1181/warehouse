# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: navigation.spec.ts >> App Navigation >> sidebar navigation links work across all pages
- Location: tests\navigation.spec.ts:4:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator:  locator('nav')
Expected: visible
Received: hidden
Timeout:  5000ms

Call log:
  - Expect "toBeVisible" locator('nav') with timeout 5000ms
  - waiting for locator('nav')
    12 × locator resolved to <nav class="p-3 space-y-1">…</nav>
       - unexpected value "hidden"

```

```yaml
- banner:
  - text: W Warehouse Robot ONLINE
  - button "Toggle navigation":
    - img
- main:
  - text: Total Robots
  - img "robot"
  - text: 5 Robots in the warehouse fleet Active Robots
  - img "thunderbolt"
  - text: 0 Currently moving robots Idle Robots
  - img "clock-circle"
  - text: 5 Robots waiting for tasks Charging Robots
  - img "thunderbolt"
  - text: 0 Robots currently charging Total Tasks
  - img "file-text"
  - text: 0 Tasks in the system Completed Tasks
  - img "check-circle"
  - text: 0 Successfully completed tasks Pending Tasks
  - img "clock-circle"
  - text: 0 Tasks waiting for assignment Active Alerts
  - img "bell"
  - text: 0 Current system alerts Current Warehouse Activity Current Congestion Level 0/10
  - progressbar
  - heading [level=3]
  - list:
    - listitem
    - listitem
    - listitem
  - text: Communication Status
  - img "wifi"
  - text: Offline
  - progressbar
  - text: Active Delivery Tasks
  - strong: "0"
  - progressbar
  - heading [level=3]
  - list:
    - listitem
    - listitem
    - listitem
  - text: Recent System Events 0 events System Alerts
  - img "No data"
  - text: No active alerts Tasks Completed
  - img "check-circle"
  - text: 0 Completed tasks Robot Utilization
  - progressbar: 0%
  - text: Active robot percentage Fleet Battery Robot R1 0%
  - progressbar:
    - img "close-circle"
  - heading [level=3]
  - list:
    - listitem
    - listitem
    - listitem
  - text: Robot R2 0%
  - progressbar:
    - img "close-circle"
  - heading [level=3]
  - list:
    - listitem
    - listitem
    - listitem
  - text: Robot R3 0%
  - progressbar:
    - img "close-circle"
  - heading [level=3]
  - list:
    - listitem
    - listitem
    - listitem
  - text: Robot R4 0%
  - progressbar:
    - img "close-circle"
  - heading [level=3]
  - list:
    - listitem
    - listitem
    - listitem
  - text: Robot R5 0%
  - progressbar:
    - img "close-circle"
  - heading [level=3]
  - list:
    - listitem
    - listitem
    - listitem
  - text: Conflict Monitoring
  - img "warning"
  - text: 0 Collision and deadlock events Recent System Events
  - img "No data"
  - text: No recent events
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | test.describe("App Navigation", () => {
  4  |   test("sidebar navigation links work across all pages", async ({ page }) => {
  5  |     const consoleErrors: string[] = [];
  6  |     page.on("console", (msg) => {
  7  |       if (msg.type() === "error") {
  8  |         const text = msg.text();
  9  |         if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
  10 |           consoleErrors.push(text);
  11 |         }
  12 |       }
  13 |     });
  14 | 
  15 |     // Map of path to a text element that should be visible on that page
  16 |     const pages = [
  17 |       { path: "/", text: "Current Warehouse Activity" },
  18 |       { path: "/warehouse-simulation", text: "Warehouse Simulation" },
  19 |       { path: "/robot-fleet", text: "Robot Fleet Management" },
  20 |       { path: "/task-management", text: "Task Management" },
  21 |       { path: "/coordination-engine", text: "Live Coordination Activity" },
  22 |       { path: "/performance-analytics", text: "Performance Analytics" },
  23 |       { path: "/experiment-history", text: "Experiment History" },
  24 |       { path: "/system-settings", text: "System Settings" },
  25 |       { path: "/about", text: "About the Project" },
  26 |     ];
  27 | 
  28 |     for (const { path, text } of pages) {
  29 |       await page.goto(path);
  30 |       await page.waitForLoadState("networkidle");
  31 | 
  32 |       // Verify page content is visible (scope to main to avoid sidebar link matches)
  33 |       await expect(page.locator(`main >> text=${text}`)).toBeVisible();
  34 | 
  35 |       // Verify sidebar navigation is present
> 36 |       await expect(page.locator("nav")).toBeVisible();
     |                                         ^ Error: expect(locator).toBeVisible() failed
  37 |     }
  38 | 
  39 |     // Verify no console errors across all page navigations
  40 |     expect(consoleErrors).toHaveLength(0);
  41 |   });
  42 | 
  43 |   test("404 page shows for unknown routes", async ({ page }) => {
  44 |     await page.goto("/nonexistent");
  45 |     await page.waitForLoadState("networkidle");
  46 | 
  47 |     await expect(page.locator("main >> text=Page not found")).toBeVisible();
  48 |     await expect(page.locator("main >> text=Return to Dashboard")).toBeVisible();
  49 |   });
  50 | 
  51 |   test("backend connection status displays in header", async ({ page }) => {
  52 |     await page.goto("/");
  53 |     await page.waitForLoadState("networkidle");
  54 | 
  55 |     await expect(
  56 |       page.locator("header >> text=/^(ONLINE|CHECKING|OFFLINE)$/")
  57 |     ).toBeVisible();
  58 |   });
  59 | });
  60 | 
```