// Screenshots of every screen and main sheet at three iPhone sizes, in WebKit, with example data.
// Usage (from tests/, with the local server running on 8787 or started by `npm test` earlier):
//   node screens.js <out-folder>
// Not a substitute for the iPhone Simulator (no safe areas, no Home Screen mode), but quick for before/after.
const { webkit, devices } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const OUT = path.resolve(process.argv[2] || '../screenshots/latest');
const PHONES = {
  'se3': { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2 },
  'iphone16': { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 },
  '16promax': { viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 },
};
const SHOTS = [
  ['01-home', () => go('home')],
  ['02-train', () => go('train')],
  ['03-workout', () => { go('train'); startWorkout(); addExercise('bench'); addExercise('row'); const e = S.active.exercises[0]; e.sets[0].w = 60; e.sets[0].r = 8; e.sets[0].done = true; render(); }],
  ['04-history', () => go('history')],
  ['05-ranks', () => go('ranks')],
  ['06-body', () => go('body')],
  ['07-food', () => go('food')],
  ['08-coach', () => go('coach')],
  ['09-studies', () => go('studies')],
  ['10-board', () => go('board')],
  ['11-progress', () => go('progress')],
  ['12-ask', () => go('ask')],
  ['20-settings', () => { go('home'); settingsSheet(); }],
  ['21-launcher', () => { go('home'); launcherOpen(); }],
  ['22-plates', () => { go('train'); platesSheet(); }],
  ['23-add-food', () => { go('food'); nutAction('fd-add'); }],
  ['24-food-search', () => { go('food'); nutAction('fd-search'); }],
  ['25-exercise-picker', () => { go('train'); startWorkout(); render(); pickSheet(); }],
  ['26-sign-in', () => { go('home'); loginSheet(); }],
  ['27-weigh-in', () => { go('body'); }],
  ['28-welcome', () => { welcomeShow(); }],
];

(async () => {
  const server = spawn('python3', ['-m', 'http.server', '8790', '--bind', '127.0.0.1'], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 800));
  const browser = await webkit.launch();
  try {
    for (const [phone, size] of Object.entries(PHONES)) {
      fs.mkdirSync(path.join(OUT, phone), { recursive: true });
      for (const [name, fn] of SHOTS) {
        const ctx = await browser.newContext({ ...devices['iPhone 15'], ...size });
        const page = await ctx.newPage();
        await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
        await page.route(/\/config\.js(\?|$)/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.APEX_CONFIG={firebase:null};' }));
        await page.addInitScript(() => { localStorage.setItem('apex.welcome', '1'); localStorage.setItem('apex.v1.loginAsked', '1'); });
        await page.goto('http://localhost:8790/index.html');
        await page.waitForFunction(() => typeof perfRows === 'function' && document.querySelector('#view').children.length > 0);
        try { await page.evaluate(`(${fn})()`); } catch (e) { console.log(phone, name, 'skipped:', e.message.split('\n')[0]); await ctx.close(); continue; }
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(OUT, phone, name + '.png') });
        await ctx.close();
      }
      console.log('done', phone);
    }
  } finally { await browser.close(); server.kill(); }
})();
