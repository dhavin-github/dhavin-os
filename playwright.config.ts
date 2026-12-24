import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  workers: 2,
  use: {
    baseURL: "http://127.0.0.1:4181",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    timezoneId: "America/New_York",
  },
  webServer: {
    command:
      "npm run preview -- --host 127.0.0.1 --port 4181 --strictPort --bypass-lock",
    url: "http://127.0.0.1:4181",
  },
});
