import { chromium } from './mapcast/node_modules/playwright/index.mjs';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const OUT_DIR = resolve('map_experiments/outputs');
const OUT_MP4 = join(OUT_DIR, '03_geomap_explainer_60s.mp4');

await mkdir(OUT_DIR, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();

page.on('console', (msg) => {
  if (msg.type() === 'error') console.error('[browser error]', msg.text());
});

console.log('Opening Video-GeoMap-Animator...');
await page.goto('http://localhost:8099/', { waitUntil: 'networkidle', timeout: 60000 });

console.log('Signing in as shahid...');
await page.waitForSelector('#lg-user', { timeout: 15000 });
await page.fill('#lg-user', 'shahid');
await page.fill('#lg-pass', 'localtest123');
await page.click('#lg-go');
await page.waitForSelector('[data-autovideo]', { timeout: 15000 });

console.log('Opening Auto video...');
await page.click('[data-autovideo]');
await page.waitForSelector('#av-text', { timeout: 10000 });

await page.fill('#av-text', 'Train collision at Urda on the Madrid–Seville line, 28 October 2026, Toledo, Castilla-La Mancha');
await page.selectOption('#av-len', '60');
await page.selectOption('#av-style', 'news');

console.log('Resolving places...');
await page.click('#av-check');
await page.waitForFunction(() => {
  const btn = document.querySelector('#av-make');
  return btn && !btn.disabled;
}, { timeout: 60000 });

console.log('Creating 60s project...');
await page.click('#av-make');
await page.waitForSelector('#editor:not([hidden])', { timeout: 60000 });
await page.waitForTimeout(3000);

console.log('Navigating to Preview & export...');
await page.click('[data-step="export"]');
await page.waitForSelector('#render-preset', { timeout: 10000 });
await page.selectOption('#render-preset', 'draft'); // 16:9 720p 24fps

console.log('Starting MP4 render (60s @ 720p 24fps)...');
await page.click('#next-step');
await page.waitForSelector('#render-modal[open]', { timeout: 15000 });

let lastLog = '';
while (true) {
  await page.waitForTimeout(8000);
  const ready = await page.evaluate(() => {
    const dl = document.querySelector('#render-download');
    return dl && !dl.hidden && !!dl.getAttribute('href');
  });
  const status = await page.locator('#render-status').innerText().catch(() => '');
  if (status && status !== lastLog) {
    console.log('[GeoMap]', status);
    lastLog = status;
  }
  if (ready) break;
}

const downloadPromise = page.waitForEvent('download', { timeout: 60000 });
await page.click('#render-download');
const download = await downloadPromise;
await download.saveAs(OUT_MP4);
console.log(`Done! Saved ${OUT_MP4}`);
await browser.close();
