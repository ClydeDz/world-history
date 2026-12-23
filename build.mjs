#!/usr/bin/env node
// Build script: reads data/*.txt, validates, and inlines events into src/template.html -> index.html.
// Usage:
//   node build.mjs                      build index.html
//   node build.mjs --chunks <round>     also write fact-check chunk files to factcheck/round-<round>/
//   node build.mjs --chunks <round> --only <idList.json>  chunk only listed ids (for re-check rounds)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSeo, readSiteUrl } from './seo.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(root, 'data');
const LANE_KEYS = 'PWRSTXDCFE';
const LANE_NAMES = {
  P: 'Politics & Empires', W: 'Wars & Conflicts', R: 'Revolutions & Reform', S: 'Science & Discovery',
  T: 'Technology & Engineering', X: 'Exploration & Geography', D: 'Disasters & Pandemics',
  C: 'Culture & Arts', F: 'Religion & Philosophy', E: 'Economy & Trade',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOW_YEAR = 2026.96;

const errors = [];
const warn = [];

function parseDate(raw, ref) {
  let s = (raw || '').trim();
  if (!s) return null;
  if (s === 'now') return { now: true, a: NOW_YEAR };
  let approx = false;
  if (s[0] === '~') { approx = true; s = s.slice(1); }
  const parts = s.split('/').map((x) => x.trim());
  const y = Number(parts[0]);
  const m = parts[1] ? Number(parts[1]) : 0;
  const d = parts[2] ? Number(parts[2]) : 0;
  if (!Number.isInteger(y) || y === 0 || (parts[1] && !(m >= 1 && m <= 12)) || (parts[2] && !(d >= 1 && d <= 31))) {
    errors.push(`${ref}: bad date "${raw}"`);
    return null;
  }
  const astro = y < 0 ? y + 1 : y;
  const frac = m ? (m - 1) / 12 + (d ? (d - 1) / 365 : 0.02) : 0.5;
  return { y, m, d, approx, a: astro + frac };
}

const num = (n) => n.toLocaleString('en-US');

// Dates 1 million years or more before the common era read "66 million years ago" instead of "66,000,000 BCE".
const isAgo = (p) => !p.now && p.y <= -1e6 && !p.m;
function fmtAgo(n) {
  const big = n >= 1e9;
  const v = parseFloat((n / (big ? 1e9 : 1e6)).toPrecision(3));
  return { v: v.toLocaleString('en-US'), unit: big ? 'billion' : 'million' };
}

function fmtOne(p, withEra = true) {
  if (p.now) return 'present';
  if (isAgo(p)) { const A = fmtAgo(-p.y); return (p.approx ? 'c. ' : '') + A.v + ' ' + A.unit + ' years ago'; }
  let s = '';
  if (p.m) s += (p.d ? p.d + ' ' : '') + MONTHS[p.m - 1] + ' ';
  s += p.y < 0 ? num(-p.y) : String(p.y);
  if (withEra) s += p.y < 0 ? ' BCE' : p.y < 1000 ? ' CE' : '';
  return (p.approx ? 'c. ' : '') + s;
}

function fmtRange(a, b) {
  if (!b) return fmtOne(a);
  if (b.now) return fmtOne(a) + ' – present';
  if (isAgo(a) && isAgo(b)) {
    const A = fmtAgo(-a.y), B = fmtAgo(-b.y);
    return (a.approx || b.approx ? 'c. ' : '') + (A.unit === B.unit ? A.v : A.v + ' ' + A.unit) + ' – ' + B.v + ' ' + B.unit + ' years ago';
  }
  const aBce = a.y < 0;
  const bBce = b.y < 0;
  const same = aBce === bBce;
  const dropEra = same && (aBce || b.y < 1000);
  return fmtOne(a, !dropEra) + ' – ' + fmtOne(b);
}

export function loadAll() {
  const files = fs.readdirSync(dataDir).filter((f) => f.endsWith('.txt')).sort();
  const events = [];
  for (const f of files) {
    const key = f.slice(0, 2);
    const lines = fs.readFileSync(path.join(dataDir, f), 'utf8').split('\n');
    lines.forEach((line, i) => {
      const t = line.trim();
      if (!t || t.startsWith('#')) return;
      const ref = `${key}:${i + 1}`;
      const f6 = line.split('|');
      if (f6.length !== 6) { errors.push(`${ref}: expected 6 fields, got ${f6.length}: ${line.slice(0, 80)}`); return; }
      const [lane, dRaw, eRaw, impRaw, title, desc] = f6.map((x) => x.trim());
      if (lane.length !== 1 || !LANE_KEYS.includes(lane)) { errors.push(`${ref}: bad lane "${lane}"`); return; }
      const imp = Number(impRaw);
      if (![1, 2, 3].includes(imp)) { errors.push(`${ref}: bad importance "${impRaw}"`); return; }
      const a = parseDate(dRaw, ref);
      const b = parseDate(eRaw, ref);
      if (!a) return;
      if (b && b.a < a.a) errors.push(`${ref}: end before start`);
      if (!title || !desc) errors.push(`${ref}: empty title or description`);
      events.push({ id: ref, lane, imp, a, b, title, desc, dRaw, eRaw, label: fmtRange(a, b) });
    });
  }
  return events;
}

// Reads config.json. Keys: creditName, creditUrl (the "Created by" line) and siteUrl (the public address, used by seo.mjs).
function readConfig() {
  const cfgPath = path.join(root, 'config.json');
  if (!fs.existsSync(cfgPath)) { warn.push('config.json not found: no credit line and no site address'); return {}; }
  try { return JSON.parse(fs.readFileSync(cfgPath, 'utf8')); } catch (err) { errors.push(`config.json: ${err.message}`); return {}; }
}

// The page shows "Created by <name>" in the About dialog and at the end of the print list.
// Leave creditName empty to hide the credit. creditUrl must start with http:// or https://.
function readCredit(cfg) {
  const name = String(cfg.creditName || '').trim();
  const url = String(cfg.creditUrl || '').trim();
  if (url && !/^https?:\/\//i.test(url)) errors.push(`config.json: creditUrl must start with http:// or https:// (got "${url}")`);
  return { name, url };
}

function writeChunks(events, round, onlyIds) {
  const dir = path.join(root, 'factcheck', `round-${round}`);
  fs.mkdirSync(dir, { recursive: true });
  const list = onlyIds ? events.filter((e) => onlyIds.has(e.id)) : events;
  const MAX = Number(process.env.CHUNK_MAX || 100);
  const byFile = new Map();
  for (const e of list) {
    const k = e.id.split(':')[0];
    if (!byFile.has(k)) byFile.set(k, []);
    byFile.get(k).push(e);
  }
  const flags = new Map();
  const clPath = path.join(root, 'factcheck', 'changelog.jsonl');
  if (fs.existsSync(clPath)) {
    for (const ln of fs.readFileSync(clPath, 'utf8').split('\n').filter(Boolean)) {
      const c = JSON.parse(ln);
      if (c.op === 'edit') flags.set(c.id, 'EDITED R' + c.round);
      if (c.op === 'add') flags.set(`${c.file}:${c.line}`, 'NEW R' + c.round);
    }
  }
  const out = [];
  for (const [k, arr] of byFile) {
    const n = Math.ceil(arr.length / MAX);
    const size = Math.ceil(arr.length / n);
    for (let c = 0; c < n; c++) {
      const part = arr.slice(c * size, (c + 1) * size);
      const name = `chunk-${k}${n > 1 ? '-' + 'abcdef'[c] : ''}.txt`;
      const body = part
        .map((e) => [e.id, flags.get(e.id) || 'original', LANE_NAMES[e.lane], e.dRaw + (e.eRaw ? ' to ' + e.eRaw : ''), e.label, e.title, e.desc].join(' | '))
        .join('\n');
      fs.writeFileSync(path.join(dir, name), 'ID | STATUS | LANE | RAW_DATE | DISPLAYED_DATE | TITLE | DESCRIPTION\n' + body + '\n');
      out.push({ name, count: part.length });
    }
  }
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const events = loadAll();
  const cfg = readConfig();
  const credit = readCredit(cfg);
  const siteUrl = readSiteUrl(cfg, errors);
  if (errors.length) {
    console.error('DATA ERRORS:\n' + errors.join('\n'));
    process.exit(1);
  }
  events.sort((x, y) => x.a.a - y.a.a);
  const rows = events.map((e) => [e.lane, +e.a.a.toFixed(3), e.b ? +e.b.a.toFixed(3) : null, e.imp, e.title, e.desc, e.label]);
  const counts = {};
  for (const e of events) counts[e.lane] = (counts[e.lane] || 0) + 1;
  let fc = null;
  const fcPath = path.join(root, 'factcheck', 'summary.json');
  if (fs.existsSync(fcPath)) fc = JSON.parse(fs.readFileSync(fcPath, 'utf8'));
  const meta = { total: events.length, counts, factcheck: fc, built: new Date().toISOString().slice(0, 10) };
  let html = fs.readFileSync(path.join(root, 'src', 'template.html'), 'utf8');
  html = html.replace('/*__EVENTS__*/[]', () => JSON.stringify(rows)).replace('/*__META__*/{}', () => JSON.stringify(meta));
  html = html.replace('/*__CREDIT__*/{}', () => JSON.stringify(credit).replace(/</g, '\\u003c'));
  // SEO tags, the static text list and the crawler files (see seo.mjs).
  const seo = buildSeo({ root, events, meta, siteUrl, laneNames: LANE_NAMES, laneOrder: 'PWRESTXDCF', lastYear: Math.floor(NOW_YEAR), warn });
  for (const [tag, text] of [['<!--__SEO_HEAD__-->', seo.head], ['<!--__SEO_TEXT__-->', seo.bodyText]]) {
    if (!html.includes(tag)) { console.error(`src/template.html is missing ${tag}`); process.exit(1); }
    html = html.replace(tag, () => text);
  }
  fs.writeFileSync(path.join(root, 'index.html'), html);
  for (const [name, text] of Object.entries(seo.files)) fs.writeFileSync(path.join(root, name), text);
  // A sitemap made for an old siteUrl must not stay behind when siteUrl is cleared.
  if (!seo.files['sitemap.xml'] && fs.existsSync(path.join(root, 'sitemap.xml'))) { fs.unlinkSync(path.join(root, 'sitemap.xml')); console.log('Removed sitemap.xml (siteUrl is empty).'); }
  if (!siteUrl) warn.push('config.json: siteUrl is empty, so canonical, og:url, share images and sitemap.xml are left out. Set it when the page is live.');
  for (const w of warn) console.warn('WARNING: ' + w);
  console.log(`Built index.html with ${events.length} events (${(html.length / 1024).toFixed(0)} KB).`, JSON.stringify(counts));

  const ci = args.indexOf('--chunks');
  if (ci >= 0) {
    const round = args[ci + 1];
    const oi = args.indexOf('--only');
    const only = oi >= 0 ? new Set(JSON.parse(fs.readFileSync(args[oi + 1], 'utf8'))) : null;
    const res = writeChunks(events, round, only);
    console.log('Chunks:', JSON.stringify(res));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
