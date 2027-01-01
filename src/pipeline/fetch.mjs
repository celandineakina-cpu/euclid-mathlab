#!/usr/bin/env node
/**
 * 课程资料采集器（纯 Node 内置模块，无第三方依赖）
 * 用法：node pipeline/fetch.mjs
 *      FETCH_MODE=cloud node pipeline/fetch.mjs   # 云端跑批，输出结构化统计
 *      FETCH_REFRESH=1 node pipeline/fetch.mjs    # 忽略缓存重新抓取
 *
 * 礼貌策略：仅公开页、并发上限 3、单请求超时 15s、失败重试 2 次、
 *           同域最小间隔 400ms、原始响应缓存到 pipeline/cache/raw/。
 * 诚实原则：不可达的源标记 status="unreachable" 并写入 unreachable[]，
 *           绝不编造抓取内容。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CACHE_DIR = path.join(HERE, 'cache');
const RAW_DIR = path.join(CACHE_DIR, 'raw');
fs.mkdirSync(RAW_DIR, { recursive: true });

const MODE = process.env.FETCH_MODE === 'cloud' ? 'cloud' : 'local';
const REFRESH = process.env.FETCH_REFRESH === '1';
const TIMEOUT_MS = Number(process.env.FETCH_TIMEOUT_MS || 15000);
const RETRIES = Number(process.env.FETCH_RETRIES || 2);
const CONCURRENCY = Math.min(3, Number(process.env.FETCH_CONCURRENCY || 3));
const MIN_GAP_MS = Number(process.env.FETCH_MIN_GAP_MS || 400);
const CACHE_TTL_MS = 7 * 24 * 3600 * 1000;

const stats = {
  requests: 0,
  cacheHits: 0,
  networkOk: 0,
  networkFailed: 0,
  byBucket: {},
};

const hostLast = new Map();
let active = 0;
const waiters = [];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function acquire(host) {
  while (active >= CONCURRENCY) await new Promise((r) => waiters.push(r));
  active++;
  const last = hostLast.get(host) || 0;
  const gap = Math.max(0, last + MIN_GAP_MS - Date.now());
  if (gap > 0) await sleep(gap);
  hostLast.set(host, Date.now());
}

function release() {
  active--;
  if (waiters.length) waiters.shift()();
}

function cachePath(url) {
  return path.join(RAW_DIR, crypto.createHash('sha1').update(url).digest('hex') + '.json');
}

function readCache(url) {
  const p = cachePath(url);
  if (!fs.existsSync(p)) return null;
  try {
    const rec = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (REFRESH && !rec.seedNote) return null;
    if (!REFRESH && Date.now() - rec.cachedAt > CACHE_TTL_MS) return null;
    return rec;
  } catch {
    return null;
  }
}

function writeCache(url, rec) {
  try {
    fs.writeFileSync(cachePath(url), JSON.stringify({ url, ...rec }, null, 2), 'utf8');
  } catch { /* ignore quota issues */ }
}

/** 单次 HTTP 抓取（带缓存 + 重试 + 超时） */
async function request(url, { accept = 'text/html,application/json,application/xml,*/*' } = {}) {
  stats.requests++;
  const cached = readCache(url);
  if (cached) {
    stats.cacheHits++;
    return { ...cached, cached: true };
  }
  const host = new URL(url).host;
  let lastError = '';
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    await acquire(host);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'MathLabCoursePipeline/1.0 (+public-open-educational-resources)', Accept: accept },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'follow',
      });
      const body = await res.text();
      release();
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        if (res.status >= 400 && res.status < 500 && res.status !== 429) break;
      } else {
        stats.networkOk++;
        const rec = {
          cachedAt: Date.now(),
          httpStatus: res.status,
          contentType: res.headers.get('content-type') || '',
          body,
          attempts: attempt + 1,
        };
        writeCache(url, rec);
        return { ...rec, cached: false };
      }
    } catch (err) {
      release();
      lastError = err?.name === 'TimeoutError' ? 'timeout 15s' : String(err?.message || err);
    }
    if (attempt < RETRIES) await sleep(400 * Math.pow(2, attempt));
  }
  stats.networkFailed++;
  // 瞬时网络失败不写缓存，下次运行可自动重试（诚实记录本次结果）
  return { cachedAt: Date.now(), httpStatus: 0, contentType: '', body: '', error: lastError, attempts: RETRIES + 1, cached: false };
}

function decodeEntities(s = '') {
  return s
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

function stripTags(s = '') {
  return decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function cleanProse(s = '', max = 420) {
  const t = stripTags(s).replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') + '…' : t;
}

function bucket(name, ok) {
  const b = stats.byBucket[name] || (stats.byBucket[name] = { ok: 0, unreachable: 0 });
  b[ok ? 'ok' : 'unreachable']++;
}

const OPENSTAX_ATTRIBUTION = (vol) =>
  `Strang, G. & Herman, E. "Calculus Volume ${vol}", OpenStax, Rice University. Access for free at openstax.org. (CC BY-NC-SA 4.0)`;

const OPENSTAX_URLS = {
  1: 'https://openstax.org/details/books/calculus-volume-1',
  2: 'https://openstax.org/details/books/calculus-volume-2',
  3: 'https://openstax.org/details/books/calculus-volume-3',
};

function parseCollectionXml(xml, vol) {
  const m = xml.match(/<md:license\s+url="([^"]+)"[^>]*>([^<]+)</);
  const license = m && /by-nc-sa\/4\.0/i.test(m[1]) ? 'CC BY-NC-SA 4.0' : 'UNVERIFIED';
  const rawBlocks = xml.split(/<col:subcollection>/).slice(1);
  const chapters = [];
  for (const block of rawBlocks) {
    const title = stripTags((block.match(/<md:title>([\s\S]*?)<\/md:title>/) || [])[1] || '');
    if (!title) continue;
    const content = (block.match(/<col:content>([\s\S]*?)<\/col:content>/) || [])[1] || '';
    const moduleIds = [...content.matchAll(/<col:module\s+document="([^"]+)"/g)].map((x) => x[1]);
    chapters.push({ index: chapters.length + 1, title, moduleIds, sections: [] });
  }
  return { license, chapters };
}

function parseCnxml(xml, moduleId) {
  const title = stripTags((xml.match(/<md:title>([\s\S]*?)<\/md:title>/) || [])[1] || '');
  const paras = [...xml.matchAll(/<para[^>]*>([\s\S]*?)<\/para>/g)]
    .map((m) => cleanProse(m[1], 360))
    .filter((t) => t.length >= 50);
  return {
    id: moduleId,
    title,
    url: `https://raw.githubusercontent.com/openstax/osbooks-calculus-bundle/main/modules/${moduleId}/index.cnxml`,
    text_snippet: paras.slice(0, 2).join(' '),
  };
}

/** 1) OpenStax Calculus Vol1-3：GitHub 结构树 + CNXML 正文 */
export async function fetchOpenStaxTree() {
  const results = [];
  const treeUrl = 'https://api.github.com/repos/openstax/osbooks-calculus-bundle/git/trees/main?recursive=1';
  const treeRes = await request(treeUrl, { accept: 'application/vnd.github+json' });
  let treeOk = false;
  let moduleCount = 0;
  if (treeRes.httpStatus === 200 && treeRes.body) {
    try {
      const tree = JSON.parse(treeRes.body);
      moduleCount = (tree.tree || []).filter((x) => /^modules\/m\d+\/index\.cnxml$/.test(x.path)).length;
      treeOk = moduleCount > 0;
    } catch { /* malformed */ }
  }
  bucket('openstax_github_tree', treeOk);

  for (const vol of [1, 2, 3]) {
    const id = `openstax-calculus-vol${vol}`;
    const primary = `https://raw.githubusercontent.com/openstax/osbooks-calculus-bundle/main/collections/calculus-volume-${vol}.collection.xml`;
    const fallback = `https://cdn.jsdelivr.net/gh/openstax/osbooks-calculus-bundle@main/collections/calculus-volume-${vol}.collection.xml`;
    let res = await request(primary, { accept: 'application/xml,text/plain,*/*' });
    if (res.httpStatus !== 200) res = await request(fallback, { accept: 'application/xml,text/plain,*/*' });
    const ok = res.httpStatus === 200 && /<col:collection[\s>]/.test(res.body);
    if (!ok) {
      results.push({
        id, title: `OpenStax Calculus Volume ${vol}`, url: OPENSTAX_URLS[vol],
        license: 'CC BY-NC-SA 4.0', attribution: OPENSTAX_ATTRIBUTION(vol),
        nonCommercial: true, text_snippet: '', chapters: [],
        status: 'unreachable', reason: res.error || `HTTP ${res.httpStatus}`,
      });
      bucket(`openstax_vol${vol}`, false);
      continue;
    }
    const parsed = parseCollectionXml(res.body, vol);
    // 抓取每个章节前 3 个模块 CNXML（并发受限），获得真实正文片段
    const targets = parsed.chapters.flatMap((ch) => ch.moduleIds.slice(0, 3).map((mid) => ({ ch, mid }))).slice(0, 36);
    const cnxml = await Promise.all(targets.map(async ({ mid }) => {
      const r = await request(`https://raw.githubusercontent.com/openstax/osbooks-calculus-bundle/main/modules/${mid}/index.cnxml`,
        { accept: 'application/xml,text/plain,*/*' });
      return { mid, r };
    }));
    const byId = new Map();
    for (const { mid, r } of cnxml) {
      if (r.httpStatus === 200 && /<document/.test(r.body)) byId.set(mid, parseCnxml(r.body, mid));
    }
    for (const ch of parsed.chapters) {
      ch.sections = ch.moduleIds.slice(0, 2).map((mid) => byId.get(mid)).filter(Boolean);
    }
    const snippets = parsed.chapters.flatMap((ch) => ch.sections.map((s) => s.text_snippet)).filter(Boolean);
    results.push({
      id, title: `OpenStax Calculus Volume ${vol}`, url: OPENSTAX_URLS[vol],
      license: parsed.license, attribution: OPENSTAX_ATTRIBUTION(vol),
      nonCommercial: true,
      text_snippet: snippets.slice(0, 3).join(' '),
      chapters: parsed.chapters,
      status: 'ok', treeModuleCount: moduleCount, treeVerified: treeOk,
    });
    bucket(`openstax_vol${vol}`, true);
  }
  return results;
}

/** 2) 国家智慧教育平台 / 中国大学MOOC 公开大纲页（仅结构引用） */
export async function fetchMooseOutline() {
  const targets = [
    {
      id: 'mooc-tongji-calculus-1',
      url: 'https://www.icourse163.org/course/TONGJI-53004',
      attribution: '同济大学《高等数学》课程团队，中国大学MOOC 公开课程介绍与大纲（仅结构引用）',
    },
    {
      id: 'mooc-tongji-calculus-3',
      url: 'https://www.icourse163.org/learn/TONGJI-284001',
      attribution: '同济大学《高等数学（三）》课程团队，中国大学MOOC 公开课程介绍（仅结构引用）',
    },
    {
      id: 'smartedu-tongji-linear-algebra',
      url: 'https://higher.smartedu.cn/course/69779ebad4a747253f5bb28a',
      attribution: '同济大学《线性代数》课程团队，国家智慧教育平台公开课程页（仅结构引用）',
    },
    {
      id: 'smartedu-tsinghua-linear-algebra',
      url: 'https://higher.smartedu.cn/course/687eb3ba16c43a09c0e5823c',
      attribution: '清华大学《简明线性代数》课程团队，国家智慧教育平台公开课程页（仅结构引用）',
    },
  ];
  const out = [];
  for (const t of targets) {
    const res = await request(t.url);
    if (res.httpStatus !== 200 || !res.body) {
      out.push({
        id: t.id, title: t.id, url: t.url, license: 'COURSE_OUTLINE_STRUCTURE_ONLY',
        attribution: t.attribution, nonCommercial: true, text_snippet: '', chapters: [],
        status: 'unreachable', reason: res.error || `HTTP ${res.httpStatus}`,
      });
      bucket('mooc_outline', false);
      continue;
    }
    const html = res.body;
    const title = cleanProse((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1], 120);
    // 抽取课程简介段落（MOOC 页含真实四部分结构描述）
    const paras = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)]
      .map((m) => cleanProse(m[1], 600))
      .filter((s) => s.length >= 40 && /高等数学|课程|极限|代数|积分|向量/.test(s));
    const intro = paras.find((s) => /高等数学一|高等数学（一）|极限|导数和微分/.test(s)) || paras[0] || '';
    const chapters = [];
    // 从真实简介的四部分括号文字抽取章节骨架
    const four = [...intro.matchAll(/高等数学([一二三四])\s*[（(]([^）)]+)[）)]/g)];
    for (const m of four) {
      const topics = m[2].split(/[、，,和及与]/).map((x) => x.trim()).filter((x) => x.length >= 2);
      chapters.push({ index: chapters.length + 1, title: `高等数学（${m[1]}）`, topics });
    }
    const spaShell = chapters.length === 0 && !intro;
    out.push({
      id: t.id,
      title: title || t.id,
      url: t.url,
      license: 'COURSE_OUTLINE_STRUCTURE_ONLY',
      attribution: t.attribution,
      nonCommercial: true,
      text_snippet: intro,
      chapters,
      status: spaShell ? 'spa_shell_only' : 'ok',
      note: spaShell ? '公开课程页为前端渲染壳，静态采集未获得大纲正文，不作编造' : undefined,
    });
    bucket('mooc_outline', !spaShell);
  }
  return out;
}

/** 将 LibreTexts 页面标签解析成逐页许可表 */
function parseLibreTags(html) {
  const raw = (html.match(/id="pageTagsHolder">([\s\S]*?)<\/div>/) || [])[1] || '';
  let tags = [];
  try { tags = JSON.parse(decodeEntities(raw)); } catch { return null; }
  if (!Array.isArray(tags) || tags.length === 0) return null;
  const lic = tags.find((t) => t.startsWith('license:'));
  const ver = tags.find((t) => t.startsWith('licenseversion:'));
  const authors = tags.filter((t) => t.startsWith('author@')).map((t) => t.slice(7));
  const src = tags.find((t) => t.startsWith('source@'));
  let license = 'UNVERIFIED';
  if (lic === 'license:ccbyncsa') license = `CC BY-NC-SA ${ver === 'licenseversion:40' ? '4.0' : '4.0'}`;
  else if (lic === 'license:ccby') license = 'CC BY 4.0';
  const attribution = [
    authors.join(' & ') || 'Mathematics LibreTexts contributors',
    src ? `source: ${src.slice(7)}` : 'Mathematics LibreTexts',
    `${license} (per-page license tags)`,
  ].join('. ');
  return { license, attribution, tags, verified: license !== 'UNVERIFIED' };
}

function parseLibreSections(html) {
  const re = /<dt class="mt-listing-detailed-title"><a[^>]*>([\s\S]*?)<\/a><\/dt>\s*<dd class="mt-listing-detailed-overview">([\s\S]*?)<\/dd>/g;
  const out = [];
  let m;
  while ((m = re.exec(html))) {
    out.push({ title: cleanProse(m[1], 120), overview: cleanProse(m[2], 360) });
  }
  return out;
}

/** 3) LibreTexts：多书架逐页许可表 + 章节概述 */
const LIBRE_SHELVES = [
  { key: 'calculus', url: 'https://math.libretexts.org/Bookshelves/Calculus/Calculus_(OpenStax)', pages: 14 },
  { key: 'linear_algebra', url: 'https://math.libretexts.org/Bookshelves/Linear_Algebra/A_First_Course_in_Linear_Algebra_(Kuttler)', pages: 8 },
  { key: 'linear_algebra', url: 'https://math.libretexts.org/Bookshelves/Linear_Algebra/Interactive_Linear_Algebra_(Margalit_and_Rabinoff)', pages: 6 },
  { key: 'ode_pde', url: 'https://math.libretexts.org/Bookshelves/Differential_Equations/A_First_Course_in_Differential_Equations_for_Scientists_and_Engineers_(Herman)', pages: 6 },
  { key: 'ode_pde', url: 'https://math.libretexts.org/Bookshelves/Differential_Equations/Numerically_Solving_Ordinary_Differential_Equations_(Brorson)', pages: 6 },
  { key: 'ode_pde', url: 'https://math.libretexts.org/Bookshelves/Differential_Equations/Introduction_to_Partial_Differential_Equations_(Herman)', pages: 6 },
  { key: 'probability', url: 'https://stats.libretexts.org/Bookshelves/Probability_Theory', pages: 8 },
  { key: 'probability', url: 'https://math.libretexts.org/Bookshelves/Applied_Mathematics/Applied_Finite_Mathematics_(Sekhon_and_Bloom)', pages: 6 },
  { key: 'probability', url: 'https://math.libretexts.org/Bookshelves/Combinatorics_and_Discrete_Mathematics/Applied_Discrete_Structures_(Doerr_and_Levasseur)', pages: 6 },
];

export async function fetchLibreTexts() {
  const licenseTable = {};
  const sources = [];
  let shelfOk = 0;
  const shelfStatuses = [];
  for (const shelf of LIBRE_SHELVES) {
    const shelfRes = await request(shelf.url);
    if (shelfRes.httpStatus !== 200 || !/LibreTexts/i.test(shelfRes.body)) {
      shelfStatuses.push({ url: shelf.url, status: 'unreachable', reason: shelfRes.error || `HTTP ${shelfRes.httpStatus}` });
      bucket('libretexts_shelf', false);
      continue;
    }
    const shelfTags = parseLibreTags(shelfRes.body);
    if (shelfTags) licenseTable[shelf.url] = shelfTags;
    const chapters = [];
    const re = /"@type":"Article","name":"([^"]+)","url":"([^"]+)"/g;
    let m;
    while ((m = re.exec(shelfRes.body))) {
      chapters.push({ title: decodeEntities(m[1]), url: decodeEntities(m[2].replace(/\\\//g, '/')) });
    }
    shelfOk++;
    bucket('libretexts_shelf', chapters.length > 0);
    shelfStatuses.push({ url: shelf.url, status: 'ok', chaptersFound: chapters.length });

    // 逐页抓取（并发受限），建立逐页许可表与小节概述
    const pageResults = await Promise.all(chapters.slice(0, shelf.pages).map(async (ch) => {
      const r = await request(ch.url);
      if (r.httpStatus !== 200) return { ch, ok: false, reason: r.error || `HTTP ${r.httpStatus}` };
      const tags = parseLibreTags(r.body);
      if (tags) licenseTable[ch.url] = tags;
      return {
        ch, ok: true,
        title: cleanProse((r.body.match(/<title>([\s\S]*?)<\/title>/) || [])[1], 120),
        sections: parseLibreSections(r.body),
        tags,
      };
    }));

    for (const p of pageResults) {
      const lic = p.ok && p.tags?.verified ? p.tags.license : 'UNVERIFIED';
      const attr = p.ok && p.tags?.verified ? p.tags.attribution : '';
      const sections = (p.sections || []).map((s, j) => ({ index: j + 1, title: s.title, overview: s.overview }));
      sources.push({
        id: `libretexts-${shelf.key}-ch${sources.filter((x) => x.id.startsWith(`libretexts-${shelf.key}-`)).length + 1}`,
        title: p.ok ? p.title : p.ch.title,
        url: p.ch.url,
        license: lic,
        attribution: attr,
        nonCommercial: /NC/i.test(lic),
        text_snippet: sections.map((s) => `${s.title}: ${s.overview}`).join(' ').slice(0, 600),
        chapters: sections,
        status: !p.ok ? 'unreachable' : lic === 'UNVERIFIED' ? 'license_excluded' : 'ok',
        reason: !p.ok ? p.reason : lic === 'UNVERIFIED' ? 'missing per-page CC license tag' : undefined,
      });
      bucket('libretexts_page', p.ok && lic !== 'UNVERIFIED');
    }
  }
  return { sources, licenseTable, shelfStatus: shelfOk ? 'ok' : 'unreachable', shelves: shelfStatuses };
}

/** 4) MIT OCW 公开讲义页（仅校验可达与许可，不下载视频） */
export async function fetchMitOcw() {
  const urls = [
    'https://ocw.mit.edu/courses/18-01-single-variable-calculus-fall-2006/',
    'https://ocw.mit.edu/courses/18-02-multivariable-calculus-fall-2007/',
    'https://ocw.mit.edu/courses/18-03-differential-equations-spring-2010/',
    'https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/',
    'https://ocw.mit.edu/courses/6-041-probabilistic-systems-analysis-and-applied-probability-fall-2010/',
  ];
  const out = [];
  for (const url of urls) {
    const r = await request(url);
    if (r.httpStatus !== 200 || !r.body) {
      out.push({
        id: `mit-ocw-${url.match(/courses\/([^/]+)/)[1]}`, title: url, url,
        license: 'CC BY-NC-SA 4.0', attribution: 'MIT OpenCourseWare', nonCommercial: true,
        text_snippet: '', chapters: [], status: 'unreachable', reason: r.error || `HTTP ${r.httpStatus}`,
      });
      bucket('mit_ocw', false);
      continue;
    }
    const title = cleanProse((r.body.match(/<title>([\s\S]*?)<\/title>/) || [])[1], 140);
    const desc = cleanProse((r.body.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i) || [])[1] || '', 400);
    const ccFound = /creativecommons\.org\/licenses\/by-nc-sa/i.test(r.body) || /CC BY-NC-SA/i.test(r.body);
    out.push({
      id: `mit-ocw-${url.match(/courses\/([^/]+)/)[1]}`,
      title, url,
      license: ccFound ? 'CC BY-NC-SA 4.0' : 'UNVERIFIED',
      attribution: ccFound ? `MIT OpenCourseWare, ${title} (CC BY-NC-SA 4.0)` : '',
      nonCommercial: ccFound,
      text_snippet: desc, chapters: [],
      status: ccFound ? 'ok' : 'license_excluded',
      reason: ccFound ? undefined : 'license marker not found',
    });
    bucket('mit_ocw', ccFound);
  }
  return out;
}

/** 5) 国内教材定位符（只记录章节号，正文不进包） */
export function domesticLocators() {
  return [
    { id: 'tongji-calculus-8', source: '同济高数第八版', license: 'COURSE_OUTLINE_STRUCTURE_ONLY',
      attribution: '《高等数学》同济大学数学系编，高等教育出版社（仅章节定位符引用，正文不复制）',
      locators: ['同济高数 §1.1', '同济高数 §2.1', '同济高数 §3.1', '同济高数 §3.2', '同济高数 §4.1',
        '同济高数 §5.2', '同济高数 §6.2', '同济高数 §7.4', '同济高数 §9.2', '同济高数 §10.2', '同济高数 §11.1'] },
    { id: 'tongji-linear-6', source: '同济线性代数第六版', license: 'COURSE_OUTLINE_STRUCTURE_ONLY',
      attribution: '《线性代数》同济大学数学系编，高等教育出版社（仅章节定位符引用，正文不复制）',
      locators: ['同济线性代数 §1.2', '同济线性代数 §2.1', '同济线性代数 §3.1', '同济线性代数 §4.2', '同济线性代数 §5.2'] },
  ];
}

export async function run() {
  const t0 = Date.now();
  const [openstax, mooc, libre, mitOcw] = await Promise.all([
    fetchOpenStaxTree(),
    fetchMooseOutline(),
    fetchLibreTexts(),
    fetchMitOcw(),
  ]);
  const sources = [...openstax, ...mooc, ...libre.sources, ...mitOcw];
  const unreachable = sources.filter((s) => s.status === 'unreachable' || s.status === 'license_excluded' || s.status === 'spa_shell_only')
    .map((s) => ({ id: s.id, url: s.url, status: s.status, reason: s.reason || s.note || '' }));
  const usable = sources.filter((s) => s.status === 'ok');

  const payload = {
    generatedAt: new Date().toISOString(),
    mode: MODE,
    policy: {
      politeCrawl: { concurrency: CONCURRENCY, timeoutMs: TIMEOUT_MS, retries: RETRIES, minGapMs: MIN_GAP_MS, publicPagesOnly: true },
      noVideoDownload: true,
      uiSourceLabels: false,
    },
    stats: {
      ...stats,
      sourcesTotal: sources.length,
      sourcesUsable: usable.length,
      sourcesUnreachable: unreachable.length,
      elapsedMs: Date.now() - t0,
    },
    licenseTable: libre.licenseTable,
    domesticLocators: domesticLocators(),
    sources,
    unreachable,
  };
  fs.writeFileSync(path.join(CACHE_DIR, 'sources.json'), JSON.stringify(payload, null, 2), 'utf8');
  if (MODE === 'cloud') {
    console.log(JSON.stringify({ event: 'fetch.complete', ...payload.stats, unreachable }, null, 2));
  } else {
    console.log(`[fetch] mode=${MODE} usable=${usable.length}/${sources.length} unreachable=${unreachable.length} requests=${stats.requests} cacheHits=${stats.cacheHits} elapsed=${payload.stats.elapsedMs}ms`);
    for (const u of unreachable) console.log(`  [${u.status}] ${u.id}: ${u.reason}`);
  }
  return payload;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((e) => { console.error('[fetch] fatal', e); process.exit(1); });
}
