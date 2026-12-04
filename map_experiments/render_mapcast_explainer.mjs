import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { render } from './mapcast/src/render.js';

const W = 1280;
const H = 720;
const FPS = 24;
const OUT_DIR = resolve('map_experiments/outputs');
const OUT_MP4 = join(OUT_DIR, '01_mapcast_explainer_60s.mp4');
const TMP = join(tmpdir(), `mapcast-explainer-${process.pid}`);

const CLIPS = [
  [
    '01_globe_egypt',
    {
      camera: 'globe',
      duration: 10,
      highlights: [
        { country: 'Egypt', style: 'highlight', color: '#E53935', label: 'EGYPT\nSUEZ CORRIDOR', capital: true }
      ]
    }
  ],
  [
    '02_paper_mediterranean',
    {
      basemap: 'paper',
      duration: 10,
      camera: 'push-in',
      highlights: [
        { country: 'Italy', style: 'solid', color: '#2B5B84', label: 'ITALY', capital: true, labelAnim: 'type' },
        { country: 'Greece', style: 'solid', color: '#8C3B32', label: 'GREECE', capital: true, labelAnim: 'rise' }
      ]
    }
  ],
  [
    '03_fly_corridor',
    {
      camera: 'fly',
      duration: 15,
      highlights: [
        { country: 'United Kingdom', color: '#3B82F6', label: 'UK' },
        { country: 'France', color: '#6366F1', label: 'FRANCE' },
        { country: 'Egypt', color: '#E53935', label: 'SUEZ' },
        { country: 'India', color: '#F59E0B', label: 'INDIA' }
      ]
    }
  ],
  [
    '04_flag_india',
    {
      camera: 'zoom-in',
      duration: 13,
      effects: { grid: true, grade: 'natural' },
      highlights: [
        { country: 'India', style: 'flag', label: 'INDIA\nMARITIME HUB', capital: 'Mumbai', labelAnim: 'spread' }
      ]
    }
  ],
  [
    '05_data_trade',
    {
      camera: 'static',
      duration: 12,
      data: {
        title: 'Container Port Traffic (Million TEU)',
        unit: 'M',
        scheme: 'heat',
        labels: 'both',
        values: {
          China: 295,
          'United States': 62,
          India: 22,
          Germany: 14,
          Egypt: 7,
          Italy: 11,
          France: 6,
          'United Kingdom': 10
        }
      }
    }
  ]
];

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}`);
}

await mkdir(TMP, { recursive: true });
await mkdir(OUT_DIR, { recursive: true });

const parts = [];
for (const [name, scene] of CLIPS) {
  const out = join(TMP, `${name}.mp4`);
  console.log(`Rendering ${name} (${scene.duration}s)...`);
  await render({ ...scene, width: W, height: H, fps: FPS }, out);
  parts.push(out);
}

const listFile = join(TMP, 'list.txt');
await writeFile(listFile, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
ffmpeg(['-f', 'concat', '-safe', '0', '-i', listFile, '-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT_MP4]);

await rm(TMP, { recursive: true, force: true });
console.log(`Done! Wrote ${OUT_MP4}`);
