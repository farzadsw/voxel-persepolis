// Usage: node tools/shot.mjs <outdir> view[:tod[:roofs]] ...   (dev server must run on :5199)
// e.g.  node tools/shot.mjs shots home gate:sunset apadana::0
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [outDir, ...specs] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
// newest cached full Chromium (real GPU via Vulkan; the headless shell has no GPU)
const pw = path.join(os.homedir(), '.cache/ms-playwright');
const exe = (fs.existsSync(pw) ? fs.readdirSync(pw) : []).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse().map((d) => path.join(pw, d, 'chrome-linux64/chrome')).find((f) => fs.existsSync(f)) ?? '';
const browser = await chromium.launch({
  executablePath: fs.existsSync(exe) ? exe : undefined,
  args: ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan', '--enable-unsafe-swiftshader', ...(process.env.UNCAP ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])],
});
const W = Number(process.env.W ?? 1600), H = Number(process.env.H ?? 900);
for (const spec of specs.length ? specs : ['home']) {
  const [view, tod, roofs] = spec.split(':');
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  const q = new URLSearchParams({ view, shot: '1' }); if (process.env.Q) q.set('q', process.env.Q);
  if (tod) q.set('tod', tod);
  if (roofs) q.set('roofs', roofs);
  const t0 = Date.now();
  await page.goto(`http://localhost:5199/?${q}`);
  try { await page.waitForFunction(() => window.__ready, null, { timeout: 180000 }); }
  catch (e) { console.log(logs.join('\n')); throw e; }
  const genMs = Date.now() - t0;
  await page.waitForTimeout(Number(process.env.WAIT ?? 4000));
  const file = path.join(outDir, `${spec.replace(/:/g, '_')}.png`);
  await page.screenshot({ path: file });
  if (process.env.CHECK) {
    for (let r = 0; r < Number(process.env.CHECK); r++) {
      await page.waitForTimeout(5000);
      console.log('agentCheck', JSON.stringify(await page.evaluate(() => window.__agentCheck())));
    }
  }
  const info = await page.evaluate(() => ({ stats: window.__world?.stats, perf: window.__perf, gl: (() => { const c = document.querySelector('canvas'); const g = c.getContext('webgl2'); const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?'; })() }));
  console.log(`== ${spec} -> ${file} (load ${genMs} ms)`);
  console.log(JSON.stringify(info));
  if (process.env.LOGS !== '0') console.log(logs.filter((l) => !l.includes('GPU stall')).join('\n'));
  await page.close();
}
await browser.close();
