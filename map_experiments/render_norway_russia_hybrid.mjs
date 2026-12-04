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
const OUT_MP4 = join(OUT_DIR, '06_norway_russia_oil_hybrid.mp4');
const TMP = join(tmpdir(), `norway-russia-hybrid-${process.pid}`);

await mkdir(TMP, { recursive: true });
await mkdir(OUT_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// PART 1: mapcast macro scenes (paper basemap + muted warm archival palette)
// ---------------------------------------------------------------------------
const mapcastSpecs = [
  [
    'mc_037_split_norway_russia',
    {
      duration: 4.8,
      basemap: 'paper',
      camera: 'push-in',
      effects: { grade: 'muted', vignette: 0.45, borders: true },
      highlights: [
        { country: 'Norway', style: 'highlight', color: '#2B5B84', label: 'NORWAY' },
        { country: 'Russia', style: 'highlight', color: '#8C2D19', label: 'RUSSIA' },
      ],
    },
  ],
  [
    'mc_057_scandinavia',
    {
      duration: 5.34,
      basemap: 'paper',
      camera: 'push-in',
      effects: { grade: 'muted', vignette: 0.45, borders: true },
      highlights: [
        { country: 'Norway', style: 'solid', color: '#2B5B84', label: 'NORWAY', capital: true, labelAnim: 'type' },
        { country: 'Sweden', style: 'solid', color: '#6E6252', label: 'SWEDEN' },
        { country: 'Finland', style: 'solid', color: '#8A7E6E', label: 'FINLAND' },
      ],
    },
  ],
  [
    'mc_073_baltic_sea',
    {
      duration: 3.5,
      basemap: 'paper',
      camera: 'push-in',
      effects: { grade: 'muted', vignette: 0.45, borders: true },
      highlights: [
        { country: 'Sweden', style: 'solid', color: '#3E6278', label: 'BALTIC SEA' },
        { country: 'Finland', style: 'solid', color: '#6E6252', label: false },
        { country: 'Estonia', style: 'solid', color: '#8C2D19', label: false },
        { country: 'Latvia', style: 'solid', color: '#8C2D19', label: false },
        { country: 'Poland', style: 'solid', color: '#6E6252', label: false },
      ],
    },
  ],
  [
    'mc_094_global_oil',
    {
      duration: 5.66,
      basemap: 'paper',
      camera: 'globe',
      effects: { grade: 'muted', vignette: 0.45 },
      highlights: [
        { country: 'Norway', color: '#2B5B84', label: 'NORTH SEA' },
        { country: 'Saudi Arabia', color: '#B8860B', label: 'MIDDLE EAST' },
        { country: 'Russia', color: '#8C2D19', label: 'SIBERIA' },
      ],
    },
  ],
  [
    'mc_107_soviet_oil',
    {
      duration: 4.78,
      basemap: 'paper',
      camera: 'push-in',
      effects: { grade: 'muted', vignette: 0.45, borders: true },
      highlights: [
        { country: 'Russia', style: 'highlight', color: '#8C2D19', label: 'SOVIET OIL', capital: 'Moscow', labelAnim: 'rise' },
      ],
    },
  ],
];

const mcFiles = {};
for (const [name, scene] of mapcastSpecs) {
  const out = join(TMP, `${name}.mp4`);
  console.log(`Rendering ${name} (${scene.duration}s)...`);
  await renderMapcast({ ...scene, width: W, height: H, fps: FPS }, out);
  mcFiles[name] = out;
}

// ---------------------------------------------------------------------------
// PART 2: Video-GeoMap-Animator scenes (oldatlas + oldfilm + newsbox banners)
// ---------------------------------------------------------------------------
const gmClip = join(TMP, 'gm_scenes.mp4');
console.log('Rendering 4 Video-GeoMap-Animator scenes (oldatlas + oldfilm)...');

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();

page.on('console', (msg) => {
  if (msg.type() === 'error') console.error('[browser error]', msg.text());
});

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

  const p = newProject('Norway vs Russia Oil Scenes');
  p.aspect = '16:9';
  p.resolution = 720;
  p.fps = 24;
  p.brand = { header: false, lower: false };

  const mkScene = (name, centerA, zoomA, centerB, zoomB, pitch, bearing, duration) => {
    const s = newScene(name);
    s.duration = duration;
    s.theme = 'oldatlas';
    s.camera = {
      mode: 'keyframes',
      keys: [
        { t: 0, center: centerA, zoomRef: zoomA, pitch, bearing, ease: 'easeInOut' },
        { t: duration, center: centerB, zoomRef: zoomB, pitch, bearing: bearing + 6, ease: 'easeInOut' },
      ],
    };
    return s;
  };

  const mkBanner = (tab, title, sub, dur) => {
    const nb = newLayer('newsbox', null, { start: 0.3, name: title });
    nb.duration = 1.0;
    nb.hold = Math.max(1, dur - 1.5);
    nb.style = { ...nb.style, look: 'banner', tab, title, sub, color: '#3b2416', color2: '#5c3a24', textColor: '#ffffff' };
    return nb;
  };

  const mkOldFilm = (dur) => {
    const fx = newLayer('effect', null, { start: 0, name: 'Old Film' });
    fx.duration = dur;
    fx.style = { ...fx.style, look: 'oldfilm', amount: 0.72 };
    return fx;
  };

  // Scene #020 (5.98s): Siberian pipeline construction
  const s020 = mkScene('020 Siberian Pipeline', [58.0, 58.0], 3.6, [44.0, 55.5], 4.2, 22, -5, 6.0);
  const pipe = newLayer('line', {
    type: 'LineString',
    coordinates: [[72.5, 61.2], [60.6, 56.8], [49.1, 55.8], [37.6, 55.75], [21.0, 52.2]],
  }, { start: 0.6, name: 'Siberian Pipeline' });
  pipe.duration = 4.2;
  pipe.style = { ...pipe.style, color: '#8C2D19', width: 5, dash: 'solid', arrow: true, glow: true };
  s020.layers.push(pipe, mkBanner('1969', 'SIBERIAN PIPELINE', 'Western Siberia to Europe', 6.0), mkOldFilm(6.0));

  // Scene #038 (6.10s): Oil derrick explosion effect (Ekofisk North Sea)
  const s038 = mkScene('038 Ekofisk Strike', [3.21, 56.54], 8.2, [3.25, 56.56], 9.0, 42, 10, 6.1);
  const blast = newLayer('strike', { type: 'Point', coordinates: [3.21, 56.54] }, { start: 1.4, name: 'Rig Explosion' });
  blast.duration = 3.8;
  blast.style = { ...blast.style, size: 1.5, scorch: true, flash: true };
  const rigPt = newLayer('point', { type: 'Point', coordinates: [3.21, 56.54] }, { start: 0.5, name: 'Ekofisk' });
  rigPt.style = { ...rigPt.style, marker: 'ring', color: '#8C2D19', effect: 'ripple', size: 1.3, label: 'EKOFISK RIG' };
  s038.layers.push(rigPt, blast, mkBanner('NORTH SEA', 'OFFSHORE BLOWOUT', 'Ekofisk Oil Field', 6.1), mkOldFilm(6.1));

  // Scene #093 (4.66s): Early oil tanker (3D tanker moving along North Sea)
  const s093 = mkScene('093 Early Oil Tanker', [4.2, 57.5], 6.4, [6.5, 58.6], 7.0, 46, 15, 4.7);
  const tanker = newLayer('model3d', {
    type: 'LineString',
    coordinates: [[3.21, 56.54], [5.1, 58.1], [7.8, 58.8]],
  }, { start: 0.4, name: 'Oil Tanker' });
  tanker.duration = 4.0;
  tanker.style = { ...tanker.style, source: 'builtin:tanker', color: '#2B5B84', size: 1.6, sizeMode: 'screen', motion: 'move', followPath: true };
  const routeLine = newLayer('line', {
    type: 'LineString',
    coordinates: [[3.21, 56.54], [5.1, 58.1], [7.8, 58.8]],
  }, { start: 0.3, name: 'Tanker Route' });
  routeLine.duration = 2.0;
  routeLine.style = { ...routeLine.style, color: '#2B5B84', width: 3, dash: 'dashed', arrow: false };
  s093.layers.push(routeLine, tanker, mkBanner('1971', 'EARLY OIL TANKER', 'North Sea Shipping Route', 4.7), mkOldFilm(4.7));

  // Scenes #004, #005, #041 (6.20s): Government Pension Fund Global (Chart over Norway)
  const s004 = mkScene('004 Sovereign Wealth Fund', [9.5, 61.5], 5.0, [10.5, 60.5], 5.4, 30, 0, 6.2);
  const chart = newLayer('chart', null, { start: 0.8, name: 'Pension Fund' });
  chart.duration = 2.5;
  chart.hold = 3.0;
  chart.style = {
    ...chart.style,
    type: 'bar',
    title: 'NORWAY FUND ($B)',
    data: '1996: 8\n2005: 210\n2015: 850\n2024: 1750',
    position: 'bottom-right',
    size: 1.05,
    accent: '#2B5B84',
    prefix: '$',
    suffix: 'B',
  };
  const oslo = newLayer('point', { type: 'Point', coordinates: [10.75, 59.91] }, { start: 0.5, name: 'Oslo' });
  oslo.style = { ...oslo.style, marker: 'dot', color: '#2B5B84', effect: 'pulse', size: 1.2, label: 'OSLO · THE VAULT' };
  s004.layers.push(oslo, chart, mkBanner('THE VAULT', 'PENSION FUND GLOBAL', 'Transparent Sovereign Wealth', 6.2), mkOldFilm(6.2));

  p.scenes = [s020, s038, s093, s004];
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

let lastLog = '';
while (true) {
  await page.waitForTimeout(6000);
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
await download.saveAs(gmClip);
await browser.close();

// ---------------------------------------------------------------------------
// PART 3: Split gm_scenes.mp4 into exact scene order & unify tone cleanly
// ---------------------------------------------------------------------------
// Order in final video:
//   1. #004/#005/#041 (Fund chart)  -> gm [16.80s .. 23.00s]
//   2. #020 (Siberian pipeline)      -> gm [0.00s .. 6.00s]
//   3. #037 (Divided split map)      -> mc_037
//   4. #038 (Oil derrick explosion)  -> gm [6.00s .. 12.10s]
//   5. #057 (Scandinavia map)        -> mc_057
//   6. #073 (Baltic Sea map)         -> mc_073
//   7. #093 (Early oil tanker)       -> gm [12.10s .. 16.80s]
//   8. #094 (Global oil map)         -> mc_094
//   9. #107 (Soviet oil map)         -> mc_107

const runFF = (args) => {
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}`);
};

const gm020 = join(TMP, 'gm_020.mp4');
const gm038 = join(TMP, 'gm_038.mp4');
const gm093 = join(TMP, 'gm_093.mp4');
const gm004 = join(TMP, 'gm_004.mp4');

runFF(['-i', gmClip, '-ss', '0', '-t', '6.0', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', gm020]);
runFF(['-i', gmClip, '-ss', '6.0', '-t', '6.1', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', gm038]);
runFF(['-i', gmClip, '-ss', '12.1', '-t', '4.7', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', gm093]);
runFF(['-i', gmClip, '-ss', '16.8', '-t', '6.2', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', gm004]);

const ordered = [
  gm004,
  gm020,
  mcFiles['mc_037_split_norway_russia'],
  gm038,
  mcFiles['mc_057_scandinavia'],
  mcFiles['mc_073_baltic_sea'],
  gm093,
  mcFiles['mc_094_global_oil'],
  mcFiles['mc_107_soviet_oil'],
];

const listFile = join(TMP, 'list.txt');
await writeFile(listFile, ordered.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
const joined = join(TMP, 'joined.mp4');
runFF(['-f', 'concat', '-safe', '0', '-i', listFile, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', joined]);

// Gentle warm archival color unification (no torn edges, no heavy dots)
runFF([
  '-i', joined,
  '-vf', 'eq=saturation=0.84:contrast=1.04,colorbalance=rs=0.04:gs=0.01:bs=-0.04,vignette=PI/6',
  '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
  OUT_MP4,
]);

await rm(TMP, { recursive: true, force: true });
console.log(`Done! Wrote ${OUT_MP4}`);
