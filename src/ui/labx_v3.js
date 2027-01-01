/* ============================================================
   LABV3 · 双引擎 UI 接入层
   工作台(LabScript/Py) · 符号推导 · 动画导演 · 课程 · 性能 · 关于
   只增不改：window.__lab 原有接口逐字冻结
   ============================================================ */
(function (g) {
  "use strict";
  var V3 = g.LabV3 = g.LabV3 || {};
  var COURSES = g.LABV3_COURSES || {};
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  };
  var toast = function (m) {
    var t = $("#toast");
    if (t) { t.textContent = m; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("show"); }, 2800); }
    else console.log("[LabV3]", m);
  };
  var tex = function (s) {
    try { return g.katex.renderToString(String(s), { throwOnError: false, displayMode: false }); }
    catch (e) { return esc(s); }
  };

  var ui = { open: false, tab: "work", built: false, courseId: null, replMode: "matlab", replVars: null };

  /* ---------- 冻结内核兼容门面：新增 API，不改旧 API ---------- */
  function exposeFacade() {
    var L = g.__lab;
    if (!L) return;
    if (!L.play && V3.anim) L.play = function (id, o) { return V3.anim.play(id, o); };
    if (!L.animate && V3.anim) L.animate = function (obj) { return V3.anim.animate(obj); };
    if (!L.matrix && V3.labscript) L.matrix = function (src) { return V3.labscript.eval(src); };
    if (!L.symbolic && V3.symbolic) L.symbolic = function (e, x) { return V3.symbolic.derive(e, x); };
    if (!L.py && V3.py) L.py = function (code, o) { return V3.py.run(code, o); };
    g.lab = L;
  }

  /* ---------- 导航补入 GPU 方程实验 ---------- */
  function rebuildNavV3() {
    var L = g.__lab, nav = $("#nav");
    if (!L || !nav || !L.experiments) return;
    var ids = ["heat", "wave", "schrodinger"].filter(function (id) { return !!L.experiments[id]; });
    if (!ids.length) return;
    if (nav.querySelector('[data-v3group="1"]')) return;
    var start = Object.keys(L.experiments).length - ids.length + 1;
    var html = '<div class="nav-group" data-v3group="1"><div class="nav-title">方程与场</div>';
    ids.forEach(function (id, k) {
      var sc = L.experiments[id];
      html += '<button class="nav-item" data-id="' + id + '"><span class="num">' +
        String(start + k).padStart(2, "0") + '</span><span class="name">' + esc(sc.title) +
        '</span><span class="tag">GPU</span></button>';
    });
    html += "</div>";
    nav.insertAdjacentHTML("beforeend", html);
    nav.querySelectorAll('[data-v3group="1"] .nav-item').forEach(function (n) {
      n.onclick = function () {
        var id = n.dataset.id;
        if (id === L.current) L.switchLab(id);
        else location.hash = "#" + id;
      };
    });
    var sh = $("#sideHead");
    if (sh) sh.textContent = "EXPERIMENTS · " + Object.keys(L.experiments).length;
  }

  /* ---------- 面板骨架 ---------- */
  function buildShell() {
    if (ui.built) return;
    ui.built = true;
    var actions = $(".top-actions");
    if (actions && !$("#lxV3Btn")) {
      var btn = document.createElement("button");
      btn.className = "icon-btn";
      btn.id = "lxV3Btn";
      btn.title = "双引擎工作台：矩阵脚本 / 符号推导 / 动画导演 / 课程 / 性能";
      btn.textContent = "引擎";
      btn.onclick = toggle;
      actions.appendChild(btn);
    }
    var tabs = [["work", "工作台"], ["symbol", "推导"], ["director", "导演"], ["course", "课程"], ["perf", "性能"], ["about", "关于"]];
    var d = document.createElement("div");
    d.id = "lxV3";
    d.innerHTML =
      '<div class="v3-head"><b>LAB V3 · 双引擎</b><small id="v3Status">内核就绪</small>' +
      '<button class="lx-close" id="v3Close" title="关闭">✕</button></div>' +
      '<div class="v3-tabs">' + tabs.map(function (t, i) {
        return '<button data-tab="' + t[0] + '"' + (i === 0 ? ' class="on"' : "") + ">" + t[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="v3-body">' + tabs.map(function (t) {
        return '<div class="v3-pane' + (t[0] === "work" ? " on" : "") + '" data-pane="' + t[0] + '"></div>';
      }).join("") + "</div>";
    document.body.appendChild(d);
    var cap = document.createElement("div");
    cap.id = "lxV3Caption";
    document.body.appendChild(cap);
    $("#v3Close").onclick = toggle;
    d.querySelectorAll(".v3-tabs button").forEach(function (b) {
      b.onclick = function () { selectTab(b.dataset.tab); };
    });
    renderWork();
    renderSymbol();
    renderDirector();
    renderCourse();
    renderPerf();
    renderAbout();
    document.addEventListener("lab:rebuild", function () { setTimeout(rebuildNavV3, 60); });
    setTimeout(rebuildNavV3, 300);
    setTimeout(rebuildNavV3, 1200);
  }

  function toggle() {
    ui.open = !ui.open;
    $("#lxV3").classList.toggle("open", ui.open);
    var b = $("#lxV3Btn");
    if (b) b.classList.toggle("on", ui.open);
    if (ui.open && V3.perf && V3.perf.start) V3.perf.start();
  }
  function selectTab(t) {
    ui.tab = t;
    var p = $("#lxV3");
    p.querySelectorAll(".v3-tabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === t); });
    p.querySelectorAll(".v3-pane").forEach(function (x) { x.classList.toggle("on", x.dataset.pane === t); });
    if (t === "director") renderDirector();
    if (t === "course") renderCourse();
    if (t === "perf") renderPerf();
  }
  function caption(html, ms) {
    var c = $("#lxV3Caption");
    if (!c) return;
    if (!html) { c.classList.remove("show"); return; }
    c.innerHTML = html;
    c.classList.add("show");
    clearTimeout(caption.t);
    if (ms) caption.t = setTimeout(function () { c.classList.remove("show"); }, ms);
  }
  V3.ui = { toggle: toggle, selectTab: selectTab, caption: caption, rebuildNav: rebuildNavV3 };

  /* ---------- Tab 1：工作台（LabScript / Py） ---------- */
  var DEFAULT_SCRIPT =
    "% 矩阵与特征值：可直接改数字再运行\n" +
    "A = [1,2;2,1]\n" +
    "eig(A)\n" +
    "x = 0:0.2:2\n" +
    "plot(x, sin(x))";
  function renderWork() {
    var pane = $('[data-pane="work"]');
    if (!pane) return;
    pane.innerHTML =
      '<h3>计算工作台</h3><p class="hint">矩阵脚本模式无需联网；Python/NumPy 深度模式首次点击才会加载运行时。</p>' +
      '<div class="v3-row"><button class="v3-b pri on" data-mode="matlab">矩阵脚本</button>' +
      '<button class="v3-b" data-mode="py">Py · NumPy</button>' +
      '<span id="v3EngState" class="v3-badge">JS 内核</span></div>' +
      '<textarea class="v3-code" id="v3Code">' + esc(DEFAULT_SCRIPT) + "</textarea>" +
      '<div class="v3-row"><button class="v3-b pri" id="v3Run">▶ 运行</button>' +
      '<button class="v3-b" id="v3Sample">载入示例</button>' +
      '<button class="v3-b" id="v3Help">语法速查</button>' +
      '<button class="v3-b" id="v3Clear">清空变量</button></div>' +
      '<pre class="v3-out" id="v3Out">就绪。支持 [1,2;3,4]、1:0.5:3、A\\b、eig/svd/inv/det/polyfit/plot。</pre>' +
      '<canvas class="v3-canvas" id="v3Plot" width="520" height="120"></canvas>';
    pane.querySelectorAll("[data-mode]").forEach(function (b) {
      b.onclick = function () {
        ui.replMode = b.dataset.mode;
        pane.querySelectorAll("[data-mode]").forEach(function (x) { x.classList.toggle("on", x === b); });
        var st = $("#v3EngState");
        if (st) st.textContent = ui.replMode === "py" ? "Pyodide 懒载" : "JS 内核";
      };
    });
    $("#v3Run").onclick = runWork;
    $("#v3Sample").onclick = function () { $("#v3Code").value = DEFAULT_SCRIPT; };
    $("#v3Clear").onclick = function () { ui.replVars = null; out("变量空间已清空"); };
    $("#v3Help").onclick = function () {
      var h = V3.labscript && V3.labscript.help ? V3.labscript.help() : "矩阵脚本引擎未就绪";
      out(String(typeof h === "string" ? h : JSON.stringify(h, null, 2)));
    };
    function out(txt, isErr) {
      var o = $("#v3Out"); if (!o) return;
      o.textContent = txt; o.classList.toggle("err", !!isErr);
    }
    function drawPlot(plots) {
      var cv = $("#v3Plot"); if (!cv || !plots || !plots.length) return;
      var ctx = cv.getContext("2d"), W = cv.width, H = cv.height;
      ctx.clearRect(0, 0, W, H); ctx.fillStyle = "#0b0b0d"; ctx.fillRect(0, 0, W, H);
      var all = [];
      plots.forEach(function (p) { (p.x || []).forEach(function (x, i) { all.push([x, p.y[i]]); }); });
      if (!all.length) return;
      var xs = all.map(function (a) { return a[0]; }), ys = all.map(function (a) { return a[1]; });
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
      var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      if (x1 === x0) x1 = x0 + 1; if (y1 === y0) y1 = y0 + 1;
      ctx.strokeStyle = "#2a3038"; ctx.beginPath(); ctx.moveTo(14, H - 14); ctx.lineTo(W - 10, H - 14); ctx.stroke();
      var colors = ["#63e6e2", "#f5c97b", "#a78bfa", "#7be0b6"];
      plots.forEach(function (p, k) {
        ctx.strokeStyle = colors[k % colors.length]; ctx.lineWidth = 1.8; ctx.beginPath();
        (p.x || []).forEach(function (x, i) {
          var px = 14 + (x - x0) / (x1 - x0) * (W - 26);
          var py = 12 + (1 - (p.y[i] - y0) / (y1 - y0)) * (H - 28);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
      });
    }
    async function runWork() {
      var src = $("#v3Code").value;
      var st = $("#v3Status");
      if (ui.replMode === "py") {
        if (!V3.py) { out("Python 模块未加载", true); return; }
        if (st) st.textContent = "加载 Pyodide…";
        out("正在初始化 Python 深度模式（首次需联网，之后走缓存）…");
        var lr = await V3.py.load();
        if (!lr || lr.ok === false) {
          out("Python 模式不可用：" + ((lr && lr.reason) || "当前环境不支持跨源 WASM Worker") +
            "\n已保留矩阵脚本模式，所有核心功能不受影响。", true);
          if (st) st.textContent = "JS 内核";
          return;
        }
        var r = await V3.py.run(src);
        out((r.stdout || "") + (r.result != null ? "\n" + String(r.result) : "") + (r.error ? "\nERROR: " + r.error : ""), !!r.error);
        if (st) st.textContent = "Pyodide 就绪";
        return;
      }
      if (!V3.labscript) { out("矩阵脚本引擎未就绪", true); return; }
      var t0 = performance.now(), res;
      try { res = V3.labscript.eval(src, ui.replVars || undefined); }
      catch (e) { out("执行出错：" + e.message, true); return; }
      if (!res.error) ui.replVars = res.vars;
      var lines = (res.output || []).slice();
      if (res.error) lines.push("ERROR: " + res.error);
      lines.push("── " + (performance.now() - t0).toFixed(1) + " ms · " + Object.keys(res.vars || {}).length + " 个变量");
      out(lines.join("\n"), !!res.error);
      drawPlot(res.plots);
      if (st) st.textContent = "JS 内核 · " + (performance.now() - t0).toFixed(1) + "ms";
    }
  }

  /* ---------- Tab 2：符号推导 ---------- */
  function renderSymbol() {
    var pane = $('[data-pane="symbol"]');
    if (!pane) return;
    pane.innerHTML =
      '<h3>符号推导</h3><p class="hint">输入表达式，逐条展示运算法则与变形步骤；公式直接排版，不显示任何来源标注。</p>' +
      '<input class="v3-in" id="v3Expr" value="x^2*sin(x)" placeholder="例如 x^2*sin(x) 或 (x^2+1)/(x-1)">' +
      '<div class="v3-row"><button class="v3-b pri" data-op="derive">求导</button>' +
      '<button class="v3-b" data-op="integrate">积分</button>' +
      '<button class="v3-b" data-op="simplify">化简</button>' +
      '<button class="v3-b" data-op="limit">极限 x→0</button>' +
      '<button class="v3-b" data-op="solve">解方程 =0</button></div>' +
      '<div id="v3SymOut"></div>';
    pane.querySelectorAll("[data-op]").forEach(function (b) {
      b.onclick = function () { runSymbol(b.dataset.op); };
    });
    pane.querySelector("#v3Expr").addEventListener("keydown", function (e) {
      if (e.key === "Enter") runSymbol("derive");
    });
  }
  function runSymbol(op) {
    var box = $("#v3SymOut"), expr = $("#v3Expr").value.trim();
    if (!box || !V3.symbolic) { if (box) box.innerHTML = '<pre class="v3-out err">符号引擎未就绪</pre>'; return; }
    var r;
    try {
      if (op === "derive") r = V3.symbolic.derive(expr, "x");
      else if (op === "integrate") r = V3.symbolic.integrate(expr, "x");
      else if (op === "simplify") r = V3.symbolic.simplify(expr);
      else if (op === "limit") r = V3.symbolic.limit(expr, "x", 0);
      else r = V3.symbolic.solve(expr, "x");
    } catch (e) { r = { ok: false, error: e.message }; }
    if (r && r.ok === false || (r && r.error)) {
      box.innerHTML = '<pre class="v3-out err">' + esc(r.error || "无法解析表达式") + "</pre>";
      return;
    }
    if (typeof r === "string") r = { result: r, latex: tex(r), steps: [] };
    var html = '<div class="v3-card"><b>结果</b><div>' + (r.latex || tex(r.result)) + "</div></div>";
    if (r.steps && r.steps.length) {
      html += '<h3 style="margin-top:12px">推导步骤</h3><div class="v3-steps">';
      r.steps.forEach(function (s, i) {
        html += '<div class="v3-step"><b>STEP ' + (i + 1) + " · " + esc(s.rule || "") + "</b>" +
          (s.before ? "<div>" + tex(s.before) + "</div>" : "") +
          "<div>" + tex(s.after || s.why || "") + "</div>" +
          (s.why ? '<small style="color:#9aa0aa">' + esc(s.why) + "</small>" : "") + "</div>";
      });
      html += "</div>";
    }
    box.innerHTML = html;
    if (g.__lab && g.__lab.switchLab && /sin|cos|tan/.test(expr)) { /* 可联动实验，不强制跳转 */ }
  }

  /* ---------- Tab 3：动画导演 ---------- */
  function renderDirector() {
    var pane = $('[data-pane="director"]');
    if (!pane || !V3.anim) return;
    var backs = V3.anim.engines ? V3.anim.engines() : { current: "native" };
    var defs = V3.anim.list ? V3.anim.list() : ["derivative", "fourier", "lorenz", "galton", "surface"];
    pane.innerHTML =
      '<h3>动画导演</h3><p class="hint">Manim 风格叙事时间轴，与 12 秒播放条同步；引擎不可用时自动降级，实验永不中断。</p>' +
      '<div class="v3-row"><span style="font-size:11px;color:#9aa0aa">引擎</span>' +
      ["native", "manim-web", "ecmanim"].map(function (b) {
        return '<button class="v3-b' + (backs.current === b ? " on" : "") + '" data-back="' + b + '">' + b + "</button>";
      }).join("") + '<span id="v3AnimMsg" class="v3-badge">就绪</span></div>' +
      '<div class="v3-prog"><i id="v3AnimBar"></i></div>' +
      '<div id="v3SeqList"></div>';
    pane.querySelectorAll("[data-back]").forEach(function (b) {
      b.onclick = async function () {
        var m = $("#v3AnimMsg");
        if (m) m.textContent = "切换中…";
        var r = await V3.anim.use(b.dataset.back);
        if (m) m.textContent = (r && r.ok === false) ? "已降级" : b.dataset.back;
        renderDirector();
      };
    });
    var list = $("#v3SeqList");
    defs.forEach(function (id) {
      var meta = V3.animScenes && V3.animScenes.scenes ? V3.animScenes.scenes[id] : null;
      var card = document.createElement("div");
      card.className = "v3-card";
      card.innerHTML = "<b>" + esc((meta && meta.title) || id) + '<span class="v3-badge gold">' +
        ((meta && meta.duration) || 3) + "s</span></b>" +
        "<small>" + esc((meta && meta.narration) || "分段叙事动画") + "</small>" +
        '<div class="v3-row"><button class="v3-b pri">▶ 播放叙事</button>' +
        '<button class="v3-b">跳转到实验</button></div>';
      card.querySelectorAll("button")[0].onclick = function () { playSeq(id); };
      card.querySelectorAll("button")[1].onclick = function () {
        if (g.__lab && g.__lab.experiments[id]) location.hash = "#" + id;
      };
      list.appendChild(card);
    });
  }
  function playSeq(id) {
    var bar = $("#v3AnimBar"), msg = $("#v3AnimMsg");
    if (!V3.anim) return;
    if (g.__lab && g.__lab.experiments[id] && g.__lab.current !== id) location.hash = "#" + id;
    var meta = V3.animScenes && V3.animScenes.scenes ? V3.animScenes.scenes[id] : null;
    if (meta && meta.narration) caption(esc(meta.narration), 7000);
    var p = V3.anim.play(id, {
      onProgress: function (t) { if (bar) bar.style.width = (t * 100).toFixed(1) + "%"; },
      onCaption: function (html) { caption(html, 4000); },
      onDone: function () { if (msg) msg.textContent = "播放完成"; setTimeout(function () { caption(null); }, 1200); }
    });
    if (p && p.catch) p.catch(function (e) { if (msg) msg.textContent = "降级播放"; toast("叙事引擎降级：" + e.message); });
  }

  /* ---------- Tab 4：课程（深度融合，界面零出处标签） ---------- */
  function renderCourse() {
    var pane = $('[data-pane="course"]');
    if (!pane) return;
    var ids = Object.keys(COURSES).filter(function (k) { return k !== "index"; });
    if (!ids.length) { pane.innerHTML = '<h3>课程包</h3><p class="hint">课程包尚未生成。</p>'; return; }
    var active = ui.courseId && COURSES[ui.courseId] ? ui.courseId : ids[0];
    ui.courseId = active;
    pane.innerHTML =
      '<h3>课程路线</h3>' +
      '<div class="v3-row">' + ids.map(function (id) {
        return '<button class="v3-b' + (id === active ? " on" : "") + '" data-c="' + id + '">' +
          esc(COURSES[id].title || id) + "</button>";
      }).join("") + "</div>" +
      '<div id="v3Chapters"></div>';
    pane.querySelectorAll("[data-c]").forEach(function (b) {
      b.onclick = function () { ui.courseId = b.dataset.c; renderCourse(); };
    });
    var c = COURSES[active], chapters = c.chapters || [], box = $("#v3Chapters");
    box.innerHTML = chapters.map(function (ch, i) {
      var labs = (ch.labs || []).map(function (id) {
        return '<button class="v3-b" data-go="' + esc(id) + '">' + esc((g.__lab && g.__lab.experiments[id] && g.__lab.experiments[id].title) || id) + "</button>";
      }).join(" ");
      var links = (ch.videoLinks || []).map(function (l) {
        return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">▶ ' + esc(l.title || "扩展观看") + "</a>";
      }).join(" · ");
      return '<div class="v3-card"><b>第 ' + (i + 1) + " 讲 · " + esc(ch.title) + "</b>" +
        (ch.narration ? '<small style="color:#d6d8de;margin:5px 0;line-height:1.65">' + esc(ch.narration) + "</small>" : "") +
        '<div class="v3-row">' + labs + "</div>" +
        (ch.labscript ? '<pre class="v3-out" style="max-height:90px">' + esc(ch.labscript) + "</pre>" : "") +
        (ch.tasks && ch.tasks.length ? '<small>练习：' + esc(ch.tasks.join("；")) + "</small>" : "") +
        (links ? '<div style="margin-top:6px;font-size:11px">' + links + "</div>" : "") +
        "</div>";
    }).join("");
    box.querySelectorAll("[data-go]").forEach(function (b) {
      b.onclick = function () { location.hash = "#" + b.dataset.go; toast("已切换实验：" + b.dataset.go); };
    });
  }

  /* ---------- Tab 5：性能 ---------- */
  function renderPerf() {
    var pane = $('[data-pane="perf"]');
    if (!pane) return;
    pane.innerHTML =
      '<h3>性能监视</h3><p class="hint">计算全部在 Worker / WebGL2 中执行，主线程只负责渲染与调度。</p>' +
      '<div class="v3-meter" id="v3PerfMeter"><div><b>--</b><span>FPS</span></div><div><b>--</b><span>P50 ms</span></div><div><b>--</b><span>P95 ms</span></div></div>' +
      '<pre class="v3-out" id="v3PerfInfo">等待采样…</pre>' +
      '<div class="v3-row"><button class="v3-b" id="v3PerfPanel">切换浮动面板</button>' +
      '<button class="v3-b" id="v3PerfHigh">高画质</button><button class="v3-b" id="v3PerfAuto">自动降档</button></div>';
    $("#v3PerfPanel").onclick = function () { if (V3.perf) V3.perf.togglePanel(); };
    $("#v3PerfHigh").onclick = function () { if (V3.perf) V3.perf.setQuality(1); toast("已切高画质"); };
    $("#v3PerfAuto").onclick = function () { if (V3.perf) V3.perf.setQuality(.75); toast("已切省电画质"); };
    clearInterval(renderPerf.timer);
    renderPerf.timer = setInterval(function () {
      if (!ui.open || ui.tab !== "perf" || !V3.perf) return;
      var s = V3.perf.get ? V3.perf.get() : null; if (!s) return;
      var m = $("#v3PerfMeter");
      if (m) m.innerHTML = "<div><b>" + (s.fps || 0).toFixed(0) + "</b><span>FPS</span></div>" +
        "<div><b>" + (s.p50 || 0).toFixed(1) + "</b><span>P50 ms</span></div>" +
        "<div><b>" + (s.p95 || 0).toFixed(1) + "</b><span>P95 ms</span></div>";
      var o = $("#v3PerfInfo");
      if (o) o.textContent = JSON.stringify({
        frameMs: +(s.frameMs || 0).toFixed(2), p99: +(s.p99 || 0).toFixed(2),
        longTasks: s.longTasks || 0, workers: s.workers || null,
        gpuPass: s.gpuPass || null, quality: s.quality || 1
      }, null, 2);
    }, 700);
  }

  /* ---------- Tab 6：关于（唯一统一致谢页，承载合规署名） ---------- */
  function renderAbout() {
    var pane = $('[data-pane="about"]');
    if (!pane) return;
    var credits = [];
    Object.keys(COURSES).forEach(function (k) {
      var cs = COURSES[k] && COURSES[k].meta && COURSES[k].meta.credits;
      if (Array.isArray(cs)) cs.forEach(function (c) { credits.push(c); });
    });
    var seen = {}, uniq = [];
    credits.forEach(function (c) {
      var key = (c.source || "") + "|" + (c.url || "");
      if (!seen[key]) { seen[key] = 1; uniq.push(c); }
    });
    pane.innerHTML =
      '<h3>关于与致谢</h3><p class="hint">欧氏实验室 v3 · 双引擎整合版。教学内容在实验中深度融合，此处集中保留开放许可资料的完整署名信息。</p>' +
      '<div class="v3-card"><b>引擎</b><small>manim-web (MIT) · ecmanim (MIT) · Algebrite (MIT) · Pyodide (CPython/PSF) · Three.js (MIT) · math.js (Apache-2.0) · KaTeX (MIT)</small></div>' +
      '<h3 style="margin-top:14px">资料致谢</h3>' +
      (uniq.length ? uniq.map(function (c) {
        return '<div class="v3-credit"><b>' + esc(c.source || "") + "</b> · " + esc(c.license || "") +
          '<br><a href="' + esc(c.url || "#") + '" target="_blank" rel="noopener">' + esc(c.url || "") + "</a>" +
          (c.attribution ? "<br>" + esc(c.attribution) : "") + "</div>";
      }).join("") : '<p class="hint">暂无课程包署名信息。</p>');
  }

  /* ---------- 分步模式挂接动画导演 ---------- */
  function hookSteps() {
    if (!V3.anim || !V3.anim.attachSteps) return;
    try { V3.anim.attachSteps(g.__labV2Steps || {}); } catch (e) {}
  }

  /* ---------- 启动 ---------- */
  var tries = 0;
  function boot() {
    var L = g.__lab;
    if (L && L.ready && L.experiments) {
      if (V3.gpuScenes && V3.gpuScenes.define && g.__labV3Host) {
        try { Object.assign(L.experiments, V3.gpuScenes.define(g.__labV3Host)); }
        catch (e) { console.warn("[LabV3] GPU 场景注册降级", e); }
      }
      buildShell();
      if (/[?&]v3=1/.test(location.search) || /[?&]tab=([a-z]+)/.test(location.search)) {
        var m = location.search.match(/[?&]tab=([a-z]+)/);
        if (m) ui.tab = m[1];
        toggle();
        if (ui.tab !== "work") selectTab(ui.tab);
      }
      exposeFacade();
      rebuildNavV3();
      var h = ((g.__LABV3_INITIAL_HASH || location.hash || "")).replace(/^#/, "");
      if (h && L.experiments[h] && h !== L.current) L.switchLab(h);
      hookSteps();
      if (V3.perf && V3.perf.start) V3.perf.start();
      console.log("[LabV3] 双引擎就绪：" + Object.keys(L.experiments).length + " 实验 · 矩阵脚本 · 符号推导 · 动画导演 · GPU-PDE · " + Object.keys(COURSES).length + " 课程包");
    } else if (++tries < 500) setTimeout(boot, 100);
    else console.warn("[LabV3] 主应用未就绪");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
