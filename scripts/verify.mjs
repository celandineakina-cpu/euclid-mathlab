#!/usr/bin/env node
/**
 * One-shot verification: syntax check every browser module, run all unit
 * tests, validate course licensing metadata and (optionally) the build.
 *
 * Usage:  node scripts/verify.mjs
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];

function walk(dir, ext) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) out.push(...walk(p, ext));
    else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}

function step(name, fn) {
  const t0 = Date.now();
  try {
    fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  PASS  ${name}`);
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, error: e.message });
    console.log(`  FAIL  ${name}: ${String(e.message).split('\n')[0]}`);
  }
}

function runNode(file, args = []) {
  const r = spawnSync(process.execPath, [file, ...args], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || 'exit ' + r.status).trim().split('\n').slice(-3).join(' | '));
  return r.stdout;
}

console.log('== 1. syntax check (node --check) ==');
const jsFiles = [
  ...walk(path.join(ROOT, 'src/engine'), '.js'),
  ...walk(path.join(ROOT, 'src/gpu'), '.js'),
  ...walk(path.join(ROOT, 'src/ui'), '.js'),
  ...walk(path.join(ROOT, 'src/v2'), '.js'),
  ...walk(path.join(ROOT, 'src/workers'), '.js'),
];
for (const f of jsFiles) {
  step(path.relative(ROOT, f), () => execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }));
}

console.log('== 2. unit tests ==');
for (const t of ['test_linalg.mjs', 'test_anim.mjs', 'test_symbolic.mjs', 'test_gpu.mjs']) {
  step('src/tests/' + t, () => runNode(path.join(ROOT, 'src/tests', t)));
}

console.log('== 3. course license check ==');
step('src/pipeline/license-check.mjs', () => runNode(path.join(ROOT, 'src/pipeline/license-check.mjs')));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
