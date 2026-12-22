import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60000,
  workers: 2,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:4185",
    browserName: "chromium",
    locale: "fr-FR",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  webServer: {
    command:
      "VITE_USE_MOCK_API=true npm exec -- vite build --outDir dist-mock && npm run preview -- --outDir dist-mock --host 127.0.0.1 --port 4185 --strictPort",
    url: "http://127.0.0.1:4185",
    reuseExistingServer: false,
  },
});
