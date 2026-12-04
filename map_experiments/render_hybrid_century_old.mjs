import { chromium } from './mapcast/node_modules/playwright/index.mjs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { render as renderMapcast } from './mapcast/src/render.js';

const W = 1280;
const H = 720;
const FPS = 24;
const OUT_DIR = resolve('map_experiments/outputs');
const OUT_MP4 = join(OUT_DIR, '05_hybrid_century_old_history.mp4');
const TORN_PNG = resolve('map_experiments/assets/torn_frame_1280x720.png');
const TMP = join(tmpdir(), `hybrid-history-${process.pid}`);

await mkdir(TMP, { recursive: true });
await mkdir(OUT_DIR, { recursive: true });

// 1. Render macro shots with mapcast (paper basemap + mono)
const clip1 = join(TMP, '01_mapcast_globe.mp4');
console.log('1/3 Rendering mapcast macro globe dive (12s)...');
await renderMapcast(
  {
    width: W,
    height: H,
    fps: FPS,
    duration: 12,
    basemap: 'paper',
    camera: 'globe',
    effects: { grade: 'mono', vignette: 0.65 },
    highlights: [{ country: 'Egypt', style: 'highlight', color: '#5c3a24', label: 'EGYPT · 1915', capital: true }],
  },
  clip1
);

const clip3 = join(TMP, '03_mapcast_fly.mp4');
console.log('2/3 Rendering mapcast macro corridor flight (14s)...');
await renderMapcast(
  {
    width: W,
    height: H,
    fps: FPS,
    duration: 14,
    basemap: 'paper',
    camera: 'fly',
    effects: { grade: 'mono', vignette: 0.65, borders: true },
    highlights: [
      { country: 'United Kingdom', color: '#3b2416', label: 'BRITAIN' },
      { country: 'France', color: '#4a3728', label: 'FRANCE' },
      { country: 'Egypt', color: '#8c2d19', label: 'SUEZ' },
    ],
  },
  clip3
);

// 2. Render Hero 3D OldAtlas scene with Video-GeoMap-Animator
const clip2 = join(TMP, '02_geomap_hero.mp4');
console.log('3/3 Rendering Video-GeoMap-Animator OldAtlas hero scene (18s)...');
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();

await page.goto('http://localhost:8099/', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForSelector('#lg-user', { timeout: 15000 });
await page.fill('#lg-user', 'shahid');
await page.fill('#lg-pass', 'localtest123');
await page.click('#lg-go');
await page.waitForSelector('[data-autovideo]', { timeout: 15000 });

const projectId = await page.evaluate(async () => {
  const { newScene } = await import('./js/scene.js');
  const { newLayer } = await import('./js/layers.js');
  const { newProject, saveProject } = await import('./js/store.js');

  const p = newProject('Hybrid Suez 1915 Hero');
  p.aspect = '16:9';
  p.resolution = 720;
  p.fps = 24;
  p.brand = { header: false, lower: false };

  const s = newScene('Suez 1915 Hero');
  s.duration = 18;
  s.theme = 'oldatlas';
  s.camera = {
    mode: 'keyframes',
    keys: [
      { t: 0, center: [32.30, 30.80], zoomRef: 9.2, pitch: 40, bearing: -15, ease: 'easeInOut' },
      { t: 18, center: [32.45, 30.25], zoomRef: 10.6, pitch: 48, bearing: 18, ease: 'easeInOut' },
    ],
  };

  const cap = newLayer('capture', {
    type: 'Polygon',
    coordinates: [[[32.22, 30.50], [32.48, 30.50], [32.52, 30.85], [32.25, 30.85], [32.22, 30.50]]],
  }, { start: 1.0, name: 'Front' });
  cap.duration = 8;
  cap.style = { ...cap.style, color: '#8c2d19', dir: 'E', opacity: 0.34, hatch: true, arrows: true, flag: true, label: 'CANAL DEFENCE · 1915' };

  const ship = newLayer('model3d', {
    type: 'LineString',
    coordinates: [[32.31, 31.20], [32.33, 30.65], [32.54, 30.00]],
  }, { start: 1.5, name: '3D Warship' });
  ship.duration = 14;
  ship.style = { ...ship.style, source: 'builtin:warship', color: '#3b2416', size: 1.6, sizeMode: 'screen', motion: 'move', followPath: true };

  const nb = newLayer('newsbox', null, { start: 0.5, name: 'Banner' });
  nb.duration = 1.2;
  nb.hold = 15;
  nb.style = { ...nb.style, look: 'banner', tab: 'FEB 1915', title: 'DEFENCE OF THE SUEZ', sub: '19th-Century Atlas · 3D Naval Patrol', color: '#3b2416', color2: '#5c3a24' };

  s.layers.push(cap, ship, nb);
  p.scenes = [s];
  await saveProject(p);
  return p.id;
});

await page.evaluate((id) => { location.hash = `#/p/${id}`; }, projectId);
await page.waitForSelector('#editor:not([hidden])', { timeout: 30000 });
await page.waitForTimeout(3000);
await page.click('[data-step="export"]');
await page.waitForSelector('#render-preset', { timeout: 10000 });
await page.selectOption('#render-preset', 'draft');
await page.click('#next-step');
await page.waitForSelector('#render-modal[open]', { timeout: 15000 });

while (true) {
  await page.waitForTimeout(6000);
  const ready = await page.evaluate(() => {
    const dl = document.querySelector('#render-download');
    return dl && !dl.hidden && !!dl.getAttribute('href');
  });
  if (ready) break;
}

const downloadPromise = page.waitForEvent('download', { timeout: 60000 });
await page.click('#render-download');
const download = await downloadPromise;
await download.saveAs(clip2);
await browser.close();

// 3. Concatenate + apply unified Century-Old Photograph FFmpeg pass (sepia + grain + torn-edge PNG overlay)
console.log('Unifying all 3 clips with Century-Old Photograph torn-edge & sepia/dust FFmpeg pass...');
const listFile = join(TMP, 'list.txt');
await writeFile(listFile, [clip1, clip2, clip3].map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));

const joined = join(TMP, 'joined.mp4');
const runFF = (args) => {
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}`);
};

runFF(['-f', 'concat', '-safe', '0', '-i', listFile, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', joined]);
runFF([
  '-i', joined,
  '-i', TORN_PNG,
  '-filter_complex',
  '[0:v]colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131,noise=alls=16:allf=t+u,eq=contrast=1.08:brightness=-0.02:saturation=0.72,vignette=PI/4[v];[v][1:v]overlay=0:0[out]',
  '-map', '[out]',
  '-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
  OUT_MP4,
]);

await rm(TMP, { recursive: true, force: true });
console.log(`Done! Wrote ${OUT_MP4}`);
