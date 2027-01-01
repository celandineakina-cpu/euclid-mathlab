/* ============================================================
   LabV3 · M4 GPU PDE static / logic tests
   Run: node tests/test_gpu.mjs
   ============================================================ */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const ENGINE = path.join(root, "engine", "gpu_pde.js");
const SCENES = path.join(root, "gpu", "gpu_scenes.js");
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ✓ " + name); }
  catch (e) { console.error("  ✗ " + name + "\n    " + (e && e.stack || e)); process.exitCode = 1; }
}

/* -------------------- mock WebGL2 context -------------------- */
function makeMockGL2() {
  const gl = {
    VERSION: 0x1F02, RENDERER: 0x1F01,
    RGBA32F: 0x8814, RGBA16F: 0x881A, RGBA8: 0x8058, RGBA: 0x1908,
    FLOAT: 0x1406, HALF_FLOAT: 0x140B, UNSIGNED_BYTE: 0x1401,
    TEXTURE_2D: 0x0DE1, TEXTURE_MIN_FILTER: 0x2801, TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802, TEXTURE_WRAP_T: 0x2803, NEAREST: 0x2600, CLAMP_TO_EDGE: 0x812F,
    FRAMEBUFFER: 0x8D40, COLOR_ATTACHMENT0: 0x8CE0, FRAMEBUFFER_COMPLETE: 0x8CD5,
    VERTEX_SHADER: 0x8B31, FRAGMENT_SHADER: 0x8B30, COMPILE_STATUS: 0x8B81, LINK_STATUS: 0x8B82,
    ARRAY_BUFFER: 0x8892, STATIC_DRAW: 0x88E4, TRIANGLE_STRIP: 0x0005, TEXTURE0: 0x84C0,
    BLEND: 0x0BE2, DEPTH_TEST: 0x0B71, SCISSOR_TEST: 0x0C11,
    VIEWPORT: 0x0BA2, FRAMEBUFFER_BINDING: 0x8CA6, CURRENT_PROGRAM: 0x8B8D,
    ARRAY_BUFFER_BINDING: 0x8894, TEXTURE_BINDING_2D: 0x8069, VERTEX_ARRAY_BINDING: 0x85B5,
    __sources: [], __alloc: { tex: 0, fbo: 0, buf: 0, vao: 0, prog: 0 },
    __freed: { tex: 0, fbo: 0, buf: 0, vao: 0, prog: 0 },
    __draws: 0, __reads: 0,
    canvas: { width: 16, height: 16, addEventListener() {}, removeEventListener() {} },
    getExtension(name) { return name === "EXT_color_buffer_float" ? {} : null; },
    getParameter(p) {
      if (p === this.VERSION) return "WebGL 2.0 (Mock)";
      if (p === this.RENDERER) return "MockGL2";
      if (p === this.VIEWPORT) return new Int32Array([0, 0, 16, 16]);
      return null;
    },
    isEnabled() { return false; },
    createTexture() { this.__alloc.tex++; return { t: this.__alloc.tex }; },
    deleteTexture() { this.__freed.tex++; },
    bindTexture() {}, texParameteri() {}, texImage2D() {},
    createFramebuffer() { this.__alloc.fbo++; return { f: this.__alloc.fbo }; },
    deleteFramebuffer() { this.__freed.fbo++; },
    bindFramebuffer() {}, framebufferTexture2D() {},
    checkFramebufferStatus() { return this.FRAMEBUFFER_COMPLETE; },
    createShader(type) { return { type, src: "" }; },
    shaderSource(sh, src) { sh.src = src; this.__sources.push(src); },
    compileShader() {}, getShaderParameter() { return true; }, getShaderInfoLog() { return ""; }, deleteShader() {},
    createProgram() { this.__alloc.prog++; return { p: this.__alloc.prog }; },
    deleteProgram() { this.__freed.prog++; },
    attachShader() {}, linkProgram() {}, getProgramParameter() { return true; }, getProgramInfoLog() { return ""; },
    getUniformLocation(p, n) { return { p: p.p, n }; },
    getAttribLocation() { return 0; },
    createBuffer() { this.__alloc.buf++; return { b: this.__alloc.buf }; },
    deleteBuffer() { this.__freed.buf++; },
    bindBuffer() {}, bufferData() {},
    createVertexArray() { this.__alloc.vao++; return { v: this.__alloc.vao }; },
    deleteVertexArray() { this.__freed.vao++; },
    bindVertexArray() {}, enableVertexAttribArray() {}, vertexAttribPointer() {},
    useProgram() {}, activeTexture() {},
    uniform1i() {}, uniform1f() {}, uniform2f() {}, uniform3f() {}, uniform4f() {},
    viewport() {}, enable() {}, disable() {}, getError() { return 0; },
    drawArrays() { this.__draws++; },
    readPixels(x, y, w, h, fmt, type, out) { this.__reads++; if (out) out.fill(0); }
  };
  return gl;
}

/* -------------------- load modules in sandbox -------------------- */
function loadBrowserModule(file, extra) {
  const code = fs.readFileSync(file, "utf8");
  const sandbox = Object.assign({ console, Math, Float32Array, Uint8Array, Uint16Array, Uint32Array,
    Int32Array, Object, Array, String, Number, Boolean, Error, Date, setTimeout, clearTimeout }, extra || {});
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: file });
  return sandbox;
}

console.log("=== M4 GPU PDE · static syntax checks ===");
for (const f of [ENGINE, SCENES, path.join(root, "tests", "test_gpu.mjs")]) {
  test("node --check " + path.relative(root, f), () => {
    const r = spawnSync(process.execPath, ["--check", f], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  });
}

const engineSrc = fs.readFileSync(ENGINE, "utf8");
const scenesSrc = fs.readFileSync(SCENES, "utf8");
test("classic IIFE, no ES import/export, no load-time network", () => {
  for (const src of [engineSrc, scenesSrc]) {
    assert.match(src, /^\s*(?:\/\*[\s\S]*?\*\/\s*)?\(function\s*\(global\)/);
    assert.doesNotMatch(src, /^\s*(import|export)\s/m);
    assert.doesNotMatch(src, /\bfetch\s*\(|XMLHttpRequest/);
  }
});

const sandbox = loadBrowserModule(ENGINE, { performance: { now: () => Date.now() } });
const gpu = sandbox.LabV3.gpu;

test("window.LabV3.gpu exposes full API", () => {
  assert.ok(gpu);
  for (const k of ["create", "solvers", "presets", "uploadToThreeMesh", "threeBridge", "backendInfo", "CPUSolver", "GPUSolver"]) {
    assert.ok(gpu[k], "missing " + k);
  }
  assert.equal(JSON.stringify(gpu.solvers.map(s => s.id)), JSON.stringify(["heat", "wave", "schrodinger", "reactionDiffusion"]));
});

console.log("=== GLSL ES 3.00 checks ===");
test("all solver fragment shaders are valid GLSL ES 3.00 structure", () => {
  const sh = gpu.shaders;
  for (const key of ["heat", "wave", "schrodinger", "reactionDiffusion"]) {
    const src = sh[key];
    assert.ok(src.startsWith("#version 300 es\n"), key + " missing #version");
    assert.match(src, /^precision highp float;/m, key + " missing precision");
    assert.match(src, /^in vec2 vUv;/m, key + " missing in vUv");
    assert.match(src, /^out vec4 fragColor;/m, key + " missing out fragColor");
    assert.match(src, /\bfragColor\s*=/, key + " never writes fragColor");
    assert.match(src, /\btexture\(/, key + " must use GLSL3 texture()");
    assert.doesNotMatch(src, /\btexture2D\s*\(|gl_FragColor/, key + " uses GLSL1 builtin");
    assert.doesNotMatch(src, /\battribute\b|\bvarying\b/, key + " uses GLSL1 qualifiers");
    assert.equal((src.match(/\{/g) || []).length, (src.match(/\}/g) || []).length, key + " unbalanced braces");
    assert.equal((src.match(/\(/g) || []).length, (src.match(/\)/g) || []).length, key + " unbalanced parens");
  }
  assert.match(sh.vs3, /^#version 300 es/);
  assert.match(sh.vs3, /layout\(location=0\) in vec2 aPos;/);
  assert.match(sh.vs3, /out vec2 vUv;/);
});

test("vertex shader + solver shaders compile against mock WebGL2 for every preset", () => {
  const gl = makeMockGL2();
  for (const preset of gpu.solvers.map(s => s.id)) {
    const s = gpu.create({ preset, N: 128, gl, params: {} });
    assert.equal(s.backend, "webgl2");
    assert.equal(s.format.name, "RGBA32F");
    s.destroy();
  }
  assert.ok(gl.__sources.length >= 2 * 6, "expected all programs to be compiled");
});

console.log("=== solver runtime logic ===");
test("init / step / field / texture / stats / destroy for all presets", () => {
  for (const preset of gpu.solvers.map(s => s.id)) {
    const gl = makeMockGL2();
    const solver = gpu.create({ preset, N: 128, gl, params: {} });
    assert.equal(solver.N, 128);
    solver.setBrush(0.5, 0.5, 0.5, 0.04);
    solver.step(1 / 60, 2);
    const f = solver.field();
    assert.equal(f.length, 128 * 128);
    const tex = solver.texture();
    assert.ok(tex && tex.glTexture && typeof tex.bind === "function");
    assert.equal(tex.bind(0), tex.glTexture);
    const g = solver.readGrid(32);
    assert.equal(g.length, 32 * 32);
    const st = solver.stats();
    assert.equal(st.backend, "webgl2");
    assert.equal(st.N, 128);
    assert.ok(st.fps > 0 && st.substeps > 0);
    assert.equal(solver.renderTo(null), true);
    const before = gl.__freed.tex;
    solver.destroy();
    assert.ok(gl.__freed.tex >= before + 3, "FBO textures not released");
    assert.ok(gl.__freed.prog >= 7, "programs not released");
  }
});

test("CPU fallback when WebGL is unavailable and on forceCPU", () => {
  const cpu = gpu.create({ preset: "heat", N: 64, gl: null, forceCPU: true });
  assert.equal(cpu.backend, "cpu");
  cpu.init("heat", 64, { alpha: 0.1 });
  cpu.step(1 / 60, 2);
  assert.equal(cpu.field().length, 64 * 64);
  assert.equal(cpu.texture(), null);
  assert.equal(cpu.stats().backend, "cpu");
  cpu.destroy();
  assert.equal(cpu.destroyed, true);
});

test("RGBA8 fallback encoding path compiles and runs", () => {
  const gl = makeMockGL2();
  gl.getExtension = () => null; // no EXT_color_buffer_float => RGBA8 encoded
  const solver = gpu.create({ preset: "wave", N: 128, gl });
  assert.equal(solver.format.name, "RGBA8");
  assert.equal(JSON.stringify(solver.enc), JSON.stringify([0.125, 0.5]));
  solver.step(1 / 60, 2);
  assert.equal(solver.field().length, 128 * 128);
  solver.destroy();
});

test("context loss / restore recovery hooks", () => {
  let listeners = {};
  const gl = makeMockGL2();
  gl.canvas = {
    width: 16, height: 16,
    addEventListener(k, fn) { listeners[k] = fn; },
    removeEventListener(k) { delete listeners[k]; }
  };
  const solver = gpu.create({ preset: "schrodinger", N: 128, gl });
  assert.ok(listeners.webglcontextlost && listeners.webglcontextrestored);
  listeners.webglcontextlost({ preventDefault() {} });
  assert.equal(solver.lost, true);
  listeners.webglcontextrestored({});
  assert.equal(solver.lost, false);
  assert.equal(solver.N, 128);
  solver.destroy();
  assert.equal(listeners.webglcontextlost, undefined);
});

console.log("=== gpuScenes.define(H) mock integration ===");
/* mock host helpers + minimal Three reflection bridge */
function makeHostHelpers(gl) {
  class Attr {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; this.needsUpdate = false; }
  }
  class Geometry {
    constructor() { this.attributes = {}; this.index = null; }
    setAttribute(k, v) { this.attributes[k] = v; return this; }
    setIndex(v) { this.index = v; return this; }
    computeVertexNormals() {}
    dispose() {}
  }
  class SphereGeo extends Geometry {
    constructor() {
      super();
      this.attributes.position = new Attr(new Float32Array([0, 0, 0]), 3);
      this.index = new Attr(new Uint16Array([0, 0, 0]), 1);
    }
  }
  class Material {
    constructor() { this.color = { r: 0, g: 0, b: 0 }; }
    dispose() {}
  }
  class StdMaterial extends Material {
    constructor(opts) { super(); Object.assign(this, opts); }
  }
  class Mesh {
    constructor(geometry, material) {
      this.geometry = geometry; this.material = material; this.position = { set() {} };
      this.rotation = { x: 0 }; this.parent = null;
    }
  }
  class Texture {
    constructor(image) { this.image = image; this.version = 0; this.needsUpdate = false; }
    dispose() {}
  }
  class SpriteMat extends Material { constructor(opts) { super(); this.map = opts.map; } }
  class Sprite extends Mesh {}
  class Group {
    constructor() { this.children = []; }
    add(...xs) { xs.forEach(x => { if (x) { x.parent = this; this.children.push(x); } }); }
    traverse(fn) { this.children.forEach(fn); }
  }
  const stats = { html: "" };
  const H = {
    THREE: {
      PlaneGeometry: class PlaneGeometry extends Geometry {
        constructor(w, a, b) { super(); this.parameters = { width: w, height: w, widthSegments: a, heightSegments: b }; this.type = "PlaneGeometry"; }
      },
      ShaderMaterial: class ShaderMaterial extends Material {
        constructor(o) { super(); Object.assign(this, o); }
      },
      DataTexture: class DataTexture extends Texture {
        constructor(data, w, h) { super({ data, width: w, height: h }); }
      },
      Texture, Mesh, Color: Object, DoubleSide: 2, RGBAFormat: 1023, FloatType: 1015,
      NearestFilter: 1003, ClampToEdgeWrapping: 1001
    },
    rn(g) { if (g) g.children.length = 0; },
    Je: new Group(),
    nt(sel) {
      if (sel === "#panelStats") return { set innerHTML(v) { stats.html = v; }, get innerHTML() { return stats.html; } };
      if (sel === "#play") return { textContent: "❚❚" };
      if (sel === "#stage") return { addEventListener() {}, removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
      return null;
    },
    vr(rows) { return rows.map(([k, v]) => `<div>${k}:${v}</div>`).join(""); },
    en() {},
    Ke: { cyan: 6547170, gold: 16107899, purple: 11115519, blue: 7055615, red: 16747917, green: 7853219 },
    MM() {}, bl() { return new Group(); }, St: Mesh, An: Geometry,
    dr: (c, o) => new StdMaterial({ color: c, opacity: o }),
    on: SphereGeo, _a: () => new Sprite(new SpriteMat({ map: new Texture(null) })),
    ci() {}, qf() {}, wl() {}, fi() {},
    Le: {},
    __stats: stats
  };
  return H;
}

const mockGL = makeMockGL2();
const hostSandbox = loadBrowserModule(ENGINE, { performance: { now: () => Date.now() } });
hostSandbox.__lab = { renderer: { getContext: () => mockGL }, runtime: null };
vm.runInNewContext(fs.readFileSync(SCENES, "utf8"), hostSandbox, { filename: SCENES });
const gpuScenes = hostSandbox.LabV3.gpuScenes;
const H = makeHostHelpers(mockGL);
const defined = gpuScenes.define(H);

test("define(H) returns exactly 3 Ai-compatible experiment definitions", () => {
  assert.ok(gpuScenes && typeof gpuScenes.define === "function");
  assert.equal(JSON.stringify(Object.keys(defined)), JSON.stringify(["heat", "wave", "schrodinger"]));
  for (const id of ["heat", "wave", "schrodinger"]) {
    const e = defined[id];
    for (const k of ["title", "en", "desc", "formulas", "insight", "params", "run"]) {
      assert.ok(e[k], id + " missing " + k);
    }
    assert.ok(Array.isArray(e.formulas) && e.formulas.length >= 3);
    assert.match(e.insight, /<strong>/);
    assert.equal(typeof e.run, "function");
    assert.equal(e.params.N.type, "select");
    assert.equal(JSON.stringify(e.params.N.options), JSON.stringify(["128", "256", "512"]));
  }
});

test("parameter coverage for physics controls", () => {
  assert.ok(defined.heat.params.alpha && defined.heat.params.scheme && defined.heat.params.bc && defined.heat.params.initial);
  assert.ok(defined.wave.params.c && defined.wave.params.damping && defined.wave.params.bc && defined.wave.params.initial);
  assert.ok(defined.schrodinger.params.hbar && defined.schrodinger.params.mass && defined.schrodinger.params.V0 && defined.schrodinger.params.slit && defined.schrodinger.params.barrier);
});

test("run() / update() / dispose() lifecycle for all 3 scenes", () => {
  for (const id of ["heat", "wave", "schrodinger"]) {
    H.Le = Object.fromEntries(Object.entries(defined[id].params).map(([k, p]) => [k, p.value ?? p.options[0]]));
    H.Le.N = "128";
    const rt = defined[id].run();
    assert.equal(typeof rt.update, "function", id + " missing update");
    assert.equal(typeof rt.dispose, "function", id + " missing dispose");
    assert.equal(rt.solver.backend, "webgl2");
    assert.equal(rt.mesh.geometry.type, "PlaneGeometry");
    assert.equal(rt.mesh.geometry.parameters.widthSegments, 128);
    for (let i = 0; i < 5; i++) rt.update(1 / 60, i / 60);
    assert.match(H.__stats.html, /webgl2/, id + " stats missing backend");
    assert.match(H.__stats.html, /128²/, id + " stats missing grid size");
    rt.dispose();
    assert.equal(rt.solver.destroyed, true, id + " solver not destroyed");
  }
});

test("CPU fallback drops resolution to 64² when WebGL is unavailable", () => {
  const noGLHost = loadBrowserModule(ENGINE, { performance: { now: () => Date.now() } });
  noGLHost.__lab = { renderer: null, runtime: null };
  vm.runInNewContext(fs.readFileSync(SCENES, "utf8"), noGLHost, { filename: SCENES });
  const H2 = makeHostHelpers(null);
  const defs = noGLHost.LabV3.gpuScenes.define(H2);
  for (const id of ["heat", "wave", "schrodinger"]) {
    H2.Le = { N: "512" };
    const rt = defs[id].run();
    assert.equal(rt.solver.backend, "cpu", id + " should fall back to CPU");
    assert.equal(rt.solver.N, 64, id + " CPU grid must be 64²");
    rt.update(1 / 60, 0.1);
    assert.match(H2.__stats.html, /cpu/);
    rt.dispose();
  }
});

console.log("\n" + passed + " checks completed" + (process.exitCode ? " — FAILURES PRESENT" : " — ALL GREEN"));
