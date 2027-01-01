#!/usr/bin/env node
/**
 * Fetch the optional, lazily-loaded third-party engine bundles into
 * site/assets/engine/ so the online build can lazy-load them (~13 MB).
 *
 * Nothing here is required for the core offline experience: the runtime
 * auto-degrades to the built-in `native` director / JS kernels / CPU PDE
 * when these bundles are absent.
 *
 * Usage:  node scripts/fetch-engines.mjs [--out site/assets/engine] [--quiet]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const OUT = path.resolve(ROOT, outIdx >= 0 ? args[outIdx + 1] : 'site/assets/engine');
const QUIET = args.includes('--quiet');

const PACKAGES = [
  { name: 'manim-web', version: '0.42.0', base: 'dist/' },
  { name: 'ecmanim', version: '0.28.0', base: 'dist/', dir: 'ecmanim/' },
];

const ALGEBRITE = {
  url: 'https://cdn.jsdelivr.net/npm/algebrite@1.4.0/dist/algebrite.bundle-for-browser.js',
  file: 'algebrite.bundle-for-browser.js',
};

const SKIP_PATTERNS = [/MathJaxBundle-/, /\.d\.ts$/, /\.map$/];

function log(...a) { if (!QUIET) console.log('[engines]', ...a); }

async function fetchWithRetry(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { redirect: 'follow' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { lastErr = e; await new Promise((r) => setTimeout(r, 400 * (i + 1))); }
  }
  throw lastErr;
}

async function pool(items, limit, worker) {
  const out = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      out[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return out;
}

async function listPackage(pkg) {
  const metaUrl = `https://data.jsdelivr.com/v1/package/npm/${pkg.name}@${pkg.version}/flat`;
  const r = await fetch(metaUrl);
  if (!r.ok) throw new Error(`cannot list ${pkg.name}@${pkg.version}: HTTP ${r.status}`);
  const data = await r.json();
  return data.files
    .filter((f) => f.name.startsWith('/dist/') && f.name.endsWith('.js'))
    .filter((f) => !SKIP_PATTERNS.some((re) => re.test(f.name)))
    .map((f) => ({
      rel: f.name.replace(/^\/dist\//, ''),
      url: `https://cdn.jsdelivr.net/npm/${pkg.name}@${pkg.version}${f.name}`,
    }));
}

async function downloadItem(item, dir) {
  const dest = path.join(dir, item.rel);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return { rel: item.rel, bytes: 0, skipped: true };
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const buf = await fetchWithRetry(item.url);
  fs.writeFileSync(dest, buf);
  return { rel: item.rel, bytes: buf.length, skipped: false };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  let total = 0, files = 0, skipped = 0;

  for (const pkg of PACKAGES) {
    log(`resolving ${pkg.name}@${pkg.version} ...`);
    const list = await listPackage(pkg);
    const dir = path.join(OUT, pkg.dir || '');
    const results = await pool(list, 8, (it) => downloadItem(it, dir));
    const bytes = results.reduce((a, r) => a + r.bytes, 0);
    total += bytes;
    files += results.length;
    skipped += results.filter((r) => r.skipped).length;
    log(`${pkg.name}: ${results.length} files, ${(bytes / 1048576).toFixed(2)} MB downloaded`);
  }

  // ecmanim browser entry shim (ESM re-export)
  const shim = path.join(OUT, 'ecmanim.browser.js');
  fs.writeFileSync(shim, 'export * from "./ecmanim/index.js";\n');

  // Algebrite single-file browser bundle
  const al = await downloadItem({ rel: ALGEBRITE.file, url: ALGEBRITE.url }, OUT);
  total += al.bytes;
  files++;

  log(`done: ${files} files (${skipped} cached), ${(total / 1048576).toFixed(2)} MB -> ${path.relative(ROOT, OUT)}`);
  log('pinned: manim-web@0.42.0 (MIT) · ecmanim@0.28.0 (MIT) · algebrite@1.4.0 (MIT)');
}

main().catch((e) => { console.error('[engines] failed:', e.message); process.exit(1); });
