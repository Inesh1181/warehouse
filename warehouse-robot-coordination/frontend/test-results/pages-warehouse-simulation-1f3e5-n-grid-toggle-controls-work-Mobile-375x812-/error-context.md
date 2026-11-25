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
        - button "Toggle navigation" [ref=e12] [cursor=pointer]
  - generic [ref=e15]:
    - complementary [ref=e16]:
      - generic [ref=e17]:
        - generic [ref=e18]: Warehouse Robot Fleet
        - generic [ref=e19]: Coordination System
      - navigation [ref=e20]:
        - link "⌂ Overview Dashboard" [ref=e21] [cursor=pointer]:
          - /url: /
          - generic [ref=e22]: ⌂
          - generic [ref=e23]: Overview Dashboard
        - link "▦ Warehouse Simulation" [ref=e24] [cursor=pointer]:
          - /url: /warehouse-simulation
          - generic [ref=e25]: ▦
          - generic [ref=e26]: Warehouse Simulation
        - link "▣ Robot Fleet" [ref=e27] [cursor=pointer]:
          - /url: /robot-fleet
          - generic [ref=e28]: ▣
          - generic [ref=e29]: Robot Fleet
        - link "✓ Task Management" [ref=e30] [cursor=pointer]:
          - /url: /task-management
          - generic [ref=e31]: ✓
          - generic [ref=e32]: Task Management
        - link "⚙ Coordination Engine" [ref=e33] [cursor=pointer]:
          - /url: /coordination-engine
          - generic [ref=e34]: ⚙
          - generic [ref=e35]: Coordination Engine
        - link "▥ Performance Analytics" [ref=e36] [cursor=pointer]:
          - /url: /performance-analytics
          - generic [ref=e37]: ▥
          - generic [ref=e38]: Performance Analytics
        - link "◷ Experiment History" [ref=e39] [cursor=pointer]:
          - /url: /experiment-history
          - generic [ref=e40]: ◷
          - generic [ref=e41]: Experiment History
        - link "⚙ System Settings" [ref=e42] [cursor=pointer]:
          - /url: /system-settings
          - generic [ref=e43]: ⚙
          - generic [ref=e44]: System Settings
        - link "ⓘ About Project" [ref=e45] [cursor=pointer]:
          - /url: /about
          - generic [ref=e46]: ⓘ
          - generic [ref=e47]: About Project
    - main [ref=e48]:
      - generic [ref=e50]:
        - generic [ref=e52]:
          - generic [ref=e53]:
            - heading "Warehouse Simulation" [level=2] [ref=e54]
            - paragraph [ref=e55]: Live robot fleet coordination environment
          - generic [ref=e56]:
            - button "Start" [ref=e57] [cursor=pointer]
            - button "Step" [ref=e59] [cursor=pointer]
            - button "reload Reset" [ref=e61] [cursor=pointer]:
              - img "reload" [ref=e63]
              - generic [ref=e66]: Reset
        - generic [ref=e67]:
          - generic [ref=e68]:
            - generic [ref=e69]: "Simulation Speed: 1x"
            - slider [ref=e73] [cursor=pointer]
          - generic [ref=e74]:
            - generic [ref=e75]: Robot Fleet
            - generic [ref=e76]:
              - button "minus-circle" [disabled] [ref=e77]:
                - generic:
                  - img "minus-circle"
              - generic [ref=e78]: 0 / 5 Robots
              - button [ref=e79] [cursor=pointer]:
                - img "plus-circle" [ref=e81]
          - generic [ref=e85]:
            - generic [ref=e86]: Number of Tasks
            - generic [ref=e89] [cursor=pointer]:
              - combobox [ref=e91]
              - generic "5 Tasks" [ref=e92]
        - generic [ref=e93]:
          - generic [ref=e94]: Network Conditions
          - generic [ref=e97] [cursor=pointer]:
            - combobox [ref=e99]
            - generic "Normal" [ref=e100]
        - generic [ref=e101]:
          - generic [ref=e102]:
            - heading "Warehouse Grid" [level=3] [ref=e103]
            - generic [ref=e104]: 30 × 20 Grid
          - generic [ref=e107]:
            - generic [ref=e108]:
              - checkbox [checked] [ref=e109]
              - text: Grid
            - generic [ref=e110]:
              - checkbox [checked] [ref=e111]
              - text: Labels
            - generic [ref=e112]:
              - checkbox [checked] [ref=e113]
              - text: Charging
            - generic [ref=e114]:
              - checkbox [checked] [ref=e115]
              - text: Routes
        - generic [ref=e116]:
          - heading "Legend" [level=4] [ref=e117]
          - generic [ref=e118]:
            - generic [ref=e119]: Empty Cell
            - generic [ref=e122]: Obstacle
            - generic [ref=e125]: Robot Moving
            - generic [ref=e128]: Robot Idle
            - generic [ref=e131]: Robot Charging
            - generic [ref=e134]: At Pickup
            - generic [ref=e137]: At Delivery
            - generic [ref=e140]: Pickup Station
            - generic [ref=e143]: Charging Station
        - generic [ref=e146]:
          - heading "Task Statistics" [level=3] [ref=e147]
          - generic [ref=e148]:
            - generic [ref=e149]:
              - paragraph [ref=e150]: Total Tasks
              - paragraph [ref=e151]: "0"
            - generic [ref=e152]:
              - paragraph [ref=e153]: Completed
              - paragraph [ref=e154]: "0"
            - generic [ref=e155]:
              - paragraph [ref=e156]: Pending
              - paragraph [ref=e157]: "0"
            - generic [ref=e158]:
              - paragraph [ref=e159]: Active
              - paragraph [ref=e160]: "0"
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