import { chromium } from './mapcast/node_modules/playwright/index.mjs';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const OUT_DIR = resolve('map_experiments/outputs');
const OUT_MP4 = join(OUT_DIR, '04_geomap_history_features.mp4');

const beforeB64 = (await readFile('map_experiments/assets/before_1910.png')).toString('base64');
const afterB64 = (await readFile('map_experiments/assets/after_1924.png')).toString('base64');
const beforeUrl = `data:image/png;base64,${beforeB64}`;
const afterUrl = `data:image/png;base64,${afterB64}`;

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

console.log('Building 5-scene Historical Features Showcase project...');
const projectId = await page.evaluate(async ({ beforeUrl, afterUrl }) => {
  const { newScene } = await import('./js/scene.js');
  const { newLayer } = await import('./js/layers.js');
  const { newProject, saveProject, putMedia } = await import('./js/store.js');

  const dataUrlToBlob = async (u) => (await fetch(u)).blob();
  const idA = 'media_hist_before_1910';
  const idB = 'media_hist_after_1924';
  await putMedia(idA, await dataUrlToBlob(beforeUrl));
  await putMedia(idB, await dataUrlToBlob(afterUrl));

  const p = newProject('Century-Old History Features');
  p.aspect = '16:9';
  p.resolution = 720;
  p.fps = 24;
  p.brand = { header: false, lower: false };

  const mkScene = (name, center, zoom, pitch, bearing, duration) => {
    const s = newScene(name);
    s.duration = duration;
    s.theme = 'oldatlas';
    s.camera = {
      mode: 'keyframes',
      keys: [
        { t: 0, center, zoomRef: zoom, pitch, bearing, ease: 'easeInOut' },
        { t: duration, center: [center[0] + 0.012, center[1] + 0.006], zoomRef: zoom + 0.4, pitch, bearing: bearing + 8, ease: 'easeInOut' },
      ],
    };
    return s;
  };

  // Scene 1: War / Territory (Capture area + Marching Soldiers + Year banner)
  const s1 = mkScene('1. War & Crowds', [32.31, 31.26], 11.2, 42, 15, 11);
  const cap = newLayer('capture', {
    type: 'Polygon',
    coordinates: [[[32.24, 31.22], [32.36, 31.22], [32.38, 31.30], [32.26, 31.30], [32.24, 31.22]]],
  }, { start: 0.8, name: 'Advance' });
  cap.duration = 6;
  cap.style = { ...cap.style, color: '#b8322a', dir: 'W', opacity: 0.36, hatch: true, arrows: true, flag: true, label: 'SECTOR CAPTURED · 1915' };
  const soldiers = newLayer('crowd', {
    type: 'LineString',
    coordinates: [[32.25, 31.24], [32.30, 31.25], [32.35, 31.27]],
  }, { start: 1.5, name: 'Soldiers' });
  soldiers.duration = 2;
  soldiers.style = { ...soldiers.style, behaviour: 'march', look: 'soldiers', count: 160, width: 28, speed: 1.2, exaggerate: 4.5 };
  const nb1 = newLayer('newsbox', null, { start: 0.4, name: 'Year Banner' });
  nb1.duration = 1.2;
  nb1.hold = 9;
  nb1.style = { ...nb1.style, look: 'banner', tab: '1915', title: 'WAR & TERRITORY', sub: 'Advancing front · Marching troops', color: '#3b2416', color2: '#5c3a24' };
  const fx1 = newLayer('effect', null, { start: 0, name: 'Old Film' });
  fx1.duration = 11;
  fx1.style = { ...fx1.style, look: 'oldfilm', amount: 0.85 };
  s1.layers.push(cap, soldiers, nb1, fx1);

  // Scene 2: Disasters & Battles (Flood + Wildfire + Blast + Quake)
  const s2 = mkScene('2. Disasters & Battles', [32.55, 29.97], 11.5, 45, -10, 11);
  const fld = newLayer('flood', {
    type: 'Polygon',
    coordinates: [[[32.49, 29.93], [32.57, 29.93], [32.57, 29.99], [32.49, 29.99], [32.49, 29.93]]],
  }, { start: 0.8, name: 'Flood' });
  fld.duration = 5;
  const wf = newLayer('wildfire', {
    type: 'Polygon',
    coordinates: [[[32.57, 29.96], [32.63, 29.96], [32.63, 30.01], [32.57, 30.01], [32.57, 29.96]]],
  }, { start: 1.5, name: 'Wildfire' });
  wf.duration = 6;
  const blast = newLayer('strike', { type: 'Point', coordinates: [32.55, 29.98] }, { start: 3.5, name: 'Blast' });
  blast.duration = 3.5;
  const quake = newLayer('point', { type: 'Point', coordinates: [32.53, 29.95] }, { start: 1.2, name: 'Quake' });
  quake.style = { ...quake.style, marker: 'emoji', emoji: '💥', effect: 'ripple', size: 1.5, color: '#ff3b30', label: 'EPICENTRE' };
  const nb2 = newLayer('newsbox', null, { start: 0.4, name: 'Date' });
  nb2.duration = 1;
  nb2.hold = 9;
  nb2.style = { ...nb2.style, look: 'date', title: 'NOVEMBER 1918 · DISASTERS & BATTLES' };
  s2.layers.push(fld, wf, blast, quake, nb2, { ...fx1, id: 'ly_fx2' });

  // Scene 3: Editorial / Archival (Match-Cut Newspaper + Polaroid Stack)
  const s3 = mkScene('3. Match-Cut & Polaroids', [12.49, 41.89], 10.5, 25, 0, 11);
  const mc = newLayer('matchcut', null, { start: 0.4, name: 'Match Cut' });
  mc.duration = 6.5;
  mc.style = { ...mc.style, phrase: '1912 EXPEDITION', masthead: 'The Imperial Chronicle', headline: 'Historic Route Opens', pages: 'news\nmagazine\nweb\ntags', hold: 1.5, highlight: '#ffe14d' };
  const pfx = newLayer('photofx', null, { start: 5.8, name: 'Polaroid Stack' });
  pfx.duration = 5;
  pfx.style = { ...pfx.style, look: 'stack', media: idA, media2: idB, count: 6, title: 'ARCHIVAL PHOTOS', bg: 0.2 };
  s3.layers.push(mc, pfx, { ...fx1, id: 'ly_fx3' });

  // Scene 4: Editorial / Archival (Before / After Swipe + Date Banner)
  const s4 = mkScene('4. Before & After', [2.35, 48.85], 11.0, 20, 0, 10);
  const cmp = newLayer('compare', {
    type: 'Polygon',
    coordinates: [[[2.28, 48.82], [2.42, 48.82], [2.42, 48.89], [2.28, 48.89], [2.28, 48.82]]],
  }, { start: 0.5, name: 'Before/After' });
  cmp.duration = 7;
  cmp.style = { ...cmp.style, media: idA, media2: idB, mode: 'pingpong', cycles: 1.5, labelA: '1910 ARCHIVE', labelB: '1924 SURVEY', labels: true };
  const nb4 = newLayer('newsbox', null, { start: 0.4, name: 'Banner' });
  nb4.duration = 1;
  nb4.hold = 8.5;
  nb4.style = { ...nb4.style, look: 'banner', tab: '1910–1924', title: 'BEFORE & AFTER', sub: 'Archival survey swipe', color: '#3b2416', color2: '#5c3a24' };
  s4.layers.push(cmp, nb4, { ...fx1, id: 'ly_fx4' });

  // Scene 5: 3D Model Along a Path (3D Train / Warship moving along path)
  const s5 = mkScene('5. 3D Model Path', [-3.70, 39.42], 13.5, 52, 25, 11);
  const m3d = newLayer('model3d', {
    type: 'LineString',
    coordinates: [[-3.73, 39.40], [-3.70, 39.42], [-3.67, 39.44]],
  }, { start: 0.5, name: '3D Locomotive' });
  m3d.duration = 9;
  m3d.style = { ...m3d.style, source: 'builtin:freight', color: '#5c3a24', size: 1.4, sizeMode: 'real', motion: 'move', followPath: true, track: true };
  const nb5 = newLayer('newsbox', null, { start: 0.4, name: '3D Banner' });
  nb5.duration = 1;
  nb5.hold = 9;
  nb5.style = { ...nb5.style, look: 'banner', tab: '3D MODEL', title: 'ANIMATED 3D PATH', sub: 'Built-in & custom GLB/glTF models', color: '#3b2416', color2: '#5c3a24' };
  s5.layers.push(m3d, nb5, { ...fx1, id: 'ly_fx5' });

  p.scenes = [s1, s2, s3, s4, s5];
  await saveProject(p);
  return p.id;
}, { beforeUrl, afterUrl });

console.log(`Opening project ${projectId}...`);
await page.evaluate((id) => { location.hash = `#/p/${id}`; }, projectId);
await page.waitForSelector('#editor:not([hidden])', { timeout: 30000 });
await page.waitForTimeout(3000);

await page.click('[data-step="export"]');
await page.waitForSelector('#render-preset', { timeout: 10000 });
await page.selectOption('#render-preset', 'draft'); // 16:9 720p 24fps

console.log('Starting MP4 render (54s @ 720p 24fps)...');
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
    console.log('[GeoMap Features]', status);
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
