/* LabV3 · py — Pyodide 懒载 Worker 适配器（经典 IIFE / 零加载期网络 / file:// 安全降级）
 * 挂载 window.LabV3.py
 */
(function (root) {
  'use strict';
  var NS = (root.LabV3 = root.LabV3 || {});
  var PYODIDE_JS = 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.js';
  var INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/';
  var DEFAULT_PACKAGES = ['numpy', 'scipy', 'sympy'];
  var DEFAULT_LOAD_TIMEOUT = 120000;
  var DEFAULT_RUN_TIMEOUT = 45000;

  var worker = null, workerUrl = null, seq = 0;
  var pending = new Map();       // load 请求: id -> {resolve, reject, timer, onProgress}
  var batchPending = new Map();  // 执行批次: id -> {entries, timer, onProgress}
  var loadPromise = null, loaded = false, lastReason = '';
  var queue = [], flushScheduled = false;

  function isFileProtocol() {
    try { return typeof location !== 'undefined' && location.protocol === 'file:'; }
    catch (e) { return false; }
  }
  function available() {
    return typeof Worker === 'function' && typeof Blob === 'function' &&
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
  }
  function ready() { return loaded && !!worker; }
  function status() {
    return {
      supported: available(),
      protocol: typeof location !== 'undefined' ? location.protocol : 'unknown',
      loaded: loaded,
      reason: lastReason,
      pyodideUrl: PYODIDE_JS
    };
  }

  /* ============================ Worker 引导代码（经典脚本） ============================ */
  var WORKER_SRC = [
    'var PYODIDE_JS = ' + JSON.stringify(PYODIDE_JS) + ';',
    'var INDEX_URL = ' + JSON.stringify(INDEX_URL) + ';',
    'var pyodide = null;',
    'var loadedPkgs = Object.create(null);',
    'self.onmessage = async function (ev) {',
    '  var msg = ev.data || {}, id = msg.id, type = msg.type;',
    '  if (type === "load") {',
    '    try {',
    '      if (pyodide) { self.postMessage({ id: id, type: "load", ok: true }); return; }',
    '      self.postMessage({ id: id, type: "progress", stage: "importScripts", message: "加载 Pyodide 运行时…" });',
    '      importScripts(PYODIDE_JS);',
    '      if (typeof loadPyodide !== "function") throw new Error("pyodide.js 未暴露 loadPyodide");',
    '      self.postMessage({ id: id, type: "progress", stage: "loadPyodide", message: "初始化 Python/WASM…" });',
    '      pyodide = await loadPyodide({ indexURL: INDEX_URL });',
    '      self.postMessage({ id: id, type: "load", ok: true });',
    '    } catch (err) {',
    '      var reason = String(err && err.message || err);',
    '      if (/importScripts|Failed to fetch|NetworkError|SecurityError|origin/i.test(reason) && self.location.protocol === "file:") {',
    '        reason = "file:// 下 Blob Worker 跨域 importScripts 被浏览器禁止，请用本地 HTTP 服务或在线版使用 Py 模式（原始错误：" + reason + "）";',
    '      }',
    '      pyodide = null;',
    '      self.postMessage({ id: id, type: "load", ok: false, reason: reason });',
    '    }',
    '    return;',
    '  }',
    '  if (type === "run" || type === "batch") {',
    '    var items = type === "batch" ? (msg.items || []) : [{ idx: 0, code: msg.code, packages: msg.packages }];',
    '    var t0 = performance.now();',
    '    var stdout = [];',
    '    var results = [];',
    '    try {',
    '      if (!pyodide) throw new Error("Pyodide 尚未加载，请先调用 load()");',
    '      if (typeof pyodide.setStdout === "function") pyodide.setStdout({ batched: function (s) { stdout.push(s); } });',
    '      if (typeof pyodide.setStderr === "function") pyodide.setStderr({ batched: function (s) { stdout.push(s); } });',
    '      for (var i = 0; i < items.length; i++) {',
    '        var it = items[i], pkgs = it.packages || [];',
    '        for (var p = 0; p < pkgs.length; p++) {',
    '          var pkg = pkgs[p];',
    '          if (!loadedPkgs[pkg]) {',
    '            self.postMessage({ id: id, type: "progress", stage: "package:" + pkg, message: "安装 Python 包 " + pkg + "…" });',
    '            await pyodide.loadPackage(pkg);',
    '            loadedPkgs[pkg] = true;',
    '          }',
    '        }',
    '        var res = await __runOne(it.code);',
    '        results.push({ idx: it.idx, ok: true, result: res.result, buffers: res.buffers, stdout: stdout.join("") });',
    '        stdout = [];',
    '      }',
    '      self.postMessage({ id: id, type: type, ok: true, results: results, elapsedMs: performance.now() - t0 });',
    '    } catch (err) {',
    '      self.postMessage({ id: id, type: type, ok: false, error: String(err && err.message || err), stdout: stdout.join(""), elapsedMs: performance.now() - t0 });',
    '    }',
    '    return;',
    '  }',
    '  async function __runOne(code) {',
    '    var g = pyodide.globals;',
    '    g.set("__lab_code__", String(code || ""));',
    '    var setup = ',
    '      "import ast\\n" +',
    '      "__lab_g = {\\"__name__\\": \\"__lab__\\"}\\n" +',
    '      "__lab_tree = ast.parse(__lab_code__, mode=\\"exec\\")\\n" +',
    '      "__lab_last = __lab_tree.body[-1] if __lab_tree.body else None\\n" +',
    '      "if isinstance(__lab_last, ast.Expr):\\n" +',
    '      "    exec(compile(ast.Module(body=__lab_tree.body[:-1], type_ignores=[]), \\"<lab>\\", \\"exec\\"), __lab_g)\\n" +',
    '      "    __lab_value__ = eval(compile(ast.Expression(body=__lab_last.value), \\"<lab>\\", \\"eval\\"), __lab_g)\\n" +',
    '      "else:\\n" +',
    '      "    exec(compile(__lab_tree, \\"<lab>\\", \\"exec\\"), __lab_g)\\n" +',
    '      "    __lab_value__ = __lab_g.get(\\"result\\", __lab_g.get(\\"__result__\\", None))\\n";',
    '    pyodide.runPython(setup);',
    '    var valProxy = g.get("__lab_value__");',
    '    var result = null;',
    '    if (valProxy !== undefined && valProxy !== null) {',
    '      try {',
    '        if (valProxy.isPyProxy) {',
    '          try { result = valProxy.toJs({ depth: 2 }); }',
    '          catch (e2) { result = valProxy.toString(); }',
    '        } else { result = valProxy; }',
    '      } catch (e3) { result = String(valProxy); }',
    '      finally { try { valProxy.destroy && valProxy.destroy(); } catch (e4) {} }',
    '    }',
    '    // numpy.getBuffer() 取回 float64 数组视图，并复制为可零拷贝转移的 Float64Array',
    '    var buffers = [];',
    '    var arrDict = null, npMod = null;',
    '    try {',
    '      pyodide.runPython(',
    '        "import numpy as np\\n" +',
    '        "__lab_arrays = {k: v for k, v in __lab_g.items() if isinstance(v, np.ndarray) and v.dtype == np.float64 and v.size <= 20000000}"',
    '      );',
    '      arrDict = g.get("__lab_arrays");',
    '      npMod = g.get("numpy");',
    '      if (arrDict && npMod && typeof npMod.getBuffer === "function") {',
    '        var keys = arrDict.keys();',
    '        for (var k of keys) {',
    '          var arrProxy = arrDict.get(k);',
    '          var pybuf = null;',
    '          try {',
    '            pybuf = npMod.getBuffer(arrProxy);',
    '            var view = pybuf.toTypedArray();',
    '            if (view && view.length) {',
    '              var copy = new Float64Array(view.length);',
    '              copy.set(view);',
    '              buffers.push({ name: String(k), data: copy });',
    '            }',
    '          } catch (eb) {}',
    '          finally {',
    '            try { pybuf && pybuf.destroy && pybuf.destroy(); } catch (e5) {}',
    '            try { arrProxy && arrProxy.destroy && arrProxy.destroy(); } catch (e6) {}',
    '          }',
    '        }',
    '      }',
    '    } catch (e8) {}',
    '    finally {',
    '      try { arrDict && arrDict.destroy && arrDict.destroy(); } catch (e9) {}',
    '      try { npMod && npMod.destroy && npMod.destroy(); } catch (e10) {}',
    '      try { pyodide.runPython("del __lab_code__, __lab_g, __lab_tree, __lab_last, __lab_value__"); } catch (e11) {}',
    '    }',
    '    return { result: result, buffers: buffers };',
    '  }',
    '};'
  ].join('\n');

  /* ============================ 主线程调度 ============================ */
  function ensureWorker() {
    if (worker) return { ok: true };
    if (!available()) return { ok: false, reason: '当前环境不支持 Blob Worker / Pyodide' };
    try {
      workerUrl = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'application/javascript' }));
      worker = new Worker(workerUrl);
      worker.onmessage = onWorkerMessage;
      worker.onerror = function (ev) {
        var reason = (ev && ev.message) || 'Worker 运行异常';
        lastReason = reason;
        rejectAll(false, reason);
        teardown();
      };
      return { ok: true };
    } catch (e) {
      var msg = (e && e.message) || String(e);
      if (isFileProtocol()) msg = 'file:// 下创建 Blob Worker 失败：' + msg;
      lastReason = msg;
      return { ok: false, reason: msg };
    }
  }
  function rejectAll(ok, reason) {
    pending.forEach(function (p, id) {
      clearTimeout(p.timer);
      p.reject({ ok: false, reason: reason, error: reason });
    });
    pending.clear();
    batchPending.forEach(function (b, id) { dispatchBatch(b, false, { error: reason }); });
    batchPending.clear();
  }
  function teardown() {
    rejectAll(false, 'Pyodide Worker 已销毁或重建');
    try { worker && worker.terminate(); } catch (e) {}
    worker = null;
    loaded = false;
    if (workerUrl) { try { URL.revokeObjectURL(workerUrl); } catch (e2) {} workerUrl = null; }
  }
  function onWorkerMessage(ev) {
    var msg = ev.data || {}, id = msg.id;
    if (msg.type === 'progress') {
      var p = pending.get(id), b = batchPending.get(id);
      var cb = (p && p.onProgress) || (b && b.onProgress);
      if (typeof cb === 'function') {
        try { cb({ stage: msg.stage, message: msg.message }); } catch (e) {}
      }
      return;
    }
    if (msg.type === 'load') {
      var lp = pending.get(id);
      if (!lp) return;
      clearTimeout(lp.timer);
      pending.delete(id);
      if (msg.ok) { loaded = true; lastReason = ''; lp.resolve({ ok: true }); }
      else {
        loaded = false;
        lastReason = msg.reason || 'Pyodide 加载失败';
        lp.resolve({ ok: false, reason: lastReason });
      }
      return;
    }
    if (msg.type === 'run' || msg.type === 'batch') {
      var bp = batchPending.get(id);
      if (bp) {
        clearTimeout(bp.timer);
        batchPending.delete(id);
        dispatchBatch(bp, msg.ok, msg);
      }
    }
  }
  function dispatchBatch(bp, ok, msg) {
    var entries = bp.entries || [];
    for (var k = 0; k < entries.length; k++) {
      var found = ok && msg && msg.results ? msg.results.filter(function (r) { return r.idx === k; })[0] : null;
      if (found) {
        entries[k].resolve({
          ok: true, stdout: found.stdout || '', result: found.result,
          buffers: found.buffers || [], error: null, elapsedMs: msg.elapsedMs
        });
      } else {
        var err = (msg && (msg.error || msg.reason)) || 'Pyodide 执行失败';
        entries[k].reject({
          ok: false, reason: err, error: err,
          stdout: (msg && msg.stdout) || '', result: null, buffers: [],
          elapsedMs: msg && msg.elapsedMs
        });
      }
    }
  }

  function load(onProgress) {
    if (loaded && worker) return Promise.resolve({ ok: true });
    if (loadPromise && worker) return loadPromise;
    var w = ensureWorker();
    if (!w.ok) return Promise.resolve({ ok: false, reason: w.reason });
    var id = ++seq;
    var promise = new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        pending.delete(id);
        var reason = 'Pyodide 加载超时（' + Math.round(DEFAULT_LOAD_TIMEOUT / 1000) + 's）';
        lastReason = reason;
        reject({ ok: false, reason: reason });
        teardown();
      }, DEFAULT_LOAD_TIMEOUT);
      pending.set(id, { resolve: resolve, reject: reject, timer: timer, onProgress: onProgress });
      try { worker.postMessage({ type: 'load', id: id }); }
      catch (e) {
        clearTimeout(timer);
        pending.delete(id);
        reject({ ok: false, reason: (e && e.message) || String(e) });
      }
    }).then(function (r) {
      if (loadPromise === promise) loadPromise = null;
      return r;
    }, function (e) {
      if (loadPromise === promise) loadPromise = null;
      return { ok: false, reason: (e && e.reason) || (e && e.error) || String(e) };
    });
    loadPromise = promise;
    return promise;
  }

  function flush() {
    flushScheduled = false;
    var entries = queue.splice(0, queue.length);
    if (!entries.length) return;
    if (!worker) {
      var w = ensureWorker();
      if (!w.ok) {
        for (var i = 0; i < entries.length; i++)
          entries[i].reject({ ok: false, reason: w.reason, error: w.reason, stdout: '', result: null, buffers: [] });
        return;
      }
    }
    var items = entries.map(function (e, idx) {
      return { idx: idx, code: e.code, packages: e.packages };
    });
    var timeout = Math.min(DEFAULT_RUN_TIMEOUT * Math.max(1, entries.length), 180000);
    var id = ++seq;
    var bp = { entries: entries, timer: null, onProgress: entries[0].onProgress };
    bp.timer = setTimeout(function () {
      batchPending.delete(id);
      var reason = 'Pyodide 执行超时（' + Math.round(timeout / 1000) + 's）';
      lastReason = reason;
      dispatchBatch(bp, false, { error: reason });
      teardown();
    }, timeout);
    batchPending.set(id, bp);
    var msg = entries.length === 1
      ? { type: 'run', id: id, code: items[0].code, packages: items[0].packages }
      : { type: 'batch', id: id, items: items };
    try { worker.postMessage(msg); }
    catch (e) {
      clearTimeout(bp.timer);
      batchPending.delete(id);
      dispatchBatch(bp, false, { error: (e && e.message) || String(e) });
    }
  }
  function run(code, options) {
    var opts = options || {};
    return new Promise(function (resolve, reject) {
      queue.push({
        code: String(code || ''),
        packages: opts.packages !== undefined ? opts.packages : DEFAULT_PACKAGES,
        onProgress: opts.onProgress,
        resolve: resolve, reject: reject
      });
      if (!flushScheduled) { flushScheduled = true; Promise.resolve().then(flush); }
    });
  }
  function runBatch(codes, options) {
    var opts = options || {};
    return Promise.all(codes.map(function (c) { return run(c, opts); }));
  }
  function destroy() {
    loadPromise = null;
    queue = [];
    teardown();
  }

  var API = {
    available: available,
    ready: ready,
    status: status,
    load: load,
    run: run,
    runBatch: runBatch,
    destroy: destroy,
    PYODIDE_JS: PYODIDE_JS,
    INDEX_URL: INDEX_URL,
    defaultPackages: DEFAULT_PACKAGES.slice(),
    help: function () {
      return [
        'LabV3.py · Pyodide Worker 懒载适配器',
        '  available() / ready() / status()',
        '  load(onProgress) → Promise<{ok, reason?}>',
        '  run(code, {packages:["numpy","scipy","sympy"]}) → Promise<{ok,stdout,result,buffers,error,elapsedMs}>',
        '  runBatch(codes, options) → 合并批量调用',
        '  destroy() → 终止 Worker 并释放资源'
      ].join('\n');
    }
  };
  NS.py = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
