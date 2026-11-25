# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: pages\warehouse-simulation.spec.ts >> Warehouse Simulation >> grid toggle controls work
- Location: tests\pages\warehouse-simulation.spec.ts:82:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('main').locator('span:has-text(\'Grid\')')
Expected: visible
Error: strict mode violation: locator('main').locator('span:has-text(\'Grid\')') resolved to 2 elements:
    1) <span class="text-sm text-muted">30 × 20 Grid</span> aka getByText('× 20 Grid')
    2) <span>…</span> aka getByText('Grid', { exact: true })

Call log:
  - Expect "toBeVisible" locator('main').locator('span:has-text(\'Grid\')') with timeout 5000ms
  - waiting for locator('main').locator('span:has-text(\'Grid\')')

```

# Page snapshot

```yaml
- generic [ref=e3]:
  - banner [ref=e4]:
    - generic [ref=e5]:
      - generic [ref=e6]:
        - generic [ref=e7]: W
        - generic [ref=e8]: Warehouse Robot
      - generic [ref=e9]:
        - generic [ref=e10]: ONLINE
        - generic [ref=e12]: STOPPED
        - generic [ref=e13]: Tick 0
        - button "Toggle navigation" [ref=e14] [cursor=pointer]
  - generic [ref=e17]:
    - complementary [ref=e18]:
      - generic [ref=e19]:
        - generic [ref=e20]: Warehouse Robot Fleet
        - generic [ref=e21]: Coordination System
      - navigation [ref=e22]:
        - link "⌂ Overview Dashboard" [ref=e23] [cursor=pointer]:
          - /url: /
          - generic [ref=e24]: ⌂
          - generic [ref=e25]: Overview Dashboard
        - link "▦ Warehouse Simulation" [ref=e26] [cursor=pointer]:
          - /url: /warehouse-simulation
          - generic [ref=e27]: ▦
          - generic [ref=e28]: Warehouse Simulation
        - link "▣ Robot Fleet" [ref=e29] [cursor=pointer]:
          - /url: /robot-fleet
          - generic [ref=e30]: ▣
          - generic [ref=e31]: Robot Fleet
        - link "✓ Task Management" [ref=e32] [cursor=pointer]:
          - /url: /task-management
          - generic [ref=e33]: ✓
          - generic [ref=e34]: Task Management
        - link "⚙ Coordination Engine" [ref=e35] [cursor=pointer]:
          - /url: /coordination-engine
          - generic [ref=e36]: ⚙
          - generic [ref=e37]: Coordination Engine
        - link "▥ Performance Analytics" [ref=e38] [cursor=pointer]:
          - /url: /performance-analytics
          - generic [ref=e39]: ▥
          - generic [ref=e40]: Performance Analytics
        - link "◷ Experiment History" [ref=e41] [cursor=pointer]:
          - /url: /experiment-history
          - generic [ref=e42]: ◷
          - generic [ref=e43]: Experiment History
        - link "⚙ System Settings" [ref=e44] [cursor=pointer]:
          - /url: /system-settings
          - generic [ref=e45]: ⚙
          - generic [ref=e46]: System Settings
        - link "ⓘ About Project" [ref=e47] [cursor=pointer]:
          - /url: /about
          - generic [ref=e48]: ⓘ
          - generic [ref=e49]: About Project
    - main [ref=e50]:
      - generic [ref=e52]:
        - generic [ref=e54]:
          - generic [ref=e55]:
            - heading "Warehouse Simulation" [level=2] [ref=e56]
            - paragraph [ref=e57]: Live robot fleet coordination environment
          - generic [ref=e58]:
            - button "Start" [ref=e59] [cursor=pointer]
            - button "Step" [ref=e61] [cursor=pointer]
            - button "reload Reset" [ref=e63] [cursor=pointer]:
              - img "reload" [ref=e65]
              - generic [ref=e68]: Reset
        - generic [ref=e69]:
          - generic [ref=e70]:
            - generic [ref=e71]: "Simulation Speed: 1x"
            - slider [ref=e75] [cursor=pointer]
          - generic [ref=e76]:
            - generic [ref=e77]: Robot Fleet
            - generic [ref=e78]:
              - button "minus-circle" [disabled] [ref=e79]:
                - generic:
                  - img "minus-circle"
              - generic [ref=e80]: 0 / 5 Robots
              - button [ref=e81] [cursor=pointer]:
                - img "plus-circle" [ref=e83]
          - generic [ref=e87]:
            - generic [ref=e88]: Number of Tasks
            - generic [ref=e91] [cursor=pointer]:
              - combobox [ref=e93]
              - generic "5 Tasks" [ref=e94]
        - generic [ref=e95]:
          - generic [ref=e96]: Network Conditions
          - generic [ref=e99] [cursor=pointer]:
            - combobox [ref=e101]
            - generic "Normal" [ref=e102]
        - generic [ref=e103]:
          - generic [ref=e104]:
            - heading "Warehouse Grid" [level=3] [ref=e105]
            - generic [ref=e106]: 30 × 20 Grid
          - generic [ref=e109]:
            - generic [ref=e110]:
              - checkbox [checked] [ref=e111]
              - text: Grid
            - generic [ref=e112]:
              - checkbox [checked] [ref=e113]
              - text: Labels
            - generic [ref=e114]:
              - checkbox [checked] [ref=e115]
              - text: Charging
            - generic [ref=e116]:
              - checkbox [checked] [ref=e117]
              - text: Routes
        - generic [ref=e118]:
          - heading "Legend" [level=4] [ref=e119]
          - generic [ref=e120]:
            - generic [ref=e121]: Empty Cell
            - generic [ref=e124]: Obstacle
            - generic [ref=e127]: Robot Moving
            - generic [ref=e130]: Robot Idle
            - generic [ref=e133]: Robot Charging
            - generic [ref=e136]: At Pickup
            - generic [ref=e139]: At Delivery
            - generic [ref=e142]: Pickup Station
            - generic [ref=e145]: Charging Station
        - generic [ref=e148]:
          - heading "Task Statistics" [level=3] [ref=e149]
          - generic [ref=e150]:
            - generic [ref=e151]:
              - paragraph [ref=e152]: Total Tasks
              - paragraph [ref=e153]: "0"
            - generic [ref=e154]:
              - paragraph [ref=e155]: Completed
              - paragraph [ref=e156]: "0"
            - generic [ref=e157]:
              - paragraph [ref=e158]: Pending
              - paragraph [ref=e159]: "0"
            - generic [ref=e160]:
              - paragraph [ref=e161]: Active
              - paragraph [ref=e162]: "0"
```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | 
  3   | test.describe("Warehouse Simulation", () => {
  4   |   test("loads canvas and displays warehouse grid", async ({ page }) => {
  5   |     const consoleErrors: string[] = [];
  6   |     page.on("console", (msg) => {
  7   |       if (msg.type() === "error") {
  8   |         const text = msg.text();
  9   |         if (!text.startsWith("Warning: [antd:") && !text.includes("Failed to load resource")) {
  10  |           consoleErrors.push(text);
  11  |         }
  12  |       }
  13  |     });
  14  | 
  15  |     await page.goto("/warehouse-simulation");
  16  |     await page.waitForLoadState("networkidle");
  17  | 
  18  |     // Wait for canvas to be visible
  19  |     await expect(page.locator("canvas")).toBeVisible();
  20  | 
  21  |     // Check page title (h2 heading, not sidebar link)
  22  |     await expect(page.locator("h2:has-text('Warehouse Simulation')")).toBeVisible();
  23  | 
  24  |     // Check control buttons
  25  |     await expect(page.locator("button:has-text('Start')")).toBeVisible();
  26  |     await expect(page.locator("button:has-text('Step')")).toBeVisible();
  27  |     await expect(page.locator("button:has-text('Reset')")).toBeVisible();
  28  | 
  29  |     // Verify no console errors
  30  |     expect(consoleErrors).toHaveLength(0);
  31  |   });
  32  | 
  33  |   test("play/pause button toggles simulation", async ({ page }) => {
  34  |     await page.goto("/warehouse-simulation");
  35  |     await page.waitForLoadState("networkidle");
  36  | 
  37  |     const startButton = page.locator("button:has-text('Start')");
  38  |     await expect(startButton).toBeVisible();
  39  | 
  40  |     await startButton.click();
  41  | 
  42  |     // Button should change to Pause
  43  |     await expect(page.locator("button:has-text('Pause')")).toBeVisible();
  44  |   });
  45  | 
  46  |   test("robot count stays within 5-robot limit", async ({ page }) => {
  47  |     await page.goto("/warehouse-simulation");
  48  |     await page.waitForLoadState("networkidle");
  49  | 
  50  |     // Check fleet display shows current count / 5
  51  |     await expect(page.locator("main >> text=/\\d \\/ 5 Robots/")).toBeVisible();
  52  | 
  53  |     const addButton = page.locator("button:has-text('+')").first();
  54  |     const removeButton = page.locator("button:has-text('-')").first();
  55  | 
  56  |     // Add robots up to limit
  57  |     for (let i = 0; i < 5; i++) {
  58  |       if ((await addButton.isEnabled())) {
  59  |         await addButton.click();
  60  |       }
  61  |     }
  62  | 
  63  |     // Should not be able to add more than 5
  64  |     await expect(addButton).toBeDisabled();
  65  |   });
  66  | 
  67  |   test("network condition selector works", async ({ page }) => {
  68  |     await page.goto("/warehouse-simulation");
  69  |     await page.waitForLoadState("networkidle");
  70  | 
  71  |     await expect(page.locator("main >> text=Network Conditions")).toBeVisible();
  72  |     await expect(page.locator("main >> text=Normal")).toBeVisible();
  73  | 
  74  |     // Network condition select options render in a portal outside main
  75  |     const networkSelect = page.locator(".ant-select").last();
  76  |     await networkSelect.click();
  77  |     await expect(page.locator(".ant-select-item-option-content:has-text('Latency')")).toBeVisible();
  78  |     await expect(page.locator(".ant-select-item-option-content:has-text('Packet Loss')")).toBeVisible();
  79  |     await expect(page.locator(".ant-select-item-option-content:has-text('Outage')")).toBeVisible();
  80  |   });
  81  | 
  82  |   test("grid toggle controls work", async ({ page }) => {
  83  |     await page.goto("/warehouse-simulation");
  84  |     await page.waitForLoadState("networkidle");
  85  | 
> 86  |     await expect(page.locator("main >> span:has-text('Grid')")).toBeVisible();
      |                                                                 ^ Error: expect(locator).toBeVisible() failed
  87  |     await expect(page.locator("main >> span:has-text('Labels')")).toBeVisible();
  88  |     await expect(page.locator("main >> span:has-text('Charging')")).toBeVisible();
  89  |     await expect(page.locator("main >> span:has-text('Routes')")).toBeVisible();
  90  |   });
  91  | 
  92  |   test("displays task statistics", async ({ page }) => {
  93  |     await page.goto("/warehouse-simulation");
  94  |     await page.waitForLoadState("networkidle");
  95  | 
  96  |     await expect(page.locator("main >> p.text-sm.text-muted:has-text('Total Tasks')")).toBeVisible();
  97  |     await expect(page.locator("main >> p.text-sm.text-muted:has-text('Completed')")).toBeVisible();
  98  |     await expect(page.locator("main >> p.text-sm.text-muted:has-text('Pending')")).toBeVisible();
  99  |     await expect(page.locator("main >> p.text-sm.text-muted:has-text('Active')")).toBeVisible();
  100 |   });
  101 | });
  102 | 
```