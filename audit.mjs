#!/usr/bin/env node
// Full independent audit of every event on the page.
// Usage:
//   node audit.mjs prepare <chunkSize>   write factcheck/audit/chunk-NN.txt (events sorted by date)
//   node audit.mjs compile               read report-NN.json, check coverage, write findings-all.json and print counts
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAll } from './build.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(root, 'factcheck', 'audit');
const [cmd, arg] = process.argv.slice(2);

if (cmd === 'prepare') {
  const size = Number(arg) || 35;
  const ev = loadAll().sort((x, y) => x.a.a - y.a.a || x.id.localeCompare(y.id));
  fs.mkdirSync(dir, { recursive: true });
  const n = Math.ceil(ev.length / size);
  const per = Math.ceil(ev.length / n);
  const index = {};
  for (let i = 0; i < n; i++) {
    const part = ev.slice(i * per, (i + 1) * per);
    const name = 'chunk-' + String(i + 1).padStart(2, '0');
    fs.writeFileSync(path.join(dir, name + '.txt'),
      part.map((e) => [e.id, e.lane, e.dRaw, e.eRaw || '-', e.label, e.title, e.desc].join(' | ')).join('\n') + '\n');
    index[name] = part.map((e) => e.id);
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 1));
  console.log(`${ev.length} events in ${n} chunks of up to ${per}`);
} else if (cmd === 'compile') {
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  const all = [], missing = [], counts = { verified: 0, error: 0, imprecise: 0, unsure: 0 };
  const reports = [];
  for (const [name, ids] of Object.entries(index)) {
    const p = path.join(dir, name.replace('chunk', 'report') + '.json');
    if (!fs.existsSync(p)) { missing.push(name + ' (no report)'); continue; }
    let r;
    try { r = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { missing.push(name + ' (bad JSON)'); continue; }
    const seen = new Set([...(r.verified || []).map((v) => v.id), ...(r.findings || []).map((f) => f.id)]);
    const lacking = ids.filter((id) => !seen.has(id));
    const extra = [...seen].filter((id) => !ids.includes(id));
    if (lacking.length) missing.push(`${name}: ${lacking.length} ids not covered: ${lacking.join(',')}`);
    if (extra.length) missing.push(`${name}: unknown ids ${extra.join(',')}`);
    counts.verified += (r.verified || []).length;
    for (const f of r.findings || []) { counts[f.severity] = (counts[f.severity] || 0) + 1; all.push({ chunk: name, ...f }); }
    reports.push(name);
  }
  fs.writeFileSync(path.join(dir, 'findings-all.json'), JSON.stringify(all, null, 1));
  console.log('reports read:', reports.length, 'of', Object.keys(index).length);
  console.log('counts:', JSON.stringify(counts));
  if (missing.length) console.log('PROBLEMS:\n' + missing.join('\n'));
} else {
  console.error('usage: node audit.mjs prepare <size> | compile');
  process.exit(1);
}
