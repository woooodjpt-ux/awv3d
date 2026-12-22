import { defineConfig } from '@playwright/test';

// スマホの横向き（iPhone 16 Pro くらい）で、組み立てたゲームを動かして確かめる
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4174/awv3d/',
    browserName: 'chromium',
    viewport: { width: 874, height: 402 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    launchOptions: { args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174/awv3d/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
