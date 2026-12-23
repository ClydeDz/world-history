#!/usr/bin/env node
// Makes the two share images with headless Chrome: og-image.png (1200x630) and apple-touch-icon.png (180x180).
// Run it after the number of events changes a lot, or after a colour change. The page works without them.
// Usage: node make-assets.mjs
// Chrome path: the macOS default, or set CHROME=/path/to/chrome.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadAll } from './build.mjs';
import { ICON_SVG, OG_IMAGE, TOUCH_ICON, SITE_NAME } from './seo.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!fs.existsSync(chrome)) { console.error(`Chrome not found at ${chrome}. Set CHROME=/path/to/chrome.`); process.exit(1); }

// Lane colours: the light theme values from the template, so the images match the page.
const tpl = fs.readFileSync(path.join(root, 'src', 'template.html'), 'utf8');
const light = tpl.match(/\[data-theme=light\]\{([\s\S]*?)\n\}/);
if (!light) { console.error('Cannot find the [data-theme=light] block in src/template.html'); process.exit(1); }
const color = {};
for (const m of light[1].matchAll(/--c-([A-Z]):(#[0-9a-fA-F]{6})/g)) color[m[1]] = m[2];
const LANE_ORDER = 'PWRESTXDCF';
if (LANE_ORDER.split('').some((k) => !color[k])) { console.error('A lane colour is missing in the light theme block.'); process.exit(1); }

const events = loadAll().sort((a, b) => a.a.a - b.a.a);
const total = events.length;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wh-assets-'));

function shot(html, out, w, h) {
  const file = path.join(tmp, path.basename(out, '.png') + '.html');
  fs.writeFileSync(file, html);
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--window-size=${w},${h}`, `--screenshot=${path.join(root, out)}`, 'file://' + file], { stdio: 'ignore' });
  console.log(`Wrote ${out} (${w}x${h}).`);
}

// ---- og-image.png: title, counts and one row of event dots per lane, in time order ----
const X0 = 72, X1 = 1128, Y0 = 352, ROW = 24;
let dots = '';
LANE_ORDER.split('').forEach((k, row) => {
  const y = Y0 + row * ROW;
  dots += `<line x1="${X0}" x2="${X1}" y1="${y}" y2="${y}" stroke="${color[k]}" stroke-opacity=".22" stroke-width="1"/>`;
});
events.forEach((e, i) => {
  const row = LANE_ORDER.indexOf(e.lane);
  const x = (X0 + (i / (total - 1)) * (X1 - X0)).toFixed(1);
  const y = Y0 + row * ROW;
  const r = e.imp === 1 ? 5.2 : e.imp === 2 ? 3.6 : 2.4;
  dots += `<circle cx="${x}" cy="${y}" r="${r}" fill="${color[e.lane]}" fill-opacity="${e.imp === 1 ? 0.95 : 0.7}"/>`;
});
const og = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:1200px;height:630px;background:#f5f2ea;overflow:hidden}
.t{position:absolute;left:72px;top:58px;font:600 112px/1.05 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;color:#1b2230;letter-spacing:-1px}
.s{position:absolute;left:76px;top:196px;font:400 42px/1.2 Inter,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:#465165}
.n{position:absolute;left:76px;top:262px;font:500 27px/1.2 Inter,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:#7a8496}
svg{position:absolute;left:0;top:0}
</style>
<div class="t">${SITE_NAME}</div>
<div class="s">From the Big Bang to today</div>
<div class="n">${total.toLocaleString('en-US')} events in ten colour-coded lanes</div>
<svg width="1200" height="630" viewBox="0 0 1200 630">${dots}</svg>`;
shot(og, OG_IMAGE, 1200, 630);

// ---- apple-touch-icon.png: the favicon without rounded corners (iOS rounds them) ----
const icon = ICON_SVG.replace('rx="14"', 'rx="0"').replace('<svg ', '<svg width="180" height="180" ');
shot(`<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:180px;height:180px;overflow:hidden}svg{display:block}</style>${icon}`, TOUCH_ICON, 180, 180);

fs.rmSync(tmp, { recursive: true, force: true });
