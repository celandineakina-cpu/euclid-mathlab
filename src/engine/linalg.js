/* LabV3 linalg — dependency-free TypedArray matrix kernel (classic IIFE) */
(function (root) {
'use strict';
var L = root.LabV3 = root.LabV3 || {};
var EPS = 2.220446049250313e-16;

function err(m) { return { error: String(m) }; }
function mk(r, c, d) { return { rows: r, cols: c, data: d || new Float64Array(r * c) }; }
function isMat(A) {
  return !!(A && typeof A === 'object' && typeof A.rows === 'number' &&
    typeof A.cols === 'number' && A.data && A.data.length === A.rows * A.cols);
}
function clone(A) { return mk(A.rows, A.cols, new Float64Array(A.data)); }
function get(A, i, j) { return A.data[i * A.cols + j]; }
function set(A, i, j, v) { A.data[i * A.cols + j] = v; }
function bad(A, B, op) {
  return err(op + ': dimension mismatch ' + A.rows + 'x' + A.cols + ' vs ' + B.rows + 'x' + B.cols);
}
function asMat(x) {
  if (isMat(x)) return x;
  if (typeof x === 'number') return mk(1, 1, new Float64Array([x]));
  if (Array.isArray(x)) {
    if (x.length && Array.isArray(x[0])) return matrix(x);
    return mk(x.length, 1, new Float64Array(x));
  }
  return null;
}
function numTok(s) {
  s = String(s).trim();
  if (!s) return NaN;
  if (/^[+-]?(Inf|Infinity)$/i.test(s)) return s[0] === '-' ? -Infinity : Infinity;
  return Number(s);
}
function expandColon(tok) {
  var p = tok.replace(/\s+/g, '').split(':');
  if (p.length < 2 || p.length > 3) return null;
  var a = numTok(p[0]), b = numTok(p[p.length - 1]);
  var step = p.length === 3 ? numTok(p[1]) : (b >= a ? 1 : -1);
  if (!isFinite(a) || !isFinite(b) || !isFinite(step) || step === 0) return null;
  var n = Math.floor((b - a) / step + 1e-9) + 1;
  if (n < 0 || n > 200000) return null;
  var out = new Array(n);
  for (var k = 0; k < n; k++) out[k] = a + k * step;
  return out;
}

function parse(text) {
  if (isMat(text)) return clone(text);
  if (typeof text !== 'string') return err('parse: expected string');
  var s = text.trim();
  if (!s) return err('parse: empty input');
  var bracketed = s.charAt(0) === '[' && s.charAt(s.length - 1) === ']';
  if (bracketed) s = s.slice(1, -1).trim();
  if (!bracketed && s.indexOf(':') >= 0 && s.indexOf('[') < 0) {
    var v = expandColon(s);
    return v ? mk(1, v.length, new Float64Array(v)) : err('parse: invalid colon range');
  }
  var raw = s.indexOf(';') >= 0 ? s.split(';') : (/\r?\n/.test(s) ? s.split(/\r?\n/) : [s]);
  var rows = [];
  for (var i = 0; i < raw.length; i++) {
    var line = raw[i].trim();
    if (!line) continue;
    var toks = line.split(/[\s,]+/), vals = [];
    for (var j = 0; j < toks.length; j++) {
      var t = toks[j];
      if (!t) continue;
      var arr = t.indexOf(':') >= 0 ? expandColon(t) : [numTok(t)];
      if (!arr) return err('parse: invalid token "' + t + '"');
      for (var q = 0; q < arr.length; q++) {
        if (!isFinite(arr[q])) return err('parse: invalid number "' + t + '"');
        vals.push(arr[q]);
      }
    }
    if (vals.length) rows.push(vals);
  }
  if (!rows.length) return err('parse: no data');
  var n = rows[0].length;
  for (var r = 1; r < rows.length; r++) {
    if (rows[r].length !== n) return err('parse: inconsistent row length at row ' + (r + 1));
  }
  var d = new Float64Array(rows.length * n);
  for (var r2 = 0; r2 < rows.length; r2++)
    for (var c = 0; c < n; c++) d[r2 * n + c] = rows[r2][c];
  return mk(rows.length, n, d);
}

function matrix(rows) {
  if (isMat(rows)) return clone(rows);
  if (typeof rows === 'number') return mk(1, 1, new Float64Array([rows]));
  if (!Array.isArray(rows)) return err('matrix: expected array of arrays');
  var m = rows.length;
  if (!m) return mk(0, 0, new Float64Array(0));
  var flat = !Array.isArray(rows[0]);
  var n = flat ? m : rows[0].length;
  var d = new Float64Array(m * n);
  for (var i = 0; i < m; i++) {
    if (flat) {
      d[i] = Number(rows[i]);
    } else {
      if (!Array.isArray(rows[i]) || rows[i].length !== n) return err('matrix: ragged rows');
      for (var j = 0; j < n; j++) d[i * n + j] = Number(rows[i][j]);
    }
  }
  return mk(m, n, d);
}
function zeros(m, n) { return mk(m, n); }
function ones(m, n) { var d = new Float64Array(m * n); d.fill(1); return mk(m, n, d); }
function eye(n) { var d = new Float64Array(n * n); for (var i = 0; i < n; i++) d[i * n + i] = 1; return mk(n, n, d); }
function diag(v) {
  var a = Array.isArray(v) ? v : (isMat(v) ? Array.from(v.data) : [v]);
  var n = a.length, d = new Float64Array(n * n);
  for (var i = 0; i < n; i++) d[i * n + i] = a[i];
  return mk(n, n, d);
}
function transpose(A) {
  if (!isMat(A)) return err('transpose: invalid matrix');
  var d = new Float64Array(A.rows * A.cols);
  for (var i = 0; i < A.rows; i++)
    for (var j = 0; j < A.cols; j++) d[j * A.rows + i] = A.data[i * A.cols + j];
  var out = mk(A.cols, A.rows, d);
  if (A.imag && A.imag.length === A.data.length) {
    var im = new Float64Array(d.length);
    for (var i2 = 0; i2 < A.rows; i2++)
      for (var j2 = 0; j2 < A.cols; j2++) im[j2 * A.rows + i2] = -A.imag[i2 * A.cols + j2];
    out.imag = im;
  }
  return out;
}
function add(A, B) {
  A = asMat(A); B = asMat(B);
  if (!isMat(A) || !isMat(B)) return err('add: invalid operand');
  if (A.rows !== B.rows || A.cols !== B.cols) return bad(A, B, 'add');
  var d = new Float64Array(A.data.length);
  for (var i = 0; i < d.length; i++) d[i] = A.data[i] + B.data[i];
  return mk(A.rows, A.cols, d);
}
function sub(A, B) {
  A = asMat(A); B = asMat(B);
  if (!isMat(A) || !isMat(B)) return err('sub: invalid operand');
  if (A.rows !== B.rows || A.cols !== B.cols) return bad(A, B, 'sub');
  var d = new Float64Array(A.data.length);
  for (var i = 0; i < d.length; i++) d[i] = A.data[i] - B.data[i];
  return mk(A.rows, A.cols, d);
}
function scale(A, s) {
  A = asMat(A);
  if (!isMat(A)) return err('scale: invalid operand');
  var d = new Float64Array(A.data.length);
  for (var i = 0; i < d.length; i++) d[i] = A.data[i] * s;
  return mk(A.rows, A.cols, d);
}
function hadamard(A, B) {
  A = asMat(A); B = asMat(B);
  if (!isMat(A) || !isMat(B)) return err('hadamard: invalid operand');
  if (A.rows !== B.rows || A.cols !== B.cols) return bad(A, B, 'hadamard');
  var d = new Float64Array(A.data.length);
  for (var i = 0; i < d.length; i++) d[i] = A.data[i] * B.data[i];
  return mk(A.rows, A.cols, d);
}
function matmul(A, B) {
  A = asMat(A); B = asMat(B);
  if (!isMat(A) || !isMat(B)) return err('matmul: invalid operand');
  if (A.cols !== B.rows) return bad(A, B, 'matmul');
  var m = A.rows, k = A.cols, n = B.cols, d = new Float64Array(m * n);
  for (var i = 0; i < m; i++) {
    for (var p = 0; p < k; p++) {
      var a = A.data[i * k + p];
      if (a === 0) continue;
      for (var j = 0; j < n; j++) d[i * n + j] += a * B.data[p * n + j];
    }
  }
  return mk(m, n, d);
}

function matScale(A, s) {
  for (var i = 0; i < A.length; i++) A[i] *= s;
}
function lu(A) {
  if (!isMat(A)) return err('lu: invalid matrix');
  if (A.rows !== A.cols) return err('lu: matrix must be square');
  var n = A.rows, U = new Float64Array(A.data), L = new Float64Array(n * n),
      P = new Float64Array(n * n), piv = new Int32Array(n);
  for (var i = 0; i < n; i++) { L[i * n + i] = 1; P[i * n + i] = 1; }
  var scale = 0;
  for (var s0 = 0; s0 < U.length; s0++) scale = Math.max(scale, Math.abs(U[s0]));
  var tol = 1e-14 * Math.max(1, scale), singular = false;
  for (var k = 0; k < n; k++) {
    var p = k, mx = Math.abs(U[k * n + k]);
    for (var r = k + 1; r < n; r++) {
      var v = Math.abs(U[r * n + k]);
      if (v > mx) { mx = v; p = r; }
    }
    piv[k] = p;
    if (mx <= tol) { singular = true; continue; }
    if (p !== k) {
      for (var c = 0; c < n; c++) { var t = U[k * n + c]; U[k * n + c] = U[p * n + c]; U[p * n + c] = t; }
      for (var c2 = 0; c2 < n; c2++) { var t2 = P[k * n + c2]; P[k * n + c2] = P[p * n + c2]; P[p * n + c2] = t2; }
      for (var c3 = 0; c3 < k; c3++) { var t3 = L[k * n + c3]; L[k * n + c3] = L[p * n + c3]; L[p * n + c3] = t3; }
    }
    for (var r2 = k + 1; r2 < n; r2++) {
      var f = U[r2 * n + k] / U[k * n + k];
      L[r2 * n + k] = f;
      for (var c4 = k; c4 < n; c4++) U[r2 * n + c4] -= f * U[k * n + c4];
    }
  }
  return { L: mk(n, n, L), U: mk(n, n, U), P: mk(n, n, P), piv: piv, singular: singular };
}
function det(A) {
  if (!isMat(A)) return err('det: invalid matrix');
  if (A.rows !== A.cols) return err('det: matrix must be square');
  var n = A.rows;
  if (n === 0) return 1;
  var f = lu(A), U = f.U.data, sign = 1, d = 1;
  for (var i = 0; i < n; i++) {
    if (f.piv[i] !== i) sign = -sign;
    d *= U[i * n + i];
  }
  return f.singular ? 0 : sign * d;
}
function solve(A, b) {
  A = asMat(A); b = asMat(b);
  if (!isMat(A) || !isMat(b)) return err('solve: invalid operand');
  if (A.rows !== A.cols) return err('solve: matrix must be square');
  if (A.rows !== b.rows) return err('solve: RHS row mismatch');
  var n = A.rows, k = b.cols;
  var f = lu(A);
  if (f.singular) return err('solve: singular matrix');
  var L = f.L.data, U = f.U.data, P = f.P.data, X = new Float64Array(n * k);
  for (var c = 0; c < k; c++) {
    for (var i = 0; i < n; i++) {
      var s = 0;
      for (var j = 0; j < i; j++) s += L[i * n + j] * X[j * k + c];
      var pb = 0;
      for (var p = 0; p < n; p++) pb += P[i * n + p] * b.data[p * k + c];
      X[i * k + c] = pb - s;
    }
    for (var i2 = n - 1; i2 >= 0; i2--) {
      var s2 = 0;
      for (var j2 = i2 + 1; j2 < n; j2++) s2 += U[i2 * n + j2] * X[j2 * k + c];
      X[i2 * k + c] = (X[i2 * k + c] - s2) / U[i2 * n + i2];
    }
  }
  return mk(n, k, X);
}
function inv(A) {
  if (!isMat(A)) return err('inv: invalid matrix');
  if (A.rows !== A.cols) return err('inv: matrix must be square');
  return solve(A, eye(A.rows));
}
function qr(A) {
  if (!isMat(A)) return err('qr: invalid matrix');
  var m = A.rows, n = A.cols;
  if (m < n) return err('qr: requires rows >= cols');
  var R = new Float64Array(A.data), Q = new Float64Array(m * m);
  for (var i = 0; i < m; i++) Q[i * m + i] = 1;
  var kmax = Math.min(m, n);
  for (var k = 0; k < kmax; k++) {
    var nn = 0;
    for (var r = k; r < m; r++) nn += R[r * n + k] * R[r * n + k];
    nn = Math.sqrt(nn);
    if (nn < 1e-16) continue;
    var alpha = R[k * n + k] >= 0 ? -nn : nn, v = new Float64Array(m - k);
    for (var r2 = k; r2 < m; r2++) v[r2 - k] = R[r2 * n + k];
    v[0] -= alpha;
    var vn = 0;
    for (var q = 0; q < v.length; q++) vn += v[q] * v[q];
    if (vn < 1e-32) continue;
    var beta = 2 / vn;
    for (var j = k; j < n; j++) {
      var dot = 0;
      for (var r3 = k; r3 < m; r3++) dot += v[r3 - k] * R[r3 * n + j];
      var sc = beta * dot;
      for (var r4 = k; r4 < m; r4++) R[r4 * n + j] -= sc * v[r4 - k];
    }
    for (var j2 = 0; j2 < m; j2++) {
      var dot2 = 0;
      for (var r5 = k; r5 < m; r5++) dot2 += v[r5 - k] * Q[j2 * m + r5];
      var sc2 = beta * dot2;
      for (var r6 = k; r6 < m; r6++) Q[j2 * m + r6] -= sc2 * v[r6 - k];
    }
  }
  for (var c = 0; c < n; c++)
    for (var r7 = c + 1; r7 < m; r7++) R[r7 * n + c] = 0;
  return { Q: mk(m, m, Q), R: mk(m, n, R) };
}

function isSymmetric(A) {
  var tol = 1e-11, scale = 0;
  for (var i = 0; i < A.data.length; i++) scale = Math.max(scale, Math.abs(A.data[i]));
  tol = Math.max(1e-14, tol * scale);
  for (var r = 0; r < A.rows; r++)
    for (var c = r + 1; c < A.cols; c++)
      if (Math.abs(A.data[r * A.cols + c] - A.data[c * A.cols + r]) > tol) return false;
  return true;
}
function jacobiEig(A) {
  var n = A.rows, a = new Float64Array(A.data), V = new Float64Array(n * n);
  for (var i = 0; i < n; i++) V[i * n + i] = 1;
  for (var sweep = 0; sweep < 100; sweep++) {
    var off = 0;
    for (var p0 = 0; p0 < n - 1; p0++)
      for (var q0 = p0 + 1; q0 < n; q0++) off += a[p0 * n + q0] * a[p0 * n + q0];
    if (off < 1e-28) break;
    for (var p = 0; p < n - 1; p++) {
      for (var q = p + 1; q < n; q++) {
        var apq = a[p * n + q];
        if (Math.abs(apq) < 1e-15) continue;
        var tau = (a[q * n + q] - a[p * n + p]) / (2 * apq);
        var t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
        var c = 1 / Math.sqrt(1 + t * t), s = t * c;
        for (var k = 0; k < n; k++) {
          if (k !== p && k !== q) {
            var akp = a[k * n + p], akq = a[k * n + q];
            a[k * n + p] = a[p * n + k] = c * akp - s * akq;
            a[k * n + q] = a[q * n + k] = s * akp + c * akq;
          }
        }
        var app = a[p * n + p], aqq = a[q * n + q];
        a[p * n + p] = c * c * app - 2 * s * c * apq + s * s * aqq;
        a[q * n + q] = s * s * app + 2 * s * c * apq + c * c * aqq;
        a[p * n + q] = a[q * n + p] = 0;
        for (var k2 = 0; k2 < n; k2++) {
          var vkp = V[k2 * n + p], vkq = V[k2 * n + q];
          V[k2 * n + p] = c * vkp - s * vkq;
          V[k2 * n + q] = s * vkp + c * vkq;
        }
      }
    }
  }
  var vals = [], order = [];
  for (var d = 0; d < n; d++) { vals.push(a[d * n + d]); order.push(d); }
  order.sort(function (x, y) { return vals[y] - vals[x]; });
  var vectors = [];
  for (var o = 0; o < n; o++) {
    var col = order[o], vec = new Float64Array(n);
    for (var r = 0; r < n; r++) vec[r] = V[r * n + col];
    vectors.push(mk(n, 1, vec));
  }
  return { values: order.map(function (j) { return vals[j]; }), vectors: vectors };
}

/* complex helpers for general real eigen-decomposition (flat re/im arrays) */
function cAbs2(re, im, i) { return re[i] * re[i] + im[i] * im[i]; }
function givens(ar, ai, br, bi) {
  var a = Math.sqrt(ar * ar + ai * ai), b = Math.sqrt(br * br + bi * bi);
  if (b < 1e-300) return [1, 0, 0];
  if (a < 1e-300) return [0, br / b, -bi / b]; // s = conj(b)/|b|
  var den = Math.sqrt(a * a + b * b), c = a / den;
  // s = c * conj(b) / conj(a)
  var dnr = ar * ar + ai * ai,
      sre = c * (br * ar + bi * ai) / dnr,
      sim = c * (br * ai - bi * ar) / dnr;
  return [c, sre, sim];
}
function hessenberg(A) {
  var n = A.rows, H = new Float64Array(A.data), Q = new Float64Array(n * n);
  for (var i = 0; i < n; i++) Q[i * n + i] = 1;
  for (var k = 0; k < n - 2; k++) {
    var nn = 0;
    for (var r = k + 1; r < n; r++) nn += H[r * n + k] * H[r * n + k];
    nn = Math.sqrt(nn);
    if (nn < 1e-16) continue;
    var alpha = H[(k + 1) * n + k] >= 0 ? -nn : nn, len = n - k - 1;
    var v = new Float64Array(len);
    for (var r2 = k + 1; r2 < n; r2++) v[r2 - k - 1] = H[r2 * n + k];
    v[0] -= alpha;
    var vn = 0;
    for (var q = 0; q < len; q++) vn += v[q] * v[q];
    if (vn < 1e-32) continue;
    var beta = 2 / vn;
    for (var j = k; j < n; j++) {
      var dot = 0;
      for (var r3 = k + 1; r3 < n; r3++) dot += v[r3 - k - 1] * H[r3 * n + j];
      var sc = beta * dot;
      for (var r4 = k + 1; r4 < n; r4++) H[r4 * n + j] -= sc * v[r4 - k - 1];
    }
    for (var j2 = 0; j2 < n; j2++) {
      var dot2 = 0;
      for (var r5 = k + 1; r5 < n; r5++) dot2 += v[r5 - k - 1] * H[j2 * n + r5];
      var sc2 = beta * dot2;
      for (var r6 = k + 1; r6 < n; r6++) H[j2 * n + r6] -= sc2 * v[r6 - k - 1];
    }
    for (var j3 = 0; j3 < n; j3++) {
      var dot3 = 0;
      for (var r7 = k + 1; r7 < n; r7++) dot3 += v[r7 - k - 1] * Q[j3 * n + r7];
      var sc3 = beta * dot3;
      for (var r8 = k + 1; r8 < n; r8++) Q[j3 * n + r8] -= sc3 * v[r8 - k - 1];
    }
  }
  return { H: H, Q: Q };
}
function generalEig(A) {
  var n = A.rows, hs = hessenberg(A), hr = hs.H, hi = new Float64Array(n * n),
      ur = hs.Q, ui = new Float64Array(n * n);
  var maxIter = 60 * n, iter = 0, e = n - 1;
  while (e > 0 && iter < maxIter) {
    var l = e;
    while (l > 0) {
      var dlow = Math.abs(hr[(l - 1) * n + l - 1]) + Math.abs(hi[(l - 1) * n + l - 1]) +
                 Math.abs(hr[l * n + l]) + Math.abs(hi[l * n + l]);
      if (Math.abs(hr[l * n + l - 1]) + Math.abs(hi[l * n + l - 1]) <= 1e-15 * Math.max(1, dlow)) break;
      l--;
    }
    if (l === e) { e--; continue; }
    // Wilkinson shift from trailing 2x2 block (complex allowed)
    var a11r = hr[(e - 1) * n + e - 1], a11i = hi[(e - 1) * n + e - 1];
    var a22r = hr[e * n + e], a22i = hi[e * n + e];
    var b1r = hr[(e - 1) * n + e], b1i = hi[(e - 1) * n + e];
    var b2r = hr[e * n + e - 1], b2i = hi[e * n + e - 1];
    var tr = a11r + a22r, ti = a11i + a22i;
    // disc = (a11-a22)^2 + 4 b1 b2
    var d11r = a11r - a22r, d11i = a11i - a22i;
    var discR = d11r * d11r - d11i * d11i + 4 * (b1r * b2r - b1i * b2i);
    var discI = 2 * d11r * d11i + 4 * (b1r * b2i + b1i * b2r);
    var dmag = Math.sqrt(discR * discR + discI * discI);
    var sr, si;
    if (dmag < 1e-300) { sr = a22r; si = a22i; }
    else {
      var sqr = Math.sqrt(Math.max(0, (dmag + discR) / 2));
      var sqi = discI >= 0 ? Math.sqrt(Math.max(0, (dmag - discR) / 2)) : -Math.sqrt(Math.max(0, (dmag - discR) / 2));
      // choose root closer to a22
      var r1r = (tr + sqr) / 2, r1i = (ti + sqi) / 2;
      var r2r = (tr - sqr) / 2, r2i = (ti - sqi) / 2;
      var d1 = (r1r - a22r) * (r1r - a22r) + (r1i - a22i) * (r1i - a22i);
      var d2 = (r2r - a22r) * (r2r - a22r) + (r2i - a22i) * (r2i - a22i);
      sr = d1 <= d2 ? r1r : r2r; si = d1 <= d2 ? r1i : r2i;
    }
    // complex Givens QR sweep on B = H - shift*I
    for (var sidx = l; sidx <= e; sidx++) { hr[sidx * n + sidx] -= sr; hi[sidx * n + sidx] -= si; }
    var gc = new Float64Array(e), gsr = new Float64Array(e), gsi = new Float64Array(e);
    for (var k = l; k < e; k++) {
      var xr = hr[k * n + k], xi = hi[k * n + k];
      var yr = hr[(k + 1) * n + k], yi = hi[(k + 1) * n + k];
      var g = givens(xr, xi, yr, yi), c = g[0], srz = g[1], siz = g[2];
      gc[k] = c; gsr[k] = srz; gsi[k] = siz;
      for (var j = k; j < n; j++) {
        var p1 = k * n + j, p2 = (k + 1) * n + j;
        var ar1 = hr[p1], ai1 = hi[p1], ar2 = hr[p2], ai2 = hi[p2];
        hr[p1] = c * ar1 + (srz * ar2 - siz * ai2);
        hi[p1] = c * ai1 + (srz * ai2 + siz * ar2);
        hr[p2] = -(srz * ar1 + siz * ai1) + c * ar2;
        hi[p2] = -(srz * ai1 - siz * ar1) + c * ai2;
      }
      // accumulate U <- U G_k^H (so H' = U^H A U)
      for (var r = 0; r < n; r++) {
        var q1 = r * n + k, q2 = r * n + k + 1;
        var u1r = ur[q1], u1i = ui[q1], u2r = ur[q2], u2i = ui[q2];
        ur[q1] = c * u1r + (srz * u2r + siz * u2i);
        ui[q1] = c * u1i + (srz * u2i - siz * u2r);
        ur[q2] = -(srz * u1r - siz * u1i) + c * u2r;
        ui[q2] = -(srz * u1i + siz * u1r) + c * u2i;
      }
    }
    // H <- R G^H + shift I : apply stored G_k^H to columns k,k+1 in increasing k order
    for (var k2 = l; k2 < e; k2++) {
      var c2 = gc[k2], s2r = gsr[k2], s2i = gsi[k2];
      // G^H column action: col_k' = c col_k + conj(s) col_{k+1}; col_{k+1}' = -s col_k + c col_{k+1}
      for (var r2 = 0; r2 <= e; r2++) {
        var p12 = r2 * n + k2, p22 = r2 * n + k2 + 1;
        var b1r2 = hr[p12], b1i2 = hi[p12], b2r2 = hr[p22], b2i2 = hi[p22];
        hr[p12] = c2 * b1r2 + (s2r * b2r2 + s2i * b2i2);
        hi[p12] = c2 * b1i2 + (s2r * b2i2 - s2i * b2r2);
        hr[p22] = -(s2r * b1r2 - s2i * b1i2) + c2 * b2r2;
        hi[p22] = -(s2r * b1i2 + s2i * b1r2) + c2 * b2i2;
      }
    }
    for (var i3 = l; i3 <= e; i3++) { hr[i3 * n + i3] += sr; hi[i3 * n + i3] += si; }
    iter++;
  }
  var vals = [], vecs = [], order = [];
  for (var i4 = 0; i4 < n; i4++) {
    vals.push({ re: hr[i4 * n + i4], im: hi[i4 * n + i4] });
    order.push(i4);
  }
  order.sort(function (x, y) {
    return (vals[y].re * vals[y].re + vals[y].im * vals[y].im) -
           (vals[x].re * vals[x].re + vals[x].im * vals[x].im);
  });
  for (var oi = 0; oi < order.length; oi++) {
    var idx = order[oi], lam = vals[idx];
    var y = new Array(n);
    for (var r3 = 0; r3 < n; r3++) y[r3] = { re: 0, im: 0 };
    y[idx] = { re: 1, im: 0 };
    for (var k3 = idx - 1; k3 >= 0; k3--) {
      var sr3 = 0, si3 = 0;
      for (var j3 = k3 + 1; j3 <= idx; j3++) {
        var hrk = hr[k3 * n + j3], hik = hi[k3 * n + j3];
        sr3 += hrk * y[j3].re - hik * y[j3].im;
        si3 += hrk * y[j3].im + hik * y[j3].re;
      }
      var dr3 = hr[k3 * n + k3] - lam.re, di3 = hi[k3 * n + k3] - lam.im;
      var den3 = dr3 * dr3 + di3 * di3;
      if (den3 > 1e-28) {
        y[k3].re = -(sr3 * dr3 + si3 * di3) / den3;
        y[k3].im = -(si3 * dr3 - sr3 * di3) / den3;
      }
    }
    var vr = new Float64Array(n), vim = new Float64Array(n), mag = 0;
    for (var r4 = 0; r4 < n; r4++) {
      var sre4 = 0, sim4 = 0;
      for (var c4 = 0; c4 < n; c4++) {
        var urc = ur[r4 * n + c4], uic = ui[r4 * n + c4];
        sre4 += urc * y[c4].re - uic * y[c4].im;
        sim4 += urc * y[c4].im + uic * y[c4].re;
      }
      vr[r4] = sre4; vim[r4] = sim4;
      mag += sre4 * sre4 + sim4 * sim4;
    }
    mag = Math.sqrt(mag);
    if (mag > 1e-300) { for (var r5 = 0; r5 < n; r5++) { vr[r5] /= mag; vim[r5] /= mag; } }
    var hasImag = false;
    for (var r6 = 0; r6 < n; r6++) if (Math.abs(vim[r6]) > 1e-9) { hasImag = true; break; }
    var vmat = mk(n, 1, vr);
    if (hasImag) { vmat.imag = vim; vmat.re = vr; vmat.im = vim; }
    vecs.push(vmat);
  }
  return {
    values: order.map(function (j) {
      return Math.abs(vals[j].im) < 1e-10 ? vals[j].re : { re: vals[j].re, im: vals[j].im };
    }),
    vectors: vecs
  };
}
function eig(A) {
  if (!isMat(A)) return err('eig: invalid matrix');
  if (A.rows !== A.cols) return err('eig: matrix must be square');
  return isSymmetric(A) ? jacobiEig(A) : generalEig(A);
}

/* one-sided Jacobi SVD */
function svdCore(A) {
  var m = A.rows, n = A.cols;
  var B = new Float64Array(A.data), V = new Float64Array(n * n);
  for (var i = 0; i < n; i++) V[i * n + i] = 1;
  for (var sweep = 0; sweep < 60; sweep++) {
    var changed = false;
    for (var p = 0; p < n - 1; p++) {
      for (var q = p + 1; q < n; q++) {
        var alpha = 0, beta = 0, gamma = 0;
        for (var r = 0; r < m; r++) {
          var bp = B[r * n + p], bq = B[r * n + q];
          alpha += bp * bp; beta += bq * bq; gamma += bp * bq;
        }
        if (Math.abs(gamma) <= 1e-15 * Math.sqrt(alpha * beta) || alpha * beta === 0) continue;
        changed = true;
        var zeta = (beta - alpha) / (2 * gamma);
        var t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        var c = 1 / Math.sqrt(1 + t * t), s = t * c;
        for (var r2 = 0; r2 < m; r2++) {
          var x = B[r2 * n + p], y = B[r2 * n + q];
          B[r2 * n + p] = c * x - s * y;
          B[r2 * n + q] = s * x + c * y;
        }
        for (var r3 = 0; r3 < n; r3++) {
          var v1 = V[r3 * n + p], v2 = V[r3 * n + q];
          V[r3 * n + p] = c * v1 - s * v2;
          V[r3 * n + q] = s * v1 + c * v2;
        }
      }
    }
    if (!changed) break;
  }
  var k = Math.min(m, n), S = new Array(k), U = new Float64Array(m * k), Vk = new Float64Array(n * k);
  for (var j = 0; j < k; j++) {
    var norm = 0;
    for (var r4 = 0; r4 < m; r4++) norm += B[r4 * n + j] * B[r4 * n + j];
    S[j] = Math.sqrt(norm);
    if (S[j] > 1e-14) {
      for (var r5 = 0; r5 < m; r5++) U[r5 * k + j] = B[r5 * n + j] / S[j];
    } else {
      for (var r6 = 0; r6 < m; r6++) U[r6 * k + j] = (r6 === j ? 1 : 0);
      // Gram-Schmidt against earlier U columns
      for (var prev = 0; prev < j; prev++) {
        var dot = 0;
        for (var r7 = 0; r7 < m; r7++) dot += U[r7 * k + prev] * U[r7 * k + j];
        for (var r8 = 0; r8 < m; r8++) U[r8 * k + j] -= dot * U[r8 * k + prev];
      }
      var un = 0;
      for (var r9 = 0; r9 < m; r9++) un += U[r9 * k + j] * U[r9 * k + j];
      un = Math.sqrt(un);
      if (un > 1e-14) for (var r10 = 0; r10 < m; r10++) U[r10 * k + j] /= un;
    }
    for (var r11 = 0; r11 < n; r11++) Vk[r11 * k + j] = V[r11 * n + j];
  }
  return { U: U, S: S, V: Vk, m: m, n: n, k: k };
}
function svd(A) {
  if (!isMat(A)) return err('svd: invalid matrix');
  var sw = false, src = A;
  if (A.rows < A.cols) { src = transpose(A); sw = true; }
  var res = svdCore(src), U = mk(res.m, res.k, res.U), V = mk(res.n, res.k, res.V);
  if (sw) { var tmp = U; U = V; V = tmp; }
  var idx = [], j;
  for (j = 0; j < res.k; j++) idx.push(j);
  idx.sort(function (a, b) { return res.S[b] - res.S[a]; });
  var Ur = new Float64Array(U.rows * res.k), Vr = new Float64Array(V.rows * res.k);
  for (j = 0; j < res.k; j++) {
    for (var r = 0; r < U.rows; r++) Ur[r * res.k + j] = U.data[r * U.cols + idx[j]];
    for (var r2 = 0; r2 < V.rows; r2++) Vr[r2 * res.k + j] = V.data[r2 * V.cols + idx[j]];
  }
  var S = idx.map(function (q) { return res.S[q]; });
  var Sigma = new Float64Array(U.rows * V.rows);
  for (var s = 0; s < res.k; s++) Sigma[s * V.rows + s] = S[s];
  return { U: mk(U.rows, res.k, Ur), S: S, V: mk(V.rows, res.k, Vr), Sigma: mk(U.rows, V.rows, Sigma) };
}
function leastSquares(A, b) {
  A = asMat(A); b = asMat(b);
  if (!isMat(A) || !isMat(b)) return err('leastSquares: invalid operand');
  if (A.rows !== b.rows || A.rows < A.cols) return err('leastSquares: requires rows >= cols and matching RHS');
  var q = qr(A), Qtb = matmul(transpose(q.Q), b), R = q.R;
  var n = A.cols, x = new Float64Array(n * b.cols), ok = true;
  for (var c = 0; c < b.cols; c++) {
    for (var i = n - 1; i >= 0; i--) {
      var diag = R.data[i * n + i], sum = 0;
      if (Math.abs(diag) < 1e-12) { ok = false; x[i * b.cols + c] = 0; continue; }
      for (var j = i + 1; j < n; j++) sum += R.data[i * n + j] * x[j * b.cols + c];
      x[i * b.cols + c] = (Qtb.data[i * b.cols + c] - sum) / diag;
    }
  }
  if (!ok) {
    var ata = matmul(transpose(A), A), atb = matmul(transpose(A), b);
    var reg = 1e-10 * (ata.data[0] || 1);
    for (var d = 0; d < n; d++) ata.data[d * n + d] += reg;
    var sol = solve(ata, atb);
    if (sol.error) return sol;
    x = sol.data;
  }
  var out = mk(n, b.cols, x), ax = matmul(A, out), diff = sub(ax, b);
  out.residual = 0;
  for (var k = 0; k < diff.data.length; k++) out.residual += diff.data[k] * diff.data[k];
  out.residual = Math.sqrt(out.residual);
  out.rank = rank(A);
  return out;
}
function rank(A) {
  if (!isMat(A)) return err('rank: invalid matrix');
  var f = svd(A);
  if (f.error) return f;
  var tol = 1e-10 * Math.max(A.rows, A.cols) * (f.S[0] || 0), r = 0;
  for (var i = 0; i < f.S.length; i++) if (f.S[i] > tol) r++;
  return r;
}
function norm(A, p) {
  if (!isMat(A)) return err('norm: invalid matrix');
  p = p === undefined ? 2 : p;
  var vec = A.rows === 1 || A.cols === 1;
  if (p === 0) {
    var nz = 0;
    for (var i = 0; i < A.data.length; i++) if (A.data[i] !== 0) nz++;
    return nz;
  }
  if (p === 'fro' || p === 'F') {
    var s = 0;
    for (var i2 = 0; i2 < A.data.length; i2++) s += A.data[i2] * A.data[i2];
    return Math.sqrt(s);
  }
  if (p === 1) {
    var mc = 0;
    for (var c = 0; c < A.cols; c++) {
      var cs = 0;
      for (var r = 0; r < A.rows; r++) cs += Math.abs(A.data[r * A.cols + c]);
      mc = Math.max(mc, cs);
    }
    return mc;
  }
  if (p === Infinity || p === 'inf') {
    var mr = 0;
    for (var r2 = 0; r2 < A.rows; r2++) {
      var rs = 0;
      for (var c2 = 0; c2 < A.cols; c2++) rs += Math.abs(A.data[r2 * A.cols + c2]);
      mr = Math.max(mr, rs);
    }
    return mr;
  }
  if (p === 2) {
    if (vec) {
      var ss = 0;
      for (var k = 0; k < A.data.length; k++) ss += A.data[k] * A.data[k];
      return Math.sqrt(ss);
    }
    var f = svd(A);
    return f.error ? f : f.S[0];
  }
  return err('norm: unsupported p');
}
function cond(A) {
  if (!isMat(A)) return err('cond: invalid matrix');
  var f = svd(A);
  if (f.error) return f;
  var last = f.S[f.S.length - 1];
  return last > 0 ? f.S[0] / last : Infinity;
}
function toString(A, digits) {
  if (!isMat(A)) return String(A && A.error ? A.error : A);
  digits = digits === undefined ? 6 : digits;
  var lines = [], widths = [];
  for (var c = 0; c < A.cols; c++) widths[c] = 0;
  for (var r = 0; r < A.rows; r++) {
    var cells = [];
    for (var c2 = 0; c2 < A.cols; c2++) {
      var v = A.data[r * A.cols + c2], s = Math.abs(v) < 1e-14 ? '0' : Number(v.toFixed(digits)).toString();
      cells.push(s);
      widths[c2] = Math.max(widths[c2], s.length);
    }
    lines.push(cells);
  }
  return lines.map(function (row) {
    return row.map(function (s, c3) { return (c3 ? ' ' : '') + s.padStart(widths[c3]); }).join('');
  }).join('\n');
}

L.linalg = {
  version: '3.0.0', EPS: EPS, isMatrix: isMat, matrix: matrix, mk: mk, clone: clone,
  get: get, set: set, parse: parse, zeros: zeros, ones: ones, eye: eye, diag: diag,
  transpose: transpose, ctranspose: transpose, add: add, sub: sub, mul: matmul,
  matmul: matmul, scale: scale, hadamard: hadamard, times: hadamard,
  lu: lu, det: det, inv: inv, solve: solve, qr: qr, eig: eig, svd: svd,
  leastSquares: leastSquares, rank: rank, norm: norm, cond: cond, toString: toString
};
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
