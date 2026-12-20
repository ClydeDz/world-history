#!/usr/bin/env node
// Stage candidate events for fact-checking, before they enter data/*.txt.
// Usage:
//   node stage-gap.mjs stage <dir> <chunkCount>   validate factcheck/<dir>/cand-*.txt, write staged.json and chunk files
//   node stage-gap.mjs finalize <dir> <fixes.json> <round>   apply checker fixes to staged.json, write add-fixes.json
// fixes.json items: {"id":"G-A01","remove":true,"why":".."} or {"id":"G-A01","set":{"date":"..","end":"..","title":"..","desc":"..","imp":2}}
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const [cmd, dirName, arg3, arg4] = process.argv.slice(2);
const dir = path.join(root, 'factcheck', dirName || '');
const LANES = 'PWRSTXDCFE';
const LANE_NAMES = { P: 'Politics & Empires', W: 'Wars & Conflicts', R: 'Revolutions & Reform', S: 'Science & Discovery', T: 'Technology & Engineering', X: 'Exploration & Geography', D: 'Disasters & Pandemics', C: 'Culture & Arts', F: 'Religion & Philosophy', E: 'Economy & Trade' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DATE_RE = /^~?-?\d{1,11}(\/\d{1,2}(\/\d{1,2})?)?$/;

function parse(raw) {
  let s = (raw || '').trim();
  if (!s) return null;
  const approx = s[0] === '~';
  if (approx) s = s.slice(1);
  const [y, m, d] = s.split('/').map(Number);
  return { y, m: m || 0, d: d || 0, approx };
}
const num = (n) => n.toLocaleString('en-US');
// Same "million years ago" wording as build.mjs, so checkers see the label that readers will see.
const isAgo = (p) => p.y <= -1e6 && !p.m;
function ago(n) {
  const big = n >= 1e9;
  return { v: parseFloat((n / (big ? 1e9 : 1e6)).toPrecision(3)).toLocaleString('en-US'), unit: big ? 'billion' : 'million' };
}
function one(p, era = true) {
  if (isAgo(p)) { const A = ago(-p.y); return (p.approx ? 'c. ' : '') + A.v + ' ' + A.unit + ' years ago'; }
  let s = '';
  if (p.m) s += (p.d ? p.d + ' ' : '') + MONTHS[p.m - 1] + ' ';
  s += p.y < 0 ? num(-p.y) : String(p.y);
  if (era) s += p.y < 0 ? ' BCE' : p.y < 1000 ? ' CE' : '';
  return (p.approx ? 'c. ' : '') + s;
}
function label(a, b) {
  if (!b) return one(a);
  if (isAgo(a) && isAgo(b)) {
    const A = ago(-a.y), B = ago(-b.y);
    return (a.approx || b.approx ? 'c. ' : '') + (A.unit === B.unit ? A.v : A.v + ' ' + A.unit) + ' – ' + B.v + ' ' + B.unit + ' years ago';
  }
  const same = (a.y < 0) === (b.y < 0);
  return one(a, !(same && (a.y < 0 || b.y < 1000))) + ' – ' + one(b);
}
const fileFor = (y) => (y <= 476 ? '01' : y < 1500 ? '02' : y < 1800 ? '03' : y < 1946 ? '04' : '05');
const words = (t) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['the', 'and', 'of', 'for', 'with', 'from'].includes(w)));
const jac = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i || 1); };

function loadExisting() {
  const out = [];
  for (const f of fs.readdirSync(path.join(root, 'data')).filter((x) => x.endsWith('.txt')).sort()) {
    for (const line of fs.readFileSync(path.join(root, 'data', f), 'utf8').split('\n')) {
      if (!line.trim() || line.startsWith('#')) continue;
      const p = line.split('|');
      if (p.length !== 6) continue;
      out.push({ lane: p[0], y: parse(p[1])?.y ?? 0, title: p[4], w: words(p[4] + ' ' + p[5]) });
    }
  }
  return out;
}

function stage() {
  const chunks = Number(arg3 || 4);
  const existing = loadExisting();
  const staged = [];
  const problems = [];
  const dupes = [];
  const files = fs.readdirSync(dir).filter((f) => /^cand-[A-Z]\.txt$/.test(f)).sort();
  for (const f of files) {
    const area = f[5];
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => l.trim());
    lines.forEach((line, i) => {
      const id = `G-${area}${String(i + 1).padStart(2, '0')}`;
      const p = line.split('|').map((x) => x.trim());
      if (p.length !== 6) return problems.push(`${id}: ${p.length} fields`);
      const [lane, date, end, imp, title, desc] = p;
      if (!LANES.includes(lane) || lane.length !== 1) return problems.push(`${id}: bad lane ${lane}`);
      if (!DATE_RE.test(date) || (end && !DATE_RE.test(end))) return problems.push(`${id}: bad date ${date} / ${end}`);
      const a = parse(date), b = parse(end);
      if (!a.y || (b && !b.y)) return problems.push(`${id}: year 0`);
      if ((a.m && (a.m < 1 || a.m > 12)) || (a.d && (a.d < 1 || a.d > 31))) return problems.push(`${id}: bad month/day`);
      if (b && b.y < a.y) return problems.push(`${id}: end before start`);
      let impN = Number(imp);
      if (impN === 1) impN = 2;
      if (![2, 3].includes(impN)) return problems.push(`${id}: bad importance ${imp}`);
      if (!title || title.length > 60) problems.push(`${id}: title length ${title.length}`);
      if (desc.split(/\s+/).length > 27) problems.push(`${id}: description has ${desc.split(/\s+/).length} words`);
      const w = words(title + ' ' + desc);
      for (const e of existing) {
        if (Math.abs(e.y - a.y) <= 3 && (jac(words(title), words(e.title)) >= 0.5 || jac(w, e.w) >= 0.4)) {
          dupes.push(`${id} "${title}" ~ existing "${e.title}" (${e.y})`);
          break;
        }
      }
      staged.push({ id, area, lane, date, end, imp: impN, title, desc });
    });
  }
  // duplicates among candidates
  for (let i = 0; i < staged.length; i++) {
    for (let j = i + 1; j < staged.length; j++) {
      const A = staged[i], B = staged[j];
      if (Math.abs(parse(A.date).y - parse(B.date).y) <= 3 && jac(words(A.title), words(B.title)) >= 0.5) dupes.push(`${A.id} "${A.title}" ~ candidate ${B.id} "${B.title}"`);
    }
  }
  fs.writeFileSync(path.join(dir, 'staged.json'), JSON.stringify(staged, null, 1));
  const size = Math.ceil(staged.length / chunks);
  for (let c = 0; c < chunks; c++) {
    const part = staged.slice(c * size, (c + 1) * size);
    if (!part.length) continue;
    const body = part.map((e) => [e.id, 'CANDIDATE', LANE_NAMES[e.lane], e.date + (e.end ? ' to ' + e.end : ''), label(parse(e.date), parse(e.end)), e.title, e.desc].join(' | ')).join('\n');
    fs.writeFileSync(path.join(dir, `chunk-${c + 1}.txt`), 'ID | STATUS | LANE | RAW_DATE | DISPLAYED_DATE | TITLE | DESCRIPTION\n' + body + '\n');
  }
  console.log(`staged ${staged.length} candidates from ${files.length} files into ${chunks} chunks`);
  console.log('PROBLEMS:', problems.length ? '\n  ' + problems.join('\n  ') : 'none');
  console.log('POSSIBLE DUPLICATES:', dupes.length ? '\n  ' + dupes.join('\n  ') : 'none');
}

function finalize() {
  const fixesPath = arg3, round = arg4;
  const staged = JSON.parse(fs.readFileSync(path.join(dir, 'staged.json'), 'utf8'));
  const fixes = JSON.parse(fs.readFileSync(path.resolve(fixesPath), 'utf8'));
  const byId = new Map(staged.map((e) => [e.id, e]));
  const dropped = [];
  for (const fx of fixes) {
    const e = byId.get(fx.id);
    if (!e) { console.error('unknown id', fx.id); continue; }
    if (fx.remove) { dropped.push(fx.id); byId.delete(fx.id); continue; }
    Object.assign(e, fx.set || {});
  }
  const adds = [];
  for (const e of byId.values()) {
    const line = [e.lane, e.date, e.end || '', e.imp, e.title, e.desc].join('|');
    if (line.split('|').length !== 6) { console.error('bad line', e.id); continue; }
    adds.push({ add: line, file: fileFor(parse(e.date).y), why: `${dirName} round ${round} ${e.id}` });
  }
  fs.writeFileSync(path.join(dir, 'add-fixes.json'), JSON.stringify(adds, null, 1));
  console.log(`dropped ${dropped.length}: ${dropped.join(', ')}`);
  console.log(`wrote ${adds.length} add entries; by file:`, adds.reduce((m, a) => ((m[a.file] = (m[a.file] || 0) + 1), m), {}));
}

if (cmd === 'stage') stage();
else if (cmd === 'finalize') finalize();
else console.error('usage: node stage-gap.mjs stage <dir> <chunks> | finalize <dir> <fixes.json> <round>');
