#!/usr/bin/env node
// Apply approved fixes to data/*.txt and append a log entry per change.
// Usage: node apply-fixes.mjs <fixes.json> <round>
// fixes.json is an array of:
//   {"id":"01:12","set":{"date":"~-3300","end":"","imp":2,"title":"..","desc":"..","lane":"T"},"why":".."}
//   {"id":"01:30","remove":true,"why":".."}
//   {"add":"X|~1000||2|Title|Description","file":"02","why":".."}
// Line numbers never shift: removals become comment lines and additions are appended at the end of a file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const [fixesPath, round] = process.argv.slice(2);
if (!fixesPath || !round) { console.error('usage: node apply-fixes.mjs <fixes.json> <round>'); process.exit(1); }
const fixes = JSON.parse(fs.readFileSync(fixesPath, 'utf8'));
const dataDir = path.join(root, 'data');
const files = Object.fromEntries(fs.readdirSync(dataDir).filter((f) => f.endsWith('.txt')).map((f) => [f.slice(0, 2), f]));
const cache = {};
const load = (k) => (cache[k] ||= fs.readFileSync(path.join(dataDir, files[k]), 'utf8').split('\n'));
const logPath = path.join(root, 'factcheck', 'changelog.jsonl');
const log = [];
let applied = 0, skipped = 0;

for (const fx of fixes) {
  if (fx.add) {
    const k = fx.file;
    const lines = load(k);
    if (lines[lines.length - 1] === '') lines.pop();
    if (fx.add.split('|').length !== 6) { console.error('SKIP bad add line:', fx.add); skipped++; continue; }
    lines.push(fx.add, '');
    log.push({ round, op: 'add', file: k, line: lines.length - 1, after: fx.add, why: fx.why || '' });
    applied++;
    continue;
  }
  const [k, ln] = fx.id.split(':');
  const lines = load(k);
  const idx = Number(ln) - 1;
  const before = lines[idx];
  if (before === undefined || before.startsWith('#')) { console.error('SKIP missing/removed line', fx.id); skipped++; continue; }
  if (fx.remove) {
    lines[idx] = '# REMOVED (round ' + round + '): ' + before;
    log.push({ round, op: 'remove', id: fx.id, before, why: fx.why || '' });
    applied++;
    continue;
  }
  const f = before.split('|');
  if (f.length !== 6) { console.error('SKIP malformed line', fx.id); skipped++; continue; }
  const s = fx.set || {};
  if ('lane' in s) f[0] = s.lane;
  if ('date' in s) f[1] = s.date;
  if ('end' in s) f[2] = s.end;
  if ('imp' in s) f[3] = String(s.imp);
  if ('title' in s) f[4] = s.title;
  if ('desc' in s) f[5] = s.desc;
  const after = f.join('|');
  if (after.split('|').length !== 6) { console.error('SKIP pipe in text', fx.id); skipped++; continue; }
  lines[idx] = after;
  log.push({ round, op: 'edit', id: fx.id, before, after, why: fx.why || '' });
  applied++;
}
for (const k of Object.keys(cache)) fs.writeFileSync(path.join(dataDir, files[k]), cache[k].join('\n'));
fs.appendFileSync(logPath, log.map((l) => JSON.stringify(l)).join('\n') + (log.length ? '\n' : ''));
console.log(`Applied ${applied}, skipped ${skipped}.`);
