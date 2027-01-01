#!/usr/bin/env node
/**
 * 成品课程包上传脚本（纯 Node 内置模块）
 *   node pipeline/upload.mjs                  # 本地：刷新 courses/index.json + 生成云上传清单/SQL
 *   UPLOAD_MODE=cloud node pipeline/upload.mjs # 云端：加载 CDN SDK 并尝试写入云数据库 lab_courses
 *
 * 云环境：wbapp_ZrEa2nZjffU9tFLY78jlpM
 * 线上域名：https://mathlab-70857.app.workbuddy.host
 * 若 lab_courses 表不存在或缺少云端写凭证，输出可直接执行的建表 SQL 供主代理执行。
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const COURSES_DIR = path.join(ROOT, 'courses');
const CACHE_DIR = path.join(HERE, 'cache');
const SQL_DIR = path.join(CACHE_DIR, 'sql');
fs.mkdirSync(SQL_DIR, { recursive: true });

const CLOUD_ENV_ID = 'wbapp_ZrEa2nZjffU9tFLY78jlpM';
const CLOUD_DOMAIN = 'https://mathlab-70857.app.workbuddy.host';
const TABLE = 'lab_courses';
const SDK_URL = 'https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-cloud-sdk@dev/lib/index.global.js';
const MODE = (process.env.UPLOAD_MODE || (process.env.FETCH_MODE === 'cloud' ? 'cloud' : 'local')).toLowerCase();
const TOKEN = process.env.WORKBUDDY_CLOUD_TOKEN || process.env.CLOUD_TOKEN || process.env.WORKBUDDY_TOKEN || '';
const REST_URL = process.env.CLOUD_DB_REST_URL || '';

function sqlStr(v) {
  return "'" + String(v ?? '').replace(/'/g, "''") + "'";
}

function loadCourses() {
  const files = fs.readdirSync(COURSES_DIR).filter((f) => f.endsWith('.json') && f !== 'index.json').sort();
  return files.map((file) => {
    const abs = path.join(COURSES_DIR, file);
    const body = fs.readFileSync(abs, 'utf8');
    const pkg = JSON.parse(body);
    return {
      file: `courses/${file}`,
      id: pkg.id,
      title: pkg.title,
      sha256: crypto.createHash('sha256').update(body).digest('hex'),
      bytes: Buffer.byteLength(body, 'utf8'),
      chapters: pkg.chapters.length,
      credits: pkg.meta.credits.length,
      fusedItems: pkg.chapters.reduce((n, c) => n + 1 + c.steps.length + c.tasks.length + c.videoLinks.length, 0),
      labs: [...new Set(pkg.chapters.flatMap((c) => c.labs))],
      pkg,
    };
  });
}

function writeLocalIndex(rows) {
  const index = {
    version: '3.0.0',
    generatedAt: new Date().toISOString(),
    cloudEnvId: CLOUD_ENV_ID,
    endpoint: `${CLOUD_DOMAIN}/courses/`,
    table: TABLE,
    courseCount: rows.length,
    totalChapters: rows.reduce((n, r) => n + r.chapters, 0),
    totalCredits: rows[0]?.credits || 0,
    courses: rows.map(({ pkg, ...meta }) => meta),
  };
  fs.writeFileSync(path.join(COURSES_DIR, 'index.json'), JSON.stringify(index, null, 2), 'utf8');
  return index;
}

function generateSql(rows) {
  const lines = [
    `-- 欧氏实验室 v3 · 课程包云数据库建表与写入脚本`,
    `-- 目标云环境：${CLOUD_ENV_ID} (${CLOUD_DOMAIN})`,
    `CREATE TABLE IF NOT EXISTS ${TABLE} (`,
    `  id TEXT PRIMARY KEY,`,
    `  title TEXT NOT NULL,`,
    `  version TEXT NOT NULL,`,
    `  file TEXT NOT NULL,`,
    `  endpoint TEXT NOT NULL,`,
    `  chapters INTEGER NOT NULL,`,
    `  fused_items INTEGER NOT NULL,`,
    `  labs_json TEXT NOT NULL,`,
    `  credits_json TEXT NOT NULL,`,
    `  payload_json TEXT NOT NULL,`,
    `  sha256 TEXT NOT NULL,`,
    `  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`,
    `);`,
    '',
  ];
  for (const r of rows) {
    lines.push(
      `INSERT INTO ${TABLE} (id, title, version, file, endpoint, chapters, fused_items, labs_json, credits_json, payload_json, sha256)`,
      `VALUES (${sqlStr(r.id)}, ${sqlStr(r.title)}, ${sqlStr(r.pkg.meta.version)}, ${sqlStr(r.file)}, ` +
      `${sqlStr(`${CLOUD_DOMAIN}/${r.file}`)}, ${r.chapters}, ${r.fusedItems}, ` +
      `${sqlStr(JSON.stringify(r.labs))}, ${sqlStr(JSON.stringify(r.pkg.meta.credits))}, ` +
      `${sqlStr(JSON.stringify(r.pkg))}, ${sqlStr(r.sha256)})`,
      `ON CONFLICT (id) DO UPDATE SET title=excluded.title, version=excluded.version, file=excluded.file, ` +
      `endpoint=excluded.endpoint, chapters=excluded.chapters, fused_items=excluded.fused_items, ` +
      `labs_json=excluded.labs_json, credits_json=excluded.credits_json, payload_json=excluded.payload_json, ` +
      `sha256=excluded.sha256, updated_at=CURRENT_TIMESTAMP;`,
      ''
    );
  }
  const sql = lines.join('\n');
  fs.writeFileSync(path.join(SQL_DIR, 'lab_courses.sql'), sql, 'utf8');
  return sql;
}

async function fetchSdkText() {
  const cacheFile = path.join(CACHE_DIR, 'sdk', 'index.global.js');
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  if (fs.existsSync(cacheFile) && Date.now() - fs.statSync(cacheFile).mtimeMs < 7 * 24 * 3600 * 1000) {
    return fs.readFileSync(cacheFile, 'utf8');
  }
  const res = await fetch(SDK_URL, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`SDK HTTP ${res.status}`);
  const text = await res.text();
  fs.writeFileSync(cacheFile, text, 'utf8');
  return text;
}

/** 在沙箱中加载官方 CDN SDK（浏览器全局脚本） */
async function loadSdkGlobal() {
  const text = await fetchSdkText();
  const sandbox = {
    console, fetch, URL, URLSearchParams, AbortController, AbortSignal,
    setTimeout, clearTimeout, Promise, JSON, TextEncoder, TextDecoder,
    crypto: globalThis.crypto, navigator: { userAgent: 'MathLabUploader/1.0' },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.runInNewContext(text, sandbox, { filename: 'workbuddy-cloud-sdk.global.js', timeout: 15000 });
  return sandbox;
}

async function cloudUpload(rows, index) {
  const report = { mode: 'cloud', envId: CLOUD_ENV_ID, domain: CLOUD_DOMAIN, table: TABLE, sdkUrl: SDK_URL, ok: false, method: '', message: '', sqlFile: 'pipeline/cache/sql/lab_courses.sql' };
  let sdkGlobal = null;
  try {
    sdkGlobal = await loadSdkGlobal();
    report.sdkLoaded = true;
    report.sdkExports = Object.keys(sdkGlobal).filter((k) => /cloud|client|db|init|create/i.test(k)).slice(0, 20);
  } catch (e) {
    report.sdkLoaded = false;
    report.sdkError = String(e?.message || e);
  }
  const PUBLISHABLE_KEY = process.env.CLOUD_PUBLISHABLE_KEY || process.env.WORKBUDDY_CLOUD_PUBLISHABLE_KEY || '';
  const ENDPOINT = process.env.CLOUD_ENDPOINT || CLOUD_DOMAIN;
  if (!PUBLISHABLE_KEY && !TOKEN) {
    report.message = 'SDK 已加载；未检测到云端写凭证（CLOUD_PUBLISHABLE_KEY / WORKBUDDY_CLOUD_TOKEN）；已输出 lab_courses 建表与写入 SQL，请由主代理执行云数据库工具';
    return report;
  }
  const records = rows.map((r) => ({
    id: r.id, title: r.title, version: r.pkg.meta.version,
    file: r.file, endpoint: `${CLOUD_DOMAIN}/${r.file}`,
    chapters: r.chapters, fused_items: r.fusedItems, labs_json: JSON.stringify(r.labs),
    credits_json: JSON.stringify(r.pkg.meta.credits), payload_json: JSON.stringify(r.pkg),
    sha256: r.sha256,
  }));
  // 优先使用官方 CDN SDK 的数据库模块
  if (sdkGlobal?.WorkBuddyCloud?.createWorkBuddyCloud && PUBLISHABLE_KEY) {
    try {
      const client = sdkGlobal.WorkBuddyCloud.createWorkBuddyCloud({ endpoint: ENDPOINT, publishableKey: PUBLISHABLE_KEY, anonymous: false });
      const res = await client.database.from(TABLE).upsert(records, { onConflict: 'id' });
      report.method = 'cdn-sdk:database.upsert';
      if (res?.error) {
        report.message = `SDK 写入失败：${res.error.message || JSON.stringify(res.error)}；若表不存在请执行 ${report.sqlFile}`;
        report.tableMissing = /does not exist|42P01|relation/i.test(String(res.error.message || ''));
        return report;
      }
      report.ok = true;
      report.message = `已通过 CDN SDK 写入 ${records.length} 条课程记录到 ${TABLE}`;
      return report;
    } catch (e) { report.sdkError = String(e?.message || e); }
  }
  if (REST_URL && TOKEN) {
    try {
      const res = await fetch(REST_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
        body: JSON.stringify({ table: TABLE, envId: CLOUD_ENV_ID, rows: records }),
        signal: AbortSignal.timeout(15000),
      });
      const body = await res.text();
      report.method = 'cloud-sdk-rest';
      report.httpStatus = res.status;
      report.ok = res.ok;
      report.message = res.ok ? `已写入 ${records.length} 条课程记录` : `写入失败 ${res.status}: ${body.slice(0, 200)}`;
      return report;
    } catch (e) { report.restError = String(e?.message || e); }
  }
  report.message = 'SDK 已加载但缺少可用写入配置；已输出 lab_courses 建表与写入 SQL 供主代理执行';
  return report;
}

async function main() {
  const rows = loadCourses();
  if (rows.length !== 6) console.warn(`[upload] 警告：检测到 ${rows.length} 个课程包，预期 6 个`);
  const index = writeLocalIndex(rows);
  const sql = generateSql(rows);
  const manifest = {
    generatedAt: new Date().toISOString(),
    cloudEnvId: CLOUD_ENV_ID,
    domain: CLOUD_DOMAIN,
    table: TABLE,
    sdkUrl: SDK_URL,
    sqlFile: 'pipeline/cache/sql/lab_courses.sql',
    courses: rows.map(({ pkg, ...m }) => m),
  };
  let report = { mode: MODE, ok: true, message: '本地清单与云写入 SQL 已生成' };
  if (MODE === 'cloud') report = await cloudUpload(rows, index);
  manifest.uploadReport = report;
  fs.writeFileSync(path.join(CACHE_DIR, 'upload-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`[upload] mode=${report.mode} courses=${rows.length} chapters=${index.totalChapters} sql=${sql.length}B`);
  console.log(`[upload] ${report.message}`);
  if (process.env.PRINT_SQL === '1') console.log(sql);
  return { index, manifest, sql };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('[upload] fatal', e); process.exit(1); });
}
