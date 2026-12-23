import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
  },
  use: {
    baseURL: "http://127.0.0.1:4173",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    {
      name: "Phone",
      grep: /Landing/,
      use: { viewport: { width: 375, height: 812 }, hasTouch: true },
    },
    {
      name: "Tablet",
      grep: /Landing/,
      use: { viewport: { width: 820, height: 1180 }, hasTouch: true },
    },
    { name: "Desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
