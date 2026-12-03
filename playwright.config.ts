/**
 * Smoke tests against the built site (`pnpm build`, then `pnpm test:e2e`). They walk the main
 * flows in a real browser: the static pages load, islands hydrate, answers are graded.
 * BASE_PATH must match the build (GitHub Pages serves the site under /<repo>/).
 */
import { defineConfig, devices } from '@playwright/test';

const port = 4329;
const base = `/${(process.env.BASE_PATH ?? '').replace(/^\/+|\/+$/g, '')}/`.replace(/\/+/g, '/');

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${port}${base}`,
    // The service worker caches pages; tests should always see the fresh build.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile/ },
  ],
  webServer: {
    // --ignore-lock keeps it in the foreground even when Astro detects an AI agent.
    command: `pnpm astro preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}${base}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
