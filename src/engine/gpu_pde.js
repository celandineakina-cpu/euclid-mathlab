/* ============================================================
   LabV3 · M4 GPU PDE Engine (engine/gpu_pde.js)
   Zero-dependency WebGL2 double-buffered FBO solver.
   Presets: heat | wave | schrodinger | reactionDiffusion

   Classic IIFE. Mounts window.LabV3.gpu. No ES import/export,
   no top-level throw, no load-time network requests.
   ============================================================ */
(function (global) {
  "use strict";

  var LabV3 = global.LabV3 = global.LabV3 || {};
  var G = {};

  /* ------------------------- tiny helpers ------------------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function cloneParams(p) { return Object.assign({}, p || {}); }
  function now() { return (global.performance && global.performance.now) ? global.performance.now() : Date.now(); }
  function isThenable(v) { return !!(v && typeof v.then === "function"); }
  function prng(seed) {
    var s = (seed | 0) || 1234567;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      return ((s >>> 0) / 4294967296);
    };
  }
  function halfToFloat(h) {
    var s = (h & 0x8000) ? -1 : 1;
    var e = (h >> 10) & 0x1f;
    var f = h & 0x3ff;
    if (e === 0) return s * Math.pow(2, -14) * (f / 1024);
    if (e === 31) return f ? NaN : s * Infinity;
    return s * Math.pow(2, e - 15) * (1 + f / 1024);
  }
  function turbo(t) {
    t = clamp(t, 0, 1);
    var r = clamp(1.5 * Math.abs(4 * t - 3) - 0.5, 0, 1);
    var g = clamp(1.5 * Math.abs(4 * t - 2) - 0.5, 0, 1);
    var b = clamp(1.5 * Math.abs(4 * t - 1) - 0.5, 0, 1);
    // blend toward a calm cyan/indigo scientific palette
    return [0.12 + 0.88 * r, 0.20 + 0.72 * g, 0.34 + 0.62 * b];
  }
  function diverging(t) {
    t = clamp(t, 0, 1);
    if (t < 0.5) {
      var a = t * 2;
      return [0.10 + 0.05 * a, 0.22 + 0.62 * a, 0.45 + 0.48 * a];
    }
    var b = (t - 0.5) * 2;
    return [0.15 + 0.82 * b, 0.84 - 0.36 * b, 0.93 - 0.76 * b];
  }

  /* ------------------------- GLSL ES 3.00 sources ------------------------- */
  var VS3 = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  var VS1 = `attribute vec2 aPos;
varying vec2 vUv;
void main(){
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  var COMMON3 = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uState;
uniform sampler2D uRhs;
uniform vec2 uTexel;
uniform float uDt;
uniform float uTime;
uniform vec4 uP0;
uniform vec4 uP1;
uniform vec3 uEnc;
uniform vec3 uBrush;
uniform float uBrushRad;
uniform int uMode;
uniform float uBC;

vec4 dec(vec4 c){ return (c - vec4(uEnc.y)) / max(uEnc.x, 1e-5); }
vec4 enc(vec4 v){
  vec4 e = v * uEnc.x + uEnc.y;
  return uEnc.z > 0.5 ? clamp(e, 0.0, 1.0) : e;
}
vec2 sat(vec2 uv){ return clamp(uv, vec2(0.0), vec2(1.0)); }
vec4 S(vec2 uv){ return dec(texture(uState, sat(uv))); }
vec4 R(vec2 uv){ return dec(texture(uRhs, sat(uv))); }
vec4 LAP(vec2 uv){
  return S(uv + vec2(uTexel.x, 0.0)) + S(uv - vec2(uTexel.x, 0.0))
       + S(uv + vec2(0.0, uTexel.y)) + S(uv - vec2(0.0, uTexel.y))
       - 4.0 * S(uv);
}
float bmask(){
  float e = uTexel.x * 1.5;
  return smoothstep(0.0, e, vUv.x) * smoothstep(0.0, e, 1.0 - vUv.x)
       * smoothstep(0.0, e, vUv.y) * smoothstep(0.0, e, 1.0 - vUv.y);
}
float brushGauss(){
  if(uBrush.z == 0.0) return 0.0;
  vec2 d = vUv - uBrush.xy;
  return exp(-dot(d, d) / max(uBrushRad * uBrushRad, 1e-6));
}
`;

  var FS_HEAT = COMMON3 + `
void main(){
  float u = S(vUv).r;
  float lam = uP0.z;
  float outU;
  if(uMode == 0){
    // explicit FTCS: u^{n+1} = u^n + lambda * Delta u
    outU = u + lam * LAP(vUv).r;
  } else if(uMode == 1){
    // implicit RHS snapshot u0 (+ optional Gaussian source)
    outU = u + uBrush.z * brushGauss();
  } else {
    // implicit backward Euler, Jacobi iteration: (I - lam L) u = u0
    float nsum = S(vUv + vec2(uTexel.x, 0.0)).r + S(vUv - vec2(uTexel.x, 0.0)).r
               + S(vUv + vec2(0.0, uTexel.y)).r + S(vUv - vec2(0.0, uTexel.y)).r;
    outU = (R(vUv).r + lam * nsum) / (1.0 + 4.0 * lam);
  }
  if(uBC > 0.5) outU *= bmask();
  fragColor = enc(vec4(clamp(outU, -3.5, 3.5), 0.0, 0.0, 1.0));
}`;

  var FS_WAVE = COMMON3 + `
void main(){
  vec4 s = S(vUv);
  float u = s.r;
  float v = s.g;               // velocity
  float c2 = uP0.x;            // (c * dt / dx)^2
  float damp = uP0.y;
  float absorb = uP0.z;
  float vn = v + c2 * LAP(vUv).r - damp * v;
  float un = u + vn;
  float g = brushGauss();
  un += uBrush.z * g;
  vn += uBrush.z * g * 0.6;
  if(absorb > 0.001){
    float d = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float layer = 1.0 - smoothstep(0.0, 0.09, d);
    vn *= (1.0 - absorb * layer);
    un *= (1.0 - absorb * layer * 0.35);
  }
  if(uBC > 0.5){ un *= bmask(); vn *= bmask(); }
  fragColor = enc(vec4(clamp(un, -3.5, 3.5), clamp(vn, -3.5, 3.5), 0.0, 1.0));
}`;

  var FS_SCHRODINGER = COMMON3 + `
vec2 cmul(vec2 a, vec2 b){ return vec2(a.x*b.x - a.y*b.y, a.x*b.y + a.y*b.x); }
vec2 cdiv(vec2 a, vec2 b){
  float d = max(dot(b, b), 1e-8);
  return vec2(a.x*b.x + a.y*b.y, a.y*b.x - a.x*b.y) / d;
}
float potential(vec2 uv){
  // uP0.x=V0, uP0.y=slitWidth, uP0.z=barrierX, uP0.w=kind(0 double,1 single,2 free)
  if(uP0.w > 1.5) return 0.0;
  if(abs(uv.x - uP0.z) > 0.018) return 0.0;
  if(uP0.w > 0.5) return uP0.x;
  float halfSlit = uP0.y * 0.5;
  if(abs(uv.y - 0.36) < halfSlit || abs(uv.y - 0.64) < halfSlit) return 0.0;
  return uP0.x;
}
void main(){
  vec2 psi = S(vUv).rg;
  float V = potential(vUv);
  float kcoef = uP1.x;         // hbar^2 / (2 m) in grid units
  float a = uP1.y;             // dt / (2 hbar)
  float ak = uP1.z;            // a * kcoef
  float sponge = uP1.w;
  vec2 outPsi;
  if(uMode == 0){
    // absorbing sponge applied once per substep (not per Jacobi sweep)
    if(sponge > 0.001){
      float d = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      psi *= (1.0 - sponge * (1.0 - smoothstep(0.0, 0.08, d)));
    }
    // b = psi - i*a*H*psi, H = -kcoef*L + V
    vec2 Hpsi = -kcoef * LAP(vUv).rg + V * psi;
    outPsi = psi + vec2(a * Hpsi.y, -a * Hpsi.x);
  } else if(uMode == 1){
    outPsi = psi;
  } else {
    // Crank-Nicolson (Cayley) Jacobi iteration, unitary & unconditionally stable
    vec2 b = R(vUv).rg;
    vec2 sum = S(vUv + vec2(uTexel.x, 0.0)).rg + S(vUv - vec2(uTexel.x, 0.0)).rg
             + S(vUv + vec2(0.0, uTexel.y)).rg + S(vUv - vec2(0.0, uTexel.y)).rg;
    vec2 rhs = b + vec2(-ak * sum.y, ak * sum.x);
    vec2 den = vec2(1.0, a * (4.0 * kcoef + V));
    outPsi = cdiv(rhs, den);
  }
  fragColor = enc(vec4(clamp(outPsi, -1.9, 1.9), 0.0, 1.0));
}`;

  var FS_RD = COMMON3 + `
void main(){
  vec4 s = S(vUv);
  float u = s.r;
  float v = s.g;
  vec2 l = LAP(vUv).rg;
  float Du = uP0.x, Dv = uP0.y, F = uP0.z, k = uP0.w;
  float uvv = u * v * v;
  float un = u + uDt * (Du * l.r - uvv + F * (1.0 - u));
  float vn = v + uDt * (Dv * l.g + uvv - (F + k) * v);
  float g = brushGauss();
  un = clamp(un + uBrush.z * g * 0.4, 0.0, 1.0);
  vn = clamp(vn + uBrush.z * g, 0.0, 1.0);
  fragColor = enc(vec4(un, vn, 0.0, 1.0));
}`;

  var FS_COPY = COMMON3 + `
void main(){ fragColor = enc(S(vUv)); }`;

  var FS_SAMPLE = COMMON3 + `
// Downsample / display: computes display channel and packs into rgb
void main(){
  vec4 s = S(vUv);
  float val = uP0.w < 0.5 ? s.r
            : (uP0.w < 1.5 ? s.r
            : (uP0.w < 2.5 ? dot(s.rg, s.rg) : s.g));
  fragColor = vec4(clamp(val, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

  var FS_DISPLAY = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform vec4 uP0;
uniform float uDiv;
uniform float uMode;

vec3 palette(float t){
  t = clamp(t, 0.0, 1.0);
  vec3 a = vec3(0.06, 0.11, 0.24);
  vec3 b = vec3(0.08, 0.62, 0.78);
  vec3 c = vec3(0.98, 0.74, 0.22);
  vec3 d = vec3(0.99, 0.30, 0.28);
  if(t < 0.38) return mix(a, b, t / 0.38);
  if(t < 0.74) return mix(b, c, (t - 0.38) / 0.36);
  return mix(c, d, (t - 0.74) / 0.26);
}
void main(){
  vec4 s = texture(uSrc, vUv);
  float val = uMode < 0.5 ? s.r : dot(s.rg, s.rg);
  float t = clamp(val / max(uDiv, 1e-5), 0.0, 1.0);
  fragColor = vec4(palette(t), 1.0);
}`;

  var SHADER_BODIES = {
    heat: FS_HEAT,
    wave: FS_WAVE,
    schrodinger: FS_SCHRODINGER,
    reactionDiffusion: FS_RD
  };

  function toGLSL1(src) {
    return src
      .replace(/^#version 300 es\s*/m, "")
      .replace(/^precision highp sampler2D;\s*/m, "")
      .replace(/^in vec2 vUv;/m, "varying vec2 vUv;")
      .replace(/^out vec4 fragColor;/m, "")
      .replace(/^layout\(location=0\) in vec2 aPos;/m, "attribute vec2 aPos;")
      .replace(/\bfragColor\b/g, "gl_FragColor")
      .replace(/\btexture\(/g, "texture2D(");
  }

  /* ------------------------- GL capability probing ------------------------- */
  function isWebGL2(gl) {
    if (!gl) return false;
    if (typeof global.WebGL2RenderingContext !== "undefined" && gl instanceof global.WebGL2RenderingContext) return true;
    try { return String(gl.getParameter(gl.VERSION)).indexOf("WebGL 2") >= 0; } catch (e) { return false; }
  }

  function probeRenderable(gl, internalFormat, format, type) {
    var tex = null, fbo = null, ok = false;
    try {
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
      fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    } catch (e) { ok = false; }
    try {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      if (fbo) gl.deleteFramebuffer(fbo);
      if (tex) gl.deleteTexture(tex);
    } catch (e) {}
    return ok;
  }

  function pickFormat(gl) {
    var webgl2 = isWebGL2(gl);
    if (webgl2) {
      var extFloat = gl.getExtension("EXT_color_buffer_float");
      var extHalf = gl.getExtension("EXT_color_buffer_half_float");
      var cands = [];
      if (extFloat) cands.push({ name: "RGBA32F", internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT, bytes: 4, float: true });
      if (extFloat || extHalf) cands.push({ name: "RGBA16F", internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, bytes: 2, float: true });
      cands.push({ name: "RGBA8", internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, bytes: 1, float: false });
      for (var i = 0; i < cands.length; i++) {
        if (probeRenderable(gl, cands[i].internal, cands[i].format, cands[i].type)) return cands[i];
      }
      return null;
    }
    // WebGL1: optional float/half-float color attachments, else encoded RGBA8
    var ef = gl.getExtension("OES_texture_float") && gl.getExtension("WEBGL_color_buffer_float");
    if (ef && probeRenderable(gl, gl.RGBA, gl.RGBA, gl.FLOAT)) {
      return { name: "RGBA32F", internal: gl.RGBA, format: gl.RGBA, type: gl.FLOAT, bytes: 4, float: true };
    }
    var eh = gl.getExtension("OES_texture_half_float") && gl.getExtension("EXT_color_buffer_half_float");
    if (eh) {
      var ht = gl.getExtension("OES_texture_half_float").HALF_FLOAT_OES;
      if (probeRenderable(gl, gl.RGBA, gl.RGBA, ht)) {
        return { name: "RGBA16F", internal: gl.RGBA, format: gl.RGBA, type: ht, bytes: 2, float: true };
      }
    }
    if (probeRenderable(gl, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE)) {
      return { name: "RGBA8", internal: gl.RGBA, format: gl.RGBA, type: gl.UNSIGNED_BYTE, bytes: 1, float: false };
    }
    return null;
  }

  function encodingFor(format, preset) {
    if (format.float) return [1, 0];
    if (preset === "reactionDiffusion") return [1, 0];
    if (preset === "wave") return [0.125, 0.5];
    if (preset === "schrodinger") return [0.25, 0.5];
    return [0.25, 0.5];
  }

  function obtainGL(opts) {
    var gl = null, owned = false;
    try {
      if (opts.gl) gl = opts.gl;
      if (!gl && opts.renderer && opts.renderer.getContext) gl = opts.renderer.getContext();
      if (!gl && global.__lab && global.__lab.renderer && global.__lab.renderer.getContext) {
        gl = global.__lab.renderer.getContext();
      }
      if (!gl && typeof global.document !== "undefined" && global.document.createElement) {
        var canvas = opts.canvas || global.document.createElement("canvas");
        canvas.width = 16; canvas.height = 16;
        try {
          gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: !!opts.canvas, powerPreference: "high-performance" });
        } catch (e) {}
        if (!gl) {
          try { gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: !!opts.canvas }); } catch (e) {}
        }
        if (gl) owned = true;
      }
    } catch (e) {}
    return { gl: gl, owned: owned };
  }

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error("GLSL compile failed: " + log);
    }
    return sh;
  }
  function linkProgram(gl, vs, fs) {
    var p = gl.createProgram();
    var a = compileShader(gl, gl.VERTEX_SHADER, vs);
    var b = compileShader(gl, gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, a);
    gl.attachShader(p, b);
    gl.linkProgram(p);
    gl.deleteShader(a);
    gl.deleteShader(b);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      var log = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error("GLSL link failed: " + log);
    }
    return p;
  }

  /* ------------------------- GPU solver ------------------------- */
  var uniformNames = ["uState", "uRhs", "uTexel", "uDt", "uTime", "uP0", "uP1", "uEnc", "uBrush", "uBrushRad", "uMode", "uBC"];

  class GPUSolver {
    constructor(opts) {
      this.opts = opts || {};
      this.backend = isWebGL2(this.opts.gl) ? "webgl2" : "webgl1";
      this.gl = this.opts.gl;
      this.ownedGL = !!this.opts.ownedGL;
      this.canvas = this.gl ? this.gl.canvas : null;
      this.glossy = this.backend === "webgl2";
      this.format = this.opts.format;
      this.preset = "heat";
      this.N = 0;
      this.programs = {};
      this.uniforms = {};
      this.slots = [];       // 3 ping-pong / rhs textures + FBOs
      this.read = 0;
      this.write = 1;
      this.rhs = 2;
      this.downTex = null;
      this.downFbo = null;
      this.downSize = 0;
      this.quadVao = null;
      this.quadVbo = null;
      this.params = {};
      this.enc = [1, 0];
      this.encClamp = 0;
      this.brush = [0, 0, 0, 0.04];
      this.dirty = true;
      this.destroyed = false;
      this.lost = false;
      this.fps = 60;
      this.passMs = 0;
      this.substeps = 0;
      this.lastTime = now();
      this._fieldCache = null;
      this._displayProgram = null;
      this._displayUniforms = null;

      this._onLost = (e) => {
        if (e && e.preventDefault) e.preventDefault();
        this.lost = true;
        if (this.opts.onContextLost) this.opts.onContextLost(e);
      };
      this._onRestored = (e) => {
        this.lost = false;
        try {
          this._buildPrograms();
          this._buildQuad();
          var N = this.N, p = this.params, preset = this.preset;
          this.N = 0;
          this._allocSlots(N);
          this.init(preset, N, p);
          if (this.opts.onContextRestored) this.opts.onContextRestored(e);
        } catch (err) {
          this.lost = true;
          if (this.opts.onError) this.opts.onError(err);
        }
      };
      if (this.canvas && this.canvas.addEventListener) {
        this.canvas.addEventListener("webglcontextlost", this._onLost, false);
        this.canvas.addEventListener("webglcontextrestored", this._onRestored, false);
      }
      this._buildPrograms();
      this._buildQuad();
    }

    _buildPrograms() {
      var gl = this.gl;
      var vs = this.glossy ? VS3 : VS1;
      this.programs = {};
      this.uniforms = {};
      var keys = Object.keys(SHADER_BODIES).concat(["copy", "sample"]);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var body = k === "copy" ? FS_COPY : (k === "sample" ? FS_SAMPLE : SHADER_BODIES[k]);
        var src = this.glossy ? body : toGLSL1(body);
        var prog = linkProgram(gl, vs, src);
        this.programs[k] = prog;
        var u = {};
        for (var j = 0; j < uniformNames.length; j++) u[uniformNames[j]] = gl.getUniformLocation(prog, uniformNames[j]);
        this.uniforms[k] = u;
      }
      var dv = this.glossy ? VS3 : VS1;
      var df = this.glossy ? FS_DISPLAY : toGLSL1(FS_DISPLAY);
      this._displayProgram = linkProgram(gl, dv, df);
      this._displayUniforms = {
        uSrc: gl.getUniformLocation(this._displayProgram, "uSrc"),
        uTexel: gl.getUniformLocation(this._displayProgram, "uTexel"),
        uP0: gl.getUniformLocation(this._displayProgram, "uP0"),
        uDiv: gl.getUniformLocation(this._displayProgram, "uDiv"),
        uMode: gl.getUniformLocation(this._displayProgram, "uMode")
      };
    }

    _buildQuad() {
      var gl = this.gl;
      if (this.quadVbo) gl.deleteBuffer(this.quadVbo);
      if (this.quadVao && this.glossy) gl.deleteVertexArray(this.quadVao);
      this.quadVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      if (this.glossy) {
        this.quadVao = gl.createVertexArray();
        gl.bindVertexArray(this.quadVao);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }

    _allocSlots(N) {
      this._freeSlots();
      var gl = this.gl, f = this.format;
      for (var i = 0; i < 3; i++) {
        var tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, f.internal, N, N, 0, f.format, f.type, null);
        var fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        this.slots.push({ tex: tex, fbo: fbo });
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      this.N = N;
      this.read = 0; this.write = 1; this.rhs = 2;
    }

    _freeSlots() {
      var gl = this.gl;
      for (var i = 0; i < this.slots.length; i++) {
        if (this.slots[i].fbo) gl.deleteFramebuffer(this.slots[i].fbo);
        if (this.slots[i].tex) gl.deleteTexture(this.slots[i].tex);
      }
      this.slots = [];
      if (this.downFbo) gl.deleteFramebuffer(this.downFbo);
      if (this.downTex) gl.deleteTexture(this.downTex);
      this.downFbo = null; this.downTex = null; this.downSize = 0;
      if (this._threeWrappers) {
        for (var k = 0; k < this._threeWrappers.length; k++) {
          if (this._threeWrappers[k] && this._threeWrappers[k].dispose) this._threeWrappers[k].dispose();
        }
      }
      this._threeWrappers = null;
      this._sharedThree = null;
      this.N = 0;
    }

    _saveState() {
      var gl = this.gl;
      var st = {
        fbo: gl.getParameter(gl.FRAMEBUFFER_BINDING),
        prog: gl.getParameter(gl.CURRENT_PROGRAM),
        buf: gl.getParameter(gl.ARRAY_BUFFER_BINDING),
        tex: gl.getParameter(gl.TEXTURE_BINDING_2D),
        vp: gl.getParameter(gl.VIEWPORT),
        blend: gl.isEnabled(gl.BLEND),
        depth: gl.isEnabled(gl.DEPTH_TEST),
        scissor: gl.isEnabled(gl.SCISSOR_TEST)
      };
      if (this.glossy) st.vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
      return st;
    }
    _restoreState(st) {
      var gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, st.fbo);
      if (st.prog && typeof gl.isProgram === "function" && gl.isProgram(st.prog)) gl.useProgram(st.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, st.buf);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, st.tex);
      gl.viewport(st.vp[0], st.vp[1], st.vp[2], st.vp[3]);
      if (st.blend) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
      if (st.depth) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
      if (st.scissor) gl.enable(gl.SCISSOR_TEST); else gl.disable(gl.SCISSOR_TEST);
      if (this.glossy && st.vao !== undefined) gl.bindVertexArray(st.vao);
    }

    _bindQuad(prog) {
      var gl = this.gl;
      gl.useProgram(prog);
      if (this.glossy) {
        gl.bindVertexArray(this.quadVao);
      } else {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
        var loc = gl.getAttribLocation(prog, "aPos");
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      }
    }

    _pass(key, targetSlot, stateSlot, rhsSlot, setup) {
      var gl = this.gl;
      var prog = this.programs[key];
      var u = this.uniforms[key];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.slots[targetSlot].fbo);
      gl.viewport(0, 0, this.N, this.N);
      this._bindQuad(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.slots[stateSlot].tex);
      gl.uniform1i(u.uState, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.slots[rhsSlot === undefined ? stateSlot : rhsSlot].tex);
      gl.uniform1i(u.uRhs, 1);
      gl.uniform2f(u.uTexel, 1 / this.N, 1 / this.N);
      gl.uniform3f(u.uEnc, this.enc[0], this.enc[1], this.encClamp);
      gl.uniform3f(u.uBrush, this.brush[0], this.brush[1], this.brush[2]);
      gl.uniform1f(u.uBrushRad, this.brush[3]);
      if (setup) setup(u);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    _swap() { var t = this.read; this.read = this.write; this.write = t; }

    init(preset, N, params) {
      if (this.destroyed) return;
      var legal = ["heat", "wave", "schrodinger", "reactionDiffusion"];
      this.preset = legal.indexOf(preset) >= 0 ? preset : "heat";
      N = [64, 128, 256, 512].indexOf(+N) >= 0 ? +N : 256;
      this.params = Object.assign({}, this.opts.params || {}, params || {});
      this.enc = encodingFor(this.format, this.preset);
      this.encClamp = this.format.float ? 0 : 1;
      if (this.N !== N) this._allocSlots(N);

      var data = this._initialState(this.preset, N, this.params);
      var gl = this.gl, f = this.format, enc = this.enc;
      var upload = f.type === gl.FLOAT ? data : new Uint8Array(data.length);
      if (f.type !== gl.FLOAT) {
        for (var i = 0; i < data.length; i++) {
          // store vec4 channels with per-channel scale/bias
          var c = i % 4;
          var sc = c < 2 ? enc[0] : 1;
          var bs = c < 2 ? enc[1] : (c === 3 ? 1 : 0);
          upload[i] = Math.round(clamp(data[i] * sc + bs, 0, 1) * 255);
        }
      }
      var st = this._saveState();
      try {
        for (var k = 0; k < 3; k++) {
          gl.bindTexture(gl.TEXTURE_2D, this.slots[k].tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, f.internal, N, N, 0, f.format, f.type, upload);
        }
      } finally { this._restoreState(st); }
      this.brush = [0, 0, 0, 0.04];
      this.substeps = 0;
      this.dirty = true;
      this._fieldCache = null;
      return this;
    }

    _initialState(preset, N, p) {
      var len = N * N * 4;
      var data = new Float32Array(len);
      var variant = p.initial || p.preset || "default";
      var rnd = prng(20261231);
      for (var j = 0; j < N; j++) {
        var y = (j + 0.5) / N;
        for (var i = 0; i < N; i++) {
          var x = (i + 0.5) / N;
          var o = (j * N + i) * 4;
          if (preset === "heat") {
            var u = 0;
            var sig = 0.06;
            if (variant.indexOf("双热点") >= 0 || variant === "two") {
              u = Math.exp(-((x - 0.34) ** 2 + (y - 0.5) ** 2) / (2 * sig * sig))
                + Math.exp(-((x - 0.66) ** 2 + (y - 0.5) ** 2) / (2 * sig * sig));
            } else if (variant.indexOf("环") >= 0 || variant === "ring") {
              var rad = Math.hypot(x - 0.5, y - 0.5);
              u = Math.exp(-((rad - 0.24) ** 2) / (2 * 0.028 * 0.028));
            } else if (variant.indexOf("阶跃") >= 0 || variant === "step") {
              u = x < 0.35 ? 1 : 0;
            } else {
              u = Math.exp(-((x - 0.5) ** 2 + (y - 0.5) ** 2) / (2 * sig * sig));
            }
            data[o] = u; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 1;
          } else if (preset === "wave") {
            var amp = 0;
            var s2 = 0.045;
            if (variant.indexOf("双源") >= 0 || variant === "two") {
              amp = Math.exp(-((x - 0.35) ** 2 + (y - 0.5) ** 2) / (2 * s2 * s2))
                  - Math.exp(-((x - 0.65) ** 2 + (y - 0.5) ** 2) / (2 * s2 * s2));
            } else if (variant.indexOf("驻波") >= 0 || variant === "standing") {
              amp = 0.7 * Math.sin(3 * Math.PI * x) * Math.sin(3 * Math.PI * y);
            } else {
              amp = Math.exp(-((x - 0.5) ** 2 + (y - 0.5) ** 2) / (2 * s2 * s2));
            }
            data[o] = amp; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 1;
          } else if (preset === "schrodinger") {
            var x0 = 0.22, y0 = 0.5, sigma = 0.055;
            var K = +(p.k0 || 150);
            var env = Math.exp(-((x - x0) ** 2 + (y - y0) ** 2) / (2 * sigma * sigma));
            var ph = K * (x - x0);
            data[o] = env * Math.cos(ph);
            data[o + 1] = env * Math.sin(ph);
            data[o + 2] = 0; data[o + 3] = 1;
          } else {
            // Gray-Scott
            var uu = 1, vv = 0;
            var mode = variant.indexOf("条纹") >= 0 ? "stripes" : (variant.indexOf("珊瑚") >= 0 ? "coral" : "spots");
            var cx = x - 0.5, cy = y - 0.5;
            var rad2 = cx * cx + cy * cy;
            if (mode === "stripes") {
              if (Math.abs(x - 0.5) < 0.14 && Math.abs(y - 0.5) < 0.28 && rnd() < 0.6) vv = 0.9;
            } else if (mode === "coral") {
              if (rad2 < 0.08 && Math.sin(22 * x) * Math.cos(22 * y) > 0.1) vv = 0.85;
            } else {
              if (rad2 < 0.0085 || (Math.hypot(x - 0.36, y - 0.42) < 0.022) || (Math.hypot(x - 0.64, y - 0.58) < 0.022)) {
                vv = 0.85 + 0.15 * rnd();
              }
            }
            data[o] = uu; data[o + 1] = vv; data[o + 2] = 0; data[o + 3] = 1;
          }
        }
      }
      return data;
    }

    setBrush(u, v, amp, radius) {
      this.brush = [clamp(u, 0, 1), clamp(v, 0, 1), amp || 0, radius || 0.04];
      return this;
    }

    _stepParams(dt, substeps) {
      var p = this.params, preset = this.preset, N = this.N;
      dt = clamp(+dt || 1 / 60, 0.0001, 0.1);
      var p0 = [0, 0, 0, 0], p1 = [0, 0, 0, 0], mode = 0, iters = 1;
      var bc = p.bc === "Dirichlet" || p.bc === "恒温 Dirichlet" ? 1 : 0;
      var uDt = 1;
      if (preset === "heat") {
        var alpha = +p.alpha || 0.1;
        var implicit = (p.scheme === "隐式 implicit" || p.scheme === "implicit" || p.scheme === "隐式");
        // grid-unit diffusion number, scale chosen for clear visual evolution at any N
        var total = clamp(alpha * 4.0 * (dt * 60), 0.02, 20);
        if (implicit) {
          substeps = clamp(Math.round(+substeps || 3), 1, 12);
          p0 = [alpha, 1, total / substeps, 0];
          mode = 1; iters = 8;
        } else {
          substeps = clamp(Math.round(+substeps || 1), 1, 24);
          var lam = total / substeps;
          if (lam > 0.235) { substeps = Math.min(24, Math.ceil(total / 0.235)); lam = total / substeps; }
          p0 = [alpha, 0, Math.min(lam, 0.235), 0];
          mode = 0; iters = 1;
        }
      } else if (preset === "wave") {
        var c = +p.c || 0.8;
        var damp = p.damping !== undefined ? +p.damping : 0.006;
        var absorb = (p.bc === "吸收 absorbing" || p.bc === "absorbing") ? 0.22 : 0;
        substeps = clamp(Math.round(+substeps || 3), 1, 12);
        var r = Math.min(0.68, c * 0.62 / Math.sqrt(substeps) + 0.28);
        p0 = [r * r, damp / substeps, absorb, 0];
      } else if (preset === "schrodinger") {
        var hbar = +p.hbar || 1.0;
        var mass = +p.mass || 1.0;
        var V0 = p.V0 !== undefined ? +p.V0 : 0.30;
        var slit = +p.slit || 0.08;
        var bkind = p.barrier === "单势垒" ? 1 : (p.barrier === "自由空间" ? 2 : 0);
        substeps = clamp(Math.round(+substeps || 2), 1, 8);
        var kcoef = (hbar * hbar) / (2 * mass);
        var tau = 0.32;
        p0 = [V0, slit, 0.50, bkind];
        p1 = [kcoef, tau / (2 * hbar), (tau / (2 * hbar)) * kcoef, 0.035];
        iters = 10;
      } else {
        var F = p.F !== undefined ? +p.F : 0.037;
        var k = p.k !== undefined ? +p.k : 0.06;
        var Du = p.Du !== undefined ? +p.Du : 0.20;
        var Dv = p.Dv !== undefined ? +p.Dv : 0.10;
        substeps = clamp(Math.round(+substeps || 4), 1, 16);
        uDt = 1.0;
        p0 = [Du, Dv, F, k];
      }
      return { dt: dt, substeps: substeps, p0: p0, p1: p1, mode: mode, iters: iters, bc: bc, uDt: uDt };
    }

    step(dt, substeps) {
      if (this.destroyed || this.lost || !this.N) return this;
      var t0 = now();
      var cfg = this._stepParams(dt, substeps);
      var gl = this.gl, preset = this.preset;
      var st = this._saveState();
      try {
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.SCISSOR_TEST);
        var passName = preset === "reactionDiffusion" ? "reactionDiffusion" : preset;
        for (var s = 0; s < cfg.substeps; s++) {
          var brush = s === 0 ? this.brush : [0, 0, 0, this.brush[3]];
          var setup = (u) => {
            gl.uniform1f(u.uDt, cfg.uDt);
            gl.uniform1f(u.uTime, now() * 0.001);
            gl.uniform4f(u.uP0, cfg.p0[0], cfg.p0[1], cfg.p0[2], cfg.p0[3]);
            gl.uniform4f(u.uP1, cfg.p1[0], cfg.p1[1], cfg.p1[2], cfg.p1[3]);
            gl.uniform3f(u.uBrush, brush[0], brush[1], brush[2]);
            gl.uniform1f(u.uBC, cfg.bc);
          };
          if (preset === "heat" && cfg.mode === 1) {
            // copy u0 + source into rhs
            this._pass("heat", this.rhs, this.read, this.read, (u) => { gl.uniform1i(u.uMode, 1); setup(u); });
            for (var k = 0; k < cfg.iters; k++) {
              this._pass("heat", this.write, this.read, this.rhs, (u) => { gl.uniform1i(u.uMode, 2); setup(u); });
              this._swap();
            }
          } else if (preset === "schrodinger") {
            // rhs <- b = psi - i*a*H*psi
            this._pass("schrodinger", this.rhs, this.read, this.read, (u) => { gl.uniform1i(u.uMode, 0); setup(u); });
            // work copy <- psi_old
            this._pass("copy", this.write, this.read, this.read, (u) => { gl.uniform1i(u.uMode, 1); setup(u); });
            this._swap();
            for (var q = 0; q < cfg.iters; q++) {
              this._pass("schrodinger", this.write, this.read, this.rhs, (u) => { gl.uniform1i(u.uMode, 2); setup(u); });
              this._swap();
            }
          } else {
            this._pass(passName, this.write, this.read, this.read, (u) => { gl.uniform1i(u.uMode, cfg.mode); setup(u); });
            this._swap();
          }
        }
      } finally { this._restoreState(st); }
      this.brush[2] = 0; // one-shot excitation
      this.substeps = cfg.substeps;
      this.dirty = true;
      this._fieldCache = null;
      var ms = now() - t0;
      this.passMs = this.passMs * 0.85 + ms * 0.15;
      var t1 = now();
      var inst = 1000 / Math.max(t1 - this.lastTime, 1);
      this.fps = this.fps * 0.9 + Math.min(inst, 240) * 0.1;
      this.lastTime = t1;
      return this;
    }

    _readPixelsRaw(size, target) {
      var gl = this.gl, f = this.format;
      var out = target || (f.type === gl.FLOAT ? new Float32Array(size * size * 4)
        : (f.name === "RGBA16F" ? new Uint16Array(size * size * 4) : new Uint8Array(size * size * 4)));
      var readType = f.type;
      gl.readPixels(0, 0, size, size, gl.RGBA, readType, out);
      var err = gl.getError();
      if (err && f.name === "RGBA16F") {
        // some drivers only allow UNSIGNED_BYTE readback from half-float FBOs
        var bytes = new Uint8Array(size * size * 4);
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        var scaled = new Float32Array(size * size * 4);
        for (var i = 0; i < bytes.length; i++) scaled[i] = bytes[i] / 255;
        return scaled;
      }
      if (f.type === gl.UNSIGNED_BYTE) {
        var fl = new Float32Array(size * size * 4);
        for (var j = 0; j < fl.length; j++) fl[j] = out[j] / 255;
        return fl;
      }
      if (f.name === "RGBA16F") {
        var half = new Float32Array(size * size * 4);
        for (var m = 0; m < half.length; m++) half[m] = halfToFloat(out[m]);
        return half;
      }
      return out;
    }

    _decodeScalars(raw, size) {
      var out = new Float32Array(size * size);
      var enc = this.enc, preset = this.preset;
      for (var i = 0; i < size * size; i++) {
        var o = i * 4;
        var a = (raw[o] - enc[1]) / enc[0];
        var b = (raw[o + 1] - (preset === "reactionDiffusion" ? 0 : enc[1])) / (preset === "reactionDiffusion" ? 1 : enc[0]);
        out[i] = preset === "schrodinger" ? (a * a + b * b) : (preset === "reactionDiffusion" ? b : a);
      }
      return out;
    }

    field() {
      if (this.destroyed || this.lost || !this.N) return new Float32Array(0);
      if (this._fieldCache) return this._fieldCache;
      var N = this.N, gl = this.gl;
      var st = this._saveState();
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.slots[this.read].fbo);
        this._fieldCache = this._decodeScalars(this._readPixelsRaw(N), N);
      } finally { this._restoreState(st); }
      return this._fieldCache;
    }

    // Cheap GPU downsample + small readback: at most size^2 pixels leave the GPU
    readGrid(size) {
      if (this.destroyed || this.lost || !this.N) return new Float32Array(0);
      size = clamp(Math.round(size || 64), 2, this.N);
      var gl = this.gl;
      if (this.downSize !== size) {
        if (this.downFbo) gl.deleteFramebuffer(this.downFbo);
        if (this.downTex) gl.deleteTexture(this.downTex);
        var tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, this.format.internal, size, size, 0, this.format.format, this.format.type, null);
        var fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        this.downTex = tex; this.downFbo = fbo; this.downSize = size;
      }
      var st = this._saveState();
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.downFbo);
        gl.viewport(0, 0, size, size);
        var prog = this.programs.sample, u = this.uniforms.sample;
        this._bindQuad(prog);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.slots[this.read].tex);
        gl.uniform1i(u.uState, 0);
        gl.uniform2f(u.uTexel, 1 / this.N, 1 / this.N);
        gl.uniform3f(u.uEnc, this.enc[0], this.enc[1], this.encClamp);
        gl.uniform4f(u.uP0, 0, 0, 0, this.preset === "schrodinger" ? 2 : (this.preset === "reactionDiffusion" ? 3 : 0));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        // FS_SAMPLE writes the display scalar clamped to [0,1] (no enc bias applied)
        var raw = this._readPixelsRaw(size);
        var out = new Float32Array(size * size);
        for (var i = 0; i < out.length; i++) out[i] = clamp(raw[i * 4], 0, 4);
        return out;
      } finally { this._restoreState(st); }
    }

    texture() {
      if (this.destroyed || !this.N) return null;
      var self = this;
      var slot = this.slots[this.read];
      return {
        isSolverTexture: true,
        glTexture: slot.tex,
        framebuffer: slot.fbo,
        gl: this.gl,
        width: this.N,
        height: this.N,
        format: this.format.name,
        encoding: this.enc.slice(),
        preset: this.preset,
        bind: function (unit) {
          self.gl.activeTexture(self.gl.TEXTURE0 + (unit || 0));
          self.gl.bindTexture(self.gl.TEXTURE_2D, self.slots[self.read].tex);
          return self.slots[self.read].tex;
        },
        threeTexture: function (THREE, renderer) { return self._threeTexture(THREE, renderer); }
      };
    }

    // Create one lightweight THREE.Texture wrapper per ping-pong slot so the
    // renderer can bind our native WebGLTexture without ever uploading pixels.
    _threeTexture(THREE, renderer) {
      var T = THREE || (LabV3.gpu._THREE && LabV3.gpu._THREE.Texture);
      if (!T || !this.slots.length) return null;
      var idx = this.read;
      if (this._threeWrappers && this._threeWrappers[idx]) {
        var w = this._threeWrappers[idx];
        if (renderer && renderer.properties) {
          var props = renderer.properties.get(w);
          props.__webglTexture = this.slots[idx].tex;
          props.__webglInit = true;
        }
        return w;
      }
      if (!this._threeWrappers) this._threeWrappers = [];
      var Ctor = (T && T.Texture) || T;
      if (typeof Ctor !== "function") return null;
      var tex = new Ctor();
      tex.isSolverSharedTexture = true;
      tex.flipY = false;
      tex.generateMipmaps = false;
      tex.minFilter = 1003;
      tex.magFilter = 1003;
      tex.wrapS = 1001;
      tex.wrapT = 1001;
      tex.version = 0;
      if (tex.source) tex.source.__version = 0;
      if (renderer && renderer.properties) {
        var pr = renderer.properties.get(tex);
        pr.__webglTexture = this.slots[idx].tex;
        pr.__webglInit = true;
      }
      this._threeWrappers[idx] = tex;
      return tex;
    }

    bindTexture(unit) {
      if (this.destroyed || !this.N) return null;
      return this.texture().bind(unit);
    }

    // Draw the field as a 2D heatmap onto a canvas (2D context)
    renderTo(targetCanvas) {
      if (this.destroyed || this.lost || !this.N) return false;
      var gl = this.gl;
      var st = this._saveState();
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        var w = this.canvas ? this.canvas.width : this.N;
        var h = this.canvas ? this.canvas.height : this.N;
        gl.viewport(0, 0, w, h);
        var prog = this._displayProgram, u = this._displayUniforms;
        this._bindQuad(prog);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.slots[this.read].tex);
        gl.uniform1i(u.uSrc, 0);
        gl.uniform2f(u.uTexel, 1 / this.N, 1 / this.N);
        gl.uniform1f(u.uDiv, this.preset === "schrodinger" ? 0.8 : (this.preset === "reactionDiffusion" ? 1.0 : 1.1));
        gl.uniform1f(u.uMode, this.preset === "schrodinger" ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } finally { this._restoreState(st); }
      if (targetCanvas && targetCanvas !== this.canvas && typeof targetCanvas.getContext === "function") {
        try {
          var ctx = targetCanvas.getContext("2d");
          if (ctx && this.canvas) {
            targetCanvas.width = this.canvas.width;
            targetCanvas.height = this.canvas.height;
            ctx.drawImage(this.canvas, 0, 0);
          }
        } catch (e) {}
      }
      return true;
    }

    stats() {
      var max = 0, sum = 0, count = 0;
      try {
        var f = this.readGrid ? this.readGrid(64) : null;
        if (f) {
          for (var i = 0; i < f.length; i++) {
            var v = Math.abs(f[i]);
            if (v > max) max = v;
            sum += f[i] * f[i];
            count++;
          }
        }
      } catch (e) {}
      return {
        backend: this.backend,
        N: this.N,
        fps: Math.round(this.fps),
        passMs: +this.passMs.toFixed(3),
        substeps: this.substeps,
        preset: this.preset,
        format: this.format ? this.format.name : "none",
        max: max,
        energy: count ? sum / count : 0,
        lost: this.lost
      };
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      var gl = this.gl;
      if (gl) {
        this._freeSlots();
        if (this.quadVbo) gl.deleteBuffer(this.quadVbo);
        if (this.quadVao && this.glossy) gl.deleteVertexArray(this.quadVao);
        gl.useProgram(null);
        var keys = Object.keys(this.programs);
        for (var i = 0; i < keys.length; i++) gl.deleteProgram(this.programs[keys[i]]);
        if (this._displayProgram) gl.deleteProgram(this._displayProgram);
        if (this.canvas && this.canvas.removeEventListener) {
          this.canvas.removeEventListener("webglcontextlost", this._onLost, false);
          this.canvas.removeEventListener("webglcontextrestored", this._onRestored, false);
        }
        if (this.ownedGL) {
          try {
            var lose = gl.getExtension("WEBGL_lose_context");
            if (lose) lose.loseContext();
          } catch (e) {}
        }
      }
      this.programs = {}; this.slots = []; this.quadVbo = null; this.quadVao = null;
      this._sharedThree = null;
    }
  }

  /* ------------------------- CPU fallback solver ------------------------- */
  class CPUSolver {
    constructor(opts) {
      this.opts = opts || {};
      this.backend = "cpu";
      this.preset = "heat";
      this.N = 0;
      this.params = {};
      this.substeps = 0;
      this.fps = 60;
      this.passMs = 0;
      this.lastTime = now();
      this.destroyed = false;
      this.lost = false;
      this.brush = [0, 0, 0, 0.04];
    }
    init(preset, N, params) {
      var legal = ["heat", "wave", "schrodinger", "reactionDiffusion"];
      this.preset = legal.indexOf(preset) >= 0 ? preset : "heat";
      N = clamp(Math.round(+N || 64), 16, 256);
      this.N = N;
      this.params = Object.assign({}, this.opts.params || {}, params || {});
      var gpuInit = GPUSolver.prototype._initialState.call(null, this.preset, N, this.params);
      this.a = new Float32Array(N * N * 2);
      this.b = new Float32Array(N * N * 2);
      for (var i = 0; i < N * N; i++) {
        this.a[i * 2] = gpuInit[i * 4];
        this.a[i * 2 + 1] = gpuInit[i * 4 + 1];
      }
      this.brush = [0, 0, 0, 0.04];
      return this;
    }
    setBrush(u, v, amp, radius) {
      this.brush = [clamp(u, 0, 1), clamp(v, 0, 1), amp || 0, radius || 0.04];
      return this;
    }
    _poolStep(buf, cfg) {
      var pool = LabV3.pool;
      // Delegate only when a synchronous 'pdeCPU' kernel is registered;
      // otherwise avoid an unhandled Promise rejection from the async pool.
      if (!pool || typeof pool.run !== "function") return false;
      if (pool.kernels && typeof pool.kernels.pdeCPU !== "function") return false;
      try {
        var res = pool.run("pdeCPU", {
          preset: this.preset, N: this.N, params: this.params,
          dt: cfg.dt, substeps: cfg.substeps, brush: this.brush, data: buf
        });
        if (isThenable(res)) { res.catch(function () {}); return false; }
        if (res && res.data && res.data.length === buf.length) { buf.set(res.data); return true; }
      } catch (e) {}
      return false;
    }
    step(dt, substeps) {
      if (this.destroyed) return this;
      var t0 = now();
      var cfg = GPUSolver.prototype._stepParams.call({
        preset: this.preset, N: this.N, params: this.params
      }, dt, substeps);
      var N = this.N, a = this.a, b = this.b;
      var preset = this.preset;
      var usePool = this._poolStep(a, cfg);
      if (!usePool) {
        var inv = 1 / N;
        for (var s = 0; s < cfg.substeps; s++) {
          if (preset === "heat") {
            var lam = cfg.p0[2], iters = cfg.iters, rhs = new Float32Array(N * N);
            if (cfg.mode === 1) {
              for (var i = 0; i < N * N; i++) rhs[i] = a[i * 2];
              for (var it = 0; it < iters; it++) {
                for (var j = 0; j < N; j++) for (var k = 0; k < N; k++) {
                  var id = j * N + k;
                  var l = a[((j) * N + Math.max(k - 1, 0)) * 2];
                  var r = a[((j) * N + Math.min(k + 1, N - 1)) * 2];
                  var u = a[(Math.max(j - 1, 0) * N + k) * 2];
                  var d = a[(Math.min(j + 1, N - 1) * N + k) * 2];
                  b[id * 2] = (rhs[id] + lam * (l + r + u + d)) / (1 + 4 * lam);
                  b[id * 2 + 1] = 0;
                }
                var tmp = a; a = b; b = tmp;
              }
            } else {
              for (var j2 = 0; j2 < N; j2++) for (var k2 = 0; k2 < N; k2++) {
                var id2 = j2 * N + k2;
                var lap = a[((j2) * N + Math.max(k2 - 1, 0)) * 2] + a[((j2) * N + Math.min(k2 + 1, N - 1)) * 2]
                        + a[(Math.max(j2 - 1, 0) * N + k2) * 2] + a[(Math.min(j2 + 1, N - 1) * N + k2) * 2] - 4 * a[id2 * 2];
                b[id2 * 2] = clamp(a[id2 * 2] + lam * lap, -3.5, 3.5);
                b[id2 * 2 + 1] = 0;
              }
              var t2 = a; a = b; b = t2;
            }
          } else if (preset === "wave") {
            var c2 = cfg.p0[0], damp = cfg.p0[1];
            for (var j3 = 0; j3 < N; j3++) for (var k3 = 0; k3 < N; k3++) {
              var id3 = j3 * N + k3;
              var lap3 = a[((j3) * N + Math.max(k3 - 1, 0)) * 2] + a[((j3) * N + Math.min(k3 + 1, N - 1)) * 2]
                       + a[(Math.max(j3 - 1, 0) * N + k3) * 2] + a[(Math.min(j3 + 1, N - 1) * N + k3) * 2] - 4 * a[id3 * 2];
              var vn = a[id3 * 2 + 1] + c2 * lap3 - damp * a[id3 * 2 + 1];
              b[id3 * 2] = clamp(a[id3 * 2] + vn, -3.5, 3.5);
              b[id3 * 2 + 1] = clamp(vn, -3.5, 3.5);
            }
            var t3 = a; a = b; b = t3;
          } else if (preset === "schrodinger") {
            // split-step unitary phase kick + real-space CN-like Jacobi (CPU compact)
            var kc = cfg.p1[0], aa = cfg.p1[1], ak = cfg.p1[2];
            var rhsRe = new Float32Array(N * N), rhsIm = new Float32Array(N * N);
            for (var i4 = 0; i4 < N * N; i4++) {
              var re = a[i4 * 2], im = a[i4 * 2 + 1];
              var lapRe = a[((Math.floor(i4 / N)) * N + Math.max(i4 % N - 1, 0)) * 2]
                        + a[((Math.floor(i4 / N)) * N + Math.min(i4 % N + 1, N - 1)) * 2]
                        + a[(Math.max(Math.floor(i4 / N) - 1, 0) * N + i4 % N) * 2]
                        + a[(Math.min(Math.floor(i4 / N) + 1, N - 1) * N + i4 % N) * 2] - 4 * re;
              var lapIm = a[((Math.floor(i4 / N)) * N + Math.max(i4 % N - 1, 0)) * 2 + 1]
                        + a[((Math.floor(i4 / N)) * N + Math.min(i4 % N + 1, N - 1)) * 2 + 1]
                        + a[(Math.max(Math.floor(i4 / N) - 1, 0) * N + i4 % N) * 2 + 1]
                        + a[(Math.min(Math.floor(i4 / N) + 1, N - 1) * N + i4 % N) * 2 + 1] - 4 * im;
              var Hx = -kc * lapRe, Hy = -kc * lapIm;
              rhsRe[i4] = re - aa * Hy;
              rhsIm[i4] = im + aa * Hx;
            }
            var curRe = Float32Array.from(a.filter((_, idx) => idx % 2 === 0));
            var curIm = Float32Array.from(a.filter((_, idx) => idx % 2 === 1));
            for (var q4 = 0; q4 < cfg.iters; q4++) {
              for (var j4 = 0; j4 < N; j4++) for (var k4 = 0; k4 < N; k4++) {
                var id4 = j4 * N + k4;
                var sx = curRe[(j4) * N + Math.max(k4 - 1, 0)] + curRe[(j4) * N + Math.min(k4 + 1, N - 1)]
                       + curRe[Math.max(j4 - 1, 0) * N + k4] + curRe[Math.min(j4 + 1, N - 1) * N + k4];
                var sy = curIm[(j4) * N + Math.max(k4 - 1, 0)] + curIm[(j4) * N + Math.min(k4 + 1, N - 1)]
                       + curIm[Math.max(j4 - 1, 0) * N + k4] + curIm[Math.min(j4 + 1, N - 1) * N + k4];
                var nr = rhsRe[id4] - ak * sy;
                var ni = rhsIm[id4] + ak * sx;
                var den = 1 + (aa * 4 * kc) ** 2;
                b[id4 * 2] = clamp((nr + ni * aa * 4 * kc) / den, -1.9, 1.9);
                b[id4 * 2 + 1] = clamp((ni - nr * aa * 4 * kc) / den, -1.9, 1.9);
              }
              var t4 = curRe; curRe = new Float32Array(N * N); curIm = new Float32Array(N * N);
              for (var z = 0; z < N * N; z++) { curRe[z] = b[z * 2]; curIm[z] = b[z * 2 + 1]; }
            }
            for (var w = 0; w < N * N; w++) { a[w * 2] = curRe[w]; a[w * 2 + 1] = curIm[w]; }
            continue;
          } else {
            var F = cfg.p0[2], k = cfg.p0[3], Du = cfg.p0[0], Dv = cfg.p0[1], uDt = cfg.uDt;
            for (var j5 = 0; j5 < N; j5++) for (var k5 = 0; k5 < N; k5++) {
              var id5 = j5 * N + k5;
              var lu = a[((j5) * N + Math.max(k5 - 1, 0)) * 2] + a[((j5) * N + Math.min(k5 + 1, N - 1)) * 2]
                     + a[(Math.max(j5 - 1, 0) * N + k5) * 2] + a[(Math.min(j5 + 1, N - 1) * N + k5) * 2] - 4 * a[id5 * 2];
              var lv = a[((j5) * N + Math.max(k5 - 1, 0)) * 2 + 1] + a[((j5) * N + Math.min(k5 + 1, N - 1)) * 2 + 1]
                     + a[(Math.max(j5 - 1, 0) * N + k5) * 2 + 1] + a[(Math.min(j5 + 1, N - 1) * N + k5) * 2 + 1] - 4 * a[id5 * 2 + 1];
              var uu = a[id5 * 2], vv = a[id5 * 2 + 1], uvv = uu * vv * vv;
              b[id5 * 2] = clamp(uu + uDt * (Du * lu - uvv + F * (1 - uu)), 0, 1);
              b[id5 * 2 + 1] = clamp(vv + uDt * (Dv * lv + uvv - (F + k) * vv), 0, 1);
            }
            var t5 = a; a = b; b = t5;
          }
        }
        if (a !== this.a) { this.b = this.a; this.a = a; }
      }
      this.brush[2] = 0;
      this.substeps = cfg.substeps;
      var ms = now() - t0;
      this.passMs = this.passMs * 0.85 + ms * 0.15;
      var t1 = now();
      this.fps = this.fps * 0.9 + Math.min(1000 / Math.max(t1 - this.lastTime, 1), 240) * 0.1;
      this.lastTime = t1;
      return this;
    }
    field() {
      var N = this.N, out = new Float32Array(N * N);
      for (var i = 0; i < N * N; i++) {
        var a = this.a[i * 2], b = this.a[i * 2 + 1];
        out[i] = this.preset === "schrodinger" ? (a * a + b * b)
               : (this.preset === "reactionDiffusion" ? b : a);
      }
      return out;
    }
    readGrid(size) {
      size = clamp(Math.round(size || 64), 2, this.N);
      var full = this.field(), out = new Float32Array(size * size);
      for (var j = 0; j < size; j++) for (var i = 0; i < size; i++) {
        var si = Math.min(Math.floor((j + 0.5) / size * this.N), this.N - 1);
        var sj = Math.min(Math.floor((i + 0.5) / size * this.N), this.N - 1);
        out[j * size + i] = full[si * this.N + sj];
      }
      return out;
    }
    texture() { return null; }
    bindTexture() { return null; }
    renderTo() { return false; }
    stats() {
      var f = this.readGrid(64), max = 0, sum = 0;
      for (var i = 0; i < f.length; i++) { max = Math.max(max, Math.abs(f[i])); sum += f[i] * f[i]; }
      return { backend: "cpu", N: this.N, fps: Math.round(this.fps), passMs: +this.passMs.toFixed(3),
               substeps: this.substeps, preset: this.preset, format: "Float32Array",
               max: max, energy: sum / f.length, lost: false };
    }
    destroy() { this.destroyed = true; this.a = null; this.b = null; }
  }

  /* ------------------------- Three.js reflection bridge ------------------------- */
  // The host bundles Three.js r160 inside a minified closure without window.THREE.
  // Derive the constructors we need from the helper handles passed into define(H).
  function threeBridge(H) {
    if (H && H.THREE) return H.THREE;
    if (global.THREE) return global.THREE;
    try {
      var sampleGeo = new H.on(0.05);                     // SphereGeometry
      var GeoCtor = Object.getPrototypeOf(sampleGeo.constructor.prototype).constructor; // BufferGeometry
      var AttrCtor = sampleGeo.attributes.position.constructor;
      var BaseAttrCtor = Object.getPrototypeOf(AttrCtor.prototype).constructor; // BufferAttribute
      var IdxAttrCtor = sampleGeo.index ? sampleGeo.index.constructor : AttrCtor;
      var baseMat = H.dr(H.Ke && H.Ke.cyan !== undefined ? H.Ke.cyan : 0x63e6e2);
      var MatProto = Object.getPrototypeOf(baseMat.constructor.prototype); // Material.prototype
      var baseColor = baseMat.color;
      var ColorCtor = baseColor ? baseColor.constructor : null;
      var sprite = H._a ? H._a(" ", "#ffffff", [0, 0, 0], 0.1) : null;
      var texProto = sprite && sprite.material && sprite.material.map
        ? Object.getPrototypeOf(sprite.material.map.constructor.prototype) : null;
      var TextureCtor = texProto ? texProto.constructor : null;
      if (sprite && sprite.material && sprite.material.map) sprite.material.map.dispose();
      sampleGeo.dispose();
      baseMat.dispose();

      var uid = 900000;
      function makeMaterial(opts) {
        var m = Object.create(MatProto);
        Object.keys(baseMat).forEach(function (key) {
          if (key.indexOf("is") !== 0) m[key] = baseMat[key];
        });
        m.id = ++uid;
        m.isShaderMaterial = true;
        m.type = "ShaderMaterial";
        m.defines = {};
        m.uniforms = {};
        m.uniformsGroups = [];
        m.vertexShader = "";
        m.fragmentShader = "";
        m.linewidth = 1;
        m.wireframe = false;
        m.wireframeLinewidth = 1;
        m.fog = false;
        m.lights = false;
        m.clipping = false;
        m.forceSinglePass = true;
        m.extensions = { derivatives: false, fragDepth: false, drawBuffers: false, shaderTextureLOD: false, clipCullDistance: false };
        m.defaultAttributeValues = { color: [1, 1, 1], uv: [0, 0], uv1: [0, 0] };
        m.uniformsNeedUpdate = false;
        m.glslVersion = null;
        m.userData = {};
        m.version = 0;
        if (opts) Object.assign(m, opts);
        return m;
      }
      function makeDataTexture(data, w, h, type) {
        var t = TextureCtor ? new TextureCtor() : Object.create(TextureCtor || Object.prototype);
        t.isDataTexture = true;
        t.name = "LabV3FieldData";
        t.image = { data: data, width: w, height: h };
        t.format = 1023;             // RGBAFormat
        t.type = type === "float" ? 1015 : 1009; // FloatType | UnsignedByteType
        t.internalFormat = null;
        t.minFilter = 1003;          // NearestFilter
        t.magFilter = 1003;
        t.wrapS = 1001;              // ClampToEdgeWrapping
        t.wrapT = 1001;
        t.generateMipmaps = false;
        t.flipY = false;
        t.premultiplyAlpha = false;
        t.unpackAlignment = 1;
        t.colorSpace = "";
        t.needsUpdate = true;
        return t;
      }
      function makePlaneGeometry(size, segX, segY) {
        var g = new GeoCtor();
        var nx = Math.max(1, Math.round(segX)), ny = Math.max(1, Math.round(segY));
        var vcount = (nx + 1) * (ny + 1);
        var pos = new Float32Array(vcount * 3);
        var uv = new Float32Array(vcount * 2);
        var nrm = new Float32Array(vcount * 3);
        var big = vcount > 65535;
        var idx = big ? new Uint32Array(nx * ny * 6) : new Uint16Array(nx * ny * 6);
        var p = 0;
        for (var j = 0; j <= ny; j++) for (var i = 0; i <= nx; i++) {
          var vi = j * (nx + 1) + i;
          pos[vi * 3] = (i / nx - 0.5) * size;
          pos[vi * 3 + 1] = (0.5 - j / ny) * size;
          pos[vi * 3 + 2] = 0;
          nrm[vi * 3 + 2] = 1;
          uv[vi * 2] = i / nx;
          uv[vi * 2 + 1] = 1 - j / ny;
        }
        for (var jj = 0; jj < ny; jj++) for (var ii = 0; ii < nx; ii++) {
          var a = jj * (nx + 1) + ii, b = a + 1, c = a + (nx + 1), d = c + 1;
          idx[p++] = a; idx[p++] = b; idx[p++] = d;
          idx[p++] = a; idx[p++] = d; idx[p++] = c;
        }
        g.setIndex(big ? new BaseAttrCtor(idx, 1) : new IdxAttrCtor(idx, 1));
        g.setAttribute("position", new AttrCtor(pos, 3));
        g.setAttribute("uv", new AttrCtor(uv, 2));
        g.setAttribute("normal", new AttrCtor(nrm, 3));
        g.type = "PlaneGeometry";
        g.parameters = { width: size, height: size, widthSegments: nx, heightSegments: ny };
        return g;
      }
      return {
        __fromBridge: true,
        PlaneGeometry: makePlaneGeometry,
        BufferGeometry: GeoCtor,
        BufferAttribute: BaseAttrCtor,
        Float32BufferAttribute: AttrCtor,
        ShaderMaterial: makeMaterial,
        DataTexture: makeDataTexture,
        Texture: TextureCtor,
        Mesh: H.St,
        Color: ColorCtor,
        DoubleSide: 2,
        FrontSide: 0,
        ClampToEdgeWrapping: 1001,
        NearestFilter: 1003,
        LinearFilter: 1006,
        RGBAFormat: 1023,
        UnsignedByteType: 1009,
        FloatType: 1015
      };
    } catch (e) {
      return null;
    }
  }

  /* ------------------------- uploadToThreeMesh ------------------------- */
  var VS_FIELD = `
uniform sampler2D uField;
uniform vec3 uEnc;
uniform float uHeight;
uniform float uChannel;
varying float vVal;
varying vec2 vFuv;
vec4 dec(vec4 c){ return (c - vec4(uEnc.y)) / max(uEnc.x, 1e-5); }
float fieldValue(vec2 fuv){
  vec4 s = dec(texture2D(uField, fuv));
  if(uChannel < 0.5) return s.r;
  if(uChannel < 1.5) return s.r;
  if(uChannel < 2.5) return dot(s.rg, s.rg);
  return s.g;
}
void main(){
  vec2 fuv = uv;
  float val = fieldValue(fuv);
  vVal = val;
  vFuv = fuv;
  vec3 p = position;
  p.z += val * uHeight;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

  var FS_FIELD = `
precision highp float;
uniform float uDiv;
uniform float uMode;
varying float vVal;
varying vec2 vFuv;
vec3 palette(float t){
  t = clamp(t, 0.0, 1.0);
  vec3 a = vec3(0.07, 0.11, 0.25);
  vec3 b = vec3(0.09, 0.62, 0.80);
  vec3 c = vec3(0.98, 0.74, 0.22);
  vec3 d = vec3(0.99, 0.31, 0.27);
  if(t < 0.38) return mix(a, b, t / 0.38);
  if(t < 0.74) return mix(b, c, (t - 0.38) / 0.36);
  return mix(c, d, (t - 0.74) / 0.26);
}
void main(){
  float t = clamp(vVal / max(uDiv, 1e-5), 0.0, 1.0);
  vec3 col = palette(t);
  // subtle iso-contour lines to emphasize the field gradient
  float band = abs(fract(vVal * 8.0) - 0.5);
  col *= 0.94 + 0.06 * smoothstep(0.02, 0.12, band);
  gl_FragColor = vec4(col, 1.0);
}`;

  function channelFor(preset) {
    if (preset === "schrodinger") return 2;
    if (preset === "reactionDiffusion") return 3;
    return 0;
  }

  // Updates a Three.js mesh from a solver: GPU vertex-texture path when the GL
  // context is shared, otherwise a THREE.DataTexture refreshed every 2-3 frames
  // with a small downsampled readGrid() (never a full 512^2 readPixels per frame).
  function uploadToThreeMesh(mesh, solver, opts) {
    opts = opts || {};
    var T = opts.THREE || LabV3.gpu._THREE || global.THREE;
    var every = clamp(Math.round(opts.every || 3), 1, 30);
    var height = opts.height !== undefined ? opts.height : 1.25;
    var div = opts.div !== undefined ? opts.div : (solver.preset === "reactionDiffusion" ? 1 : 1.1);
    var channel = opts.channel !== undefined ? opts.channel : channelFor(solver.preset);
    var renderer = opts.renderer || (global.__lab && global.__lab.renderer);
    var sharedGL = !!(solver.gl && renderer && renderer.getContext && renderer.getContext() === solver.gl);
    var geo = mesh.geometry;
    var segX = (geo && geo.parameters && geo.parameters.widthSegments) || 64;
    var segY = (geo && geo.parameters && geo.parameters.heightSegments) || 64;
    // GPU vertex path only needs a tiny DataTexture for CPU-side readouts;
    // CPU attribute path maps vertices from this grid directly.
    var grid = sharedGL ? 32 : clamp(Math.min(segX, segY) + 1, 8, 160);
    var frame = 0;

    var data = new Float32Array(grid * grid * 4);
    var dataTexture = T && T.DataTexture ? new T.DataTexture(data, grid, grid) : (T ? T.makeDataTexture(data, grid, grid, "float") : null);
    if (dataTexture) {
      dataTexture.format = T.RGBAFormat || 1023;
      dataTexture.type = T.FloatType || 1015;
      dataTexture.minFilter = T.NearestFilter || 1003;
      dataTexture.magFilter = T.NearestFilter || 1003;
      dataTexture.wrapS = T.ClampToEdgeWrapping || 1001;
      dataTexture.wrapT = T.ClampToEdgeWrapping || 1001;
      dataTexture.flipY = false;
      dataTexture.needsUpdate = true;
    }
    if (!mesh.userData) mesh.userData = {};
    mesh.userData.fieldTexture = dataTexture;
    if (mesh.material && mesh.material.uniforms && mesh.material.uniforms.uField) {
      mesh.material.uniforms.uField.value = dataTexture;
    }

    var material = mesh.material;
    if (sharedGL && !opts.forceCPU && T) {
      var enc = solver.enc;
      var tx0 = solver.texture();
      var wrapper0 = tx0 && tx0.threeTexture ? tx0.threeTexture(T, renderer) : null;
      var uniforms = {
        uField: { value: wrapper0 || (tx0 && tx0.glTexture) },
        uEnc: { value: new Float32Array([enc[0], enc[1], solver.encClamp]) },
        uHeight: { value: height },
        uChannel: { value: channel },
        uDiv: { value: div },
        uMode: { value: 0 }
      };
      var mat = T.ShaderMaterial ? new T.ShaderMaterial({
        uniforms: uniforms, vertexShader: VS_FIELD, fragmentShader: FS_FIELD, side: T.DoubleSide || 2
      }) : T.makeMaterial({ uniforms: uniforms, vertexShader: VS_FIELD, fragmentShader: FS_FIELD, side: 2 });
      // Keep the native WebGLTexture bound to our wrapper right before Three uploads uniforms
      mat.onBeforeRender = function (r) {
        var tx = solver.texture();
        if (!tx) return;
        var w = tx.threeTexture ? tx.threeTexture(T, r || renderer) : null;
        if (w && mat.uniforms.uField) mat.uniforms.uField.value = w;
      };
      mesh.material = mat;
      material = mat;
    }

    function syncCPU() {
      var g = solver.readGrid(grid);
      if (!g || !g.length) return;
      for (var i = 0; i < g.length; i++) {
        data[i * 4] = g[i];
        data[i * 4 + 1] = g[i];
        data[i * 4 + 2] = g[i];
        data[i * 4 + 3] = 1;
      }
      if (dataTexture) dataTexture.needsUpdate = true;
      if (mesh.material === material && material && !material.isShaderMaterial) {
        var pos = geo && geo.attributes && geo.attributes.position;
        if (pos) {
          for (var v = 0; v < pos.count; v++) {
            var u = v % grid, row = Math.floor(v / grid);
            var gx = clamp(Math.round(u / (grid - 1) * (grid - 1)), 0, grid - 1);
            var gy = clamp(Math.round((1 - row / (grid - 1)) * (grid - 1)), 0, grid - 1);
            var val = g[gy * grid + gx];
            pos.setZ(v, val * height);
            if (material.vertexColors && geo.attributes.color) {
              var col = diverging(val / Math.max(div, 1e-5));
              geo.attributes.color.setXYZ(v, col[0], col[1], col[2]);
            }
          }
          pos.needsUpdate = true;
          if (material.vertexColors && geo.attributes.color) geo.attributes.color.needsUpdate = true;
          geo.computeVertexNormals();
        }
      }
    }

    return {
      dataTexture: dataTexture,
      material: material,
      sharedGL: sharedGL,
      update: function () {
        frame++;
        if (sharedGL && material && material.uniforms && material.uniforms.uField) {
          var tx = solver.texture();
          if (tx) {
            material.uniforms.uField.value = tx.threeTexture ? tx.threeTexture(T, renderer) : tx.glTexture;
            var e = solver.enc;
            material.uniforms.uEnc.value[0] = e[0];
            material.uniforms.uEnc.value[1] = e[1];
            material.uniforms.uEnc.value[2] = solver.encClamp;
          }
        }
        if (frame % every === 0 || frame === 1) syncCPU();
        return this;
      },
      dispose: function () {
        if (dataTexture && dataTexture.dispose) dataTexture.dispose();
        if (mesh.material === material && material && material.dispose && material !== opts.originalMaterial) material.dispose();
        mesh.userData.fieldTexture = null;
      }
    };
  }

  /* ------------------------- public API ------------------------- */
  G.solvers = [
    { id: "heat", name: "热传导方程", formula: "u_t = α∇²u", channels: 1 },
    { id: "wave", name: "波动方程", formula: "u_tt = c²∇²u - γu_t", channels: 2 },
    { id: "schrodinger", name: "薛定谔方程", formula: "iℏψ_t = -(ℏ²/2m)∇²ψ + Vψ", channels: 2 },
    { id: "reactionDiffusion", name: "Gray-Scott 反应扩散", formula: "u_t=D_u∇²u-uv²+F(1-u)", channels: 2 }
  ];
  G.presets = G.solvers;
  G.CPUSolver = CPUSolver;
  G.GPUSolver = GPUSolver;
  G.threeBridge = threeBridge;
  G.uploadToThreeMesh = uploadToThreeMesh;
  G.palette = turbo;
  G.diverging = diverging;
  G.shaders = { vs3: VS3, heat: FS_HEAT, wave: FS_WAVE, schrodinger: FS_SCHRODINGER, reactionDiffusion: FS_RD };

  G.create = function (opts) {
    opts = opts || {};
    var acq = obtainGL(opts);
    var gl = acq.gl;
    if (opts.forceCPU || !gl) return new CPUSolver(opts);
    var format = pickFormat(gl);
    if (!format) return new CPUSolver(opts);
    try {
      var s = new GPUSolver(Object.assign({}, opts, { gl: gl, ownedGL: acq.owned, format: format }));
      s.init(opts.preset || "heat", opts.N || 256, opts.params || {});
      return s;
    } catch (e) {
      if (opts.onError) opts.onError(e);
      if (acq.owned) {
        try { gl.getExtension("WEBGL_lose_context").loseContext(); } catch (e2) {}
      }
      return new CPUSolver(opts);
    }
  };

  G.backendInfo = function (gl) {
    gl = gl || obtainGL({}).gl;
    if (!gl) return { backend: "none", format: null };
    var f = pickFormat(gl);
    return { backend: isWebGL2(gl) ? "webgl2" : "webgl1", format: f ? f.name : null, renderer: gl.getParameter(gl.RENDERER) };
  };

  LabV3.gpu = G;
})(typeof window !== "undefined" ? window : globalThis);
