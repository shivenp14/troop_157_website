import { defineConfig } from "@playwright/test";

const pages = "/troop_157_website/";
const projectUrl = `http://127.0.0.1:4173${pages}`;
const siteUrl = "http://127.0.0.1:4174/";
const channel = process.env.PLAYWRIGHT_CHROMIUM_CHANNEL;

export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.js",
  workers: 1,
  timeout: 120000,
  expect: { timeout: 16000 },
  use: {
    baseURL: projectUrl,
    ...(channel ? { channel } : {}),
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `npm run build -- --mode emulator --outDir node_modules/.cache/troop-emulator && npm run preview -- --outDir node_modules/.cache/troop-emulator --base ${pages} --host 127.0.0.1 --port 4173 --strictPort`,
      env: { VITE_FIREBASE_EMULATORS: "true" },
      url: projectUrl,
    },
    {
      command: "npm run build -- --outDir node_modules/.cache/troop-static && npm run preview -- --outDir node_modules/.cache/troop-static --host 127.0.0.1 --port 4174 --strictPort",
      env: {
        VITE_FIREBASE_API_KEY: "", VITE_FIREBASE_APP_ID: "", VITE_FIREBASE_PROJECT_ID: "", VITE_FIREBASE_AUTH_DOMAIN: "",
      },
      url: siteUrl,
    },
  ],
});
