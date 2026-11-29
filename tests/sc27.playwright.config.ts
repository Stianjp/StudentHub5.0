import { defineConfig } from "@playwright/test";
import path from "node:path";
process.env.SC27_E2E = "1";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "student-connect-2027.spec.ts",
  workers: 1,
  timeout: 60000,
  use: { baseURL: "http://localhost:3013", trace: "retain-on-failure" },
  webServer: {
    command: "node tests/support/event-management-server.mjs",
    cwd: path.resolve(__dirname, ".."),
    url: "http://localhost:3013/event-register/student-connect-2027",
    timeout: 120000,
    reuseExistingServer: false,
  },
});
