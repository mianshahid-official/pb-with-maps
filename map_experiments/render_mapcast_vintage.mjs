import { mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { render } from './mapcast/src/render.js';

const OUT_DIR = resolve('map_experiments/outputs');
const RAW_MP4 = join(tmpdir(), `mapcast-vintage-${process.pid}.mp4`);
const OUT_MP4 = join(OUT_DIR, '01b_mapcast_century_old_style.mp4');

await mkdir(OUT_DIR, { recursive: true });

console.log('Rendering 15s paper basemap clip...');
await render(
  {
    width: 1280,
    height: 720,
    fps: 24,
    duration: 15,
    basemap: 'paper',
    camera: 'push-in',
    effects: { grade: 'mono', vignette: 0.75, borders: true },
    highlights: [
      { country: 'Italy', style: 'solid', color: '#4A3728', label: 'ITALY · 1912', capital: true, labelAnim: 'type' },
      { country: 'Greece', style: 'outline', color: '#2B1F16', label: 'GREECE', capital: true, labelAnim: 'rise' }
    ]
  },
  RAW_MP4
);

// Apply FFmpeg century-old photograph treatment: warm sepia, grain/dots, vignette, subtle flicker
const vf = [
  'colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131',
  'noise=alls=18:allf=t+u',
  'eq=contrast=1.08:brightness=-0.03:saturation=0.75',
  'vignette=PI/4'
].join(',');

const r = spawnSync(
  'ffmpeg',
  ['-loglevel', 'error', '-y', '-i', RAW_MP4, '-vf', vf, '-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT_MP4],
  { stdio: 'inherit' }
);
if (r.status !== 0) throw new Error('ffmpeg vintage filter failed');

await rm(RAW_MP4, { force: true });
console.log(`Done! Wrote ${OUT_MP4}`);
