// Apex tests: real WebKit (the engine iPhone Safari uses), served from the repo root like GitHub Pages.
// Run from tests/: npm test  (first time: npm install && npx playwright install webkit)
const { defineConfig, devices } = require('@playwright/test');
const PORT = 8787;
module.exports = defineConfig({
  testDir: './specs',
  timeout: 30000,
  fullyParallel: true,
  retries: 1, // a retried pass is reported as "flaky"; look into any test that shows up there twice
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}/`, trace: 'retain-on-failure' },
  projects: [
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'], browserName: 'webkit' } },
  ],
  webServer: {
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1`,
    cwd: '..',
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: true,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
