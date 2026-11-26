import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  timeout: 60000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: "html",
  use: {
    baseURL: "http://127.0.0.1:5174",
    channel: "chrome",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "Mobile (375x812)",
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "Mobile Large (390x844)",
      use: { ...devices["iPhone 12"], browserName: "chromium", channel: "chrome" },
    },
    {
      name: "Tablet (768x1024)",
      use: { ...devices["iPad Mini"], browserName: "chromium", channel: "chrome" },
    },
    {
      name: "Laptop (1280x720)",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } },
    },
    {
      name: "Desktop (1440x900)",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "Desktop Large (1920x1080)",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 5174",
    url: "http://127.0.0.1:5174",
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
