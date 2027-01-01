#!/usr/bin/env node
/**
 * 构建期许可与版权红线校验器
 * 运行：node pipeline/license-check.mjs  （不通过 exit 1）
 * 检查：meta.credits 完整性、NC 标记、3B1B 仅链接、国内教材仅章节定位符、
 *       界面字段零出处标签、课程包结构与索引一致性。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const COURSES_DIR = path.join(ROOT, 'courses');
const EXPECTED_IDS = ['calculus', 'linear_algebra', 'probability', 'ode_pde', 'numerical_analysis', 'optimization'];
const LAB_IDS = new Set([
  'surface', 'double', 'derivative', 'integral', 'revolution', 'vector', 'fourier', 'series',
  'galton', 'monte', 'clt', 'ode', 'buffon', 'markov', 'pendulum', 'lagrange', 'lorenz',
  'linear', 'quadratic', 'regression', 'mlp', 'bridge', 'shot', 'sir', 'datafit',
  'heat', 'wave', 'schrodinger',
]);

const ALLOWED_LICENSES = [
  /^CC BY(-NC)?(-SA)?( [0-9]\.0)?$/i,
  /^CC0/i, /^MIT$/i, /^Public Domain$/i,
  /^COURSE_OUTLINE_STRUCTURE_ONLY$/,
  /^LINK_ONLY$/,
];
const UI_FORBIDDEN = [
  [/来源\s*[：:]/, '含“来源：”出处标签'],
  [/Source\s*:/i, '含 "Source:" 出处标签'],
  [/OpenStax/i, '含教材品牌名'],
  [/LibreTexts/i, '含平台品牌名'],
  [/MIT\s*OCW/i, '含平台品牌名'],
  [/3Blue1Brown|3B1B/i, '含视频品牌名'],
  [/CC\s*BY|Creative Commons|Access for free/i, '含许可或署名语'],
  [/creativecommons\.org|openstax\.org|libretexts\.org|icourse163|smartedu|ocw\.mit\.edu/i, '含外部来源域名'],
  [/attribution|版权|©|转载/i, '含版权/署名字样'],
  [/https?:\/\//i, '界面文本含外链'],
];
const DOMESTIC_RE = /同济(高数|线性代数)/;
const LOCATOR_RE = /^同济(高数|线性代数)\s*§\d+(\.\d+)?([–-]§?\d+(\.\d+)?)?(、§\d+(\.\d+)?)*$/;

const errors = [];
const pass = [];
function fail(msg) { errors.push(msg); }
function ok(msg) { pass.push(msg); }

function checkCredit(c, file, idx) {
  const tag = `${file} meta.credits[${idx}]`;
  for (const k of ['source', 'url', 'license', 'attribution']) {
    if (typeof c?.[k] !== 'string' || !c[k].trim()) fail(`${tag} 缺少 ${k}`);
  }
  if (c?.url && !/^https:\/\//.test(c.url)) fail(`${tag} url 必须为 https://`);
  if (c?.license && !ALLOWED_LICENSES.some((re) => re.test(c.license))) fail(`${tag} 许可不在白名单: ${c.license}`);
  if (c?.license && /NC/i.test(c.license) && c.nonCommercial !== true) fail(`${tag} NC 许可必须 nonCommercial:true`);
  if (/3Blue1Brown|3B1B|bilibili/i.test(c?.source || '') || c?.license === 'LINK_ONLY') {
    if (c.type !== 'link' || c.license !== 'LINK_ONLY') fail(`${tag} 3B1B 条目必须为 type:"link" + LINK_ONLY`);
  }
}

function checkUiText(value, file, field) {
  if (typeof value !== 'string') { fail(`${file} ${field} 非字符串`); return; }
  for (const [re, label] of UI_FORBIDDEN) {
    if (re.test(value)) fail(`${file} ${field} ${label}: ${value.slice(0, 80)}`);
  }
  if (DOMESTIC_RE.test(value) && !LOCATOR_RE.test(value)) {
    fail(`${file} ${field} 国内教材仅允许章节定位符（如“同济高数 §3.2”）：${value.slice(0, 80)}`);
  }
}

function main() {
  const files = fs.readdirSync(COURSES_DIR).filter((f) => f.endsWith('.json') && f !== 'index.json').sort();
  if (files.length !== EXPECTED_IDS.length) fail(`courses/ 下课程包数量为 ${files.length}，应为 ${EXPECTED_IDS.length}`);
  for (const id of EXPECTED_IDS) {
    if (!files.includes(`${id}.json`)) fail(`缺少课程包 courses/${id}.json`);
  }

  const summary = [];
  for (const file of files) {
    let pkg;
    try { pkg = JSON.parse(fs.readFileSync(path.join(COURSES_DIR, file), 'utf8')); }
    catch (e) { fail(`${file} JSON 解析失败: ${e.message}`); continue; }
    if (!pkg.id || !pkg.title) fail(`${file} 缺少 id/title`);
    const credits = pkg.meta?.credits;
    if (!Array.isArray(credits) || credits.length === 0) fail(`${file} meta.credits 缺失或为空`);
    else {
      credits.forEach((c, i) => checkCredit(c, file, i));
      const keys = credits.map((c) => `${c.source}|${c.url}`);
      if (new Set(keys).size !== keys.length) fail(`${file} meta.credits 存在重复条目`);
      if (!credits.some((c) => /^CC BY/i.test(c.license || ''))) fail(`${file} 缺少开放许可正文署名条目`);
      if (!credits.some((c) => c.license === 'COURSE_OUTLINE_STRUCTURE_ONLY')) fail(`${file} 缺少大纲结构引用条目`);
      if (!credits.some((c) => c.type === 'link' && c.license === 'LINK_ONLY')) fail(`${file} 缺少仅链接条目声明`);
    }
    // 禁止任何视频文件本体字段或本地媒体文件
    const raw = fs.readFileSync(path.join(COURSES_DIR, file), 'utf8');
    if (/\.(mp4|mkv|flv|webm|mov)\b/i.test(raw)) fail(`${file} 含视频文件本体引用`);

    const chapters = pkg.chapters;
    if (!Array.isArray(chapters) || chapters.length < 3) fail(`${file} chapters 缺失或过少`);
    else {
      let fused = 0;
      chapters.forEach((ch, i) => {
        const tag = `${file} chapters[${i}]`;
        for (const k of ['index', 'title', 'outline_source', 'labs', 'narration', 'steps', 'tasks', 'labscript', 'videoLinks']) {
          if (ch[k] === undefined) fail(`${tag} 缺少字段 ${k}`);
        }
        if (ch.index !== i + 1) fail(`${tag} index 不连续`);
        checkUiText(ch.title, tag, 'title');
        checkUiText(ch.outline_source, tag, 'outline_source');
        checkUiText(ch.narration, tag, 'narration');
        checkUiText(ch.labscript, tag, 'labscript');
        if (typeof ch.narration === 'string' && ch.narration.length < 30) fail(`${tag} narration 过短/占位`);
        if (!Array.isArray(ch.labs) || !ch.labs.length || ch.labs.some((l) => !LAB_IDS.has(l))) fail(`${tag} labs 含未知实验 ID`);
        if (!Array.isArray(ch.steps) || ch.steps.length < 2) fail(`${tag} steps 少于 2 条`);
        else ch.steps.forEach((s, j) => checkUiText(s, tag, `steps[${j}]`));
        if (!Array.isArray(ch.tasks) || ch.tasks.length < 1) fail(`${tag} tasks 为空`);
        else ch.tasks.forEach((s, j) => checkUiText(s, tag, `tasks[${j}]`));
        if (!Array.isArray(ch.videoLinks)) fail(`${tag} videoLinks 非数组`);
        else ch.videoLinks.forEach((v, j) => {
          if (v.type !== 'link' || !/^https:\/\/(www\.bilibili\.com|space\.bilibili\.com)\//.test(v.url || '')) {
            fail(`${tag} videoLinks[${j}] 必须为官方 B 站 link`);
          }
          checkUiText(v.title, tag, `videoLinks[${j}].title`);
        });
        fused += 1 + (ch.steps?.length || 0) + (ch.tasks?.length || 0) + (ch.videoLinks?.length || 0);
      });
      summary.push({ course: file, chapters: chapters.length, fusedItems: fused, credits: credits.length });
    }
  }

  if (fs.existsSync(path.join(COURSES_DIR, 'index.json'))) {
    const idx = JSON.parse(fs.readFileSync(path.join(COURSES_DIR, 'index.json'), 'utf8'));
    if (idx.courses?.length !== files.length) fail('index.json 课程数量与目录不一致');
    for (const s of summary) {
      const entry = idx.courses.find((c) => `${c.file}` === `courses/${s.course}`);
      if (!entry) fail(`index.json 缺少 ${s.course}`);
      else if (entry.chapters !== s.chapters || entry.credits !== s.credits) fail(`index.json ${s.course} 统计不一致`);
    }
    ok(`index.json 一致（${idx.courses.length} 门课，${idx.totalChapters} 章）`);
  } else fail('缺少 courses/index.json');

  if (errors.length) {
    console.error(`[license-check] FAIL：${errors.length} 项不通过`);
    for (const e of errors.slice(0, 40)) console.error('  ✗ ' + e);
    process.exit(1);
  }
  console.log(`[license-check] PASS：${summary.length} 门课程包，credits/NC/link/定位符/界面零出处标签全部通过`);
  console.table(summary);
}

main();
