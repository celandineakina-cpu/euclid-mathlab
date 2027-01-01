/* LabV3 M2 导演层 Node 冒烟测试
 * 运行: node tests/test_anim.mjs
 * 使用 mock window/document 验证原生原语、时间轴与 5 个样板序列。
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0;
function ok(msg) { passed++; console.log("  ✓ " + msg); }

/* ---------------- mock DOM / THREE / katex ---------------- */
function makeEl(tag) {
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    nodeType: 1,
    style: { opacity: "1", transform: "" },
    children: [],
    attrs: {},
    innerHTML: "",
    textContent: "",
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
    querySelector(sel) { return elements.get(sel) || null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    closest(sel) {
      if (sel.includes("lx-chip") && this._chip) return this;
      if (sel.includes("lxPrev") && this.id === "lxPrev") return this;
      if (sel.includes("lxNext") && this.id === "lxNext") return this;
      return null;
    },
    onclick: null
  };
  return el;
}
const elements = new Map();
const listeners = {};
const rafQueue = [];
let clock = 0;
let rafId = 1;
const timers = [];

const document = {
  body: makeEl("body"),
  head: makeEl("head"),
  documentElement: makeEl("html"),
  createElement(tag) {
    const el = makeEl(tag);
    if (tag === "script") {
      // 模拟离线/ESM 脚本不可用：异步触发 onerror，验证自动降级
      timers.push(setTimeout(() => { if (el.onerror) el.onerror(new Error("offline")); }, 0));
    }
    return el;
  },
  querySelector(sel) { return elements.get(sel) || null; },
  querySelectorAll() { return []; },
  addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
  getElementsByTagName(t) { return t === "head" ? [this.head] : []; }
};
document.body.appendChild = function (c) {
  if (c.id) elements.set("#" + c.id, c);
  return makeEl("div").appendChild.call(this, c);
};
document.head.appendChild = function (c) {
  if (c.tagName === "SCRIPT" && c.src) {
    timers.push(setTimeout(() => { if (c.onerror) c.onerror(new Error("offline")); }, 0));
  }
  return c;
};

function makeThree() {
  return {
    isObject3D: true,
    visible: true,
    position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    scale: { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    material: { opacity: 1, transparent: false, emissive: null },
    geometry: { attributes: { position: { count: 100 } }, drawRange: { start: 0, count: Infinity }, setDrawRange(s, c) { this.drawRange = { start: s, count: c }; } }
  };
}

const hostGroup = { children: [makeThree(), makeThree(), makeThree(), makeThree(), makeThree(), makeThree(), makeThree(), makeThree()] };
const window = {
  document,
  location: { protocol: "file:" },
  performance: { now: () => clock },
  requestAnimationFrame(fn) { const id = rafId++; rafQueue.push({ id, fn }); return id; },
  cancelAnimationFrame(id) { const i = rafQueue.findIndex(x => x.id === id); if (i >= 0) rafQueue.splice(i, 1); },
  setTimeout, clearTimeout,
  katex: { renderToString(tex) { return `<span class="katex-annotation">${String(tex)}</span>`; } },
  __lab: {
    ready: true,
    current: "derivative",
    elapsed: 0,
    state: { a: 1 },
    group: hostGroup,
    errors: [],
    tick() {},
    switchLab() {},
    experiments: { derivative: {}, fourier: {}, lorenz: {}, galton: {}, surface: {} },
    runtime: {}
  },
  __labGroup: hostGroup
};

function driveFrames(n = 40, stepMs = 40) {
  for (let k = 0; k < n; k++) {
    clock += stepMs;
    const batch = rafQueue.splice(0, rafQueue.length);
    for (const item of batch) item.fn(clock);
  }
}

const sandbox = {
  window, document, console,
  performance: window.performance,
  setTimeout, clearTimeout,
  requestAnimationFrame: window.requestAnimationFrame,
  cancelAnimationFrame: window.cancelAnimationFrame
};
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
function load(rel) {
  const file = path.join(ROOT, rel);
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
}

console.log("[LabV3 M2] 加载经典 IIFE 模块");
load("engine/anim.js");
load("engine/scenes_anim.js");
const anim = window.LabV3.anim;
const scenes = window.LabV3.animScenes;
assert.ok(anim, "window.LabV3.anim 缺失");
assert.ok(scenes, "window.LabV3.animScenes 缺失");
ok("无顶层 throw，anim 与 animScenes 挂载成功");

/* ---------------- 1. 后端状态 ---------------- */
assert.equal(anim.backend(), "native");
assert.equal(anim.engines().native.available, true);
assert.equal(anim.version, "3.0.0-m2");
ok("默认 native 后端，engines() 返回可用性状态");

/* ---------------- 2. 原生链式原语 ---------------- */
const obj3 = makeThree();
const dom = makeEl("div");
const f = { katex: "\\frac{f(x+h)-f(x)}{h}", el: makeEl("span") };
const b = anim.animate(obj3)
  .fadeIn(0.3).create(0.4).write(0.3)
  .shift([2, 1, 0], 0.4).scaleTo(1.5, 0.3).rotate(Math.PI / 2, 0.3)
  .indicate(0.3).circumscribe("#ffd166", 0.3).flash(0.2);
assert.ok(b.clips().length >= 9);
anim.playSequence(b, { speed: 1 });
for (const t of [0, 0.15, 0.4, 0.7, 1]) { anim.seek(t); }
assert.ok(Math.abs(obj3.position.x - 2) < 1e-6, "shift 未生效");
assert.ok(Math.abs(obj3.scale.x - 1.5) < 1e-6, "scaleTo 未生效");
assert.ok(Math.abs(obj3.rotation.z - Math.PI / 2) < 1e-6, "rotate 未生效");
assert.ok(obj3.material.opacity > 0.99, "fadeIn/create 终态透明度错误");
anim.stop();
ok("Three.js 原语 fadeIn/create/write/shift/scaleTo/rotate/indicate/circumscribe/flash 全通");

anim.playSequence(anim.animate(dom).fadeIn(0.3).shift([10, 0, 0], 0.3).fadeOut(0.3));
anim.seek(0.5);
assert.equal(dom.style.opacity, "1");
assert.ok(dom.style.transform.includes("10.00px"));
anim.seek(1);
assert.equal(dom.style.opacity, "0");
anim.stop();
ok("DOM 原语 opacity/transform 插值正常");

anim.playSequence(anim.animate(f).transformMatchingTex("f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}", 0.8));
for (const t of [0, 0.2, 0.5, 0.8, 1]) anim.seek(t);
assert.ok(f.el.innerHTML.includes("f'(x)"), "KaTeX 变形终态未落到目标 el");
anim.stop();
ok("transformMatchingTex 原生逐 token 变形正常（KaTeX 可用）");

anim.playSequence(anim.animate(obj3).transform(makeThree(), 0.4));
anim.seek(1);
anim.stop();
ok("transform 原语正常");

/* ---------------- 3. 动画类工厂 ---------------- */
const classes = {
  Create: anim.Create(obj3, 0.3), Write: anim.Write(f, 0.3),
  FadeIn: anim.FadeIn(dom, 0.3), FadeOut: anim.FadeOut(dom, 0.3),
  Transform: anim.Transform(obj3, makeThree(), 0.3),
  TransformMatchingTex: anim.TransformMatchingTex(f, "x^2", 0.3),
  ReplacementTransform: anim.ReplacementTransform(obj3, makeThree(), 0.3),
  LaggedStart: anim.LaggedStart([anim.FadeIn(makeThree(), 0.2), anim.Create(makeThree(), 0.2)], 0.1),
  Circumscribe: anim.Circumscribe(dom, "#fff", 0.3),
  Indicate: anim.Indicate(obj3, 0.3),
  GrowArrow: anim.GrowArrow(makeThree(), 0.3),
  Flash: anim.Flash(obj3, 0.2),
  ShowPassingFlash: anim.ShowPassingFlash(dom, 0.3)
};
for (const [name, inst] of Object.entries(classes)) {
  assert.ok(inst && typeof inst.apply === "function" && inst.clips().length > 0, name + " 构造失败");
  for (let t = 0; t <= 1.001; t += 0.25) inst.apply(t);
}
ok("13 个 ManimCE 风格动画类工厂全部构造并 apply 不抛错");

/* ---------------- 4. 注册 / 播放 / seek / 时间轴映射 ---------------- */
anim.register("smoke", (api) => ({
  title: "冒烟测试", narration: "测试", duration: 2,
  build(a) {
    a.caption("第 1 拍", { at: 0, dur: 0.8 });
    a.create(makeThree(), 0.5, 0.1);
    a.transformMatchingTex(a.formula("a+b"), "a^2+b^2", 0.7, 0.8);
    return [];
  }
}));
assert.ok(anim.registered().includes("smoke"));
let completed = false;
const st = anim.play("smoke", { speed: 2, mapToTimeline: true, onComplete: () => { completed = true; } });
assert.equal(st.ok, true);
assert.equal(st.duration, anim.TIMELINE_BASE);
anim.seek(0.4);
assert.ok(Math.abs(anim.state().t01 - 0.4) < 1e-9);
anim.pause();
assert.equal(anim.state().paused, true);
anim.resume();
driveFrames(200, 30);
assert.equal(completed, true, "onComplete 未触发");
anim.stop();
assert.equal(anim.state().playing, false);
assert.equal(anim.timeline().base, 12);
ok("register/play/seek/pause/resume/stop/state/timeline 与 12s 映射正常");

/* ---------------- 5. attachSteps ---------------- */
const chip = makeEl("button");
chip._chip = true;
chip.setAttribute("data-i", "1");
let stepCalled = 0;
chip.onclick = () => { stepCalled++; };
const bar = makeEl("div");
bar.id = "lxStepBar";
bar.appendChild(chip);
elements.set("#lxStepBar", bar);
const STEP_DEF = { derivative: () => [[0, 1], [0, 1, 2], [null]] };
assert.equal(anim.attachSteps(STEP_DEF), true);
const capture = listeners.click.find(fn => fn.length === 1);
assert.ok(capture, "未绑定分步捕获监听");
capture({ target: chip, stopPropagation() {}, preventDefault() {} });
driveFrames(60, 30);
assert.equal(stepCalled, 1, "分步动画完成后未恢复原 v2 显隐回调");
ok("attachSteps 包装分步节点，播放后恢复 v2 常规显隐");

/* ---------------- 6. 懒加载降级 ---------------- */
await anim.use("manim-web");
assert.equal(anim.backend(), "native");
assert.equal(anim.engines()["manim-web"].available, false);
await anim.use("ecmanim");
assert.equal(anim.backend(), "native");
assert.equal(anim.engines().ecmanim.available, false);
ok("manim-web / ecmanim 不可用时自动降级 native 并记录原因，无异常");

/* ---------------- 7. 5 个样板序列 ---------------- */
const ids = ["derivative", "fourier", "lorenz", "galton", "surface"];
for (const id of ids) {
  assert.ok(anim.registered().includes(id), id + " 未注册");
  const spec = scenes.scenes[id]();
  assert.equal(typeof spec.build, "function");
  assert.ok(spec.title && spec.narration, id + " 缺少标题/旁白");
  assert.ok(spec.duration >= 2.5 && spec.duration <= 4, id + " 时长超范围");
  anim.play(id);
  const st0 = anim.state();
  assert.ok(st0.clips > 0, id + " 无时间片");
  for (let t = 0; t <= 1.001; t += 0.125) anim.seek(t);
  anim.stop();
  ok(`${id}: ${spec.title} (${spec.duration}s, ${st0.clips} clips) 全进度播放无异常`);
}

for (const t of timers) clearTimeout(t);
console.log(`\n[LabV3 M2] 全部通过：${passed} 项断言组，0 异常。`);
