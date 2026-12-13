import process from "node:process";
import { defineConfig, devices } from "@playwright/test";

import { apps } from "./apps";

const browsers = [
  { name: "chromium", device: devices["Desktop Chrome"] },
  { name: "firefox", device: devices["Desktop Firefox"] },
] as const;

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  forbidOnly: !!process.env.CI,
  workers: 1,
  reporter: process.env.CI
    ? [
        ["github"],
        [
          "html",
          { open: "never" },
        ],
      ]
    : "list",
  use: {
    ...devices["Desktop Chrome"],
    screenshot: "only-on-failure",
    trace: "on-first-retry",
  },
  projects: apps.flatMap(app => browsers.map(browser => ({
    name: `${app.name}-${browser.name}`,
    use: {
      ...browser.device,
      baseURL: `http://127.0.0.1:${app.port}`,
    },
  }))),
});
