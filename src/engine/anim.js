/* ============================================================================
 * LabV3 · 统一动画导演层 (M2)
 * 文件: engine/anim.js  →  window.LabV3.anim
 *
 * 经典 IIFE，零顶层 throw、零加载期网络请求、file:// 双击可用。
 * 后端: native (默认) | manim-web | ecmanim，按需懒加载 + 能力探测 + 自动降级。
 * 时间轴: 12s 基准，与 window.__lab.tick / window.__lab.elapsed 对齐。
 * ============================================================================ */
(function (global) {
  "use strict";

  var G = global || (typeof window !== "undefined" ? window : globalThis);
  var V3 = (G.LabV3 = G.LabV3 || {});
  var VERSION = "3.0.0-m2";

  /* ------------------------------------------------------------------------
   * 0. 基础工具
   * ---------------------------------------------------------------------- */
  var TIMELINE_BASE = 12;
  var clamp = function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var lerpArr = function (a, b, t) {
    var out = [], n = Math.max(a.length, b.length);
    for (var i = 0; i < n; i++) out.push(lerp(a[i] || 0, b[i] || 0, t));
    return out;
  };
  var ease = {
    linear: function (t) { return t; },
    smooth: function (t) { return t * t * (3 - 2 * t); },
    outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    inOutCubic: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    rate: function (t) { return t * t * (3 - 2 * t); }
  };
  var now = function () {
    try { return (G.performance && G.performance.now) ? G.performance.now() : Date.now(); }
    catch (e) { return Date.now(); }
  };
  var raf = function (fn) {
    if (typeof G.requestAnimationFrame === "function") return G.requestAnimationFrame(fn);
    return setTimeout(function () { fn(now()); }, 16);
  };
  var caf = function (id) {
    if (id == null) return;
    if (typeof G.cancelAnimationFrame === "function") { try { G.cancelAnimationFrame(id); } catch (e) {} }
    else clearTimeout(id);
  };
  var safe = function (fn) {
    try { return fn(); } catch (e) { return undefined; }
  };
  var toNum = function (v, dflt) {
    var n = parseFloat(v);
    return isFinite(n) ? n : dflt;
  };
  var doc = function () { return G.document || null; };

  /* ------------------------------------------------------------------------
   * 1. 目标归一化 (THREE.Object3D / DOM / KaTeX / 普通数值对象)
   * ---------------------------------------------------------------------- */
  function isDom(o) {
    return !!(o && typeof o === "object" &&
      (o.nodeType === 1 || (o.style && typeof o.style === "object" && (typeof o.setAttribute === "function" || typeof o.appendChild === "function" || "opacity" in o.style))));
  }
  function isThree(o) {
    return !!(o && typeof o === "object" && !isDom(o) &&
      (o.isObject3D === true || (o.position && o.rotation && o.scale &&
        typeof o.position.set === "function" && typeof o.scale.set === "function")));
  }
  function isFormula(o) {
    return !!(o && typeof o === "object" && !isDom(o) &&
      (typeof o.katex === "string" || typeof o.tex === "string"));
  }
  function getMaterials(o) {
    if (!o || !o.material) return [];
    return Array.isArray(o.material) ? o.material.filter(Boolean) : [o.material];
  }
  function parseTransformStyle(st) {
    var s = String(st.transform || "");
    var tx = 0, ty = 0, tz = 0, sc = 1, rot = 0;
    var m = /(?:translate3d|translate)\(\s*([-\d.]+)(?:px)?\s*,\s*([-\d.]+)(?:px)?(?:\s*,\s*([-\d.]+)(?:px)?)?\s*\)/.exec(s);
    if (m) { tx = +m[1]; ty = +m[2]; tz = m[3] ? +m[3] : 0; }
    m = /scale(?:3d)?\(\s*([-\d.]+)/.exec(s);
    if (m) sc = +m[1];
    m = /rotate\(\s*([-\d.]+)(rad|deg)?\s*\)/.exec(s);
    if (m) rot = m[2] === "deg" ? (+m[1]) * Math.PI / 180 : +m[1];
    return { position: [tx, ty, tz], scale: [sc, sc, sc], rotation: [0, 0, rot] };
  }
  function readTexFromDom(el) {
    if (!el) return "";
    if (typeof el.getAttribute === "function") {
      var attr = el.getAttribute("data-labv3-katex") || el.getAttribute("data-katex");
      if (attr) return attr;
    }
    var html = typeof el.innerHTML === "string" ? el.innerHTML : "";
    var m = /annotation[^>]*encoding="application\/x-tex"[^>]*>([\s\S]*?)<\/annotation>/.exec(html);
    if (m) return m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    return typeof el.textContent === "string" ? el.textContent : "";
  }
  function renderTex(tex, el) {
    if (!el) return;
    var k = G.katex;
    try {
      if (k && typeof k.renderToString === "function") {
        el.innerHTML = k.renderToString(String(tex), {
          throwOnError: false,
          displayMode: false,
          strict: false
        });
        if (typeof el.setAttribute === "function") el.setAttribute("data-labv3-katex", String(tex));
        return;
      }
    } catch (e) { /* KaTeX 不可用或公式暂不完整 → 纯文本降级 */ }
    if ("textContent" in el) el.textContent = String(tex);
    else el.innerHTML = String(tex);
  }
  function normalize(obj) {
    if (obj == null) return null;
    if (isFormula(obj)) {
      var el = obj.el;
      if (!el && doc()) {
        el = safe(function () { return doc().createElement("span"); });
      }
      if (el && !readTexFromDom(el)) renderTex(String(obj.katex || obj.tex || ""), el);
      return { kind: "katex", obj: obj, el: el, tex: String(obj.katex || obj.tex || readTexFromDom(el)) };
    }
    if (isThree(obj)) return { kind: "three", obj: obj };
    if (isDom(obj)) return { kind: "dom", obj: obj, el: obj };
    if (typeof obj === "string" && doc()) {
      var span = safe(function () { return doc().createElement("span"); });
      if (span) { renderTex(obj, span); return { kind: "katex", obj: { katex: obj, el: span }, el: span, tex: obj }; }
      return { kind: "plain", obj: obj };
    }
    if (typeof obj === "object") return { kind: "generic", obj: obj };
    return null;
  }
  function snapshot(target) {
    if (!target) return null;
    var o = target.obj;
    if (target.kind === "three") {
      var mats = getMaterials(o);
      var op = mats.length ? toNum(mats[0].opacity, 1) : 1;
      return {
        kind: "three", obj: o,
        opacity: op,
        position: [toNum(o.position.x, 0), toNum(o.position.y, 0), toNum(o.position.z, 0)],
        scale: [toNum(o.scale.x, 1), toNum(o.scale.y, 1), toNum(o.scale.z, 1)],
        rotation: [toNum(o.rotation.x, 0), toNum(o.rotation.y, 0), toNum(o.rotation.z, 0)],
        visible: o.visible !== false,
        reveal: 1
      };
    }
    if (target.kind === "dom" || target.kind === "katex") {
      var el = target.el || o;
      var st = (el && el.style) || {};
      var tr = parseTransformStyle(st);
      var op2 = st.opacity == null || st.opacity === "" ? 1 : toNum(st.opacity, 1);
      return {
        kind: target.kind, obj: o, el: el,
        tex: target.kind === "katex" ? String(target.tex || readTexFromDom(el)) : "",
        opacity: op2,
        position: tr.position, scale: tr.scale, rotation: tr.rotation,
        visible: st.display !== "none",
        reveal: 1
      };
    }
    var copy = { kind: "generic", obj: o, opacity: toNum(o.opacity, 1), scale: [1, 1, 1], position: [0, 0, 0], rotation: [0, 0, 0], visible: true, reveal: 1 };
    for (var k in o) {
      if (Object.prototype.hasOwnProperty.call(o, k) && typeof o[k] === "number") copy[k] = o[k];
    }
    return copy;
  }
  function applyState(target, st) {
    if (!target || !st) return;
    var o = target.obj;
    var p = clamp(st.opacity, 0, 1);
    if (target.kind === "three") {
      var mats = getMaterials(o);
      for (var i = 0; i < mats.length; i++) {
        mats[i].opacity = p;
        if (p < 0.999) mats[i].transparent = true;
        if (mats[i].depthWrite === undefined) mats[i].depthWrite = p > 0.99;
      }
      o.visible = st.visible !== false && p > 0.001;
      safe(function () { o.position.set(st.position[0], st.position[1], st.position[2]); });
      safe(function () { o.scale.set(st.scale[0], st.scale[1], st.scale[2]); });
      safe(function () { o.rotation.set(st.rotation[0], st.rotation[1], st.rotation[2]); });
      // 逐段勾画 (Create / Write 的 3D 线稿效果)
      if (st.reveal < 1 && o.geometry && o.geometry.setDrawRange) {
        var g = o.geometry;
        var count = g.attributes && g.attributes.position ? g.attributes.position.count : 0;
        if (count) safe(function () { g.setDrawRange(0, Math.max(1, Math.floor(count * clamp(st.reveal, 0, 1)))); });
      } else if (st.reveal >= 1 && o.geometry && o.geometry.drawRange && o.geometry.drawRange.count < Infinity) {
        safe(function () { o.geometry.setDrawRange(0, Infinity); });
      }
      return;
    }
    if (target.kind === "dom" || target.kind === "katex") {
      var el = target.el || o;
      if (!el || !el.style) return;
      el.style.opacity = String(p);
      el.style.display = (st.visible === false || p <= 0.001) ? "none" : "";
      var s = st.scale, r = st.rotation, q = st.position;
      el.style.transform = "translate3d(" + q[0].toFixed(2) + "px," + q[1].toFixed(2) + "px," + q[2].toFixed(2) + "px) scale(" +
        s[0].toFixed(3) + "," + s[1].toFixed(3) + ") rotate(" + r[2].toFixed(4) + "rad)";
      if (target.kind === "katex" && st.tex && st.tex !== readTexFromDom(el)) renderTex(st.tex, el);
      if (st.reveal < 1 && el.style) {
        el.style.clipPath = "inset(0 " + ((1 - clamp(st.reveal, 0, 1)) * 100).toFixed(1) + "% 0 0)";
      } else if (el.style.clipPath) {
        el.style.clipPath = "";
      }
      return;
    }
    if (target.kind === "generic") {
      o.opacity = p;
      for (var k in st) {
        if (Object.prototype.hasOwnProperty.call(st, k) && typeof st[k] === "number" && typeof o[k] === "number") o[k] = st[k];
      }
    }
  }
  function mixState(a, b, t) {
    if (!a || !b) return a || b;
    var out = {
      kind: b.kind || a.kind, obj: b.obj || a.obj, el: b.el || a.el,
      opacity: lerp(a.opacity, b.opacity, t),
      position: lerpArr(a.position || [0, 0, 0], b.position || [0, 0, 0], t),
      scale: lerpArr(a.scale || [1, 1, 1], b.scale || [1, 1, 1], t),
      rotation: lerpArr(a.rotation || [0, 0, 0], b.rotation || [0, 0, 0], t),
      visible: t > 0.001 ? (b.visible !== false) : (a.visible !== false),
      reveal: lerp(a.reveal == null ? 1 : a.reveal, b.reveal == null ? 1 : b.reveal, t),
      tex: t < 0.5 ? (a.tex || "") : (b.tex || "")
    };
    for (var k in b) {
      if (Object.prototype.hasOwnProperty.call(b, k) && typeof b[k] === "number" &&
          !["opacity", "reveal"].concat([]).includes(k) && typeof a[k] === "number") {
        out[k] = lerp(a[k], b[k], t);
      }
    }
    return out;
  }
  function withState(base, delta) {
    var out = {};
    for (var k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    if (delta.position) out.position = [base.position[0] + delta.position[0], base.position[1] + delta.position[1], base.position[2] + delta.position[2]];
    if (delta.scale != null) {
      var s = Array.isArray(delta.scale) ? delta.scale : [delta.scale, delta.scale, delta.scale];
      out.scale = [base.scale[0] * s[0], base.scale[1] * s[1], base.scale[2] * s[2]];
    }
    if (delta.rotation) {
      var r = Array.isArray(delta.rotation) ? delta.rotation : [0, 0, delta.rotation];
      out.rotation = [base.rotation[0] + r[0], base.rotation[1] + r[1], base.rotation[2] + r[2]];
    }
    if (delta.opacity != null) out.opacity = clamp(base.opacity * delta.opacity, 0, 1);
    if (delta.absOpacity != null) out.opacity = clamp(delta.absOpacity, 0, 1);
    if (delta.reveal != null) out.reveal = clamp(delta.reveal, 0, 1);
    if (delta.visible != null) out.visible = delta.visible;
    if (delta.tex != null) out.tex = String(delta.tex);
    return out;
  }
  function makeClip(at, dur, fn, label) {
    return {
      at: Math.max(0, Number(at) || 0),
      dur: Math.max(0.0001, Number(dur) || 0.0001),
      fn: typeof fn === "function" ? fn : function () {},
      label: label || ""
    };
  }

  /* ------------------------------------------------------------------------
   * 2. KaTeX 分词与 TransformMatchingTex 原生实现
   *    将 TeX 切为「平衡 token」，使任意中间片段仍可安全渲染。
   * ---------------------------------------------------------------------- */
  var TEX_COMMANDS_WITH_ARGS = {
    "\\frac": 2, "\\dfrac": 2, "\\tfrac": 2, "\\binom": 2, "\\dbinom": 2,
    "\\overset": 2, "\\underset": 2, "\\sqrt": 1, "\\overline": 1, "\\underline": 1,
    "\\hat": 1, "\\vec": 1, "\\bar": 1, "\\tilde": 1, "\\dot": 1, "\\ddot": 1,
    "\\mathrm": 1, "\\mathbf": 1, "\\mathcal": 1, "\\mathbb": 1, "\\text": 1,
    "\\operatorname": 1, "\\left": 0, "\\right": 0, "\\lim": 0, "\\sum": 0, "\\int": 0
  };
  function readBraceGroup(s, i) {
    if (s[i] !== "{") return { end: i, ok: false };
    var depth = 0;
    for (var j = i; j < s.length; j++) {
      if (s[j] === "\\") { j++; continue; }
      if (s[j] === "{") depth++;
      else if (s[j] === "}") { depth--; if (depth === 0) return { end: j + 1, ok: true }; }
    }
    return { end: s.length, ok: true };
  }
  function tokenizeTex(tex) {
    var s = String(tex || ""), out = [], i = 0;
    while (i < s.length) {
      var ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === "{") {
        var g = readBraceGroup(s, i);
        var inner = s.slice(i + 1, g.end - (g.ok ? 1 : 0));
        out.push({ text: s.slice(i, g.end), key: s.slice(i, g.end), atoms: tokenizeTex(inner) });
        i = g.end;
        continue;
      }
      if (ch === "\\") {
        var j = i + 1;
        if (s[j] && /[a-zA-Z]/.test(s[j])) { while (j < s.length && /[a-zA-Z]/.test(s[j])) j++; }
        else j = Math.min(s.length, i + 2);
        var cmd = s.slice(i, j);
        var nargs = TEX_COMMANDS_WITH_ARGS[cmd] || 0;
        var buf = cmd, k = j;
        for (var a = 0; a < nargs; a++) {
          while (k < s.length && /\s/.test(s[k])) k++;
          if (s[k] === "{") {
            var ag = readBraceGroup(s, k);
            buf += s.slice(k, ag.end);
            k = ag.end;
          } else if (s[k] === "\\") {
            var c2 = k + 1;
            if (s[c2] && /[a-zA-Z]/.test(s[c2])) { while (c2 < s.length && /[a-zA-Z]/.test(s[c2])) c2++; }
            else c2 = Math.min(s.length, k + 2);
            buf += s.slice(k, c2); k = c2;
          } else if (k < s.length) { buf += s[k]; k++; }
        }
        out.push({ text: buf, key: buf });
        i = k;
        continue;
      }
      // 普通字符连续合并（单词/数字/单个符号）
      var m = /^[A-Za-z0-9]+/.exec(s.slice(i));
      if (m && i + m[0].length < s.length && s[i + m[0].length] === "{") {
        out.push({ text: m[0], key: m[0] }); i += m[0].length; continue;
      }
      if (m && !/^[=+\-<>']?$/.test(m[0]) && m[0].length > 1) {
        // 逐字符，便于细粒度公式变形
        for (var c = 0; c < m[0].length; c++) out.push({ text: m[0][c], key: m[0][c] });
        i += m[0].length; continue;
      }
      out.push({ text: ch, key: ch }); i++;
    }
    return out;
  }
  function lcsTokens(a, b) {
    var n = a.length, m = b.length;
    var dp = [], i, j;
    for (i = 0; i <= n; i++) { dp.push(new Array(m + 1).fill(0)); }
    for (i = n - 1; i >= 0; i--) {
      for (j = m - 1; j >= 0; j--) {
        dp[i][j] = a[i].key === b[j].key ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var sa = {}, sb = {}, ia = 0, ib = 0;
    while (ia < n && ib < m) {
      if (a[ia].key === b[ib].key) { sa[ia] = true; sb[ib] = true; ia++; ib++; }
      else if (dp[ia + 1][ib] >= dp[ia][ib + 1]) ia++;
      else ib++;
    }
    return { sourceMatched: sa, targetMatched: sb };
  }
  function makeTokenLayer(tokens, matched, cls) {
    var d = doc();
    if (!d || !d.createElement) return null;
    var layer = d.createElement("span");
    layer.style && (layer.style.position = "absolute");
    layer.style && (layer.style.left = "50%");
    layer.style && (layer.style.top = "50%");
    layer.style && (layer.style.transform = "translate(-50%,-50%)");
    layer.style && (layer.style.whiteSpace = "nowrap");
    layer.style && (layer.style.pointerEvents = "none");
    if (cls && layer.setAttribute) layer.setAttribute("data-labv3-mtex", cls);
    var spans = [];
    for (var i = 0; i < tokens.length; i++) {
      var sp = d.createElement("span");
      renderTex(tokens[i].text, sp);
      sp.style && (sp.style.display = "inline-block");
      if (sp.style) sp.style.opacity = matched && matched[i] ? "1" : "0";
      safe(function () { layer.appendChild(sp); });
      spans.push(sp);
    }
    return { layer: layer, spans: spans, tokens: tokens, matched: matched };
  }
  function transformMatchingTexClip(srcTarget, dstTarget, at, dur, label) {
    var src = normalize(srcTarget);
    var dst = normalize(dstTarget);
    var srcTex = src ? (src.tex || readTexFromDom(src.el)) : "";
    var dstTex = dst ? (dst.tex || (typeof dstTarget === "string" ? dstTarget : readTexFromDom(dst.el))) : "";
    var dstExplicitEl = (dstTarget && typeof dstTarget === "object" && dstTarget.el) ? dstTarget.el : null;
    var el = dstExplicitEl || (src && src.el) || (dst && dst.el);
    var finalTarget = {
      kind: (src && src.kind === "katex") || (dst && dst.kind === "katex") ? "katex" : "dom",
      obj: (src && src.obj) || (dst && dst.obj),
      el: el,
      tex: dstTex
    };
    var a = tokenizeTex(srcTex), b = tokenizeTex(dstTex);
    var match = lcsTokens(a, b);
    var srcOps = [], dstOps = [], i;
    for (i = 0; i < a.length; i++) srcOps.push(match.sourceMatched[i] ? 1 : 0);
    for (i = 0; i < b.length; i++) dstOps.push(match.targetMatched[i] ? 1 : 0);
    var srcRem = srcOps.filter(function (v) { return v === 0; }).length;
    var dstAdd = dstOps.filter(function (v) { return v === 0; }).length;
    var baseState = snapshot(dst || src);
    var finalState = mixState(baseState, withState(baseState, { absOpacity: 1, tex: dstTex }), 1);
    finalState.el = el;
    finalState.tex = dstTex;
    var layers = null, built = false;
    function buildLayers() {
      if (built || !el) return;
      built = true;
      srcLayer = makeTokenLayer(a, match.sourceMatched, "src");
      dstLayer = makeTokenLayer(b, match.targetMatched, "dst");
      if (!srcLayer || !dstLayer) { layers = null; return; }
      var wrap = doc().createElement("span");
      wrap.style && (wrap.style.position = "relative");
      wrap.style && (wrap.style.display = "inline-block");
      safe(function () {
        wrap.appendChild(srcLayer.layer);
        wrap.appendChild(dstLayer.layer);
        el.innerHTML = "";
        el.appendChild(wrap);
      });
      layers = { wrap: wrap, src: srcLayer, dst: dstLayer };
    }
    var srcLayer = null, dstLayer = null;
    return makeClip(at, dur, function (t) {
      var p = ease.inOutCubic(clamp(t, 0, 1));
      if (p >= 0.999) {
        // 终态渲染干净的目标公式，移除中间层；允许回 seek 时重建
        built = false;
        layers = null;
        srcLayer = null;
        dstLayer = null;
        if (el) { applyState(finalTarget, finalState); }
        return;
      }
      if (p <= 0.001 && !built) {
        if (src) applyState(src, snapshot(src));
        else if (el) renderTex(srcTex, el);
        return;
      }
      buildLayers();
      if (!layers) {
        if (el && p > 0.5) renderTex(dstTex, el);
        else if (el) renderTex(srcTex, el);
        return;
      }
      // 共有 token 保持 1；不同 token 按先后淡出 / 淡入
      var si = 0, di = 0;
      for (var k = 0; k < layers.src.spans.length; k++) {
        var sp = layers.src.spans[k];
        if (!sp.style) continue;
        var op = match.sourceMatched[k] ? 1 : clamp(1 - p * (srcRem ? Math.max(1.25, 2.2 / srcRem) : 1) - si * 0.02, 0, 1);
        if (!match.sourceMatched[k]) si++;
        sp.style.opacity = String(op);
      }
      for (var q = 0; q < layers.dst.spans.length; q++) {
        var dp = layers.dst.spans[q];
        if (!dp.style) continue;
        var dop = match.targetMatched[q] ? 1 : clamp((p - 0.12) * (dstAdd ? Math.max(1.25, 2.2 / dstAdd) : 1) - di * 0.02, 0, 1);
        if (!match.targetMatched[q]) di++;
        dp.style.opacity = String(dop);
      }
      if (el && el.style) el.style.opacity = String(1);
      if (el && el.style) el.style.display = "";
      if (layers.src.layer.style) layers.src.layer.style.filter = "blur(" + (p * 2).toFixed(2) + "px)";
      if (layers.dst.layer.style) layers.dst.layer.style.filter = "blur(" + ((1 - p) * 2).toFixed(2) + "px)";
    }, label || "TransformMatchingTex");
  }

  /* ------------------------------------------------------------------------
   * 3. 引擎懒加载与能力探测
   * ---------------------------------------------------------------------- */
  var CDN = {
    "manim-web": "https://cdn.jsdelivr.net/npm/manim-web@0.42.0/dist/manim-web.browser.js",
    "ecmanim": "https://cdn.jsdelivr.net/npm/ecmanim@0.28.0/dist/index.js"
  };
  var LOCAL = {
    "manim-web": "assets/engine/manim-web.browser.js",
    "ecmanim": "assets/engine/ecmanim.browser.js"
  };
  // 分享码门控的同源静态资源需要透传 query（如 ?sharecode=...）
  function assetUrl(p) {
    try {
      var q = (G.location && G.location.search) || "";
      if (!q || !/sharecode=/.test(q)) return p;
      return p + (p.indexOf("?") >= 0 ? "&" : "?") + q.replace(/^\?/, "");
    } catch (e) { return p; }
  }
  var engineInfo = {
    "native": { available: true, loaded: true, reason: "", global: "native" },
    "manim-web": { available: false, loaded: false, reason: "未加载（按需懒加载）", global: "" },
    "ecmanim": { available: false, loaded: false, reason: "未加载（按需懒加载）", global: "" }
  };
  var activeBackend = "native";
  var fallbackReason = "";
  var bridge = { "manim-web": null, "ecmanim": null };
  var loading = {};

  function findGlobal(candidates) {
    for (var i = 0; i < candidates.length; i++) {
      var g = G[candidates[i]];
      if (g && typeof g === "object") return { name: candidates[i], value: g };
    }
    return null;
  }
  function probe(name, g) {
    if (!g) return false;
    if (name === "manim-web") {
      return !!(g.Scene && (g.Create || g.Write || g.Transform || g.FadeIn));
    }
    if (name === "ecmanim") {
      return !!(g.TransformMatchingTex || g.Scene || g.animate || g.Animation);
    }
    return false;
  }
  function loadScript(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var d = doc();
      if (!d || !d.createElement) { reject(new Error("无 DOM，无法注入脚本")); return; }
      var s, done = false;
      try { s = d.createElement("script"); } catch (e) { reject(e); return; }
      var timer = setTimeout(function () { finish(new Error("加载超时: " + url)); }, timeoutMs || 6000);
      function finish(err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { s.onload = null; s.onerror = null; } catch (e) {}
        if (err) reject(err); else resolve();
      }
      s.async = true;
      s.onload = function () { finish(null); };
      s.onerror = function () { finish(new Error("脚本加载失败: " + url)); };
      s.src = url;
      try {
        var parent = d.head || d.getElementsByTagName("head")[0] || d.documentElement || d.body;
        if (!parent) { finish(new Error("无脚本挂载点")); return; }
        parent.appendChild(s);
      } catch (e) { finish(e); }
    });
  }
  function tryDynamicImport(url) {
    try {
      var imp = new Function("u", "return import(u)");
      return imp(url);
    } catch (e) { return Promise.reject(e); }
  }
  function detectBackendGlobal(name) {
    var cands = name === "manim-web"
      ? ["manimweb", "ManimWeb", "manim", "manimWeb", "Manim"]
      : ["ecmanim", "Ecmanim", "ecManim", "ECManim"];
    var found = findGlobal(cands);
    if (found && probe(name, found.value)) return found;
    return null;
  }
  function use(backend) {
    var name = backend || "native";
    if (name !== "native" && name !== "manim-web" && name !== "ecmanim") {
      return Promise.resolve({ backend: activeBackend, ok: false, reason: "未知后端: " + name });
    }
    if (name === "native") {
      activeBackend = "native";
      fallbackReason = "";
      return Promise.resolve({ backend: "native", ok: true, reason: "" });
    }
    var found = detectBackendGlobal(name);
    if (found) {
      bridge[name] = found.value;
      engineInfo[name] = { available: true, loaded: true, reason: "", global: found.name };
      activeBackend = name;
      return Promise.resolve({ backend: name, ok: true, reason: "" });
    }
    if (loading[name]) return loading[name];
    var chain = Promise.resolve();
    // ESM 引擎（manim-web / ecmanim 均为 ES Module 分发）：优先同源动态 import（带分享码透传），失败再走 CDN
    var loc = G.location || {};
    var isHttp = /^https?:$/.test(loc.protocol || "");
    if (isHttp && typeof G.fetch === "function") {
      chain = tryDynamicImport(assetUrl(LOCAL[name])).then(function (mod) {
        var g = mod && (mod.default || mod);
        if (probe(name, g)) {
          engineInfo[name] = { available: true, loaded: true, reason: "", global: "esm:local" };
          bridge[name] = g;
          return g;
        }
        throw new Error("本地 " + name + " 能力探测未通过");
      }).catch(function () {
        return tryDynamicImport(CDN[name]).then(function (mod) {
          var g = mod && (mod.default || mod);
          if (probe(name, g)) {
            engineInfo[name] = { available: true, loaded: true, reason: "", global: "esm:cdn" };
            bridge[name] = g;
            return g;
          }
          throw new Error("CDN " + name + " 能力探测未通过");
        });
      }).catch(function () { return null; });
    }
    var p = chain.then(function (pre) {
      if (pre) return pre;
      return loadScript(assetUrl(LOCAL[name]), 5000).then(function () {
        var f = detectBackendGlobal(name);
        if (f) return f.value;
        throw new Error("本地 " + name + " 全局符号未就绪（可能为 ESM 或缺少 chunk）");
      }).catch(function (localErr) {
        return loadScript(CDN[name], 7000).then(function () {
          var f = detectBackendGlobal(name);
          if (f) return f.value;
          throw new Error("CDN " + name + " 全局符号未就绪");
        }).catch(function (remoteErr) {
          throw new Error(String(localErr && localErr.message) + "；" + String(remoteErr && remoteErr.message));
        });
      });
    }).then(function (g) {
      bridge[name] = g;
      engineInfo[name] = { available: true, loaded: true, reason: "", global: detectBackendGlobal(name) ? detectBackendGlobal(name).name : "esm" };
      activeBackend = name;
      fallbackReason = "";
      return { backend: name, ok: true, reason: "" };
    }).catch(function (err) {
      engineInfo[name] = { available: false, loaded: false, reason: String(err && err.message || err), global: "" };
      activeBackend = "native";
      fallbackReason = engineInfo[name].reason;
      return { backend: "native", ok: false, reason: fallbackReason };
    }).finally(function () { loading[name] = null; });
    loading[name] = p;
    return p;
  }
  function attachEngine(name, g) {
    if ((name === "manim-web" || name === "ecmanim") && probe(name, g)) {
      bridge[name] = g;
      engineInfo[name] = { available: true, loaded: true, reason: "", global: "attached" };
      activeBackend = name;
      return true;
    }
    return false;
  }
  function engines() {
    var out = {};
    for (var k in engineInfo) if (Object.prototype.hasOwnProperty.call(engineInfo, k)) {
      out[k] = {
        available: engineInfo[k].available,
        loaded: engineInfo[k].loaded,
        reason: engineInfo[k].reason,
        global: engineInfo[k].global
      };
    }
    out.active = activeBackend;
    out.fallbackReason = fallbackReason;
    return out;
  }
  function backend() { return activeBackend; }

  /* ------------------------------------------------------------------------
   * 4. 链式原语 Builder
   * ---------------------------------------------------------------------- */
  function makeBuilder(obj, startAt) {
    var target = normalize(obj);
    var clips = [];
    var cursor = Math.max(0, Number(startAt) || 0);
    var virtual = target ? snapshot(target) : null;
    var pulseDefaults = { color: "#63e6e2" };

    function addClip(dur, fn, label) {
      var c = makeClip(cursor, dur, fn, label);
      clips.push(c);
      cursor += c.dur;
      return api;
    }
    function statePair(delta, fromDelta) {
      if (!target) return null;
      var base = virtual || snapshot(target);
      return {
        from: withState(base, fromDelta || {}),
        to: withState(base, delta || {})
      };
    }
    function tween(dur, from, to, label, easeFn) {
      if (!target || !from || !to) return api;
      var efn = easeFn || ease.smooth;
      return addClip(dur, function (t) { applyState(target, mixState(from, to, efn(clamp(t, 0, 1)))); }, label);
    }
    function pulse(dur, kind, color, label) {
      if (!target) return api;
      var base = virtual || snapshot(target);
      var start = now();
      return addClip(dur, function (t) {
        var p = clamp(t, 0, 1);
        var k = kind === "flash" ? Math.pow(Math.sin(Math.PI * p), 2) : Math.sin(Math.PI * p);
        var st = withState(base, { scale: kind === "indicate" ? 1 + 0.12 * k : 1 + 0.04 * k });
        applyState(target, st);
        var o = target.obj, el = target.el;
        if (target.kind === "three") {
          var mats = getMaterials(o);
          for (var i = 0; i < mats.length; i++) {
            if (mats[i].emissive && mats[i].emissive.set) {
              if (mats[i].__v3OrigEmissive === undefined) {
                mats[i].__v3OrigEmissive = mats[i].emissive.getHex ? mats[i].emissive.getHex() : 0;
              }
              mats[i].emissive.set(color || pulseDefaults.color);
              mats[i].emissiveIntensity = k;
            }
          }
        } else if (el && el.style) {
          el.style.boxShadow = k > 0.01 ? "0 0 " + (12 * k).toFixed(1) + "px " + (color || pulseDefaults.color) : "";
          if (kind === "circumscribe") el.style.outline = k > 0.01 ? "2px dashed " + (color || pulseDefaults.color) : "";
        }
      }, label || kind);
    }
    var api = {
      target: target,
      fadeIn: function (d) {
        d = d == null ? 0.6 : d;
        var pair = statePair({}, { absOpacity: 0, visible: true });
        if (!pair) return api;
        var st = withState(pair.to, {});
        return tween(d, pair.from, pair.to, "FadeIn", ease.outCubic);
      },
      fadeOut: function (d) {
        d = d == null ? 0.6 : d;
        var pair = statePair({ absOpacity: 0, visible: false });
        return tween(d, pair.from, pair.to, "FadeOut", ease.smooth);
      },
      create: function (d) {
        d = d == null ? 0.8 : d;
        var pair = statePair({ reveal: 1, absOpacity: 1 }, { absOpacity: 0, reveal: 0, scale: 0.92, visible: true });
        return tween(d, pair.from, pair.to, "Create", ease.inOutCubic);
      },
      write: function (d) {
        d = d == null ? 0.9 : d;
        var pair = statePair({ reveal: 1, absOpacity: 1 }, { absOpacity: 0, reveal: 0, visible: true });
        return tween(d, pair.from, pair.to, "Write", ease.linear);
      },
      transform: function (dest, d) {
        d = d == null ? 0.8 : d;
        if (isFormulaSpec(dest) || typeof dest === "string") return api.transformMatchingTex(dest, d);
        var destT = normalize(dest);
        if (!target || !destT) return api;
        var fromA = withState(virtual || snapshot(target), {});
        var toA = withState(fromA, { absOpacity: 0, scale: 0.85, visible: false });
        var fromB = withState(snapshot(destT), { absOpacity: 0, scale: 1.15, visible: true });
        var toB = snapshot(destT);
        addClip(d, function (t) {
          var p = ease.inOutCubic(clamp(t, 0, 1));
          applyState(target, mixState(fromA, toA, p));
          applyState(destT, mixState(fromB, toB, p));
        }, "Transform");
        virtual = toA;
        return api;
      },
      transformMatchingTex: function (dest, d) {
        d = d == null ? 0.9 : d;
        var c = transformMatchingTexClip(target && target.kind === "katex" ? target.obj : target, dest, cursor, d, "TransformMatchingTex");
        clips.push(c);
        cursor += c.dur;
        if (target && target.kind === "katex" && typeof dest === "string") {
          virtual = withState(virtual || snapshot(target), { tex: dest });
          target.tex = dest;
        }
        return api;
      },
      shift: function (vec, d) {
        d = d == null ? 0.6 : d;
        var v = Array.isArray(vec) ? vec : [vec || 0, 0, 0];
        var pair = statePair({ position: [v[0] || 0, v[1] || 0, v[2] || 0] });
        var res = tween(d, pair ? pair.from : null, pair ? pair.to : null, "Shift", ease.smooth);
        if (pair) virtual = pair.to;
        return res;
      },
      scaleTo: function (s, d) {
        d = d == null ? 0.6 : d;
        var arr = Array.isArray(s) ? s : [Number(s) || 1, Number(s) || 1, Number(s) || 1];
        var base = virtual || snapshot(target);
        var pair = statePair({});
        if (pair) {
          pair.to.scale = arr.slice(0, 3);
          var res = tween(d, pair.from, pair.to, "ScaleTo", ease.smooth);
          virtual = pair.to;
          return res;
        }
        return api;
      },
      rotate: function (angle, d) {
        d = d == null ? 0.6 : d;
        var r = Array.isArray(angle) ? angle : [0, 0, Number(angle) || 0];
        var pair = statePair({ rotation: [r[0] || 0, r[1] || 0, r[2] || 0] });
        var res = tween(d, pair ? pair.from : null, pair ? pair.to : null, "Rotate", ease.smooth);
        if (pair) virtual = pair.to;
        return res;
      },
      indicate: function (d) { return pulse(d == null ? 0.7 : d, "indicate", pulseDefaults.color, "Indicate"); },
      circumscribe: function (color, d) { return pulse(d == null ? 0.8 : d, "circumscribe", color || "#ffd166", "Circumscribe"); },
      flash: function (d) { return pulse(d == null ? 0.35 : d, "flash", "#ffffff", "Flash"); },
      then: function (next) {
        if (!next) return api;
        var more = clipsOf(next, cursor);
        for (var i = 0; i < more.length; i++) clips.push(more[i]);
        cursor = clips.reduce(function (mx, c) { return Math.max(mx, c.at + c.dur); }, 0);
        return api;
      },
      at: function (t) { cursor = Math.max(0, Number(t) || 0); return api; },
      clips: function () { return clips.slice(); },
      duration: function () { return clips.reduce(function (mx, c) { return Math.max(mx, c.at + c.dur); }, 0); },
      play: function (opts) { return playSequence(clips.slice(), opts); }
    };
    return api;
  }
  function isFormulaSpec(o) { return isFormula(o) || typeof o === "string"; }
  function clipsOf(thing, offset) {
    offset = Number(offset) || 0;
    if (!thing) return [];
    if (Array.isArray(thing)) {
      var out = [];
      for (var i = 0; i < thing.length; i++) out = out.concat(clipsOf(thing[i], offset));
      return out;
    }
    if (typeof thing.clips === "function") {
      return clipsOf(thing.clips(), offset);
    }
    if (Array.isArray(thing.clips)) {
      return thing.clips.map(function (c) { return makeClip(c.at + offset, c.dur, c.fn, c.label); });
    }
    if (typeof thing.apply === "function" && typeof thing.duration === "number") {
      var d = thing.duration;
      return [makeClip(offset, d, function (t) { thing.apply(t); }, thing.cls || "Animation")];
    }
    if (typeof thing.fn === "function") {
      return [makeClip((thing.at || 0) + offset, thing.dur || 0.6, thing.fn, thing.label || "")];
    }
    return [];
  }

  /* ------------------------------------------------------------------------
   * 5. ManimCE 风格动画类工厂
   * ---------------------------------------------------------------------- */
  function animClass(name, ctor) {
    return function () {
      var args = Array.prototype.slice.call(arguments);
      var built;
      try { built = ctor.apply(null, args); }
      catch (e) { built = { clips: [], apply: function () {}, duration: 0 }; }
      built.cls = name;
      if (typeof built.clips !== "function") {
        var cs = built.clips || [];
        built.clips = function () { return cs.slice(); };
      }
      built.play = function (opts) { return playSequence(built.clips(), opts); };
      if (typeof built.apply !== "function") {
        built.apply = function (t) { playSingle(built.clips(), t); };
      }
      return built;
    };
  }
  function simpleClass(name, method, args, dflt) {
    return animClass(name, function (obj, d) {
      var dur = d == null ? dflt : d;
      var b = makeBuilder(obj);
      b[method](dur);
      return { clips: b.clips(), duration: b.duration(), apply: function (t) { playSingle(b.clips(), t); } };
    });
  }
  function playSingle(clips, t) {
    for (var i = 0; i < clips.length; i++) {
      var c = clips[i];
      var local = clamp((t * c.dur - c.at) / c.dur, 0, 1);
      // t 为 0..1 的整体进度时，按各 clip 的 at/dur 换算
      var total = clips.reduce(function (mx, x) { return Math.max(mx, x.at + x.dur); }, 0.0001);
      local = clamp((t * total - c.at) / c.dur, 0, 1);
      safe(function () { c.fn(local); });
    }
  }
  var Create = simpleClass("Create", "create", [], 0.8);
  var Write = simpleClass("Write", "write", [], 0.9);
  var FadeIn = simpleClass("FadeIn", "fadeIn", [], 0.6);
  var FadeOut = simpleClass("FadeOut", "fadeOut", [], 0.6);
  var Indicate = simpleClass("Indicate", "indicate", [], 0.7);
  var Circumscribe = animClass("Circumscribe", function (obj, color, d) {
    var b = makeBuilder(obj);
    b.circumscribe(color, d == null ? 0.8 : d);
    return { clips: b.clips(), duration: b.duration() };
  });
  var Flash = animClass("Flash", function (obj, d, color) {
    var b = makeBuilder(obj);
    b.flash(d == null ? 0.35 : d);
    return { clips: b.clips(), duration: b.duration() };
  });
  var Transform = animClass("Transform", function (obj, target, d) {
    var b = makeBuilder(obj);
    b.transform(target, d == null ? 0.8 : d);
    return { clips: b.clips(), duration: b.duration() };
  });
  var TransformMatchingTex = animClass("TransformMatchingTex", function (obj, target, d) {
    var b = makeBuilder(obj);
    b.transformMatchingTex(target, d == null ? 0.9 : d);
    return { clips: b.clips(), duration: b.duration() };
  });
  var ReplacementTransform = animClass("ReplacementTransform", function (obj, target, d) {
    var b = makeBuilder(obj);
    b.transform(target, d == null ? 0.8 : d);
    b.clips()[0] && (b.clips()[0].label = "ReplacementTransform");
    return { clips: b.clips(), duration: b.duration() };
  });
  var GrowArrow = animClass("GrowArrow", function (obj, d) {
    var b = makeBuilder(obj);
    var dur = d == null ? 0.7 : d;
    var base = b.target ? snapshot(b.target) : null;
    if (base) {
      var from = withState(base, { absOpacity: 1, scale: [0.02, 0.02, 0.02], reveal: 0, visible: true });
      b.at(0);
      b.then(makeClip(0, dur, function (t) {
        applyState(b.target, mixState(from, base, ease.outCubic(clamp(t, 0, 1))));
      }, "GrowArrow"));
    }
    return { clips: b.clips(), duration: b.duration() };
  });
  var ShowPassingFlash = animClass("ShowPassingFlash", function (obj, d, color) {
    var b = makeBuilder(obj);
    var dur = d == null ? 0.7 : d;
    var base = b.target ? snapshot(b.target) : null;
    if (base) {
      b.then(makeClip(0, dur, function (t) {
        var p = clamp(t, 0, 1);
        var band = Math.exp(-Math.pow((p - 0.5) / 0.16, 2));
        applyState(b.target, withState(base, {}));
        var el = b.target.el;
        if (el && el.style) el.style.boxShadow = band > 0.02 ? "0 0 " + (16 * band).toFixed(1) + "px " + (color || "#63e6e2") : "";
      }, "ShowPassingFlash"));
    }
    return { clips: b.clips(), duration: b.duration() };
  });
  var LaggedStart = animClass("LaggedStart", function (items, lag, d) {
    var cs = [], cursor = 0;
    var step = lag == null ? 0.12 : lag;
    var list = Array.isArray(items) ? items : [items];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var sub = clipsOf(item, cursor);
      cs = cs.concat(sub);
      cursor += step;
    }
    return { clips: cs, duration: cs.reduce(function (mx, c) { return Math.max(mx, c.at + c.dur); }, 0) };
  });

  /* ------------------------------------------------------------------------
   * 6. 覆盖层：教学字幕 / 公式展示层
   * ---------------------------------------------------------------------- */
  function ensureOverlayDom() {
    var d = doc();
    if (!d || !d.createElement) return null;
    var stage = null;
    try {
      if (typeof d.querySelector === "function") stage = d.querySelector("#stage") || d.body;
    } catch (e) {}
    if (!stage) stage = d.body;
    if (!stage || !stage.appendChild) return d.body || null;
    var cap = safe(function () { return d.querySelector("#labV3Caption"); });
    if (!cap) {
      cap = d.createElement("div");
      cap.id = "labV3Caption";
      cap.style && (cap.style.position = "absolute");
      cap.style && (cap.style.left = "50%");
      cap.style && (cap.style.bottom = "96px");
      cap.style && (cap.style.transform = "translateX(-50%)");
      cap.style && (cap.style.padding = "8px 16px");
      cap.style && (cap.style.borderRadius = "8px");
      cap.style && (cap.style.background = "rgba(12,14,20,.86)");
      cap.style && (cap.style.border = "1px solid rgba(99,230,226,.35)");
      cap.style && (cap.style.color = "#e9f3f5");
      cap.style && (cap.style.fontSize = "14px");
      cap.style && (cap.style.lineHeight = "1.5");
      cap.style && (cap.style.maxWidth = "min(78%,680px)");
      cap.style && (cap.style.textAlign = "center");
      cap.style && (cap.style.pointerEvents = "none");
      cap.style && (cap.style.zIndex = "12");
      cap.style && (cap.style.opacity = "0");
      cap.style && (cap.style.display = "none");
      safe(function () { stage.appendChild(cap); });
    }
    var fx = safe(function () { return d.querySelector("#labV3Formula"); });
    if (!fx) {
      fx = d.createElement("div");
      fx.id = "labV3Formula";
      fx.style && (fx.style.position = "absolute");
      fx.style && (fx.style.left = "50%");
      fx.style && (fx.style.top = "44px");
      fx.style && (fx.style.transform = "translateX(-50%)");
      fx.style && (fx.style.padding = "8px 18px");
      fx.style && (fx.style.borderRadius = "8px");
      fx.style && (fx.style.background = "rgba(12,14,20,.72)");
      fx.style && (fx.style.border = "1px solid rgba(161,120,255,.28)");
      fx.style && (fx.style.color = "#fff");
      fx.style && (fx.style.fontSize = "20px");
      fx.style && (fx.style.pointerEvents = "none");
      fx.style && (fx.style.zIndex = "12");
      fx.style && (fx.style.opacity = "0");
      fx.style && (fx.style.display = "none");
      safe(function () { stage.appendChild(fx); });
    }
    return { caption: cap, formula: fx };
  }
  function caption(text, opts) {
    opts = opts || {};
    var ov = ensureOverlayDom();
    if (!ov || !ov.caption) return makeClip(0, 0.01, function () {}, "caption");
    var el = ov.caption;
    if (typeof el.textContent === "string") el.textContent = String(text || "");
    var at = opts.at || 0, dur = opts.dur == null ? 1.2 : opts.dur;
    return makeClip(at, dur, function (t) {
      var p = clamp(t, 0, 1);
      var a = p < 0.18 ? p / 0.18 : (p > 0.82 ? (1 - p) / 0.18 : 1);
      el.style.opacity = String(clamp(a, 0, 1));
      el.style.display = a <= 0.001 ? "none" : "";
    }, "caption:" + String(text || "").slice(0, 24));
  }
  function formula(tex, opts) {
    opts = opts || {};
    var ov = ensureOverlayDom();
    var el = opts.el || (ov && ov.formula) || safe(function () { return doc().createElement("span"); });
    renderTex(tex, el);
    var h = { katex: String(tex), el: el };
    if (opts.at != null || opts.dur != null) {
      var at = opts.at || 0, dur = opts.dur == null ? 0.6 : opts.dur;
      var b = makeBuilder(h);
      b.at(at).fadeIn(dur);
      return { handle: h, clips: b.clips() };
    }
    return h;
  }

  /* ------------------------------------------------------------------------
   * 7. 序列编译 / 播放 / 时间轴
   * ---------------------------------------------------------------------- */
  var registry = Object.create(null);
  var playback = {
    clips: [], total: 0, time: 0, playing: false, paused: false,
    rafId: null, startWall: 0, pausedTime: 0, speed: 1, loop: false,
    currentId: "", label: "", onUpdate: null, onComplete: null,
    hostSync: false, mapToTimeline: false, timelineBase: TIMELINE_BASE
  };

  function compileSeq(seq, opts) {
    opts = opts || {};
    var clips = [];
    var meta = { title: "", narration: "", duration: 0 };
    var api = makeSceneApi();
    var isFactory = typeof seq === "function" || (seq && typeof seq.build === "function");
    if (isFactory) {
      var spec = typeof seq === "function" ? null : seq;
      var ret = null, extra = [];
      if (typeof seq === "function") {
        ret = safe(function () { return seq(api); });
        if (ret && typeof ret.build === "function") {
          spec = ret;
          extra = safe(function () { return ret.build(api); });
        } else if (ret && typeof ret === "object") {
          if (!ret.clips && !ret.fn) spec = ret;
          extra = ret;
        }
      } else {
        extra = safe(function () { return seq.build(api); });
      }
      if (spec) {
        meta.title = spec.title || "";
        meta.narration = spec.narration || "";
        meta.duration = Number(spec.duration) || 0;
      }
      clips = api.clips.concat(clipsOf(extra, 0));
      if (!meta.duration) meta.duration = clips.reduce(function (mx, c) { return Math.max(mx, c.at + c.dur); }, 0);
    } else {
      clips = clipsOf(seq, 0);
      if (seq && typeof seq === "object") {
        meta.title = seq.title || "";
        meta.narration = seq.narration || "";
        meta.duration = Number(seq.duration) || clips.reduce(function (mx, c) { return Math.max(mx, c.at + c.dur); }, 0);
      }
    }
    // 若显式声明 duration 且要求映射到 12s 基准，则按比例缩放时间片
    if (opts.mapToTimeline && meta.duration > 0) {
      var scale = playback.timelineBase / meta.duration;
      clips = clips.map(function (c) { return makeClip(c.at * scale, c.dur * scale, c.fn, c.label); });
      meta.duration = playback.timelineBase;
    }
    return { clips: clips, meta: meta, duration: clips.reduce(function (mx, c) { return Math.max(mx, c.at + c.dur); }, meta.duration || 0) };
  }
  function makeSceneApi() {
    var clips = [];
    var self = {
      clips: clips,
      _push: function (c) { clips = clips.concat(clipsOf(c, 0)); self.clips = clips; return c; },
      fadeIn: function (o, d, at) { return self._push(makeBuilder(o, at || 0).fadeIn(d)); },
      fadeOut: function (o, d, at) { return self._push(makeBuilder(o, at || 0).fadeOut(d)); },
      create: function (o, d, at) { return self._push(makeBuilder(o, at || 0).create(d)); },
      write: function (o, d, at) { return self._push(makeBuilder(o, at || 0).write(d)); },
      transform: function (o, dst, d, at) { return self._push(makeBuilder(o, at || 0).transform(dst, d)); },
      transformMatchingTex: function (src, dst, d, at) { return self._push(makeBuilder(src, at || 0).transformMatchingTex(dst, d)); },
      shift: function (o, v, d, at) { return self._push(makeBuilder(o, at || 0).shift(v, d)); },
      scaleTo: function (o, s, d, at) { return self._push(makeBuilder(o, at || 0).scaleTo(s, d)); },
      rotate: function (o, a, d, at) { return self._push(makeBuilder(o, at || 0).rotate(a, d)); },
      indicate: function (o, d, at) { return self._push(makeBuilder(o, at || 0).indicate(d)); },
      circumscribe: function (o, c, d, at) { return self._push(makeBuilder(o, at || 0).circumscribe(c, d)); },
      flash: function (o, d, at) { return self._push(makeBuilder(o, at || 0).flash(d)); },
      caption: function (text, o) { return self._push(caption(text, o)); },
      formula: formula,
      lagged: function (items, fn, o) {
        o = o || {};
        var lag = o.lag == null ? 0.12 : o.lag;
        var at = o.at || 0;
        var list = Array.isArray(items) ? items : [];
        for (var i = 0; i < list.length; i++) {
          var res = safe(function () { return fn(list[i], i); });
          if (res) self._push(clipsOf(res, at + i * lag));
        }
        return self;
      },
      clip: function (at, dur, fn, label) { clips.push(makeClip(at, dur, fn, label)); return self; },
      host: function () { return G.__lab || null; },
      hostGroup: function () {
        var L = G.__lab;
        return (L && (L.group || G.__labGroup)) || null;
      },
      kids: function () {
        var g = self.hostGroup();
        return g && g.children ? Array.prototype.slice.call(g.children) : [];
      },
      pick: function (i) { var k = self.kids(); return k[i] || null; },
      runtime: function () { return G.__lab && G.__lab.runtime ? G.__lab.runtime : null; },
      state: function () { return G.__lab && G.__lab.state ? G.__lab.state : {}; },
      elapsed: function () { return G.__lab && typeof G.__lab.elapsed === "number" ? G.__lab.elapsed : 0; }
    };
    return self;
  }
  function evaluate(time) {
    var cs = playback.clips;
    var t = clamp(time, 0, playback.total || 0.0001);
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      var local = clamp((t - c.at) / c.dur, 0, 1);
      try { c.fn(local); } catch (e) { /* 单条 clip 异常不阻塞整段叙事 */ }
    }
    playback.time = t;
    if (playback.onUpdate) safe(function () { playback.onUpdate(t01(), cLabel(t)); });
  }
  function t01() {
    return playback.total > 0 ? clamp(playback.time / playback.total, 0, 1) : 0;
  }
  function cLabel(t) {
    var label = "";
    for (var i = 0; i < playback.clips.length; i++) {
      var c = playback.clips[i];
      if (t >= c.at && t < c.at + c.dur && c.label) label = c.label;
    }
    return label || playback.label;
  }
  function tickFrame() {
    playback.rafId = null;
    if (!playback.playing || playback.paused) return;
    var t;
    if (playback.hostSync && G.__lab && typeof G.__lab.elapsed === "number") {
      t = (G.__lab.elapsed % playback.timelineBase) / playback.timelineBase * playback.total;
    } else {
      var wall = (now() - playback.startWall) / 1000;
      t = playback.pausedTime + wall * playback.speed;
    }
    if (t >= playback.total) {
      if (playback.loop) {
        playback.startWall = now();
        playback.pausedTime = 0;
        evaluate(0);
      } else {
        evaluate(playback.total);
        playback.playing = false;
        playback.time = playback.total;
        if (playback.onComplete) safe(function () { playback.onComplete(state()); });
        return;
      }
    } else evaluate(t);
    if (playback.playing) playback.rafId = raf(tickFrame);
  }
  function playSequence(seq, opts) {
    opts = opts || {};
    stop();
    var compiled = compileSeq(seq, opts);
    playback.clips = compiled.clips;
    playback.total = compiled.duration;
    playback.time = 0;
    playback.pausedTime = 0;
    playback.speed = opts.speed == null ? 1 : (Number(opts.speed) || 1);
    playback.loop = !!opts.loop;
    playback.hostSync = !!opts.hostSync;
    playback.mapToTimeline = !!opts.mapToTimeline;
    playback.currentId = opts.id || compiled.meta.title || "";
    playback.label = compiled.meta.title || "";
    playback.onUpdate = typeof opts.onUpdate === "function" ? opts.onUpdate : null;
    playback.onComplete = typeof opts.onComplete === "function" ? opts.onComplete : null;
    playback.playing = true;
    playback.paused = false;
    playback.startWall = now();
    evaluate(0);
    playback.rafId = raf(tickFrame);
    return state();
  }
  function register(id, seqFactory) {
    if (!id) return false;
    registry[String(id)] = seqFactory;
    return true;
  }
  function unregister(id) { delete registry[String(id)]; }
  function registered() {
    var out = [];
    for (var k in registry) if (Object.prototype.hasOwnProperty.call(registry, k)) out.push(k);
    return out;
  }
  function play(id, opts) {
    opts = opts || {};
    var seq = registry[String(id)];
    if (!seq) return { ok: false, reason: "未注册序列: " + id, playing: false, time: 0, t01: 0 };
    var st = playSequence(seq, Object.assign({}, opts, { id: id }));
    st.ok = true;
    return st;
  }
  function seek(t01) {
    var p = clamp(Number(t01) || 0, 0, 1);
    if (playback.playing) {
      playback.paused = true;
      playback.pausedTime = p * playback.total;
      playback.startWall = now();
      if (playback.rafId != null) { caf(playback.rafId); playback.rafId = null; }
    }
    evaluate(p * playback.total);
    return state();
  }
  function stop() {
    if (playback.rafId != null) caf(playback.rafId);
    playback.rafId = null;
    playback.playing = false;
    playback.paused = false;
    return state();
  }
  function pause() {
    if (playback.playing && !playback.paused) {
      playback.pausedTime = clamp(playback.time, 0, playback.total);
      playback.paused = true;
      if (playback.rafId != null) { caf(playback.rafId); playback.rafId = null; }
    }
    return state();
  }
  function resume() {
    if (playback.playing && playback.paused) {
      playback.startWall = now();
      playback.paused = false;
      playback.rafId = raf(tickFrame);
    }
    return state();
  }
  function state() {
    return {
      playing: playback.playing,
      paused: playback.paused,
      backend: activeBackend,
      time: playback.time,
      t01: t01(),
      duration: playback.total,
      timelineBase: playback.timelineBase,
      currentId: playback.currentId,
      label: cLabel(playback.time),
      clips: playback.clips.length,
      fallbackReason: fallbackReason,
      engines: engines()
    };
  }
  function timeline() {
    var L = G.__lab;
    return {
      base: TIMELINE_BASE,
      hostElapsed: L && typeof L.elapsed === "number" ? L.elapsed : 0,
      hostProgress: L && typeof L.elapsed === "number" ? (L.elapsed % TIMELINE_BASE) / TIMELINE_BASE : 0,
      directorTime: playback.time,
      directorProgress: t01()
    };
  }

  /* ------------------------------------------------------------------------
   * 8. attachSteps：包装 v2 分步模式（失败不阻塞原功能）
   * ---------------------------------------------------------------------- */
  var stepsRef = null;
  var stepsAttached = false;
  function hostCallStep(btn, force) {
    if (!force) {
      try {
        if (btn.__labV3StepBypass) { delete btn.__labV3StepBypass; return; }
      } catch (e) {}
    }
    var orig = btn.onclick;
    if (typeof orig === "function") safe(function () { orig.call(btn); });
  }
  function autoStepSequence(id, idx) {
    var def = stepsRef && stepsRef[id];
    if (typeof def !== "function") return null;
    var L = G.__lab;
    var kids = (L && (L.group || G.__labGroup) && (L.group || G.__labGroup).children) || [];
    var sets;
    try { sets = def(L ? L.state : {}, Array.prototype.slice.call(kids)); }
    catch (e) { return null; }
    if (!Array.isArray(sets) || !sets[idx]) return null;
    var vis = sets[idx] === null ? kids.map(function (_, i) { return i; }) : sets[idx];
    var visSet = {};
    for (var i = 0; i < vis.length; i++) visSet[vis[i]] = true;
    var clips = [];
    for (var j = 0; j < kids.length; j++) {
      var o = kids[j];
      if (!o) continue;
      if (visSet[j]) clips = clips.concat(makeBuilder(o, Math.min(j * 0.04, 0.25)).create(0.45).clips());
      else clips = clips.concat(makeBuilder(o, 0).fadeOut(0.28).clips());
    }
    return clips.length ? { clips: clips, duration: 0.8, label: "step:" + id + ":" + idx } : null;
  }
  function onStepClick(e) {
    try {
      var t = e && e.target;
      if (!t || typeof t.closest !== "function") return;
      var btn = t.closest("#lxStepBar .lx-chip, #lxStepBar #lxPrev, #lxStepBar #lxNext");
      if (!btn) return;
      if (btn.__labV3StepBypass || e.__labV3StepBypass) return;
      var L = G.__lab;
      var id = L && L.current ? L.current : "";
      var idx = btn.id === "lxPrev" || btn.id === "lxNext" ? -1 : parseInt(btn.getAttribute("data-i"), 10);
      var key = btn.id === "lxPrev" ? "step:" + id + ":prev" : (btn.id === "lxNext" ? "step:" + id + ":next" : "step:" + id + ":" + idx);
      var seq = registry[key] || autoStepSequence(id, Math.max(0, idx));
      if (!seq) return; // 无对应动画 → 完全交还 v2
      e.stopPropagation && e.stopPropagation();
      e.preventDefault && e.preventDefault();
      var called = false;
      function restore() {
        if (called) return;
        called = true;
        btn.__labV3StepBypass = true;
        hostCallStep(btn, true); // 恢复 v2 常规显隐
      }
      playSequence(seq, { id: key, speed: 1.15, onComplete: restore });
      setTimeout(restore, 1200); // 安全兜底，永不阻塞 v2
    } catch (err) {
      // 任何异常都不阻塞原有分步功能
      var target = e && e.target;
      if (target && typeof target.closest === "function") {
        var b2 = target.closest("#lxStepBar .lx-chip, #lxStepBar #lxPrev, #lxStepBar #lxNext");
        if (b2) hostCallStep(b2);
      }
    }
  }
  function attachSteps(STEPS) {
    stepsRef = STEPS || null;
    var d = doc();
    if (!d || typeof d.addEventListener !== "function") return false;
    if (!stepsAttached) {
      try {
        d.addEventListener("click", onStepClick, true);
        stepsAttached = true;
      } catch (e) { return false; }
    }
    return true;
  }

  /* ------------------------------------------------------------------------
   * 9. 导出门面
   * ---------------------------------------------------------------------- */
  V3.anim = {
    version: VERSION,
    TIMELINE_BASE: TIMELINE_BASE,
    use: use,
    backend: backend,
    engines: engines,
    attachEngine: attachEngine,
    animate: makeBuilder,
    Create: Create, Write: Write, FadeIn: FadeIn, FadeOut: FadeOut,
    Transform: Transform, TransformMatchingTex: TransformMatchingTex,
    ReplacementTransform: ReplacementTransform, LaggedStart: LaggedStart,
    Circumscribe: Circumscribe, Indicate: Indicate, GrowArrow: GrowArrow,
    Flash: Flash, ShowPassingFlash: ShowPassingFlash,
    register: register, unregister: unregister, registered: registered,
    play: play, playSequence: playSequence,
    seek: seek, stop: stop, pause: pause, resume: resume, state: state,
    attachSteps: attachSteps,
    caption: caption, formula: formula,
    timeline: timeline,
    _tokenizeTex: tokenizeTex,
    _ease: ease
  };
})(typeof window !== "undefined" ? window : globalThis);
