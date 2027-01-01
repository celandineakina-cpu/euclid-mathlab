/* ============================================================================
 * LabV3 · 5 个样板实验开场叙事序列 (M2)
 * 文件: engine/scenes_anim.js  →  window.LabV3.animScenes
 *
 * 经典 IIFE，依赖 window.LabV3.anim；缺依赖时静默降级，无顶层 throw。
 * 每个序列 2.5–4s，含教学字幕/旁白 + KaTeX 公式变形，native 后端完整可播。
 * ============================================================================ */
(function (global) {
  "use strict";

  var G = global || (typeof window !== "undefined" ? window : globalThis);
  var V3 = (G.LabV3 = G.LabV3 || {});
  var anim = V3.anim;
  var registeredIds = ["derivative", "fourier", "lorenz", "galton", "surface"];

  function pick(api, i) { return api.pick(i); }
  function safeObj(o) { return o || null; }
  function fade(api, o, d, at) { if (o) api.fadeIn(o, d, at); }
  function create(api, o, d, at) { if (o) api.create(o, d, at); }
  function write(api, o, d, at) { if (o) api.write(o, d, at); }

  /* ------------------------------------------------------------------------
   * 1. derivative · 割线 → h→0 → 切线
   * ---------------------------------------------------------------------- */
  var derivative = function () {
    return {
      title: "导数：割线逼近切线",
      narration: "先取两点连成割线；令 h 趋于 0，割线绕定点旋转，其极限就是切线，割线斜率的极限即导数 f'(x)。",
      duration: 3.2,
      build: function (api) {
        var kids = api.kids();
        var F = api.formula("\\frac{f(x+h)-f(x)}{h}");

        api.caption("① 两点确定一条割线，斜率 = Δy / Δx", { at: 0, dur: 0.95 });
        api.caption("② 令 h → 0，割线绕 x 点旋转逼近切线", { at: 0.95, dur: 1.05 });
        api.caption("③ 极限斜率就是切线斜率 f'(x)", { at: 2.0, dur: 1.2 });

        // 曲线与割线依次勾画
        create(api, safeObj(pick(api, 0)), 0.7, 0.05);
        fade(api, safeObj(pick(api, 1)), 0.65, 0.55);
        api.lagged(kids.slice(0, Math.min(3, kids.length)), function (o, i) {
          return anim.animate(o).create(0.5);
        }, { at: 0.12, lag: 0.28 });

        // 公式变形：差商 → 极限切线
        api.fadeIn(F, 0.55, 0.15);
        api.transformMatchingTex(F, "\\frac{f(x+h)-f(x)}{h}\\xrightarrow{h\\to 0}f'(x)", 1.0, 0.9);
        api.transformMatchingTex(F, "f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}", 1.0, 2.05);

        // 切线出现 + 高亮
        create(api, safeObj(pick(api, 2)), 0.7, 1.95);
        if (pick(api, 2)) api.indicate(pick(api, 2), 0.55, 2.55);
        fade(api, safeObj(pick(api, 3)), 0.5, 2.65);
      }
    };
  };

  /* ------------------------------------------------------------------------
   * 2. fourier · 旋转圆 → 谐波叠加 → 方波逼近
   * ---------------------------------------------------------------------- */
  var fourier = function () {
    return {
      title: "傅里叶级数：用旋转圆画方波",
      narration: "每个谐波是一支匀速旋转的向量，把奇数次谐波首尾相接，笔尖的轨迹就逐步逼近方波。",
      duration: 3.6,
      build: function (api) {
        var kids = api.kids();
        var F = api.formula("\\sum_{k=1}^{\\infty}\\frac{\\sin((2k-1)x)}{2k-1}");

        api.caption("① 一个圆对应一个频率：旋转向量投影就是正弦波", { at: 0, dur: 1.05 });
        api.caption("② 奇数次谐波首尾相接，振幅按 1/(2k-1) 衰减", { at: 1.05, dur: 1.2 });
        api.caption("③ 叠加越多项，合成曲线越接近方波", { at: 2.25, dur: 1.35 });

        create(api, safeObj(pick(api, 0)), 0.6, 0.05);
        if (pick(api, 0)) api.rotate(pick(api, 0), Math.PI * 0.5, 1.4, 0.25);
        api.lagged(kids.slice(1, Math.min(6, kids.length)), function (o) {
          return anim.animate(o).fadeIn(0.55);
        }, { at: 0.65, lag: 0.24 });

        api.fadeIn(F, 0.5, 0.1);
        api.transformMatchingTex(F,
          "\\sum_{k=1}^{\\infty}\\frac{\\sin((2k-1)x)}{2k-1}=\\sin x+\\frac{\\sin 3x}{3}+\\frac{\\sin 5x}{5}+\\cdots",
          1.2, 1.15);
        api.transformMatchingTex(F,
          "f(x)=\\frac{4}{\\pi}\\sum_{k=1}^{\\infty}\\frac{\\sin((2k-1)x)}{2k-1}\\to \\mathrm{square}\\,\\mathrm{wave}",
          1.05, 2.45);

        if (pick(api, kids.length - 1)) api.create(pick(api, kids.length - 1), 0.8, 2.2);
        api.lagged(kids.slice(-3), function (o) {
          return anim.animate(o).indicate(0.45);
        }, { at: 2.6, lag: 0.2 });
      }
    };
  };

  /* ------------------------------------------------------------------------
   * 3. lorenz · 初值分岔 → 蝴蝶轨迹逐步勾画
   * ---------------------------------------------------------------------- */
  var lorenz = function () {
    return {
      title: "洛伦兹吸引子：蝴蝶效应",
      narration: "两条轨道初始只差百万分之一，却按指数速度分离；它们既不重合也不逃逸，最终绘出双翼蝴蝶。",
      duration: 3.4,
      build: function (api) {
        var kids = api.kids();
        var F = api.formula("\\dot{x}=\\sigma(y-x),\\quad \\dot{y}=x(\\rho-z)-y");

        api.caption("① 同一方程，两条轨道初值仅差 10⁻⁶", { at: 0, dur: 1.0 });
        api.caption("② 微小误差被指数放大：|Δ(t)| ~ e^{λt}", { at: 1.0, dur: 1.15 });
        api.caption("③ 轨迹被吸引子束缚，勾出双翼蝴蝶", { at: 2.15, dur: 1.25 });

        api.fadeIn(F, 0.5, 0.1);
        api.transformMatchingTex(F, "\\dot{z}=xy-\\beta z,\\quad \\Delta(0)=10^{-6}", 0.95, 0.95);
        api.transformMatchingTex(F, "|\\Delta(t)|\\sim |\\Delta(0)|e^{\\lambda t}\\ (\\lambda>0)", 1.0, 2.1);

        // STEPS.lorenz 中 [0,1,4] 为主轨道，先逐条勾画
        api.lagged([pick(api, 0), pick(api, 1), pick(api, 4)], function (o, i) {
          return anim.animate(o).create(0.85);
        }, { at: 0.25, lag: 0.45 });
        if (pick(api, 1)) api.indicate(pick(api, 1), 0.6, 1.5);
        if (pick(api, 4)) api.circumscribe(pick(api, 4), "#ffd166", 0.6, 2.35);
        api.lagged(kids.slice(2, Math.min(5, kids.length)), function (o) {
          return anim.animate(o).fadeIn(0.45);
        }, { at: 2.2, lag: 0.18 });
      }
    };
  };

  /* ------------------------------------------------------------------------
   * 4. galton · 单球路径 → 大量重复 → 二项分布成形
   * ---------------------------------------------------------------------- */
  var galton = function () {
    return {
      title: "高尔顿板：从单球到二项分布",
      narration: "一颗小球在钉板上左右等概率弹跳；重复成千上万次，落点堆积出二项分布，并在 n 很大时趋近正态。",
      duration: 3.2,
      build: function (api) {
        var kids = api.kids();
        var F = api.formula("P(X=k)=\\binom{n}{k}p^k(1-p)^{n-k}");

        api.caption("① 一颗小球：每次碰撞向左或向右各 1/2", { at: 0, dur: 0.95 });
        api.caption("② 大量重复：路径数服从二项分布 B(n, 1/2)", { at: 0.95, dur: 1.1 });
        api.caption("③ 柱高逐渐逼近钟形正态曲线", { at: 2.05, dur: 1.15 });

        api.lagged(kids.slice(0, Math.min(6, kids.length)), function (o) {
          return anim.animate(o).create(0.45);
        }, { at: 0.05, lag: 0.16 });
        if (pick(api, 6)) api.flash(pick(api, 6), 0.35, 0.7);

        api.fadeIn(F, 0.5, 0.2);
        api.transformMatchingTex(F, "P(X=k)=\\frac{n!}{k!(n-k)!}p^k(1-p)^{n-k}", 0.95, 1.0);
        api.transformMatchingTex(F, "B(n,\\tfrac12)\\xrightarrow{n\\to\\infty}\\mathcal{N}(\\mu,\\sigma^2)", 1.0, 2.1);

        api.lagged(kids.slice(6, Math.min(9, kids.length)), function (o) {
          return anim.animate(o).fadeIn(0.55);
        }, { at: 1.95, lag: 0.22 });
      }
    };
  };

  /* ------------------------------------------------------------------------
   * 5. surface · 网格逐层升起 → 切平面 → 梯度箭头
   * ---------------------------------------------------------------------- */
  var surface = function () {
    return {
      title: "多元函数：曲面、切平面与梯度",
      narration: "二元函数的图像是一片曲面；在某点用切平面做局部线性近似，梯度箭头指向上升最快的方向。",
      duration: 3.4,
      build: function (api) {
        var kids = api.kids();
        var F = api.formula("z=f(x,y)");

        api.caption("① 网格逐层升起，得到 z = f(x,y) 的山坡", { at: 0, dur: 1.0 });
        api.caption("② 在观察点铺开切平面：局部线性近似", { at: 1.0, dur: 1.1 });
        api.caption("③ 梯度 ∇f 指向上升最快的方向", { at: 2.1, dur: 1.3 });

        api.lagged(kids.slice(0, Math.min(4, kids.length)), function (o, i) {
          return anim.animate(o).create(0.55);
        }, { at: 0.1, lag: 0.22 });

        api.fadeIn(F, 0.5, 0.15);
        api.transformMatchingTex(F, "\\mathrm{d}f=f_x\\,\\mathrm{d}x+f_y\\,\\mathrm{d}y", 1.05, 1.05);
        api.transformMatchingTex(F, "\\nabla f=(f_x,\\,f_y)=\\arg\\max_{|\\mathbf{u}|=1}D_{\\mathbf{u}}f", 1.1, 2.15);

        if (pick(api, 4)) {
          api.create(pick(api, 4), 0.65, 1.1);
          api.circumscribe(pick(api, 4), "#63e6e2", 0.55, 1.75);
        }
        if (pick(api, 5)) api.create(pick(api, 5), 0.6, 2.2);
        api.lagged([pick(api, 5), pick(api, 6)], function (o) {
          return o ? anim.animate(o).indicate(0.45) : [];
        }, { at: 2.6, lag: 0.24 });
      }
    };
  };

  var scenes = {
    derivative: derivative,
    fourier: fourier,
    lorenz: lorenz,
    galton: galton,
    surface: surface
  };

  var apiOut = {
    version: "3.0.0-m2",
    scenes: scenes,
    ids: registeredIds.slice(),
    registered: function () {
      return anim && typeof anim.registered === "function" ? anim.registered() : [];
    },
    intro: function (id, opts) {
      if (!anim || typeof anim.play !== "function" || !scenes[id]) return null;
      return anim.play(id, opts);
    }
  };

  if (anim && typeof anim.register === "function") {
    for (var i = 0; i < registeredIds.length; i++) {
      (function (key) {
        try { anim.register(key, scenes[key]); }
        catch (e) { /* 注册失败不阻塞加载 */ }
      })(registeredIds[i]);
    }
  }
  V3.animScenes = apiOut;
})(typeof window !== "undefined" ? window : globalThis);
