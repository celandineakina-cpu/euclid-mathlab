/* LabV3 workerpool — classic IIFE, Blob Worker + cooperative main-thread fallback */
(function (root) {
'use strict';
var L = root.LabV3 = root.LabV3 || {};
var WORKER_SRC = "/* LabV3 sim.worker — self-contained classic Worker script (no imports, file:// safe) */\n(function (scope) {\n'use strict';\nvar K = scope.__LAB_KERNELS = scope.__LAB_KERNELS || {};\nfunction clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }\nfunction rng(seed) {\n  var a = (seed >>> 0) || (Date.now() >>> 0) || 0x9e3779b9;\n  return function () {\n    a |= 0; a = (a + 0x6D2B79F5) | 0;\n    var t = Math.imul(a ^ (a >>> 15), 1 | a);\n    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;\n    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;\n  };\n}\nfunction safeExpr(s) {\n  return typeof s === 'string' && s.length > 0 && s.length < 240 &&\n    !/[;{}\\[\\]=`]|=>|\\b(eval|Function|while|for|import|require|window|self|global|constructor|prototype)\\b/.test(s);\n}\nfunction makeEval(expr, names) {\n  if (!safeExpr(expr)) return null;\n  try { return Function.apply(null, names.concat(['return (' + String(expr).replace(/\\^/g, '**') + ');'])); }\n  catch (e) { return null; }\n}\nfunction asF64(x) {\n  if (x && x.buffer && ArrayBuffer.isView(x)) return Float64Array.from(x);\n  if (Array.isArray(x)) return new Float64Array(x);\n  return null;\n}\n\n/*__KERNELS_BEGIN__*/\nK.galton = function (p) {\n  p = p || {};\n  var balls = clamp(Math.floor(p.balls || p.n || 2000), 1, 200000);\n  var levels = clamp(Math.floor(p.levels || 12), 1, 64);\n  var bias = clamp(p.bias === undefined ? 0.5 : p.bias, 0, 1);\n  var rand = rng(p.seed);\n  var stride = (levels + 1) * 2;\n  var trailMax = clamp(Math.floor(p.trailCount === undefined ? 16 : p.trailCount), 0, 64);\n  var hist = new Int32Array(levels + 1);\n  var trails = new Float32Array(trailMax * stride);\n  var trailN = 0, sum = 0, sum2 = 0;\n  for (var b = 0; b < balls; b++) {\n    var x = 0, bin = 0, rec = trailN < trailMax, base = trailN * stride;\n    if (rec) { trails[base] = 0; trails[base + 1] = 0; }\n    for (var lv = 0; lv < levels; lv++) {\n      var right = rand() < bias ? 1 : 0;\n      bin += right;\n      x += right ? 0.5 : -0.5;\n      if (rec) { var o = base + (lv + 1) * 2; trails[o] = x; trails[o + 1] = lv + 1; }\n    }\n    hist[bin]++; sum += bin; sum2 += bin * bin;\n    if (rec) trailN++;\n  }\n  var mean = sum / balls;\n  return {\n    hist: hist, trails: trails, trailCount: trailN, trailStride: stride, bins: levels + 1,\n    balls: balls, levels: levels, bias: bias, mean: mean,\n    variance: Math.max(0, sum2 / balls - mean * mean), expectedMean: levels * bias,\n    expectedVariance: levels * bias * (1 - bias)\n  };\n};\n\nK.clt = function (p) {\n  p = p || {};\n  var n = clamp(Math.floor(p.sampleSize || 30), 1, 5000);\n  var samples = clamp(Math.floor(p.samples || 2000), 1, 100000);\n  var bins = clamp(Math.floor(p.bins || 40), 2, 400);\n  var dist = String(p.dist || 'uniform');\n  var rand = rng(p.seed), means = new Float64Array(samples);\n  var expMean = 0.5, expVar = 1 / 12;\n  if (dist === 'exponential') { expMean = 1; expVar = 1; }\n  else if (dist === 'bernoulli') { expMean = 0.5; expVar = 0.25; }\n  else if (dist === 'normal') { expMean = 0; expVar = 1; }\n  else if (dist === 'bimodal') { expMean = 0; expVar = 1; }\n  var lo = Infinity, hi = -Infinity;\n  for (var s = 0; s < samples; s++) {\n    var acc = 0;\n    for (var i = 0; i < n; i++) {\n      var u = rand(), v;\n      if (dist === 'exponential') v = -Math.log(1 - u);\n      else if (dist === 'bernoulli') v = u < 0.5 ? 0 : 1;\n      else if (dist === 'normal') {\n        var u2 = rand();\n        v = Math.sqrt(-2 * Math.log(1 - u)) * Math.cos(2 * Math.PI * u2);\n      } else if (dist === 'bimodal') {\n        v = (rand() < 0.5 ? -1 : 1) + (rand() - 0.5) * 0.5;\n      } else v = u;\n      acc += v;\n    }\n    var m = acc / n;\n    means[s] = m;\n    if (m < lo) lo = m;\n    if (m > hi) hi = m;\n  }\n  if (hi - lo < 1e-12) { lo -= 0.5; hi += 0.5; }\n  var pad = (hi - lo) * 0.02;\n  lo -= pad; hi += pad;\n  var width = (hi - lo) / bins, edges = new Float64Array(bins + 1), hist = new Int32Array(bins);\n  for (var e = 0; e <= bins; e++) edges[e] = lo + e * width;\n  for (var s2 = 0; s2 < samples; s2++) {\n    var idx = clamp(Math.floor((means[s2] - lo) / width), 0, bins - 1);\n    hist[idx]++;\n  }\n  return {\n    hist: hist, means: means, binEdges: edges, bins: bins, samples: samples,\n    sampleSize: n, dist: dist, min: lo, max: hi,\n    expectedMean: expMean, expectedVariance: expVar / n\n  };\n};\n\nK.monte = function (p) {\n  p = p || {};\n  var total = clamp(Math.floor(p.points || 20000), 1, 500000);\n  var mode = p.mode === 'integral' ? 'integral' : 'pi';\n  var cps = clamp(Math.floor(p.checkpoints || 128), 2, 1024);\n  var pointMax = clamp(Math.floor(p.pointSample === undefined ? 2000 : p.pointSample), 0, 8000);\n  var a = p.a === undefined ? 0 : Number(p.a), b = p.b === undefined ? 1 : Number(p.b);\n  var fn = null;\n  if (mode === 'integral') {\n    fn = typeof p.fn === 'function' ? p.fn : makeEval(p.expr || 'x*x', ['x']);\n    if (!fn) fn = function (x) { return x * x; };\n  }\n  var rand = rng(p.seed), est = new Float64Array(cps);\n  var points = new Float32Array(pointMax * 2), hits = new Uint8Array(pointMax);\n  var acc = 0, cp = 0, stride = Math.max(1, Math.floor(total / cps));\n  for (var i = 0; i < total; i++) {\n    var x, y, hit = 0, value;\n    if (mode === 'pi') {\n      x = 2 * rand() - 1; y = 2 * rand() - 1;\n      hit = x * x + y * y <= 1 ? 1 : 0;\n      acc += hit; value = 4 * acc / (i + 1);\n    } else {\n      x = a + (b - a) * rand(); y = fn(x);\n      acc += y; value = (b - a) * acc / (i + 1);\n      hit = y >= 0 ? 1 : 0;\n    }\n    if (i % stride === 0 && cp < cps) est[cp++] = value;\n    if (i < pointMax) { points[i * 2] = x; points[i * 2 + 1] = y; hits[i] = hit; }\n  }\n  if (cp < cps) est[cp++] = mode === 'pi' ? 4 * acc / total : (b - a) * acc / total;\n  return {\n    mode: mode, total: total, estimate: est.slice(0, cp), value: est[cp - 1],\n    exact: mode === 'pi' ? Math.PI : (b * b * b - a * a * a) / 3,\n    points: points, hits: hits, pointCount: pointMax, a: a, b: b\n  };\n};\n\nK.lorenz = function (p) {\n  p = p || {};\n  var sigma = p.sigma === undefined ? 10 : Number(p.sigma);\n  var rho = p.rho === undefined ? 28 : Number(p.rho);\n  var beta = p.beta === undefined ? 8 / 3 : Number(p.beta);\n  var dt = clamp(p.dt === undefined ? 0.005 : Number(p.dt), 1e-5, 0.05);\n  var steps = clamp(Math.floor(p.steps || 20000), 1, 300000);\n  var x = p.x0 === undefined ? 0.1 : Number(p.x0);\n  var y = p.y0 === undefined ? 0 : Number(p.y0);\n  var z = p.z0 === undefined ? 0 : Number(p.z0);\n  var traj = new Float64Array(steps * 3);\n  function f(ax, ay, az, o) { o[0] = sigma * (ay - ax); o[1] = ax * (rho - az) - ay; o[2] = ax * ay - beta * az; }\n  var k1 = [0, 0, 0], k2 = [0, 0, 0], k3 = [0, 0, 0], k4 = [0, 0, 0];\n  for (var i = 0; i < steps; i++) {\n    f(x, y, z, k1);\n    f(x + dt * k1[0] / 2, y + dt * k1[1] / 2, z + dt * k1[2] / 2, k2);\n    f(x + dt * k2[0] / 2, y + dt * k2[1] / 2, z + dt * k2[2] / 2, k3);\n    f(x + dt * k3[0], y + dt * k3[1], z + dt * k3[2], k4);\n    x += dt * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6;\n    y += dt * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6;\n    z += dt * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]) / 6;\n    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) { x = y = z = 0; }\n    traj[i * 3] = x; traj[i * 3 + 1] = y; traj[i * 3 + 2] = z;\n  }\n  return { trajectory: traj, steps: steps, dt: dt, dim: 3, params: { sigma: sigma, rho: rho, beta: beta } };\n};\n\nK.ode = function (p) {\n  p = p || {};\n  var exprs = p.f || ['v', '-x'];\n  if (typeof exprs === 'string') exprs = [exprs];\n  var fns = [];\n  for (var e = 0; e < exprs.length; e++) fns.push(makeEval(exprs[e], ['t', 'y', 'x', 'v']) || function () { return 0; });\n  var initials = p.initials || (p.y0 ? [p.y0] : [[1, 0]]);\n  var dim = Math.max(1, initials[0].length);\n  var steps = clamp(Math.floor(p.steps || 1000), 1, 100000);\n  var dt = clamp(p.dt === undefined ? 0.02 : Number(p.dt), 1e-6, 1);\n  var t0 = p.t0 === undefined ? 0 : Number(p.t0);\n  var nInit = initials.length, stride = (steps + 1) * dim;\n  var t = new Float64Array(steps + 1), Y = new Float64Array(nInit * stride);\n  var k1 = new Float64Array(dim), k2 = new Float64Array(dim),\n      k3 = new Float64Array(dim), k4 = new Float64Array(dim), tmp = new Float64Array(dim);\n  function deriv(tv, y, out) {\n    for (var d = 0; d < dim; d++) {\n      var fn = fns[d] || fns[0];\n      var val = fn(tv, y, y[0], dim > 1 ? y[1] : 0);\n      out[d] = isFinite(val) ? val : 0;\n    }\n  }\n  for (var s = 0; s < nInit; s++) {\n    for (var d0 = 0; d0 < dim; d0++) Y[s * stride + d0] = Number(initials[s][d0]) || 0;\n    for (var i = 0; i < steps; i++) {\n      var base = s * stride + i * dim;\n      for (var d1 = 0; d1 < dim; d1++) tmp[d1] = Y[base + d1];\n      var tv = t0 + i * dt;\n      deriv(tv, tmp, k1);\n      for (var d2 = 0; d2 < dim; d2++) tmp[d2] = Y[base + d2] + dt * k1[d2] / 2;\n      deriv(tv + dt / 2, tmp, k2);\n      for (var d3 = 0; d3 < dim; d3++) tmp[d3] = Y[base + d3] + dt * k2[d3] / 2;\n      deriv(tv + dt / 2, tmp, k3);\n      for (var d4 = 0; d4 < dim; d4++) tmp[d4] = Y[base + d4] + dt * k3[d4];\n      deriv(tv + dt, tmp, k4);\n      for (var d5 = 0; d5 < dim; d5++)\n        Y[base + dim + d5] = Y[base + d5] + dt * (k1[d5] + 2 * k2[d5] + 2 * k3[d5] + k4[d5]) / 6;\n      t[i + 1] = tv + dt;\n    }\n  }\n  t[0] = t0;\n  return { t: t, Y: Y, dim: dim, initials: nInit, steps: steps, dt: dt, f: exprs };\n};\n\nK.datafit = function (p) {\n  p = p || {};\n  var x = asF64(p.x), y = asF64(p.y);\n  if (!x || !y || x.length < 2) return { error: 'datafit: need x and y arrays', coeffs: new Float64Array(1) };\n  var n = Math.min(x.length, y.length);\n  var m = clamp(Math.floor(p.degree === undefined ? (p.m === undefined ? 2 : p.m) : p.degree), 0, Math.min(12, n - 1));\n  var xmin = Infinity, xmax = -Infinity;\n  for (var i = 0; i < n; i++) { if (x[i] < xmin) xmin = x[i]; if (x[i] > xmax) xmax = x[i]; }\n  var c = (xmin + xmax) / 2, sc = (xmax - xmin) / 2 || 1;\n  var k = m + 1, A = new Float64Array(k * k), rhs = new Float64Array(k), uPow = new Float64Array(k);\n  for (var s = 0; s < n; s++) {\n    var u = (x[s] - c) / sc, up = 1;\n    for (var j = 0; j < k; j++) { uPow[j] = up; up *= u; }\n    for (var r = 0; r < k; r++) {\n      rhs[r] += uPow[r] * y[s];\n      for (var col = 0; col < k; col++) A[r * k + col] += uPow[r] * uPow[col];\n    }\n  }\n  var ridge = 1e-12 * (A[0] || 1);\n  for (var dg = 0; dg < k; dg++) A[dg * k + dg] += ridge;\n  // Gaussian elimination with partial pivoting\n  for (var p0 = 0; p0 < k; p0++) {\n    var pv = p0, mx = Math.abs(A[p0 * k + p0]);\n    for (var r2 = p0 + 1; r2 < k; r2++) {\n      var v = Math.abs(A[r2 * k + p0]);\n      if (v > mx) { mx = v; pv = r2; }\n    }\n    if (mx < 1e-14) continue;\n    if (pv !== p0) {\n      for (var cc = p0; cc < k; cc++) { var tt = A[p0 * k + cc]; A[p0 * k + cc] = A[pv * k + cc]; A[pv * k + cc] = tt; }\n      var tr = rhs[p0]; rhs[p0] = rhs[pv]; rhs[pv] = tr;\n    }\n    for (var r3 = p0 + 1; r3 < k; r3++) {\n      var f = A[r3 * k + p0] / A[p0 * k + p0];\n      for (var cc2 = p0; cc2 < k; cc2++) A[r3 * k + cc2] -= f * A[p0 * k + cc2];\n      rhs[r3] -= f * rhs[p0];\n    }\n  }\n  var cu = new Float64Array(k);\n  for (var b2 = k - 1; b2 >= 0; b2--) {\n    var sum = rhs[b2];\n    for (var cc3 = b2 + 1; cc3 < k; cc3++) sum -= A[b2 * k + cc3] * cu[cc3];\n    cu[b2] = Math.abs(A[b2 * k + b2]) > 1e-14 ? sum / A[b2 * k + b2] : 0;\n  }\n  // expand p((x-c)/sc) into ascending powers of x\n  var coeffs = new Float64Array(k), binom = [];\n  for (var jj = 0; jj <= m; jj++) {\n    binom.push([]);\n    for (var jj2 = 0; jj2 <= jj; jj2++) binom[jj][jj2] = jj2 === 0 || jj2 === jj ? 1 : binom[jj - 1][jj2 - 1] + binom[jj - 1][jj2];\n  }\n  for (var dj = 0; dj <= m; dj++) coeffs[dj] = 0;\n  for (var deg = 0; deg <= m; deg++) {\n    var inv = 1 / Math.pow(sc, deg);\n    for (var j2 = 0; j2 <= deg; j2++) {\n      var sign = ((deg - j2) % 2 === 0) ? 1 : -1;\n      coeffs[j2] += cu[deg] * binom[deg][j2] * sign * Math.pow(c, deg - j2) * inv;\n    }\n  }\n  var fitted = new Float64Array(n), sse = 0, ybar = 0;\n  for (var q = 0; q < n; q++) ybar += y[q];\n  ybar /= n;\n  var sst = 0;\n  for (var q2 = 0; q2 < n; q2++) {\n    var pred = coeffs[m];\n    for (var d2 = m - 1; d2 >= 0; d2--) pred = pred * x[q2] + coeffs[d2];\n    fitted[q2] = pred;\n    var diff = y[q2] - pred;\n    sse += diff * diff;\n    sst += (y[q2] - ybar) * (y[q2] - ybar);\n  }\n  return {\n    coeffs: coeffs, fitted: fitted, degree: m, n: n,\n    mse: sse / n, sse: sse, r2: sst > 1e-15 ? 1 - sse / sst : (sse < 1e-15 ? 1 : 0)\n  };\n};\n\nK.buffon = function (p) {\n  p = p || {};\n  var total = clamp(Math.floor(p.needles || 20000), 1, 300000);\n  var spacing = clamp(p.spacing === undefined ? 1 : Number(p.spacing), 0.05, 100);\n  var length = clamp(p.length === undefined ? 0.8 : Number(p.length), 0.01, spacing);\n  var rand = rng(p.seed), cps = clamp(Math.floor(p.checkpoints || 128), 2, 1024);\n  var pointMax = clamp(Math.floor(p.pointSample === undefined ? 1500 : p.pointSample), 0, 6000);\n  var estimate = new Float64Array(cps), points = new Float32Array(pointMax * 4);\n  var hits = 0, cp = 0, stride = Math.max(1, Math.floor(total / cps));\n  for (var i = 0; i < total; i++) {\n    var y = rand() * spacing / 2, theta = rand() * Math.PI;\n    var hit = y <= (length / 2) * Math.sin(theta) ? 1 : 0;\n    hits += hit;\n    if (i % stride === 0 && cp < cps) estimate[cp++] = hits > 0 ? (2 * length * (i + 1)) / (spacing * hits) : 0;\n    if (i < pointMax) {\n      points[i * 4] = rand() * spacing * 4;\n      points[i * 4 + 1] = y; points[i * 4 + 2] = theta; points[i * 4 + 3] = hit;\n    }\n  }\n  if (cp < cps) estimate[cp++] = hits > 0 ? (2 * length * total) / (spacing * hits) : 0;\n  return {\n    estimate: estimate.slice(0, cp), pi: hits > 0 ? (2 * length * total) / (spacing * hits) : 0,\n    hits: hits, total: total, length: length, spacing: spacing, points: points, pointCount: pointMax\n  };\n};\n\nK.pdeCPU = function (p) {\n  p = p || {};\n  var type = String(p.type || 'heat');\n  var N = clamp(Math.floor(p.N || 64), 8, 256);\n  var steps = clamp(Math.floor(p.steps || 60), 1, 2000);\n  var dt = p.dt === undefined ? 0.02 : Number(p.dt);\n  var dx = p.dx === undefined ? 1 : Number(p.dx);\n  var size = N * N, field = new Float32Array(size);\n  var cur = new Float64Array(size), nxt = new Float64Array(size), prev = new Float64Array(size);\n  var re = new Float64Array(size), reN = new Float64Array(size), im = new Float64Array(size), imN = new Float64Array(size);\n  var cx = N / 2, cy = N / 2, sigma = N / 7;\n  var init = p.initial;\n  for (var y = 0; y < N; y++) {\n    for (var x = 0; x < N; x++) {\n      var idx = y * N + x;\n      var v = init && init.length === size ? init[idx] : Math.exp(-((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (2 * sigma * sigma));\n      cur[idx] = v;\n      prev[idx] = v;\n      re[idx] = v;\n      im[idx] = 0;\n    }\n  }\n  function lap(src, dst) {\n    for (var yy = 1; yy < N - 1; yy++) {\n      for (var xx = 1; xx < N - 1; xx++) {\n        var i0 = yy * N + xx;\n        dst[i0] = src[i0 - 1] + src[i0 + 1] + src[i0 - N] + src[i0 + N] - 4 * src[i0];\n      }\n    }\n  }\n  if (type === 'wave') {\n    var c2 = p.c2 === undefined ? 0.25 : Number(p.c2);\n    var rw = clamp(c2 * dt * dt / (dx * dx), 0, 0.24);\n    for (var st = 0; st < steps; st++) {\n      lap(cur, nxt);\n      for (var i1 = 0; i1 < size; i1++) {\n        var next = i1 % N === 0 || i1 % N === N - 1 || i1 < N || i1 >= size - N ? 0 : 2 * cur[i1] - prev[i1] + rw * nxt[i1];\n        prev[i1] = cur[i1]; cur[i1] = next;\n      }\n    }\n    for (var f1 = 0; f1 < size; f1++) field[f1] = cur[f1];\n  } else if (type === 'schrodinger') {\n    var rs = clamp(0.5 * dt / (dx * dx), 0, 0.24);\n    var pot = (p.potential === undefined ? 0 : Number(p.potential)) * dt;\n    for (var st2 = 0; st2 < steps; st2++) {\n      lap(re, reN); lap(im, imN);\n      for (var i2 = 0; i2 < size; i2++) {\n        var border = i2 % N === 0 || i2 % N === N - 1 || i2 < N || i2 >= size - N;\n        if (border) { re[i2] = 0; im[i2] = 0; continue; }\n        var dRe = -rs * imN[i2] + pot * im[i2], dIm = rs * reN[i2] - pot * re[i2];\n        re[i2] += dt * dRe; im[i2] += dt * dIm;\n      }\n      var norm = 0;\n      for (var i3 = 0; i3 < size; i3++) norm += re[i3] * re[i3] + im[i3] * im[i3];\n      norm = Math.sqrt(norm) || 1;\n      for (var i4 = 0; i4 < size; i4++) { re[i4] /= norm; im[i4] /= norm; }\n    }\n    var psiRe = new Float32Array(size), psiIm = new Float32Array(size);\n    for (var f2 = 0; f2 < size; f2++) {\n      psiRe[f2] = re[f2]; psiIm[f2] = im[f2];\n      field[f2] = re[f2] * re[f2] + im[f2] * im[f2];\n    }\n    return { field: field, psiRe: psiRe, psiIm: psiIm, N: N, steps: steps, type: type };\n  } else {\n    var rh = clamp((p.alpha === undefined ? 0.2 : Number(p.alpha)) * dt / (dx * dx), 0, 0.24);\n    for (var st3 = 0; st3 < steps; st3++) {\n      lap(cur, nxt);\n      for (var i5 = 0; i5 < size; i5++) {\n        var border2 = i5 % N === 0 || i5 % N === N - 1 || i5 < N || i5 >= size - N;\n        cur[i5] = border2 ? 0 : cur[i5] + rh * nxt[i5];\n      }\n    }\n    for (var f3 = 0; f3 < size; f3++) field[f3] = cur[f3];\n  }\n  var energy = 0;\n  for (var y2 = 1; y2 < N - 1; y2++)\n    for (var x2 = 1; x2 < N - 1; x2++) {\n      var j0 = y2 * N + x2, gx = field[j0 + 1] - field[j0 - 1], gy = field[j0 + N] - field[j0 - N];\n      energy += gx * gx + gy * gy;\n    }\n  return { field: field, N: N, steps: steps, type: type, energy: energy };\n};\n/*__KERNELS_END__*/\n\nfunction collect(obj, out, seen) {\n  if (!obj || typeof obj !== 'object') return;\n  if (ArrayBuffer.isView(obj)) {\n    var buf = obj.buffer;\n    if (seen.indexOf(buf) < 0) { seen.push(buf); out.push(buf); }\n    return;\n  }\n  if (obj instanceof ArrayBuffer) {\n    if (seen.indexOf(obj) < 0) { seen.push(obj); out.push(obj); }\n    return;\n  }\n  for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) collect(obj[k], out, seen);\n}\nscope.onmessage = function (ev) {\n  var d = ev.data || {}, id = d.id;\n  try {\n    var fn = K[d.name];\n    if (typeof fn !== 'function') throw new Error('unknown kernel: ' + d.name);\n    var result = fn(d.payload || {});\n    var transfer = [];\n    collect(result, transfer, []);\n    scope.postMessage({ id: id, ok: true, result: result, transfer: transfer }, transfer);\n  } catch (err) {\n    scope.postMessage({ id: id, ok: false, error: String(err && err.message || err) });\n  }\n};\n})(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : globalThis));\n";
var MAX_THREADS = 4, TIMEOUT_MS = 20000;

/* expose kernels for fallback and unit tests */
var fakeSelf = { __LAB_KERNELS: {} };
try { new Function('self', WORKER_SRC)(fakeSelf); } catch (e) { fakeSelf.__LAB_KERNELS = {}; }
var kernels = fakeSelf.__LAB_KERNELS || {};
L.kernels = kernels;

var workers = [], queue = [], seq = 0, gen = 0;
var done = 0, failed = 0, fallbackActive = 0;
var fallback = false, initialized = false;

function cap() {
  var hc = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
  return Math.max(1, Math.min(MAX_THREADS, hc | 0));
}
function copyPayload(p, changes) {
  var o = {}, k;
  for (k in p) if (Object.prototype.hasOwnProperty.call(p, k)) o[k] = p[k];
  for (k in changes) if (Object.prototype.hasOwnProperty.call(changes, k)) o[k] = changes[k];
  return o;
}
function blobURL() {
  var B = root.Blob || (typeof Blob !== 'undefined' ? Blob : null);
  var U = root.URL || (typeof URL !== 'undefined' ? URL : null);
  if (!B || !U || !U.createObjectURL) return null;
  try {
    var blob = new B([WORKER_SRC], { type: 'application/javascript' });
    var url = U.createObjectURL(blob);
    return { url: url, revoke: function () { try { U.revokeObjectURL(url); } catch (e) {} } };
  } catch (e) { return null; }
}
function spawnOne() {
  var W = root.Worker || (typeof Worker !== 'undefined' ? Worker : null);
  if (!W) { fallback = true; return null; }
  var urlObj = null, w = null;
  try {
    var isFile = typeof location !== 'undefined' && location.protocol === 'file:';
    if (!isFile && typeof location !== 'undefined' && location.protocol) {
      try { w = new W('../workers/sim.worker.js'); } catch (e) { w = null; }
    }
    if (!w) {
      urlObj = blobURL();
      if (!urlObj) { fallback = true; return null; }
      w = new W(urlObj.url);
    }
  } catch (e) {
    if (urlObj) urlObj.revoke();
    fallback = true;
    return null;
  }
  var slot = { worker: w, busy: false, task: null, urlObj: urlObj };
  w.onmessage = function (ev) { finish(slot, ev.data); };
  w.onerror = function () { failSlot(slot, 'worker error'); };
  workers.push(slot);
  return slot;
}
function init() {
  if (initialized) return;
  initialized = true;
  var n = cap();
  for (var i = 0; i < n; i++) if (!spawnOne()) break;
  if (!workers.length) fallback = true;
}
function replaceSlot(slot) {
  try { slot.worker.terminate(); } catch (e) {}
  if (slot.urlObj) slot.urlObj.revoke();
  var i = workers.indexOf(slot);
  if (i >= 0) workers.splice(i, 1);
  if (!fallback && initialized) spawnOne();
  pump();
}
function failSlot(slot, msg) {
  var t = slot.task;
  slot.task = null; slot.busy = false;
  if (t && !t.settled) {
    clearTimeout(t.timer); t.settled = true; failed++;
    t.reject(new Error(msg));
  }
  replaceSlot(slot);
}
function finish(slot, msg) {
  var t = slot.task;
  slot.task = null; slot.busy = false;
  if (!t || t.settled) { pump(); return; }
  clearTimeout(t.timer); t.settled = true;
  if (msg && msg.ok) { done++; t.resolve(msg.result); }
  else { failed++; t.reject(new Error((msg && msg.error) || 'worker failure')); }
  pump();
}

/* cooperative main-thread chunking when Worker construction fails */
function chunkPlan(name, payload) {
  var p = payload || {};
  var total, size;
  if (name === 'galton') { total = p.balls || 2000; size = 2000; }
  else if (name === 'clt') { total = p.samples || 2000; size = 1000; }
  else if (name === 'monte') { total = p.points || 20000; size = 4000; }
  else if (name === 'buffon') { total = p.needles || 20000; size = 4000; }
  else return [copyPayload(p, {})];
  var chunks = [], left = total, i = 0;
  while (left > 0) {
    var take = Math.min(size, left), changes = {};
    changes[name === 'galton' ? 'balls' : name === 'clt' ? 'samples' : name === 'monte' ? 'points' : 'needles'] = take;
    if (i > 0 && (name === 'galton' || name === 'buffon' || name === 'monte')) changes.trailCount = 0;
    if (i > 0 && name === 'monte') changes.pointSample = 0;
    if (i > 0 && name === 'buffon') changes.pointSample = 0;
    if (p.seed !== undefined) changes.seed = (p.seed + i * 7919) >>> 0;
    chunks.push(copyPayload(p, changes));
    left -= take; i++;
  }
  return chunks;
}
function concatTyped(ctor, parts) {
  var len = 0, i;
  for (i = 0; i < parts.length; i++) len += parts[i].length;
  var out = new ctor(len), off = 0;
  for (i = 0; i < parts.length; i++) { out.set(parts[i], off); off += parts[i].length; }
  return out;
}
function mergeChunks(name, parts, payload) {
  if (parts.length === 1) return parts[0];
  var out = {}, i, j;
  for (i = 0; i < parts.length; i++) for (var k in parts[i]) if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = parts[i][k];
  if (name === 'galton') {
    var hist = new Int32Array(parts[0].hist.length), mean = 0, varc = 0;
    for (i = 0; i < parts.length; i++) {
      for (j = 0; j < hist.length; j++) hist[j] += parts[i].hist[j];
      mean += parts[i].mean * parts[i].balls;
      varc += parts[i].variance * parts[i].balls;
    }
    var total = parts.reduce(function (a, b) { return a + b.balls; }, 0), trails = [];
    for (i = 0; i < parts.length; i++) if (parts[i].trailCount) trails.push(parts[i].trails);
    out.hist = hist; out.balls = total; out.mean = mean / total; out.variance = varc / total;
    out.trails = trails.length ? concatTyped(Float32Array, trails) : parts[0].trails;
    out.trailCount = trails.reduce(function (a, b) { return a + b.length / out.trailStride; }, 0);
  } else if (name === 'clt') {
    var means = concatTyped(Float64Array, parts.map(function (q) { return q.means; }));
    var lo = Infinity, hi = -Infinity;
    for (i = 0; i < means.length; i++) { if (means[i] < lo) lo = means[i]; if (means[i] > hi) hi = means[i]; }
    if (hi - lo < 1e-12) { lo -= 0.5; hi += 0.5; }
    var pad = (hi - lo) * 0.02; lo -= pad; hi += pad;
    var bins = parts[0].bins, w = (hi - lo) / bins;
    var h = new Int32Array(bins), edges = new Float64Array(bins + 1), base = parts[0];
    for (i = 0; i <= bins; i++) edges[i] = lo + i * w;
    for (i = 0; i < means.length; i++) {
      var bi = Math.max(0, Math.min(bins - 1, Math.floor((means[i] - lo) / w)));
      h[bi]++;
    }
    out.hist = h; out.binEdges = edges; out.means = means;
    out.samples = means.length; out.min = lo; out.max = hi;
    out.sampleSize = base.sampleSize; out.dist = base.dist;
    out.expectedMean = base.expectedMean; out.expectedVariance = base.expectedVariance;
  } else if (name === 'monte') {
    out.estimate = concatTyped(Float64Array, parts.map(function (q) { return q.estimate; }));
    out.value = out.estimate[out.estimate.length - 1];
    out.total = parts.reduce(function (a, b) { return a + b.total; }, 0);
    out.points = concatTyped(Float32Array, parts.map(function (q) { return q.points; }));
    out.hits = concatTyped(Uint8Array, parts.map(function (q) { return q.hits; }));
    out.pointCount = out.hits.length;
  } else if (name === 'buffon') {
    out.estimate = concatTyped(Float64Array, parts.map(function (q) { return q.estimate; }));
    var hits = parts.reduce(function (a, b) { return a + b.hits; }, 0);
    out.hits = hits;
    out.total = parts.reduce(function (a, b) { return a + b.total; }, 0);
    out.pi = hits > 0 ? (2 * out.length * out.total) / (out.spacing * hits) : 0;
    out.points = concatTyped(Float32Array, parts.map(function (q) { return q.points; }));
    out.pointCount = out.points.length / 4;
  }
  return out;
}
function fallbackRun(task, myGen) {
  fallbackActive++;
  var chunks = chunkPlan(task.name, task.payload), idx = 0, parts = [];
  function step() {
    if (task.settled || gen !== myGen) { fallbackActive--; return; }
    if (idx >= chunks.length) {
      fallbackActive--; task.settled = true; done++;
      try { task.resolve(mergeChunks(task.name, parts, task.payload)); }
      catch (err) { failed++; task.reject(err); }
      return;
    }
    try { parts.push(kernels[task.name](chunks[idx++])); }
    catch (err) { fallbackActive--; task.settled = true; failed++; task.reject(err); return; }
    setTimeout(step, 0);
  }
  setTimeout(step, 0);
}

function pump() {
  if (!queue.length) return;
  if (!initialized) init();
  if (fallback) {
    var ft = queue.shift(), myGen = gen;
    fallbackRun(ft, myGen);
    return;
  }
  for (var i = 0; i < workers.length && queue.length; i++) {
    var slot = workers[i];
    if (slot.busy) continue;
    var task = queue.shift();
    slot.busy = true; slot.task = task;
    (function (s, t) {
      t.timer = setTimeout(function () {
        if (t.settled) return;
        t.settled = true; failed++; s.task = null; s.busy = false;
        t.reject(new Error('kernel timeout: ' + t.name));
        replaceSlot(s);
      }, TIMEOUT_MS);
    })(slot, task);
    try {
      var tr = task.transfer && task.transfer.length ? task.transfer : [];
      slot.worker.postMessage({ id: task.id, name: task.name, payload: task.payload }, tr);
    } catch (err) {
      clearTimeout(task.timer); task.settled = true; failed++;
      slot.task = null; slot.busy = false;
      task.reject(err);
      replaceSlot(slot);
    }
  }
}
function run(name, payload, transfer) {
  if (typeof kernels[name] !== 'function') return Promise.reject(new Error('unknown kernel: ' + name));
  var id = ++seq;
  return new Promise(function (resolve, reject) {
    queue.push({ id: id, name: name, payload: payload || {}, transfer: transfer,
                 resolve: resolve, reject: reject, settled: false, timer: null });
    pump();
  });
}
function cancel(id) {
  for (var i = queue.length - 1; i >= 0; i--) {
    if (queue[i].id === id) {
      var t = queue.splice(i, 1)[0];
      t.settled = true; clearTimeout(t.timer); failed++;
      t.reject(new Error('cancelled'));
      return true;
    }
  }
  for (var j = 0; j < workers.length; j++) {
    var s = workers[j];
    if (s.task && s.task.id === id) {
      var ct = s.task; s.task = null; s.busy = false;
      clearTimeout(ct.timer); ct.settled = true; failed++;
      ct.reject(new Error('cancelled'));
      replaceSlot(s);
      return true;
    }
  }
  return false;
}
function stats() {
  var active = fallbackActive;
  for (var i = 0; i < workers.length; i++) if (workers[i].busy) active++;
  return {
    threads: fallback ? 0 : workers.length,
    active: active, queued: queue.length, done: done, failed: failed,
    fallback: fallback
  };
}
function warm() {
  init();
  if (fallback) return Promise.resolve(stats());
  return run('galton', { balls: 1, levels: 1, trailCount: 0 }).then(stats);
}
function terminate() {
  gen++;
  var s;
  while (workers.length) {
    s = workers.pop();
    try { s.worker.terminate(); } catch (e) {}
    if (s.urlObj) s.urlObj.revoke();
    if (s.task && !s.task.settled) {
      clearTimeout(s.task.timer); s.task.settled = true; failed++;
      s.task.reject(new Error('pool terminated'));
    }
  }
  while (queue.length) {
    var t = queue.shift();
    t.settled = true; clearTimeout(t.timer); failed++;
    t.reject(new Error('pool terminated'));
  }
  fallbackActive = 0; initialized = false; fallback = false;
}

L.pool = {
  run: run, cancel: cancel, stats: stats, terminate: terminate, warm: warm,
  kernels: kernels, source: WORKER_SRC
};
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
