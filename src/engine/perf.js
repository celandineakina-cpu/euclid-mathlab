/* LabV3 perf — classic IIFE, frame profiler + quality governor + inline-styled panel */
(function (root) {
'use strict';
var L = root.LabV3 = root.LabV3 || {};
var CAP = 240, SLOW_MS = 22, SLOW_FRAMES = 30, COOLDOWN = 120;
var buf = new Float64Array(CAP), count = 0, head = 0;
var started = false, rafId = 0, obs = null, lastLoopTs = 0, lastRecordTs = 0;
var longTasks = 0, slowStreak = 0, cooldown = 0, quality = 'high';
var slowCbs = [], marks = {}, panel = null, panelBody = null, panelQuality = null;
var lastPanelTs = 0, collapsed = false, order = ['high', 'medium', 'low'];

function now() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}
function mean() {
  if (!count) return 0;
  var s = 0;
  for (var i = 0; i < count; i++) s += buf[i];
  return s / count;
}
function pct(sorted, p) {
  if (!sorted.length) return 0;
  var idx = Math.ceil(p * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}
function percentiles() {
  var arr = [], i;
  for (i = 0; i < count; i++) arr.push(buf[i]);
  arr.sort(function (a, b) { return a - b; });
  return { sorted: arr, p50: pct(arr, 0.5), p95: pct(arr, 0.95), p99: pct(arr, 0.99) };
}
function workerStats() {
  try {
    if (L.pool && L.pool.stats) return L.pool.stats();
  } catch (e) {}
  return { threads: 0, active: 0, queued: 0, done: 0, failed: 0 };
}
function gpuPass() {
  try {
    if (L.gpu) return L.gpu.pass || L.gpu.currentPass || L.gpu.activePass || 'gpu';
  } catch (e) {}
  return 'cpu';
}
function get() {
  var p = percentiles(), avg = mean();
  return {
    fps: avg > 0 ? Math.min(240, 1000 / avg) : 0,
    p50: p.p50, p95: p.p95, p99: p.p99,
    frameMs: avg, longTasks: longTasks,
    workers: workerStats(), gpuPass: gpuPass(),
    quality: quality, frames: count, marks: marks, slowStreak: slowStreak
  };
}
function downgrade() {
  var idx = order.indexOf(quality);
  if (idx < order.length - 1) setQuality(order[idx + 1]);
  for (var i = 0; i < slowCbs.length; i++) {
    try { slowCbs[i]({ quality: quality, p95: percentiles().p95, fps: get().fps }); } catch (e) {}
  }
}
function frame(ms) {
  var t = now();
  if (ms === undefined || ms === null || !isFinite(ms)) ms = Math.max(0, t - lastLoopTs);
  lastLoopTs = t; lastRecordTs = t;
  if (ms < 0) ms = 0;
  buf[head] = ms; head = (head + 1) % CAP;
  if (count < CAP) count++;
  if (!obs && ms > 50) longTasks++;
  var p = percentiles();
  if (cooldown > 0) { cooldown--; slowStreak = 0; }
  else if (p.p95 > SLOW_MS) {
    slowStreak++;
    if (slowStreak >= SLOW_FRAMES) { slowStreak = 0; cooldown = COOLDOWN; downgrade(); }
  } else slowStreak = 0;
  if (panel && !collapsed && t - lastPanelTs > 250) { lastPanelTs = t; renderPanel(); }
  return ms;
}
function loop(ts) {
  if (!started) return;
  if (ts - lastRecordTs > 2) frame(ts - (lastLoopTs || ts));
  rafId = (typeof requestAnimationFrame !== 'undefined') ? requestAnimationFrame(loop) : 0;
}
function start() {
  if (started) return;
  started = true;
  lastLoopTs = now();
  try {
    var PO = root.PerformanceObserver || (typeof PerformanceObserver !== 'undefined' ? PerformanceObserver : null);
    if (PO && PO.supportedEntryTypes && PO.supportedEntryTypes.indexOf('longtask') >= 0) {
      obs = new PO(function (list) {
        try { longTasks += list.getEntries().length; } catch (e) {}
      });
      obs.observe({ entryTypes: ['longtask'] });
    }
  } catch (e) { obs = null; }
  if (typeof requestAnimationFrame !== 'undefined') rafId = requestAnimationFrame(loop);
}
function mark(name, ms) {
  var m = marks[name] || { last: 0, avg: 0, max: 0, count: 0 };
  var v = Number(ms);
  if (!isFinite(v)) return m;
  m.last = v;
  m.max = Math.max(m.max, v);
  m.count++;
  m.avg = m.avg + (v - m.avg) / m.count;
  marks[name] = m;
  return m;
}
function setQuality(q) {
  if (q === 0 || q === '0' || q === 'high') quality = 'high';
  else if (q === 1 || q === '1' || q === 'medium') quality = 'medium';
  else if (q === 2 || q === '2' || q === 'low') quality = 'low';
  else return quality;
  L.quality = quality;
  try { if (L.gpu && typeof L.gpu.setQuality === 'function') L.gpu.setQuality(quality); } catch (e) {}
  try {
    if (root.CustomEvent && root.dispatchEvent) root.dispatchEvent(new CustomEvent('labv3:quality', { detail: { quality: quality } }));
  } catch (e) {}
  if (panelQuality) panelQuality.textContent = quality.toUpperCase();
  return quality;
}
function onSlow(fn) {
  if (typeof fn === 'function') slowCbs.push(fn);
  return function () {
    var i = slowCbs.indexOf(fn);
    if (i >= 0) slowCbs.splice(i, 1);
  };
}
function renderPanel() {
  if (!panelBody) return;
  var g = get(), ws = g.workers || {};
  var lines = [
    'FPS      ' + g.fps.toFixed(1),
    'P50 /95  ' + g.p50.toFixed(1) + ' / ' + g.p95.toFixed(1) + ' ms',
    'P99      ' + g.p99.toFixed(1) + ' ms',
    'Workers  ' + (ws.threads || 0) + ' thr · ' + (ws.active || 0) + ' act · ' + (ws.queued || 0) + ' queued',
    'GPU pass ' + g.gpuPass,
    'Quality  ' + g.quality.toUpperCase() + ' · long ' + g.longTasks
  ];
  panelBody.textContent = lines.join('\n');
}
function createPanel() {
  var doc = root.document;
  if (!doc || !doc.createElement) return null;
  var el = doc.createElement('div');
  el.id = 'labv3-perf-panel';
  el.style.cssText =
    'position:fixed;right:14px;bottom:14px;z-index:99999;width:238px;' +
    'background:rgba(6,12,18,0.84);border:1px solid rgba(99,230,226,0.38);' +
    'border-radius:6px;box-shadow:0 6px 24px rgba(0,0,0,0.45);backdrop-filter:blur(8px);' +
    'color:#63e6e2;font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;' +
    'user-select:none;pointer-events:auto;';
  var head = doc.createElement('div');
  head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:6px 9px;' +
    'border-bottom:1px solid rgba(99,230,226,0.22);cursor:pointer;letter-spacing:0.08em;font-weight:600;';
  head.textContent = 'LABV3 · PERF';
  var qBtn = doc.createElement('span');
  qBtn.style.cssText = 'padding:1px 5px;border:1px solid rgba(99,230,226,0.45);border-radius:3px;font-size:10px;';
  qBtn.textContent = quality.toUpperCase();
  head.appendChild(qBtn);
  var body = doc.createElement('div');
  body.style.cssText = 'padding:7px 9px;white-space:pre;font-variant-numeric:tabular-nums;';
  el.appendChild(head); el.appendChild(body);
  head.onclick = function (ev) {
    if (ev.target === qBtn) { setQuality(order[(order.indexOf(quality) + 1) % order.length]); return; }
    collapsed = !collapsed;
    body.style.display = collapsed ? 'none' : 'block';
  };
  (doc.body || doc.documentElement).appendChild(el);
  panel = el; panelBody = body; panelQuality = qBtn;
  renderPanel();
  return el;
}
function togglePanel() {
  if (!panel) { createPanel(); return panel; }
  if (collapsed) { collapsed = false; panelBody.style.display = 'block'; }
  else { collapsed = true; panelBody.style.display = 'none'; }
  return panel;
}
function stop() {
  started = false;
  if (rafId && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(rafId);
  rafId = 0;
  if (obs) { try { obs.disconnect(); } catch (e) {} obs = null; }
}

L.perf = {
  start: start, stop: stop, frame: frame, mark: mark, get: get,
  setQuality: setQuality, onSlow: onSlow, togglePanel: togglePanel,
  CAP: CAP, ORDER: order
};
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
