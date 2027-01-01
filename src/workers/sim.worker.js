/* LabV3 sim.worker — self-contained classic Worker script (no imports, file:// safe) */
(function (scope) {
'use strict';
var K = scope.__LAB_KERNELS = scope.__LAB_KERNELS || {};
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function rng(seed) {
  var a = (seed >>> 0) || (Date.now() >>> 0) || 0x9e3779b9;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function safeExpr(s) {
  return typeof s === 'string' && s.length > 0 && s.length < 240 &&
    !/[;{}\[\]=`]|=>|\b(eval|Function|while|for|import|require|window|self|global|constructor|prototype)\b/.test(s);
}
function makeEval(expr, names) {
  if (!safeExpr(expr)) return null;
  try { return Function.apply(null, names.concat(['return (' + String(expr).replace(/\^/g, '**') + ');'])); }
  catch (e) { return null; }
}
function asF64(x) {
  if (x && x.buffer && ArrayBuffer.isView(x)) return Float64Array.from(x);
  if (Array.isArray(x)) return new Float64Array(x);
  return null;
}

/*__KERNELS_BEGIN__*/
K.galton = function (p) {
  p = p || {};
  var balls = clamp(Math.floor(p.balls || p.n || 2000), 1, 200000);
  var levels = clamp(Math.floor(p.levels || 12), 1, 64);
  var bias = clamp(p.bias === undefined ? 0.5 : p.bias, 0, 1);
  var rand = rng(p.seed);
  var stride = (levels + 1) * 2;
  var trailMax = clamp(Math.floor(p.trailCount === undefined ? 16 : p.trailCount), 0, 64);
  var hist = new Int32Array(levels + 1);
  var trails = new Float32Array(trailMax * stride);
  var trailN = 0, sum = 0, sum2 = 0;
  for (var b = 0; b < balls; b++) {
    var x = 0, bin = 0, rec = trailN < trailMax, base = trailN * stride;
    if (rec) { trails[base] = 0; trails[base + 1] = 0; }
    for (var lv = 0; lv < levels; lv++) {
      var right = rand() < bias ? 1 : 0;
      bin += right;
      x += right ? 0.5 : -0.5;
      if (rec) { var o = base + (lv + 1) * 2; trails[o] = x; trails[o + 1] = lv + 1; }
    }
    hist[bin]++; sum += bin; sum2 += bin * bin;
    if (rec) trailN++;
  }
  var mean = sum / balls;
  return {
    hist: hist, trails: trails, trailCount: trailN, trailStride: stride, bins: levels + 1,
    balls: balls, levels: levels, bias: bias, mean: mean,
    variance: Math.max(0, sum2 / balls - mean * mean), expectedMean: levels * bias,
    expectedVariance: levels * bias * (1 - bias)
  };
};

K.clt = function (p) {
  p = p || {};
  var n = clamp(Math.floor(p.sampleSize || 30), 1, 5000);
  var samples = clamp(Math.floor(p.samples || 2000), 1, 100000);
  var bins = clamp(Math.floor(p.bins || 40), 2, 400);
  var dist = String(p.dist || 'uniform');
  var rand = rng(p.seed), means = new Float64Array(samples);
  var expMean = 0.5, expVar = 1 / 12;
  if (dist === 'exponential') { expMean = 1; expVar = 1; }
  else if (dist === 'bernoulli') { expMean = 0.5; expVar = 0.25; }
  else if (dist === 'normal') { expMean = 0; expVar = 1; }
  else if (dist === 'bimodal') { expMean = 0; expVar = 1; }
  var lo = Infinity, hi = -Infinity;
  for (var s = 0; s < samples; s++) {
    var acc = 0;
    for (var i = 0; i < n; i++) {
      var u = rand(), v;
      if (dist === 'exponential') v = -Math.log(1 - u);
      else if (dist === 'bernoulli') v = u < 0.5 ? 0 : 1;
      else if (dist === 'normal') {
        var u2 = rand();
        v = Math.sqrt(-2 * Math.log(1 - u)) * Math.cos(2 * Math.PI * u2);
      } else if (dist === 'bimodal') {
        v = (rand() < 0.5 ? -1 : 1) + (rand() - 0.5) * 0.5;
      } else v = u;
      acc += v;
    }
    var m = acc / n;
    means[s] = m;
    if (m < lo) lo = m;
    if (m > hi) hi = m;
  }
  if (hi - lo < 1e-12) { lo -= 0.5; hi += 0.5; }
  var pad = (hi - lo) * 0.02;
  lo -= pad; hi += pad;
  var width = (hi - lo) / bins, edges = new Float64Array(bins + 1), hist = new Int32Array(bins);
  for (var e = 0; e <= bins; e++) edges[e] = lo + e * width;
  for (var s2 = 0; s2 < samples; s2++) {
    var idx = clamp(Math.floor((means[s2] - lo) / width), 0, bins - 1);
    hist[idx]++;
  }
  return {
    hist: hist, means: means, binEdges: edges, bins: bins, samples: samples,
    sampleSize: n, dist: dist, min: lo, max: hi,
    expectedMean: expMean, expectedVariance: expVar / n
  };
};

K.monte = function (p) {
  p = p || {};
  var total = clamp(Math.floor(p.points || 20000), 1, 500000);
  var mode = p.mode === 'integral' ? 'integral' : 'pi';
  var cps = clamp(Math.floor(p.checkpoints || 128), 2, 1024);
  var pointMax = clamp(Math.floor(p.pointSample === undefined ? 2000 : p.pointSample), 0, 8000);
  var a = p.a === undefined ? 0 : Number(p.a), b = p.b === undefined ? 1 : Number(p.b);
  var fn = null;
  if (mode === 'integral') {
    fn = typeof p.fn === 'function' ? p.fn : makeEval(p.expr || 'x*x', ['x']);
    if (!fn) fn = function (x) { return x * x; };
  }
  var rand = rng(p.seed), est = new Float64Array(cps);
  var points = new Float32Array(pointMax * 2), hits = new Uint8Array(pointMax);
  var acc = 0, cp = 0, stride = Math.max(1, Math.floor(total / cps));
  for (var i = 0; i < total; i++) {
    var x, y, hit = 0, value;
    if (mode === 'pi') {
      x = 2 * rand() - 1; y = 2 * rand() - 1;
      hit = x * x + y * y <= 1 ? 1 : 0;
      acc += hit; value = 4 * acc / (i + 1);
    } else {
      x = a + (b - a) * rand(); y = fn(x);
      acc += y; value = (b - a) * acc / (i + 1);
      hit = y >= 0 ? 1 : 0;
    }
    if (i % stride === 0 && cp < cps) est[cp++] = value;
    if (i < pointMax) { points[i * 2] = x; points[i * 2 + 1] = y; hits[i] = hit; }
  }
  if (cp < cps) est[cp++] = mode === 'pi' ? 4 * acc / total : (b - a) * acc / total;
  return {
    mode: mode, total: total, estimate: est.slice(0, cp), value: est[cp - 1],
    exact: mode === 'pi' ? Math.PI : (b * b * b - a * a * a) / 3,
    points: points, hits: hits, pointCount: pointMax, a: a, b: b
  };
};

K.lorenz = function (p) {
  p = p || {};
  var sigma = p.sigma === undefined ? 10 : Number(p.sigma);
  var rho = p.rho === undefined ? 28 : Number(p.rho);
  var beta = p.beta === undefined ? 8 / 3 : Number(p.beta);
  var dt = clamp(p.dt === undefined ? 0.005 : Number(p.dt), 1e-5, 0.05);
  var steps = clamp(Math.floor(p.steps || 20000), 1, 300000);
  var x = p.x0 === undefined ? 0.1 : Number(p.x0);
  var y = p.y0 === undefined ? 0 : Number(p.y0);
  var z = p.z0 === undefined ? 0 : Number(p.z0);
  var traj = new Float64Array(steps * 3);
  function f(ax, ay, az, o) { o[0] = sigma * (ay - ax); o[1] = ax * (rho - az) - ay; o[2] = ax * ay - beta * az; }
  var k1 = [0, 0, 0], k2 = [0, 0, 0], k3 = [0, 0, 0], k4 = [0, 0, 0];
  for (var i = 0; i < steps; i++) {
    f(x, y, z, k1);
    f(x + dt * k1[0] / 2, y + dt * k1[1] / 2, z + dt * k1[2] / 2, k2);
    f(x + dt * k2[0] / 2, y + dt * k2[1] / 2, z + dt * k2[2] / 2, k3);
    f(x + dt * k3[0], y + dt * k3[1], z + dt * k3[2], k4);
    x += dt * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6;
    y += dt * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6;
    z += dt * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]) / 6;
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) { x = y = z = 0; }
    traj[i * 3] = x; traj[i * 3 + 1] = y; traj[i * 3 + 2] = z;
  }
  return { trajectory: traj, steps: steps, dt: dt, dim: 3, params: { sigma: sigma, rho: rho, beta: beta } };
};

K.ode = function (p) {
  p = p || {};
  var exprs = p.f || ['v', '-x'];
  if (typeof exprs === 'string') exprs = [exprs];
  var fns = [];
  for (var e = 0; e < exprs.length; e++) fns.push(makeEval(exprs[e], ['t', 'y', 'x', 'v']) || function () { return 0; });
  var initials = p.initials || (p.y0 ? [p.y0] : [[1, 0]]);
  var dim = Math.max(1, initials[0].length);
  var steps = clamp(Math.floor(p.steps || 1000), 1, 100000);
  var dt = clamp(p.dt === undefined ? 0.02 : Number(p.dt), 1e-6, 1);
  var t0 = p.t0 === undefined ? 0 : Number(p.t0);
  var nInit = initials.length, stride = (steps + 1) * dim;
  var t = new Float64Array(steps + 1), Y = new Float64Array(nInit * stride);
  var k1 = new Float64Array(dim), k2 = new Float64Array(dim),
      k3 = new Float64Array(dim), k4 = new Float64Array(dim), tmp = new Float64Array(dim);
  function deriv(tv, y, out) {
    for (var d = 0; d < dim; d++) {
      var fn = fns[d] || fns[0];
      var val = fn(tv, y, y[0], dim > 1 ? y[1] : 0);
      out[d] = isFinite(val) ? val : 0;
    }
  }
  for (var s = 0; s < nInit; s++) {
    for (var d0 = 0; d0 < dim; d0++) Y[s * stride + d0] = Number(initials[s][d0]) || 0;
    for (var i = 0; i < steps; i++) {
      var base = s * stride + i * dim;
      for (var d1 = 0; d1 < dim; d1++) tmp[d1] = Y[base + d1];
      var tv = t0 + i * dt;
      deriv(tv, tmp, k1);
      for (var d2 = 0; d2 < dim; d2++) tmp[d2] = Y[base + d2] + dt * k1[d2] / 2;
      deriv(tv + dt / 2, tmp, k2);
      for (var d3 = 0; d3 < dim; d3++) tmp[d3] = Y[base + d3] + dt * k2[d3] / 2;
      deriv(tv + dt / 2, tmp, k3);
      for (var d4 = 0; d4 < dim; d4++) tmp[d4] = Y[base + d4] + dt * k3[d4];
      deriv(tv + dt, tmp, k4);
      for (var d5 = 0; d5 < dim; d5++)
        Y[base + dim + d5] = Y[base + d5] + dt * (k1[d5] + 2 * k2[d5] + 2 * k3[d5] + k4[d5]) / 6;
      t[i + 1] = tv + dt;
    }
  }
  t[0] = t0;
  return { t: t, Y: Y, dim: dim, initials: nInit, steps: steps, dt: dt, f: exprs };
};

K.datafit = function (p) {
  p = p || {};
  var x = asF64(p.x), y = asF64(p.y);
  if (!x || !y || x.length < 2) return { error: 'datafit: need x and y arrays', coeffs: new Float64Array(1) };
  var n = Math.min(x.length, y.length);
  var m = clamp(Math.floor(p.degree === undefined ? (p.m === undefined ? 2 : p.m) : p.degree), 0, Math.min(12, n - 1));
  var xmin = Infinity, xmax = -Infinity;
  for (var i = 0; i < n; i++) { if (x[i] < xmin) xmin = x[i]; if (x[i] > xmax) xmax = x[i]; }
  var c = (xmin + xmax) / 2, sc = (xmax - xmin) / 2 || 1;
  var k = m + 1, A = new Float64Array(k * k), rhs = new Float64Array(k), uPow = new Float64Array(k);
  for (var s = 0; s < n; s++) {
    var u = (x[s] - c) / sc, up = 1;
    for (var j = 0; j < k; j++) { uPow[j] = up; up *= u; }
    for (var r = 0; r < k; r++) {
      rhs[r] += uPow[r] * y[s];
      for (var col = 0; col < k; col++) A[r * k + col] += uPow[r] * uPow[col];
    }
  }
  var ridge = 1e-12 * (A[0] || 1);
  for (var dg = 0; dg < k; dg++) A[dg * k + dg] += ridge;
  // Gaussian elimination with partial pivoting
  for (var p0 = 0; p0 < k; p0++) {
    var pv = p0, mx = Math.abs(A[p0 * k + p0]);
    for (var r2 = p0 + 1; r2 < k; r2++) {
      var v = Math.abs(A[r2 * k + p0]);
      if (v > mx) { mx = v; pv = r2; }
    }
    if (mx < 1e-14) continue;
    if (pv !== p0) {
      for (var cc = p0; cc < k; cc++) { var tt = A[p0 * k + cc]; A[p0 * k + cc] = A[pv * k + cc]; A[pv * k + cc] = tt; }
      var tr = rhs[p0]; rhs[p0] = rhs[pv]; rhs[pv] = tr;
    }
    for (var r3 = p0 + 1; r3 < k; r3++) {
      var f = A[r3 * k + p0] / A[p0 * k + p0];
      for (var cc2 = p0; cc2 < k; cc2++) A[r3 * k + cc2] -= f * A[p0 * k + cc2];
      rhs[r3] -= f * rhs[p0];
    }
  }
  var cu = new Float64Array(k);
  for (var b2 = k - 1; b2 >= 0; b2--) {
    var sum = rhs[b2];
    for (var cc3 = b2 + 1; cc3 < k; cc3++) sum -= A[b2 * k + cc3] * cu[cc3];
    cu[b2] = Math.abs(A[b2 * k + b2]) > 1e-14 ? sum / A[b2 * k + b2] : 0;
  }
  // expand p((x-c)/sc) into ascending powers of x
  var coeffs = new Float64Array(k), binom = [];
  for (var jj = 0; jj <= m; jj++) {
    binom.push([]);
    for (var jj2 = 0; jj2 <= jj; jj2++) binom[jj][jj2] = jj2 === 0 || jj2 === jj ? 1 : binom[jj - 1][jj2 - 1] + binom[jj - 1][jj2];
  }
  for (var dj = 0; dj <= m; dj++) coeffs[dj] = 0;
  for (var deg = 0; deg <= m; deg++) {
    var inv = 1 / Math.pow(sc, deg);
    for (var j2 = 0; j2 <= deg; j2++) {
      var sign = ((deg - j2) % 2 === 0) ? 1 : -1;
      coeffs[j2] += cu[deg] * binom[deg][j2] * sign * Math.pow(c, deg - j2) * inv;
    }
  }
  var fitted = new Float64Array(n), sse = 0, ybar = 0;
  for (var q = 0; q < n; q++) ybar += y[q];
  ybar /= n;
  var sst = 0;
  for (var q2 = 0; q2 < n; q2++) {
    var pred = coeffs[m];
    for (var d2 = m - 1; d2 >= 0; d2--) pred = pred * x[q2] + coeffs[d2];
    fitted[q2] = pred;
    var diff = y[q2] - pred;
    sse += diff * diff;
    sst += (y[q2] - ybar) * (y[q2] - ybar);
  }
  return {
    coeffs: coeffs, fitted: fitted, degree: m, n: n,
    mse: sse / n, sse: sse, r2: sst > 1e-15 ? 1 - sse / sst : (sse < 1e-15 ? 1 : 0)
  };
};

K.buffon = function (p) {
  p = p || {};
  var total = clamp(Math.floor(p.needles || 20000), 1, 300000);
  var spacing = clamp(p.spacing === undefined ? 1 : Number(p.spacing), 0.05, 100);
  var length = clamp(p.length === undefined ? 0.8 : Number(p.length), 0.01, spacing);
  var rand = rng(p.seed), cps = clamp(Math.floor(p.checkpoints || 128), 2, 1024);
  var pointMax = clamp(Math.floor(p.pointSample === undefined ? 1500 : p.pointSample), 0, 6000);
  var estimate = new Float64Array(cps), points = new Float32Array(pointMax * 4);
  var hits = 0, cp = 0, stride = Math.max(1, Math.floor(total / cps));
  for (var i = 0; i < total; i++) {
    var y = rand() * spacing / 2, theta = rand() * Math.PI;
    var hit = y <= (length / 2) * Math.sin(theta) ? 1 : 0;
    hits += hit;
    if (i % stride === 0 && cp < cps) estimate[cp++] = hits > 0 ? (2 * length * (i + 1)) / (spacing * hits) : 0;
    if (i < pointMax) {
      points[i * 4] = rand() * spacing * 4;
      points[i * 4 + 1] = y; points[i * 4 + 2] = theta; points[i * 4 + 3] = hit;
    }
  }
  if (cp < cps) estimate[cp++] = hits > 0 ? (2 * length * total) / (spacing * hits) : 0;
  return {
    estimate: estimate.slice(0, cp), pi: hits > 0 ? (2 * length * total) / (spacing * hits) : 0,
    hits: hits, total: total, length: length, spacing: spacing, points: points, pointCount: pointMax
  };
};

K.pdeCPU = function (p) {
  p = p || {};
  var type = String(p.type || 'heat');
  var N = clamp(Math.floor(p.N || 64), 8, 256);
  var steps = clamp(Math.floor(p.steps || 60), 1, 2000);
  var dt = p.dt === undefined ? 0.02 : Number(p.dt);
  var dx = p.dx === undefined ? 1 : Number(p.dx);
  var size = N * N, field = new Float32Array(size);
  var cur = new Float64Array(size), nxt = new Float64Array(size), prev = new Float64Array(size);
  var re = new Float64Array(size), reN = new Float64Array(size), im = new Float64Array(size), imN = new Float64Array(size);
  var cx = N / 2, cy = N / 2, sigma = N / 7;
  var init = p.initial;
  for (var y = 0; y < N; y++) {
    for (var x = 0; x < N; x++) {
      var idx = y * N + x;
      var v = init && init.length === size ? init[idx] : Math.exp(-((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (2 * sigma * sigma));
      cur[idx] = v;
      prev[idx] = v;
      re[idx] = v;
      im[idx] = 0;
    }
  }
  function lap(src, dst) {
    for (var yy = 1; yy < N - 1; yy++) {
      for (var xx = 1; xx < N - 1; xx++) {
        var i0 = yy * N + xx;
        dst[i0] = src[i0 - 1] + src[i0 + 1] + src[i0 - N] + src[i0 + N] - 4 * src[i0];
      }
    }
  }
  if (type === 'wave') {
    var c2 = p.c2 === undefined ? 0.25 : Number(p.c2);
    var rw = clamp(c2 * dt * dt / (dx * dx), 0, 0.24);
    for (var st = 0; st < steps; st++) {
      lap(cur, nxt);
      for (var i1 = 0; i1 < size; i1++) {
        var next = i1 % N === 0 || i1 % N === N - 1 || i1 < N || i1 >= size - N ? 0 : 2 * cur[i1] - prev[i1] + rw * nxt[i1];
        prev[i1] = cur[i1]; cur[i1] = next;
      }
    }
    for (var f1 = 0; f1 < size; f1++) field[f1] = cur[f1];
  } else if (type === 'schrodinger') {
    var rs = clamp(0.5 * dt / (dx * dx), 0, 0.24);
    var pot = (p.potential === undefined ? 0 : Number(p.potential)) * dt;
    for (var st2 = 0; st2 < steps; st2++) {
      lap(re, reN); lap(im, imN);
      for (var i2 = 0; i2 < size; i2++) {
        var border = i2 % N === 0 || i2 % N === N - 1 || i2 < N || i2 >= size - N;
        if (border) { re[i2] = 0; im[i2] = 0; continue; }
        var dRe = -rs * imN[i2] + pot * im[i2], dIm = rs * reN[i2] - pot * re[i2];
        re[i2] += dt * dRe; im[i2] += dt * dIm;
      }
      var norm = 0;
      for (var i3 = 0; i3 < size; i3++) norm += re[i3] * re[i3] + im[i3] * im[i3];
      norm = Math.sqrt(norm) || 1;
      for (var i4 = 0; i4 < size; i4++) { re[i4] /= norm; im[i4] /= norm; }
    }
    var psiRe = new Float32Array(size), psiIm = new Float32Array(size);
    for (var f2 = 0; f2 < size; f2++) {
      psiRe[f2] = re[f2]; psiIm[f2] = im[f2];
      field[f2] = re[f2] * re[f2] + im[f2] * im[f2];
    }
    return { field: field, psiRe: psiRe, psiIm: psiIm, N: N, steps: steps, type: type };
  } else {
    var rh = clamp((p.alpha === undefined ? 0.2 : Number(p.alpha)) * dt / (dx * dx), 0, 0.24);
    for (var st3 = 0; st3 < steps; st3++) {
      lap(cur, nxt);
      for (var i5 = 0; i5 < size; i5++) {
        var border2 = i5 % N === 0 || i5 % N === N - 1 || i5 < N || i5 >= size - N;
        cur[i5] = border2 ? 0 : cur[i5] + rh * nxt[i5];
      }
    }
    for (var f3 = 0; f3 < size; f3++) field[f3] = cur[f3];
  }
  var energy = 0;
  for (var y2 = 1; y2 < N - 1; y2++)
    for (var x2 = 1; x2 < N - 1; x2++) {
      var j0 = y2 * N + x2, gx = field[j0 + 1] - field[j0 - 1], gy = field[j0 + N] - field[j0 - N];
      energy += gx * gx + gy * gy;
    }
  return { field: field, N: N, steps: steps, type: type, energy: energy };
};
/*__KERNELS_END__*/

function collect(obj, out, seen) {
  if (!obj || typeof obj !== 'object') return;
  if (ArrayBuffer.isView(obj)) {
    var buf = obj.buffer;
    if (seen.indexOf(buf) < 0) { seen.push(buf); out.push(buf); }
    return;
  }
  if (obj instanceof ArrayBuffer) {
    if (seen.indexOf(obj) < 0) { seen.push(obj); out.push(obj); }
    return;
  }
  for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) collect(obj[k], out, seen);
}
scope.onmessage = function (ev) {
  var d = ev.data || {}, id = d.id;
  try {
    var fn = K[d.name];
    if (typeof fn !== 'function') throw new Error('unknown kernel: ' + d.name);
    var result = fn(d.payload || {});
    var transfer = [];
    collect(result, transfer, []);
    scope.postMessage({ id: id, ok: true, result: result, transfer: transfer }, transfer);
  } catch (err) {
    scope.postMessage({ id: id, ok: false, error: String(err && err.message || err) });
  }
};
})(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : globalThis));
