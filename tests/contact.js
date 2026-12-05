// Contact sheet: node contact.js <folder> <out.png> [cols] [width]  — tiles every PNG in a folder with its name, for quick review.
const { webkit } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const [dir, out, cols = 6, w = 230] = process.argv.slice(2);
const files = fs.readdirSync(dir).filter(f => f.endsWith('.png')).sort();
const html = `<body style="margin:0;background:#222;font:12px -apple-system;color:#eee;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:8px;padding:8px;width:max-content">${files.map(f => `<figure style="margin:0"><img src="data:image/png;base64,${fs.readFileSync(path.resolve(dir, f)).toString("base64")}" style="width:${w}px;display:block;border-radius:6px"><figcaption>${f}</figcaption></figure>`).join('')}</body>`;
(async () => { const b = await webkit.launch(); const p = await b.newPage(); const tmp = path.resolve(dir, '_contact.html'); fs.writeFileSync(tmp, html);
  await p.goto('file://' + tmp); await p.waitForLoadState('load'); await p.evaluate(() => Promise.all([...document.images].map(i => i.decode()))); await p.screenshot({ path: out, fullPage: true }); fs.unlinkSync(tmp); await b.close(); })();
