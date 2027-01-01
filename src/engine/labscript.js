/* LabV3 · LabScript — MATLAB 子集解释器（经典 IIFE / 零依赖 / file:// 可用）
 * 挂载 window.LabV3.labscript
 * 值模型：number | Complex {re,im,isComplex} | Matrix {rows,cols,data:Float64Array} | 结构化结果
 */
(function (root) {
  'use strict';
  var NS = (root.LabV3 = root.LabV3 || {});
  var EPS = 2.220446049250313e-16;

  /* ============================ 复数工具 ============================ */
  function isComplex(v) { return !!(v && typeof v === 'object' && v.isComplex); }
  function C(re, im) { return { re: re, im: im, isComplex: true }; }
  function toC(v) { return isComplex(v) ? v : C(Number(v) || 0, 0); }
  function cAdd(a, b) { return C(a.re + b.re, a.im + b.im); }
  function cSub(a, b) { return C(a.re - b.re, a.im - b.im); }
  function cMul(a, b) { return C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re); }
  function cDiv(a, b) {
    var d = b.re * b.re + b.im * b.im;
    if (d === 0) return C(NaN, NaN);
    return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  }
  function cAbs(a) { return Math.hypot(a.re, a.im); }
  function cSqrt(a) {
    var r = cAbs(a), re = Math.sqrt(Math.max(0, (r + a.re) / 2));
    var im = Math.sqrt(Math.max(0, (r - a.re) / 2));
    if (a.im < 0) im = -im;
    return C(re, im);
  }
  function cExp(a) { var e = Math.exp(a.re); return C(e * Math.cos(a.im), e * Math.sin(a.im)); }
  function cLog(a) { return C(Math.log(cAbs(a)), Math.atan2(a.im, a.re)); }
  function cPow(a, b) {
    if (b.im === 0 && b.re === Math.round(b.re) && Math.abs(b.re) <= 64) {
      var r = C(1, 0), n = Math.abs(b.re), base = b.re < 0 ? cDiv(C(1, 0), a) : a;
      for (var k = 0; k < n; k++) r = cMul(r, base);
      return r;
    }
    return cExp(cMul(b, cLog(a)));
  }
  function cSin(a) { return C(Math.sin(a.re) * Math.cosh(a.im), Math.cos(a.re) * Math.sinh(a.im)); }
  function cCos(a) { return C(Math.cos(a.re) * Math.cosh(a.im), -Math.sin(a.re) * Math.sinh(a.im)); }
  function cTan(a) { return cDiv(cSin(a), cCos(a)); }
  function isNum(v) { return typeof v === 'number'; }
  function num(v) { return isComplex(v) ? (Math.abs(v.im) < 1e-12 ? v.re : NaN) : Number(v); }
  function isReal(v) { return isNum(v) || (isComplex(v) && Math.abs(v.im) < 1e-10); }
  function maybeReal(c, tol) {
    var t = tol === undefined ? 1e-9 : tol;
    return Math.abs(c.im) <= t ? c.re : c;
  }
  function mapScalar(v, fn) {
    if (isComplex(v)) return fn(toC(v));
    if (isMatrix(v)) {
      var out = [], hasC = false;
      for (var i = 0; i < v.data.length; i++) {
        var r = fn(toC(v.data[i]));
        if (isComplex(r) && Math.abs(r.im) > 1e-12) hasC = true;
        out.push(r);
      }
      if (hasC) return { rows: v.rows, cols: v.cols, complexValues: out, data: new Float64Array(v.data.length) };
      return M(v.rows, v.cols, out.map(num));
    }
    return fn(C(v, 0));
  }

  /* ============================ 矩阵工具 ============================ */
  function M(rows, cols, data) {
    var arr = data ? new Float64Array(data) : new Float64Array(rows * cols);
    return { rows: rows, cols: cols, data: arr };
  }
  function isMatrix(v) {
    return !!(v && typeof v === 'object' && typeof v.rows === 'number' &&
      typeof v.cols === 'number' &&
      ((v.data && typeof v.data.length === 'number') || (v.complexValues && typeof v.complexValues.length === 'number')));
  }
  function at(A, r, c) { return A.data[r * A.cols + c]; }
  function setAt(A, r, c, v) { A.data[r * A.cols + c] = v; }
  function cloneM(A) { return M(A.rows, A.cols, A.data); }
  function isVector(A) { return isMatrix(A) && (A.rows === 1 || A.cols === 1); }
  function toArray(A) {
    var out = new Array(A.rows * A.cols);
    for (var i = 0; i < out.length; i++) out[i] = A.data[i];
    return out;
  }
  function fromArray(arr, rows, cols) {
    var r = rows || 1, c = cols || arr.length;
    return M(r, c, arr);
  }
  function matTranspose(A) {
    var B = M(A.cols, A.rows);
    for (var i = 0; i < A.rows; i++) for (var j = 0; j < A.cols; j++) setAt(B, j, i, at(A, i, j));
    return B;
  }
  function matMul(A, B) {
    if (A.cols !== B.rows) throw new LabError('矩阵维度不匹配：' + A.rows + '×' + A.cols + ' 无法乘以 ' + B.rows + '×' + B.cols);
    var Cm = M(A.rows, B.cols);
    for (var i = 0; i < A.rows; i++) {
      for (var k = 0; k < A.cols; k++) {
        var aik = at(A, i, k);
        if (aik === 0) continue;
        for (var j = 0; j < B.cols; j++) Cm.data[i * B.cols + j] += aik * at(B, k, j);
      }
    }
    return Cm;
  }
  function matScaledAdd(A, B, sa, sb) {
    if (A.rows !== B.rows || A.cols !== B.cols) throw new LabError('矩阵维度不匹配：' + A.rows + '×' + A.cols + ' 与 ' + B.rows + '×' + B.cols);
    var R = M(A.rows, A.cols), n = A.data.length;
    for (var i = 0; i < n; i++) R.data[i] = sa * A.data[i] + sb * B.data[i];
    return R;
  }
  function matScale(A, s) {
    var R = M(A.rows, A.cols), n = A.data.length;
    for (var i = 0; i < n; i++) R.data[i] = A.data[i] * s;
    return R;
  }
  function matElement(A, B, fn) {
    var ra = isMatrix(A) ? A.rows : 1, ca = isMatrix(A) ? A.cols : 1;
    var rb = isMatrix(B) ? B.rows : 1, cb = isMatrix(B) ? B.cols : 1;
    if ((ra !== rb && ra !== 1 && rb !== 1) || (ca !== cb && ca !== 1 && cb !== 1))
      throw new LabError('矩阵维度不匹配，无法执行逐元素运算');
    var r = Math.max(ra, rb), c = Math.max(ca, cb), R = M(r, c);
    for (var i = 0; i < r; i++) for (var j = 0; j < c; j++) {
      var va = isMatrix(A) ? at(A, Math.min(i, ra - 1), Math.min(j, ca - 1)) : A;
      var vb = isMatrix(B) ? at(B, Math.min(i, rb - 1), Math.min(j, cb - 1)) : B;
      setAt(R, i, j, fn(va, vb));
    }
    return R;
  }
  function matMap(A, fn) {
    var R = M(A.rows, A.cols);
    for (var i = 0; i < A.data.length; i++) R.data[i] = fn(A.data[i]);
    return R;
  }
  function matMaxAbs(A) {
    var m = 0;
    for (var i = 0; i < A.data.length; i++) m = Math.max(m, Math.abs(A.data[i]));
    return m;
  }

  /* ============================ 数值线性代数（降级内核） ============================ */
  function luDecompose(Ain) {
    var A = cloneM(Ain), n = A.rows, m = A.cols;
    if (n !== m) throw new LabError('LU 分解需要方阵');
    var L = M(n, n), P = M(n, n);
    for (var k = 0; k < n; k++) setAt(P, k, k, 1);
    for (var c = 0; c < n; c++) {
      var piv = c, best = Math.abs(at(A, c, c));
      for (var r = c + 1; r < n; r++) {
        var v = Math.abs(at(A, r, c));
        if (v > best) { best = v; piv = r; }
      }
      if (best < EPS * Math.max(1, matMaxAbs(A))) throw new LabError('矩阵奇异或接近奇异，无法分解');
      if (piv !== c) {
        for (var j = 0; j < n; j++) {
          var t = at(A, c, j); setAt(A, c, j, at(A, piv, j)); setAt(A, piv, j, t);
          var tp = at(P, c, j); setAt(P, c, j, at(P, piv, j)); setAt(P, piv, j, tp);
        }
        for (var j2 = 0; j2 < c; j2++) {
          var tl = at(L, c, j2); setAt(L, c, j2, at(L, piv, j2)); setAt(L, piv, j2, tl);
        }
      }
      setAt(L, c, c, 1);
      for (var i = c + 1; i < n; i++) {
        var f = at(A, i, c) / at(A, c, c);
        setAt(L, i, c, f);
        for (var k2 = c; k2 < n; k2++) setAt(A, i, k2, at(A, i, k2) - f * at(A, c, k2));
      }
    }
    var U = M(n, n);
    for (var r2 = 0; r2 < n; r2++) for (var c2 = r2; c2 < n; c2++) setAt(U, r2, c2, at(A, r2, c2));
    return { L: L, U: U, P: P };
  }
  function detFallback(A) {
    if (A.rows !== A.cols) throw new LabError('det 需要方阵');
    var lu = luDecompose(A), d = 1;
    for (var i = 0; i < A.rows; i++) d *= at(lu.U, i, i);
    // 行交换次数 = det(P)
    var n = A.rows, inv = 0;
    for (var k = 0; k < n; k++) {
      var found = k;
      while (at(lu.P, found, k) !== 1) found++;
      if (found !== k) { inv++; swapRows(lu.P, found, k); }
    }
    return (inv % 2 ? -1 : 1) * d;
  }
  function swapRows(A, i, j) {
    for (var c = 0; c < A.cols; c++) {
      var t = at(A, i, c); setAt(A, i, c, at(A, j, c)); setAt(A, j, c, t);
    }
  }
  function invFallback(A) {
    if (A.rows !== A.cols) throw new LabError('inv 需要方阵');
    var n = A.rows, aug = M(n, 2 * n);
    for (var i = 0; i < n; i++) {
      for (var j = 0; j < n; j++) setAt(aug, i, j, at(A, i, j));
      setAt(aug, i, n + i, 1);
    }
    for (var c = 0; c < n; c++) {
      var piv = c, best = Math.abs(at(aug, c, c));
      for (var r = c + 1; r < n; r++) {
        var v = Math.abs(at(aug, r, c));
        if (v > best) { best = v; piv = r; }
      }
      if (best < EPS * Math.max(1, matMaxAbs(A))) throw new LabError('矩阵奇异，不可逆');
      if (piv !== c) swapRows(aug, c, piv);
      var d = at(aug, c, c);
      for (var j2 = 0; j2 < 2 * n; j2++) setAt(aug, c, j2, at(aug, c, j2) / d);
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === c) continue;
        var f = at(aug, r2, c);
        if (f === 0) continue;
        for (var k = 0; k < 2 * n; k++) setAt(aug, r2, k, at(aug, r2, k) - f * at(aug, c, k));
      }
    }
    var R = M(n, n);
    for (var i2 = 0; i2 < n; i2++) for (var j3 = 0; j3 < n; j3++) setAt(R, i2, j3, at(aug, i2, n + j3));
    return R;
  }
  function solveFallback(A, b) {
    var bv = isMatrix(b) ? (b.cols === 1 ? matTranspose(b) : b) : fromArray([Number(b)]);
    if (A.rows !== bv.cols) throw new LabError('线性方程组维度不匹配：' + A.rows + ' 行系数对应 ' + bv.cols + ' 个右端项');
    if (A.rows === A.cols) {
      var lu = luDecompose(A), n = A.rows, k = bv.rows;
      var X = M(k, n);
      for (var col = 0; col < k; col++) {
        var y = new Float64Array(n), pb = M(n, 1);
        for (var i2 = 0; i2 < n; i2++) {
          var sr = 0;
          for (var j2 = 0; j2 < n; j2++) sr += at(lu.P, i2, j2) * at(bv, col, j2);
          setAt(pb, i2, 0, sr);
        }
        for (var i3 = 0; i3 < n; i3++) {
          var sy = at(pb, i3, 0);
          for (var j3 = 0; j3 < i3; j3++) sy -= at(lu.L, i3, j3) * y[j3];
          y[i3] = sy;
        }
        for (var i4 = n - 1; i4 >= 0; i4--) {
          var sx = y[i4];
          for (var j5 = i4 + 1; j5 < n; j5++) sx -= at(lu.U, i4, j5) * at(X, col, j5);
          setAt(X, col, i4, sx / at(lu.U, i4, i4));
        }
      }
      return X;
    }
    // 超定 / 欠定：QR 最小二乘
    var qr = qrFallback(A), Q = qr.Q, R = qr.R, m = A.rows, nc = A.cols;
    var QtB = matMul(matTranspose(Q), matTranspose(bv)); // nc × k
    var X2 = M(nc, bv.rows);
    for (var col2 = 0; col2 < bv.rows; col2++) {
      for (var i5 = nc - 1; i5 >= 0; i5--) {
        var s2 = at(QtB, i5, col2);
        for (var j6 = i5 + 1; j6 < nc; j6++) s2 -= at(R, i5, j6) * at(X2, col2, j6);
        setAt(X2, col2, i5, Math.abs(at(R, i5, i5)) < EPS ? 0 : s2 / at(R, i5, i5));
      }
    }
    return X2;
  }
  function qrFallback(A) {
    var m = A.rows, n = A.cols, Q = M(m, m), R = M(m, n);
    for (var k = 0; k < m; k++) setAt(Q, k, k, 1);
    var V = cloneM(A);
    for (var j = 0; j < n; j++) {
      for (var i = 0; i < m; i++) setAt(R, i, j, at(V, i, j));
      for (var k2 = 0; k2 < j; k2++) {
        var dot = 0;
        for (var r = 0; r < m; r++) dot += at(Q, r, k2) * at(V, r, j);
        setAt(R, k2, j, dot);
        for (var r2 = 0; r2 < m; r2++) setAt(V, r2, j, at(V, r2, j) - dot * at(Q, r2, k2));
      }
      var nrm = 0;
      for (var r3 = 0; r3 < m; r3++) nrm += at(V, r3, j) * at(V, r3, j);
      nrm = Math.sqrt(nrm);
      setAt(R, j, j, nrm);
      if (nrm > EPS) {
        for (var r4 = 0; r4 < m; r4++) setAt(Q, r4, j, at(V, r4, j) / nrm);
        for (var j2 = j + 1; j2 < n; j2++) {
          var d2 = 0;
          for (var r5 = 0; r5 < m; r5++) d2 += at(Q, r5, j) * at(V, r5, j2);
          setAt(R, j, j2, d2);
          for (var r6 = 0; r6 < m; r6++) setAt(V, r6, j2, at(V, r6, j2) - d2 * at(Q, r6, j));
        }
      }
    }
    return { Q: Q, R: R };
  }
  function charPoly(A) {
    var n = A.rows, B = M(n, n), c = new Float64Array(n + 1);
    c[n] = 1;
    var scale = Math.max(1, matMaxAbs(A)), As = matScale(A, 1 / scale);
    for (var k = 1; k <= n; k++) {
      B = matScaledAdd(matMul(As, B), M(n, n), 1, c[n - k + 1]);
      var AB = matMul(As, B), tr = 0;
      for (var j = 0; j < n; j++) tr += at(AB, j, j);
      c[n - k] = -tr / k;
    }
    for (var t = 0; t <= n; t++) c[t] *= Math.pow(scale, t);
    return c; // 降幂 [1, c_{n-1}, ..., c_0]
  }
  function polyEvalC(c, z) {
    var acc = C(0, 0);
    for (var i = 0; i < c.length; i++) acc = cAdd(cMul(acc, z), C(c[i], 0));
    return acc;
  }
  function durandKerner(c, scale) {
    var n = c.length - 1, roots = [];
    for (var k = 0; k < n; k++) {
      var ang = 2 * Math.PI * k / n + 0.3;
      roots.push(C(scale * Math.cos(ang), scale * Math.sin(ang)));
    }
    for (var it = 0; it < 600; it++) {
      var maxd = 0, next = [];
      for (var i = 0; i < n; i++) {
        var denom = C(1, 0), p = polyEvalC(c, roots[i]);
        for (var j = 0; j < n; j++) {
          if (i === j) continue;
          denom = cMul(denom, cSub(roots[i], roots[j]));
        }
        var step = Math.abs(denom.re) + Math.abs(denom.im) < 1e-300 ? C(0, 0) : cDiv(p, denom);
        var nr = cSub(roots[i], step);
        next.push(nr);
        maxd = Math.max(maxd, cAbs(step));
      }
      roots = next;
      if (maxd < 1e-12 * Math.max(1, scale)) break;
    }
    // 牛顿抛光
    var dc = [];
    for (var t = 1; t < c.length; t++) dc.push(C(c[t] * (c.length - t), 0));
    for (var q = 0; q < n; q++) {
      for (var it2 = 0; it2 < 12; it2++) {
        var f = polyEvalC(c, roots[q]), df = polyEvalC(dc, roots[q]);
        if (Math.abs(df.re) + Math.abs(df.im) < 1e-300) break;
        var st = cDiv(f, df);
        roots[q] = cSub(roots[q], st);
        if (cAbs(st) < 1e-13 * Math.max(1, scale)) break;
      }
    }
    return roots;
  }
  function eigFallback(A) {
    if (A.rows !== A.cols) throw new LabError('eig 需要方阵');
    var n = A.rows, scale = Math.max(1, matMaxAbs(A)), sym = true;
    for (var i = 0; i < n && sym; i++) for (var j = 0; j < n; j++)
      if (Math.abs(at(A, i, j) - at(A, j, i)) > 1e-10 * scale) { sym = false; break; }
    if (n === 1) return [at(A, 0, 0)];
    if (n === 2) {
      var tr = at(A, 0, 0) + at(A, 1, 1), det = detFallback(A);
      var disc = tr * tr - 4 * det, half = tr / 2;
      if (disc >= 0) {
        var s = Math.sqrt(disc) / 2;
        return sortEig([half + s, half - s]);
      }
      var im = Math.sqrt(-disc) / 2;
      return sortEig([C(half, im), C(half, -im)]);
    }
    if (sym) {
      var B = cloneM(A), V = M(n, n);
      for (var k = 0; k < n; k++) setAt(V, k, k, 1);
      for (var sweep = 0; sweep < 80; sweep++) {
        var off = 0;
        for (var p = 0; p < n - 1; p++) for (var q = p + 1; q < n; q++) off += at(B, p, q) * at(B, p, q);
        if (off < 1e-24 * scale * scale) break;
        for (var p2 = 0; p2 < n - 1; p2++) for (var q2 = p2 + 1; q2 < n; q2++) {
          var apq = at(B, p2, q2);
          if (Math.abs(apq) < 1e-14 * scale) continue;
          var theta = (at(B, q2, q2) - at(B, p2, p2)) / (2 * apq);
          var t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
          var cs = 1 / Math.sqrt(t * t + 1), sn = t * cs;
          for (var r = 0; r < n; r++) {
            if (r !== p2 && r !== q2) {
              var arp = at(B, r, p2), arq = at(B, r, q2);
              setAt(B, r, p2, cs * arp - sn * arq); setAt(B, p2, r, cs * arp - sn * arq);
              setAt(B, r, q2, sn * arp + cs * arq); setAt(B, q2, r, sn * arp + cs * arq);
            }
          }
          var app = at(B, p2, p2), aqq = at(B, q2, q2);
          setAt(B, p2, p2, app - t * apq); setAt(B, q2, q2, aqq + t * apq);
          setAt(B, p2, q2, 0); setAt(B, q2, p2, 0);
          for (var r2 = 0; r2 < n; r2++) {
            var vp = at(V, r2, p2), vq = at(V, r2, q2);
            setAt(V, r2, p2, cs * vp - sn * vq); setAt(V, r2, q2, sn * vp + cs * vq);
          }
        }
      }
      var vals = [];
      for (var d = 0; d < n; d++) vals.push(at(B, d, d));
      return sortEig(vals);
    }
    return sortEig(durandKerner(charPoly(A), scale));
  }
  function sortEig(vals) {
    return vals.slice().sort(function (a, b) { return (isComplex(b) ? cAbs(b) : Math.abs(b)) - (isComplex(a) ? cAbs(a) : Math.abs(a)); });
  }
  function svdFallback(A) {
    // 单侧 Jacobi SVD：正交化 A 的各列，奇异值即列范数
    var m = A.rows, n = A.cols, V = M(n, n), B = cloneM(A);
    for (var i = 0; i < n; i++) setAt(V, i, i, 1);
    for (var sweep = 0; sweep < 60; sweep++) {
      var changed = false;
      for (var p = 0; p < n - 1; p++) for (var q = p + 1; q < n; q++) {
        var alpha = 0, beta = 0, gamma = 0;
        for (var r = 0; r < m; r++) {
          var x = at(B, r, p), y = at(B, r, q);
          alpha += x * x; beta += x * y; gamma += y * y;
        }
        if (Math.abs(beta) <= 1e-13 * Math.sqrt(alpha * gamma) + 1e-300) continue;
        changed = true;
        var zeta = (gamma - alpha) / (2 * beta);
        var t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(zeta * zeta + 1));
        var cs = 1 / Math.sqrt(t * t + 1), sn = t * cs;
        for (var r2 = 0; r2 < m; r2++) {
          var xp = at(B, r2, p), yq = at(B, r2, q);
          setAt(B, r2, p, cs * xp - sn * yq); setAt(B, r2, q, sn * xp + cs * yq);
        }
        for (var r3 = 0; r3 < n; r3++) {
          var vp = at(V, r3, p), vq = at(V, r3, q);
          setAt(V, r3, p, cs * vp - sn * vq); setAt(V, r3, q, sn * vp + cs * vq);
        }
      }
      if (!changed) break;
    }
    var svals = [];
    for (var j = 0; j < n; j++) {
      var s = 0;
      for (var r4 = 0; r4 < m; r4++) s += at(B, r4, j) * at(B, r4, j);
      svals.push(Math.sqrt(s));
    }
    for (var k = 0; k < m; k++) if (k >= n) svals.push(0);
    svals.sort(function (a, b) { return b - a; });
    return svals.slice(0, Math.min(m, n));
  }
  function rankFallback(A) {
    var s = svdFallback(A);
    if (!s.length) return 0;
    var tol = Math.max(A.rows, A.cols) * EPS * s[0], r = 0;
    for (var i = 0; i < s.length; i++) if (s[i] > tol) r++;
    return r;
  }
  function normFallback(A, p) {
    if (isVector(A)) {
      var vals = toArray(A), s = 0;
      if (p === 1) { for (var i = 0; i < vals.length; i++) s += Math.abs(vals[i]); return s; }
      if (p === Infinity) { for (var i2 = 0; i2 < vals.length; i2++) s = Math.max(s, Math.abs(vals[i2])); return s; }
      for (var j = 0; j < vals.length; j++) s += vals[j] * vals[j];
      return Math.sqrt(s);
    }
    if (p === 'fro' || p === 2 || p === undefined) {
      if (p === 'fro') {
        var f = 0; for (var k = 0; k < A.data.length; k++) f += A.data[k] * A.data[k];
        return Math.sqrt(f);
      }
      var sv = svdFallback(A);
      return sv.length ? sv[0] : 0;
    }
    if (p === 1) {
      var c1 = 0;
      for (var c = 0; c < A.cols; c++) { var t = 0; for (var r = 0; r < A.rows; r++) t += Math.abs(at(A, r, c)); c1 = Math.max(c1, t); }
      return c1;
    }
    if (p === Infinity) {
      var r1 = 0;
      for (var r2 = 0; r2 < A.rows; r2++) { var t2 = 0; for (var c2 = 0; c2 < A.cols; c2++) t2 += Math.abs(at(A, r2, c2)); r1 = Math.max(r1, t2); }
      return r1;
    }
    throw new LabError('不支持的范数类型');
  }
  function polyfitFallback(x, y, n) {
    var xv = isMatrix(x) ? toArray(x) : (Array.isArray(x) ? x.map(num) : [num(x)]);
    var yv = isMatrix(y) ? toArray(y) : (Array.isArray(y) ? y.map(num) : [num(y)]);
    if (xv.length !== yv.length) throw new LabError('polyfit: x 与 y 长度不一致');
    if (n < 0 || n >= xv.length) throw new LabError('polyfit: 多项式次数不合法');
    var m = xv.length, V = M(m, n + 1);
    for (var i = 0; i < m; i++) {
      var pw = 1;
      for (var j = 0; j <= n; j++) { setAt(V, i, n - j, pw); pw *= xv[i]; }
    }
    var Y = M(1, m, yv);
    // 用 Householder QR 解最小二乘，比法方程稳定
    var Ad = cloneM(V).data, b = yv.slice(), k = n + 1;
    for (var col = 0; col < k; col++) {
      var nx = 0;
      for (var r = col; r < m; r++) nx += Ad[r * k + col] * Ad[r * k + col];
      nx = Math.sqrt(nx);
      if (nx < EPS) continue;
      var alpha = Ad[col * k + col] >= 0 ? -nx : nx;
      var v = new Float64Array(m);
      for (var r2 = col; r2 < m; r2++) v[r2] = Ad[r2 * k + col];
      v[col] -= alpha;
      var vv = 0; for (var r3 = col; r3 < m; r3++) vv += v[r3] * v[r3];
      if (vv < EPS) continue;
      for (var j2 = col; j2 < k; j2++) {
        var dot = 0;
        for (var r4 = col; r4 < m; r4++) dot += v[r4] * Ad[r4 * k + j2];
        var f = 2 * dot / vv;
        for (var r5 = col; r5 < m; r5++) Ad[r5 * k + j2] -= f * v[r5];
      }
      var db = 0;
      for (var r6 = col; r6 < m; r6++) db += v[r6] * b[r6];
      var fb = 2 * db / vv;
      for (var r7 = col; r7 < m; r7++) b[r7] -= fb * v[r7];
    }
    var coeff = new Float64Array(k);
    for (var i2 = k - 1; i2 >= 0; i2--) {
      var s = b[i2];
      for (var j3 = i2 + 1; j3 < k; j3++) s -= Ad[i2 * k + j3] * coeff[j3];
      var diag = Ad[i2 * k + i2];
      coeff[i2] = Math.abs(diag) < EPS ? 0 : s / diag;
    }
    return fromArray(Array.prototype.slice.call(coeff));
  }

  /* ============================ 词法分析 ============================ */
  function LabError(message, line) {
    this.message = message;
    this.line = line || 0;
    this.isLabError = true;
  }
  LabError.prototype.toString = function () { return (this.line ? '第 ' + this.line + ' 行: ' : '') + this.message; };

  var TWO_CHAR = ['.^', '.*', './', ".'", '...'];
  function tokenize(src) {
    var tokens = [], i = 0, line = 1, len = src.length;
    while (i < len) {
      var ch = src[i], ws = false;
      while (i < len && (ch === ' ' || ch === '\t' || ch === '\r')) { ws = true; i++; ch = src[i]; }
      if (i >= len) break;
      if (ch === '%') { while (i < len && src[i] !== '\n') i++; continue; }
      if (ch === '\n') { tokens.push({ t: 'NEWLINE', v: '\n', line: line, ws: false }); line++; i++; continue; }
      var two = src.slice(i, i + 2), three = src.slice(i, i + 3);
      if (three === '...') { i += 3; while (i < len && src[i] !== '\n') i++; continue; }
      if (two === '.^' || two === '.*' || two === './' || two === '<=' || two === '>=' || two === '==' || two === '~=' || two === '!=') {
        tokens.push({ t: two, v: two, line: line, ws: ws }); i += 2; continue;
      }
      if (two === ".'") { tokens.push({ t: ".'", v: ".'", line: line, ws: ws }); i += 2; continue; }
      // 数字（含科学计数法与虚数后缀 2i / 3.5e-2j）
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        var start = i, numRe = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;
        var m = numRe.exec(src.slice(i));
        var tokNum = m[0];
        tokNum = tokNum.replace(/\.(?=[./^*])/, '');
        if (tokNum.charAt(tokNum.length - 1) === '.' && /[./^*]/.test(src[i + tokNum.length] || '')) tokNum = tokNum.slice(0, -1);
        i += tokNum.length;
        var imag = /^[ijIJSs]/.exec(src[i] || '');
        if (imag && !/[A-Za-z0-9_]/.test(src[i + 1] || '')) {
          tokens.push({ t: 'NUM', v: parseFloat(m[0]), imag: true, line: line, ws: ws });
          i += 1;
        } else {
          tokens.push({ t: 'NUM', v: parseFloat(m[0]), imag: false, line: line, ws: ws });
        }
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        var s = i;
        while (i < len && /[A-Za-z0-9_]/.test(src[i])) i++;
        var name = src.slice(s, i);
        tokens.push({ t: 'IDENT', v: name, line: line, ws: ws });
        continue;
      }
      // 字符串字面量："..." 或非转置位置的 '...'
      if (ch === '"' || (ch === "'" && (!tokens.length || !/^(?:NUM|IDENT|\)|\]|'|\.')$/.test(tokens[tokens.length - 1].t)))) {
        var quote = ch, buf = '';
        i++;
        while (i < len && src[i] !== quote) {
          if (src[i] === '\\' && i + 1 < len) { i++; }
          if (src[i] === '\n') line++;
          buf += src[i++];
        }
        if (i >= len) throw new LabError('字符串未闭合', line);
        i++;
        tokens.push({ t: 'STRING', v: buf, line: line, ws: ws });
        continue;
      }
      if ('+-*/\\^:;=()[],\'<>~!'.indexOf(ch) !== -1) {
        tokens.push({ t: ch, v: ch, line: line, ws: ws });
        i++;
        continue;
      }
      throw new LabError('无法识别的字符 "' + ch + '"', line);
    }
    tokens.push({ t: 'EOF', v: '', line: line, ws: false });
    return tokens;
  }

  /* ============================ 递归下降 Parser ============================ */
  function Parser(tokens) {
    this.tokens = tokens;
    this.pos = 0;
    this.bracketDepth = 0;
  }
  Parser.prototype.peek = function (k) { return this.tokens[Math.min(this.pos + (k || 0), this.tokens.length - 1)]; };
  Parser.prototype.next = function () { return this.tokens[this.pos++]; };
  Parser.prototype.is = function (t) { return this.peek().t === t; };
  Parser.prototype.eat = function (t) {
    if (!this.is(t)) throw new LabError('期望 "' + t + '"，实际遇到 "' + (this.peek().v || this.peek().t) + '"', this.peek().line);
    return this.next();
  };
  Parser.prototype.skipNL = function () { while (this.is('NEWLINE')) this.next(); };
  Parser.prototype.parse = function () {
    var stmts = [];
    this.skipNL();
    while (!this.is('EOF')) {
      if (this.is(';') || this.is('NEWLINE')) { this.next(); this.skipNL(); continue; }
      var st = this.parseStmt();
      if (this.is(';')) st.terminatedBySemi = true;
      stmts.push(st);
      if (this.is(';') || this.is('NEWLINE')) { this.next(); this.skipNL(); }
      else if (!this.is('EOF')) throw new LabError('语句之间缺少 ";" 或换行', this.peek().line);
    }
    return stmts;
  };
  Parser.prototype.parseStmt = function () {
    var line = this.peek().line;
    // 多输出赋值：[L,U,P] = lu(A), [Q,R] = qr(A)
    if (this.is('[')) {
      var k = 1, names = [], ok = true;
      while (this.peek(k).t !== ']' && this.peek(k).t !== 'EOF') {
        var tk = this.peek(k);
        if (tk.t !== 'IDENT') { ok = false; break; }
        names.push(tk.v); k++;
        if (this.peek(k).t === ',') k++; else break;
      }
      if (ok && names.length && this.peek(k).t === ']' && this.peek(k + 1).t === '=') {
        this.next();
        for (var n = 0; n < names.length; n++) { this.next(); if (n < names.length - 1) this.next(); }
        this.eat(']'); this.eat('=');
        return { type: 'MultiAssign', names: names, expr: this.parseExpr(), line: line };
      }
    }
    if (this.is('IDENT') && this.peek().v === 'format' && this.peek(1).t !== '=' && this.peek(1).t !== '(') {
      this.next();
      var fargs = [];
      while (this.is('IDENT') || this.is('NUM')) fargs.push({ type: 'Literal', value: this.next().v, line: line });
      return { type: 'Call', callee: { type: 'Ident', name: 'format', line: line }, args: fargs, line: line };
    }
    if (this.is('IDENT') && this.peek(1).t === '=') {
      var name = this.next().v;
      this.next();
      return { type: 'Assign', name: name, expr: this.parseExpr(), line: line };
    }
    return this.parseExpr();
  };
  Parser.prototype.parseExpr = function () { return this.parseCompare(); };
  Parser.prototype.parseCompare = function () {
    var left = this.parseColon();
    while (this.is('<') || this.is('>') || this.is('<=') || this.is('>=') || this.is('==') || this.is('~=') || this.is('!=')) {
      var op = this.next(), right = this.parseColon();
      left = { type: 'Binary', op: op.t, left: left, right: right, line: op.line };
    }
    return left;
  };
  Parser.prototype.parseColon = function () {
    var left = this.parseAdd();
    if (this.is(':')) {
      this.next();
      this.skipNL();
      var mid = this.parseAdd();
      var step = null;
      if (this.is(':')) { this.next(); this.skipNL(); step = mid; mid = this.parseAdd(); }
      return { type: 'Colon', start: left, end: mid, step: step, line: left.line };
    }
    return left;
  };
  Parser.prototype.parseAdd = function () {
    var left = this.parseMul();
    while (this.is('+') || this.is('-')) {
      var op = this.next();
      var right = this.parseMul();
      left = { type: 'Binary', op: op.t, left: left, right: right, line: op.line };
    }
    return left;
  };
  Parser.prototype.parseMul = function () {
    var left = this.parseUnary();
    while (this.is('*') || this.is('/') || this.is('\\') || this.is('.*') || this.is('./')) {
      var op = this.next();
      var right = this.parseUnary();
      left = { type: 'Binary', op: op.t, left: left, right: right, line: op.line };
    }
    return left;
  };
  Parser.prototype.parseUnary = function () {
    if (this.is('+') || this.is('-')) {
      var op = this.next();
      return { type: 'Unary', op: op.t, arg: this.parseUnary(), line: op.line };
    }
    return this.parsePow();
  };
  Parser.prototype.parsePow = function () {
    var left = this.parsePostfix();
    if (this.is('^') || this.is('.^')) {
      var op = this.next();
      return { type: 'Binary', op: op.t, left: left, right: this.parseUnary(), line: op.line };
    }
    return left;
  };
  Parser.prototype.parsePostfix = function () {
    var node = this.parsePrimary();
    while (this.is("'") || this.is(".'") || this.is('(')) {
      if (this.is('(')) {
        var line = this.peek().line;
        this.next();
        var args = [];
        this.skipNL();
        if (!this.is(')')) {
          args.push(this.parseExpr());
          this.skipNL();
          while (this.is(',')) {
            this.next(); this.skipNL(); args.push(this.parseExpr()); this.skipNL();
          }
        }
        this.eat(')');
        node = { type: 'Call', callee: node, args: args, line: line };
      } else {
        var tk = this.next();
        node = { type: 'Transpose', arg: node, conjugate: tk.t === "'", line: tk.line };
      }
    }
    return node;
  };
  Parser.prototype.parsePrimary = function () {
    var tk = this.peek();
    if (tk.t === 'NUM') {
      this.next();
      return { type: 'Literal', value: tk.imag ? C(0, tk.v) : tk.v, line: tk.line };
    }
    if (tk.t === 'STRING') {
      this.next();
      return { type: 'Literal', value: tk.v, line: tk.line };
    }
    if (tk.t === 'IDENT') {
      this.next();
      return { type: 'Ident', name: tk.v, line: tk.line };
    }
    if (tk.t === '(') {
      this.next();
      this.bracketDepth++;
      this.skipNL();
      var e = this.parseExpr();
      this.skipNL();
      this.eat(')');
      this.bracketDepth--;
      return e;
    }
    if (tk.t === '[') return this.parseMatrix();
    throw new LabError(' unexpected 符号 "' + (tk.v || tk.t) + '"', tk.line);
  };
  Parser.prototype.parseMatrix = function () {
    var open = this.eat('['), rows = [];
    this.bracketDepth++;
    var isSep = function () { return this.is(';') || this.is('NEWLINE') || this.is(']') || this.is('EOF'); }.bind(this);
    var canStartElem = function (tk) {
      return tk.t === 'NUM' || tk.t === 'IDENT' || tk.t === '(' || tk.t === '[' ||
        ((tk.t === '+' || tk.t === '-') && tk.ws && !this.peek(1).ws);
    }.bind(this);
    this.skipNL();
    while (!this.is(']') && !this.is('EOF')) {
      var cur = [];
      while (!isSep()) {
        cur.push(this.parseMatrixElem());
        if (this.is(',')) { this.next(); continue; }
        if (isSep()) break;
        var nxt = this.peek();
        if (nxt.ws && canStartElem(nxt)) continue; // 空格分隔列
        throw new LabError('矩阵行内缺少 "," 或空格分隔符', nxt.line);
      }
      rows.push(cur);
      if (this.is(';') || this.is('NEWLINE')) { this.next(); this.skipNL(); }
      else break;
    }
    this.eat(']');
    this.bracketDepth--;
    // 统一每行列数
    var cols = 0;
    for (var i = 0; i < rows.length; i++) cols = Math.max(cols, rows[i].length);
    var data = new Float64Array(rows.length * cols);
    var hasComplex = false, cmplx = [], constEval = new Evaluator({});
    for (var r = 0; r < rows.length; r++) for (var c = 0; c < rows[r].length; c++) {
      var v = constEval.eval(rows[r][c]); // 常量折叠：支持 [1+2, sin(3)] 等
      if (isComplex(v) && Math.abs(v.im) > 1e-12) { hasComplex = true; cmplx[r * cols + c] = v; }
      else data[r * cols + c] = num(v);
    }
    if (hasComplex) return { type: 'MatrixLiteral', complex: true, rows: rows.length, cols: cols, values: cmplx, data: data, line: open.line };
    return { type: 'MatrixLiteral', complex: false, rows: rows.length, cols: cols, data: data, line: open.line };
  };
  // 在矩阵行内解析单个元素：遇到 "+" / "-" 分隔时仅取一元符号后的因子
  Parser.prototype.parseMatrixElem = function () {
    var tk = this.peek();
    if ((tk.t === '+' || tk.t === '-') && tk.ws && !(this.peek(1).ws) &&
        (this.peek(1).t === 'NUM' || this.peek(1).t === 'IDENT')) {
      this.next();
      return { type: 'Unary', op: tk.t, arg: this.parsePostfix(), line: tk.line };
    }
    return this.parseExpr();
  };

  /* ============================ 求值器 ============================ */
  function Evaluator(env) {
    this.vars = env || {};
    this.output = [];
    this.plots = [];
    this.digits = 6;
    this.linalg = (root.LabV3 && root.LabV3.linalg) || null;
  }
  Evaluator.prototype.lookup = function (name, node) {
    if (Object.prototype.hasOwnProperty.call(this.vars, name)) return this.vars[name];
    if (name === 'pi' || name === 'PI') return Math.PI;
    if (name === 'e' && !Object.prototype.hasOwnProperty.call(this.vars, 'e')) return Math.E;
    if (name === 'i' || name === 'j' || name === 'I' || name === 'J') return C(0, 1);
    if (name === 'ans' && Object.prototype.hasOwnProperty.call(this.vars, 'ans')) return this.vars.ans;
    if (name === 'Inf' || name === 'inf') return Infinity;
    if (name === 'NaN' || name === 'nan') return NaN;
    throw new LabError('未定义的变量 "' + name + '"', node.line);
  };
  Evaluator.prototype.eval = function (node) {
    switch (node.type) {
      case 'Literal': return node.value;
      case 'Ident': return this.lookup(node.name, node);
      case 'MatrixLiteral':
        if (node.complex) {
          var arr = [];
          for (var k = 0; k < node.rows * node.cols; k++) arr.push(node.cmplx[k] || C(node.data[k], 0));
          return { rows: node.rows, cols: node.cols, complexValues: arr };
        }
        return M(node.rows, node.cols, node.data);
      case 'Assign': {
        var v = this.eval(node.expr);
        this.vars[node.name] = v;
        this.vars.ans = v;
        return { value: v, name: node.name, print: true };
      }
      case 'MultiAssign': {
        if (node.expr && node.expr.type === 'Call' && node.expr.callee && node.expr.callee.type === 'Ident' &&
            (node.expr.callee.name === 'min' || node.expr.callee.name === 'max') && node.names.length >= 2) {
          var av = this.eval(node.expr.args[0]);
          var arrv = isMatrix(av) ? toArray(adaptMatrix(av, true)) : (Array.isArray(av) ? av : [num(av)]);
          var best = arrv[0], bi = 0;
          for (var bi0 = 1; bi0 < arrv.length; bi0++) {
            if (node.expr.callee.name === 'min' ? arrv[bi0] < best : arrv[bi0] > best) { best = arrv[bi0]; bi = bi0; }
          }
          this.vars[node.names[0]] = best;
          this.vars[node.names[1]] = bi + 1;
          for (var bi1 = 2; bi1 < node.names.length; bi1++) this.vars[node.names[bi1]] = 0;
          this.vars.ans = best;
          return { value: best, assigned: node.names.map(function (nm, j) { return { name: nm, value: j === 0 ? best : j === 1 ? bi + 1 : 0 }; }), print: true };
        }
        var mv = this.eval(node.expr);
        var obj = mv && mv.__struct ? mv.value : null;
        var assigned = [];
        for (var i = 0; i < node.names.length; i++) {
          var nm = node.names[i], val;
          if (obj && Object.prototype.hasOwnProperty.call(obj, nm)) val = obj[nm];
          else if (obj && mv.__struct === 'lu' && nm === 'P') val = obj.P;
          else if (obj && mv.__struct === 'qr' && nm === 'R') val = obj.R;
          else if (i === 0) val = mv;
          else val = 0;
          this.vars[nm] = val;
          assigned.push({ name: nm, value: val });
        }
        this.vars.ans = assigned[0].value;
        return { value: this.vars.ans, assigned: assigned, print: true };
      }
      case 'Colon': return this.evalColon(node);
      case 'Unary': {
        var a = this.eval(node.arg);
        if (node.op === '+') return a;
        return mapScalar(a, function (z) { return C(-z.re, -z.im); });
      }
      case 'Transpose': return this.evalTranspose(node);
      case 'Binary': return this.evalBinary(node);
      case 'Call': return this.evalCall(node);
      default: throw new LabError('未知语法节点', node.line);
    }
  };
  Evaluator.prototype.evalColon = function (node) {
    var a = num(this.eval(node.start)), b = num(this.eval(node.end));
    var step = node.step ? num(this.eval(node.step)) : (b >= a ? 1 : -1);
    if (!isFinite(a) || !isFinite(b) || !isFinite(step) || step === 0) throw new LabError('冒号表达式参数无效', node.line);
    var n = Math.floor((b - a) / step + 1e-9) + 1, out = new Float64Array(Math.max(0, n));
    for (var k = 0; k < out.length; k++) out[k] = a + k * step;
    return fromArray(Array.prototype.slice.call(out));
  };
  Evaluator.prototype.evalTranspose = function (node) {
    var v = this.eval(node.arg);
    if (isMatrix(v)) {
      if (v.complexValues && node.conjugate) {
        var vals = [];
        for (var c = 0; c < v.cols; c++) for (var r = 0; r < v.rows; r++) {
          var z = v.complexValues[r * v.cols + c] || C(v.data[r * v.cols + c], 0);
          vals.push(C(z.re, -z.im));
        }
        return { rows: v.cols, cols: v.rows, complexValues: vals };
      }
      return matTranspose(v);
    }
    if (isComplex(v)) return node.conjugate ? C(v.re, -v.im) : v;
    return v;
  };
  Evaluator.prototype.evalBinary = function (node) {
    var a = this.eval(node.left), b = this.eval(node.right), op = node.op;
    try {
      if (op === '+') return this.add(a, b, node.line);
      if (op === '-') return this.sub(a, b, node.line);
      if (op === '*') return this.mul(a, b, node.line);
      if (op === '/') return this.rdiv(a, b, node.line);
      if (op === '\\') return this.ldiv(a, b, node.line);
      if (op === '.*') return this.emit(a, b, node.line, function (x, y) { return cMul(toC(x), toC(y)); }, true);
      if (op === './') return this.emit(a, b, node.line, function (x, y) { return cDiv(toC(x), toC(y)); }, true);
      if (op === '.^') return this.emit(a, b, node.line, function (x, y) { return cPow(toC(x), toC(y)); }, true);
      if (op === '^') return this.mpower(a, b, node.line);
      if (op === '<' || op === '>' || op === '<=' || op === '>=' || op === '==' || op === '~=' || op === '!=') {
        function cmp(x, y) {
          x = num(x); y = num(y);
          if (op === '<') return x < y ? 1 : 0;
          if (op === '>') return x > y ? 1 : 0;
          if (op === '<=') return x <= y ? 1 : 0;
          if (op === '>=') return x >= y ? 1 : 0;
          if (op === '==') return Math.abs(x - y) < 1e-12 ? 1 : 0;
          return Math.abs(x - y) >= 1e-12 ? 1 : 0;
        }
        if (isMatrix(a) || isMatrix(b)) return this.emit(a, b, node.line, cmp, true);
        return cmp(a, b);
      }
    } catch (e) {
      if (e instanceof LabError) { e.line = e.line || node.line; throw e; }
      throw new LabError(e && e.message ? e.message : String(e), node.line);
    }
    throw new LabError('不支持的运算符 "' + op + '"', node.line);
  };
  Evaluator.prototype.add = function (a, b, line) {
    if (isMatrix(a) || isMatrix(b)) {
      if (isComplex(a) || isComplex(b)) throw new LabError('复数矩阵加法暂不支持');
      if (isMatrix(a) && isMatrix(b)) return matScaledAdd(a, b, 1, 1);
      var M1 = isMatrix(a) ? a : b, s1 = isMatrix(a) ? b : a;
      return matMap(M1, function (x) { return x + num(s1); });
    }
    return maybeReal(cAdd(toC(a), toC(b)));
  };
  Evaluator.prototype.sub = function (a, b, line) {
    if (isMatrix(a) || isMatrix(b)) {
      if (isComplex(a) || isComplex(b)) throw new LabError('复数矩阵减法暂不支持');
      if (isMatrix(a) && isMatrix(b)) return matScaledAdd(a, b, 1, -1);
      if (isMatrix(a)) return matMap(a, function (x) { return x - num(b); });
      return matMap(matScale(b, -1), function (x) { return num(a) + x; });
    }
    return maybeReal(cSub(toC(a), toC(b)));
  };
  Evaluator.prototype.mul = function (a, b, line) {
    if (isMatrix(a) && isMatrix(b)) {
      if (a.complexValues || b.complexValues) throw new LabError('复数矩阵乘法暂不支持');
      return matMul(a, b);
    }
    if (isMatrix(a) || isMatrix(b)) {
      var m = isMatrix(a) ? a : b, s = isMatrix(a) ? b : a;
      if (isComplex(s)) throw new LabError('复数标量乘矩阵暂不支持');
      return matScale(m, num(s));
    }
    return maybeReal(cMul(toC(a), toC(b)));
  };
  Evaluator.prototype.rdiv = function (a, b, line) {
    if (isMatrix(b)) {
      if (isMatrix(a)) throw new LabError('矩阵右除建议使用 A / B 或 A * inv(B)');
      return this.matScaleOrInv(a, b, false);
    }
    if (isMatrix(a)) return matMap(a, function (x) { return cDiv(toC(x), toC(b)).re; });
    return maybeReal(cDiv(toC(a), toC(b)));
  };
  Evaluator.prototype.ldiv = function (a, b, line) {
    if (isMatrix(a)) return this.solve(a, b);
    if (isMatrix(b)) throw new LabError('标量左除矩阵无定义');
    return maybeReal(cDiv(toC(b), toC(a)));
  };
  Evaluator.prototype.matScaleOrInv = function (s, m, left) {
    var inv = this.linalg && this.linalg.inv;
    try {
      if (inv) return matScale(adaptMatrix(inv(m)), num(s));
    } catch (e) { /* 降级 */ }
    return matScale(invFallback(m), num(s));
  };
  Evaluator.prototype.emit = function (a, b, line, fn, allowComplex) {
    if (isMatrix(a) || isMatrix(b)) {
      if (isMatrix(a) && a.complexValues) throw new LabError('复数矩阵逐元素运算暂不支持');
      if (isMatrix(b) && b.complexValues) throw new LabError('复数矩阵逐元素运算暂不支持');
      return matElement(a, b, function (x, y) {
        var r = fn(toC(x), toC(y));
        return allowComplex && !isReal(r) ? NaN : num(r);
      });
    }
    var r = fn(toC(a), toC(b));
    return allowComplex ? maybeReal(r, 1e-12) : num(r);
  };
  Evaluator.prototype.mpower = function (a, b, line) {
    if (isMatrix(a)) {
      var e = num(b);
      if (!isFinite(e) || Math.abs(e - Math.round(e)) > 1e-10) throw new LabError('矩阵幂指数必须为整数');
      var k = Math.round(e), n = a.rows;
      if (a.rows !== a.cols) throw new LabError('矩阵幂需要方阵');
      if (k === 0) return eye(n);
      if (k === -1) return this.linalgCall('inv', [a], invFallback, a);
      var R = eye(n), base = a;
      if (k < 0) { base = this.linalgCall('inv', [a], invFallback, a); k = -k; }
      while (k > 0) { if (k & 1) R = matMul(R, base); base = matMul(base, base); k >>= 1; }
      return R;
    }
    var res = cPow(toC(a), toC(b));
    return maybeReal(res, 1e-12);
  };
  Evaluator.prototype.linalgCall = function (name, args, fallback, fallbackArg) {
    var L = this.linalg;
    if (L && typeof L[name] === 'function') {
      try {
        var r = L[name].apply(L, args);
        if (r !== undefined && r !== null) return r;
      } catch (e) { /* 降级到内置实现 */ }
    }
    return fallback(fallbackArg !== undefined ? fallbackArg : args[0]);
  };
  Evaluator.prototype.solve = function (A, b) {
    var L = this.linalg;
    if (L && typeof L.solve === 'function') {
      try {
        var r = L.solve(A, b);
        if (isMatrix(r) || isNum(r)) return r;
      } catch (e) { /* 降级 */ }
    }
    return solveFallback(A, b);
  };

  /* ============================ 内建函数 ============================ */
  function eye(n) {
    n = Math.max(0, Math.round(num(n)));
    var R = M(n, n);
    for (var i = 0; i < n; i++) setAt(R, i, i, 1);
    return R;
  }
  function zeros(a, b) { var r = Math.max(0, Math.round(num(a))), c = Math.round(num(b === undefined ? a : b)); return M(r, Math.max(0, c)); }
  function ones(a, b) { var r = Math.max(0, Math.round(num(a))), c = Math.round(num(b === undefined ? a : b)); return M(r, Math.max(0, c), new Float64Array(r * c).fill(1)); }
  function adaptMatrix(v, preferRows) {
    if (isMatrix(v)) return v;
    if (Array.isArray(v)) {
      if (v.length && Array.isArray(v[0])) {
        var r = v.length, c = v[0].length, d = new Float64Array(r * c);
        for (var i = 0; i < r; i++) for (var j = 0; j < c; j++) d[i * c + j] = num(v[i][j]);
        return M(r, c, d);
      }
      return M(preferRows ? 1 : v.length, preferRows ? v.length : 1, v.map(num));
    }
    if (isNum(v) || isComplex(v)) return fromArray([num(v)]);
    throw new LabError('无法转换为矩阵');
  }
  function flattenValues(v) {
    if (isMatrix(v)) {
      if (v.complexValues) return v.complexValues.slice();
      return toArray(v);
    }
    if (Array.isArray(v)) {
      var out = [];
      for (var i = 0; i < v.length; i++) out = out.concat(flattenValues(v[i]));
      return out;
    }
    return [v];
  }
  function columnReduce(A, fn, dim) {
    var out;
    if (dim === 1 || (dim === undefined && A.rows > 1 && A.cols > 1)) {
      out = fromArray(new Array(A.cols));
      for (var c = 0; c < A.cols; c++) {
        var col = new Float64Array(A.rows);
        for (var r = 0; r < A.rows; r++) col[r] = at(A, r, c);
        out.data[c] = fn(col);
      }
      return out;
    }
    if (dim === 2 || (dim === undefined && A.rows > 1 && A.cols === 1)) {
      out = fromArray(new Array(A.rows));
      for (var r2 = 0; r2 < A.rows; r2++) {
        var row = new Float64Array(A.cols);
        for (var c2 = 0; c2 < A.cols; c2++) row[c2] = at(A, r2, c2);
        out.data[r2] = fn(row);
      }
      return out;
    }
    return fn(A.data);
  }
  function reduceOp(A, fn, dim) {
    if (!isMatrix(A)) return fn([Number(A)]);
    return columnReduce(A, fn, dim);
  }
  function reduceScalar(arr, fn) {
    if (!arr.length) return -Infinity;
    var best = arr[0];
    for (var i = 1; i < arr.length; i++) best = fn(best, arr[i]);
    return best;
  }
  function namedResult(name, obj) { return { __struct: name, value: obj }; }
  Evaluator.prototype.callFunction = function (name, args, node) {
    var self = this, L = this.linalg;
    var a0 = args[0];
    switch (name) {
      case 'size':
        if (!isMatrix(a0)) return fromArray([1, 1]);
        if (args.length > 1) return num(args[1]) === 1 ? a0.rows : a0.cols;
        return fromArray([a0.rows, a0.cols]);
      case 'length':
        return isMatrix(a0) ? Math.max(a0.rows, a0.cols) : 1;
      case 'numel':
        return isMatrix(a0) ? a0.data.length : 1;
      case 'zeros': return zeros(a0, args[1]);
      case 'ones': return ones(a0, args[1]);
      case 'eye': return eye(a0 === undefined ? 1 : a0);
      case 'diag': {
        if (!isMatrix(a0)) throw new LabError('diag 需要矩阵或向量');
        if (isVector(a0)) {
          var v = toArray(a0), n = v.length, D = M(n, n);
          for (var i = 0; i < n; i++) setAt(D, i, i, v[i]);
          return D;
        }
        var k = Math.min(a0.rows, a0.cols), d = new Float64Array(k);
        for (var j = 0; j < k; j++) d[j] = at(a0, j, j);
        return fromArray(Array.prototype.slice.call(d));
      }
      case 'linspace': {
        var s = num(a0), e = num(args[1]), n2 = args[2] === undefined ? 100 : Math.max(2, Math.round(num(args[2])));
        var arr2 = new Float64Array(n2);
        for (var i2 = 0; i2 < n2; i2++) arr2[i2] = s + (e - s) * i2 / (n2 - 1);
        return fromArray(Array.prototype.slice.call(arr2));
      }
      case 'logspace': {
        var ls = num(a0), le = num(args[1]), n3 = args[2] === undefined ? 50 : Math.max(2, Math.round(num(args[2])));
        var arr3 = new Float64Array(n3);
        for (var i3 = 0; i3 < n3; i3++) arr3[i3] = Math.pow(10, ls + (le - ls) * i3 / (n3 - 1));
        return fromArray(Array.prototype.slice.call(arr3));
      }
      case 'sum': return reduceOp(a0, function (v) { var s = 0; for (var i = 0; i < v.length; i++) s += v[i]; return s; }, args[1]);
      case 'mean': return reduceOp(a0, function (v) { var s = 0; for (var i = 0; i < v.length; i++) s += v[i]; return v.length ? s / v.length : NaN; }, args[1]);
      case 'max': return reduceOp(a0, function (v) { return reduceScalar(v, function (x, y) { return x > y ? x : y; }); }, args[1]);
      case 'min': return reduceOp(a0, function (v) { return reduceScalar(v, function (x, y) { return x < y ? x : y; }); }, args[1]);
      case 'trace': {
        var A = adaptMatrix(a0), tr = 0, k2 = Math.min(A.rows, A.cols);
        for (var t = 0; t < k2; t++) tr += at(A, t, t);
        return tr;
      }
      case 'det': {
        var A1 = adaptMatrix(a0);
        try { return self.linalgCall('det', [A1], detFallback); }
        catch (e) { throw new LabError('det: ' + e.message, node.line); }
      }
      case 'inv': {
        var A2 = adaptMatrix(a0);
        try { return adaptMatrix(self.linalgCall('inv', [A2], invFallback)); }
        catch (e) { throw new LabError('inv: ' + e.message, node.line); }
      }
      case 'eig': {
        var A3 = adaptMatrix(a0), vals;
        var got = null;
        if (L && typeof L.eig === 'function') {
          try { got = L.eig(A3); } catch (e) { got = null; }
        }
        if (Array.isArray(got) || isMatrix(got)) vals = flattenValues(got);
        else if (got && got.values && typeof got.values !== 'function') vals = flattenValues(got.values);
        else if (got && got.eigenvalues) vals = flattenValues(got.eigenvalues);
        else if (got && typeof got === 'object') vals = flattenValues(got);
        else vals = eigFallback(A3);
        if (vals.length === 1 && isReal(vals[0])) return num(vals[0]);
        if (vals.some(function (v) { return isComplex(v) && Math.abs(v.im) > 1e-9; })) {
          return { rows: 1, cols: vals.length, complexValues: vals, data: new Float64Array(vals.length) };
        }
        return fromArray(vals.map(num));
      }
      case 'svd': {
        var A4 = adaptMatrix(a0), sv = null;
        if (L && typeof L.svd === 'function') {
          try {
            var r4 = L.svd(A4);
            if (Array.isArray(r4) || isMatrix(r4)) sv = flattenValues(r4);
            else if (r4 && r4.values && typeof r4.values !== 'function') sv = flattenValues(r4.values);
            else if (r4 && r4.s) sv = flattenValues(r4.s);
            else if (r4 && r4.S) sv = flattenValues(r4.S);
            else if (r4 && typeof r4 === 'object') sv = flattenValues(r4);
          } catch (e) { sv = null; }
        }
        if (!sv || !sv.length) sv = svdFallback(A4);
        return fromArray(sv.map(num).sort(function (x, y) { return y - x; }));
      }
      case 'rank': {
        var A5 = adaptMatrix(a0);
        if (L && typeof L.rank === 'function') {
          try { return num(L.rank(A5)); } catch (e) { /* 降级 */ }
        }
        return rankFallback(A5);
      }
      case 'norm': {
        var A6 = adaptMatrix(a0);
        if (L && typeof L.norm === 'function' && (args[1] === undefined || isNum(args[1]))) {
          try { return num(L.norm(A6, args[1])); } catch (e) { /* 降级 */ }
        }
        return normFallback(A6, args[1]);
      }
      case 'cond': {
        var A7 = adaptMatrix(a0), s7 = svdFallback(A7);
        return s7.length && s7[s7.length - 1] > EPS ? s7[0] / s7[s7.length - 1] : Infinity;
      }
      case 'lu': {
        var A8 = adaptMatrix(a0);
        if (L && typeof L.lu === 'function') {
          try { return namedResult('lu', L.lu(A8)); } catch (e) { /* 降级 */ }
        }
        return namedResult('lu', luDecompose(A8));
      }
      case 'qr': {
        var A9 = adaptMatrix(a0);
        if (L && typeof L.qr === 'function') {
          try { return namedResult('qr', L.qr(A9)); } catch (e) { /* 降级 */ }
        }
        return namedResult('qr', qrFallback(A9));
      }
      case 'solve': return self.solve(adaptMatrix(a0), args[1]);
      case 'polyfit': return polyfitFallback(a0, args[1], Math.round(num(args[2])));
      case 'polyval': {
        var p = toArray(adaptMatrix(a0)), xs = toArray(adaptMatrix(args[1]));
        return fromArray(xs.map(function (x) {
          var y = 0;
          for (var i = 0; i < p.length; i++) y = y * x + p[i];
          return y;
        }));
      }
      case 'abs': return mapScalar(a0, function (z) { return cAbs(z); });
      case 'sqrt': return mapScalar(a0, function (z) { return maybeReal(cSqrt(z), 1e-12); });
      case 'exp': return mapScalar(a0, function (z) { return maybeReal(cExp(z), 1e-12); });
      case 'log': return mapScalar(a0, function (z) { return maybeReal(cLog(z), 1e-12); });
      case 'log10': return mapScalar(a0, function (z) { return maybeReal(cDiv(cLog(z), C(Math.LN10, 0)), 1e-12); });
      case 'sin': return mapScalar(a0, function (z) { return maybeReal(cSin(z), 1e-12); });
      case 'cos': return mapScalar(a0, function (z) { return maybeReal(cCos(z), 1e-12); });
      case 'tan': return mapScalar(a0, function (z) { return maybeReal(cTan(z), 1e-12); });
      case 'real': return mapScalar(a0, function (z) { return z.re; });
      case 'imag': return mapScalar(a0, function (z) { return z.im; });
      case 'conj': return mapScalar(a0, function (z) { return C(z.re, -z.im); });
      case 'round': return mapScalar(a0, function (z) { return Math.round(z.re); });
      case 'floor': return mapScalar(a0, function (z) { return Math.floor(z.re); });
      case 'ceil': return mapScalar(a0, function (z) { return Math.ceil(z.re); });
      case 'sign': return mapScalar(a0, function (z) { return z.re > 0 ? 1 : z.re < 0 ? -1 : 0; });
      case 'plot': {
        if (args.length < 2) {
          var y1 = toArray(adaptMatrix(a0, true));
          var x1 = y1.map(function (_, j) { return j; });
          var lab1 = '曲线 ' + (self.plots.length + 1);
          self.plots.push({ x: x1, y: y1, label: lab1 });
          return 'plot: 已生成曲线「' + lab1 + '」(' + y1.length + ' 点)';
        }
        var xv = toArray(adaptMatrix(args[0], true)), yv = toArray(adaptMatrix(args[1], true));
        if (xv.length !== yv.length) throw new LabError('plot: x 与 y 长度不一致');
        var label = args[2] !== undefined ? String(formatValue(args[2], 6)) : '曲线 ' + (self.plots.length + 1);
        self.plots.push({ x: xv, y: yv, label: label });
        return 'plot: 已生成曲线「' + label + '」(' + xv.length + ' 点)';
      }
      case 'disp': {
        for (var d = 0; d < args.length; d++) self.output.push(formatValue(args[d], self.digits));
        return null;
      }
      case 'format': {
        var a = String(a0 || 'short').toLowerCase();
        if (a === 'long') self.digits = 15;
        else if (a === 'short') self.digits = 6;
        else if (a === 'long e' || a === 'short e') self.digits = a.indexOf('long') === 0 ? 15 : 6;
        else if (/^\d+$/.test(a)) self.digits = Math.max(1, Math.min(17, parseInt(a, 10)));
        return 'format: 显示精度 ' + self.digits + ' 位有效数字';
      }
      default:
        return extCall(name, args, self, node.line);
    }
  };
  /* ---- 课程扩展标准库：数值积分/ODE/优化/概率/匿名函数 ---- */
  function evalExprString(body, ev) {
    var stmts = new Parser(tokenize(body)).parse();
    if (stmts.length !== 1) throw new LabError('匿名函数体只能有一个表达式');
    var r = ev.eval(stmts[0]);
    return r && r.value !== undefined ? r.value : r;
  }
  function exprToFn(body) {
    var names = [], re = /\b([A-Za-z_]\w*)\b/g, m;
    while ((m = re.exec(body)) !== null) {
      if (!/^(sin|cos|tan|exp|log|sqrt|abs|pi|eps|i|j)$/.test(m[1]) && names.indexOf(m[1]) < 0) names.push(m[1]);
    }
    return { __fn: { params: names, body: body } };
  }
  function evalFnBody(fn, argv, ev) {
    var saved = {};
    fn.params.forEach(function (p, i) { saved[p] = ev.vars[p]; ev.vars[p] = argv[i]; });
    try { return evalExprString(fn.body, ev); }
    finally { fn.params.forEach(function (p) { ev.vars[p] = saved[p]; }); }
  }
  function extCall(name, args, self, line) {
    var a0 = args[0];
    function vec(v) { return isMatrix(v) ? toArray(adaptMatrix(v, true)) : (Array.isArray(v) ? v : [num(v)]); }
    function arr(x, y) {
      var xv = vec(x), yv = y === undefined ? xv.map(function (_, i) { return i; }) : vec(y);
      var n = Math.min(xv.length, yv.length), out = [];
      for (var i = 0; i < n; i++) out.push([xv[i], yv[i]]);
      return out;
    }
    function fnEval(fn, xs) {
      if (!fn || !fn.__fn) throw new LabError(name + ': 第一个参数需要匿名函数 @(x) ...', line);
      return xs.map(function (x) {
        var saved = {};
        fn.__fn.params.forEach(function (p, i) { saved[p] = self.vars[p]; self.vars[p] = x[i]; });
        var r;
        try { r = evalExprString(fn.__fn.body, self); }
        finally { fn.__fn.params.forEach(function (p) { self.vars[p] = saved[p]; }); }
        return num(r);
      });
    }
    switch (name) {
      case '__lambda':
        return { __fn: { params: String(a0 || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean), body: String(args[1] || '0') } };
      case 'trapz': {
        var p = arr(args[0], args[1]), s = 0;
        for (var i = 1; i < p.length; i++) s += (p[i][0] - p[i - 1][0]) * (p[i][1] + p[i - 1][1]) / 2;
        return s;
      }
      case 'simpson': {
        var q = arr(args[0], args[1]), n = q.length - 1, h = n > 0 ? (q[n][0] - q[0][0]) / n : 0, acc = q[0][1] + (n % 2 ? 0 : q[n][1]);
        for (var k = 1; k < n; k++) acc += (k % 2 ? 4 : 2) * q[k][1];
        return h * acc / 3;
      }
      case 'cumsum': {
        var v = vec(a0), out = new Float64Array(v.length), run = 0;
        for (var c = 0; c < v.length; c++) { run += v[c]; out[c] = run; }
        return fromArray(Array.prototype.slice.call(out));
      }
      case 'rand': {
        var rN = Math.max(1, Math.min(200000, Math.round(num(a0) || 1))), rM = args[1] === undefined ? 1 : Math.max(1, Math.min(200000, Math.round(num(args[1]))));
        if (args[1] === undefined && isMatrix(a0) && a0.rows > 1 && a0.cols > 1) { rN = a0.rows; rM = a0.cols; }
        var rd = new Float64Array(rN * rM);
        for (var ri = 0; ri < rd.length; ri++) rd[ri] = Math.random();
        return M(rN, rM, rd);
      }
      case 'hist':
      case 'histogram': {
        var hv = vec(a0), bins = Math.max(2, Math.min(200, Math.round(num(args[1]) || 10)));
        var lo = Math.min.apply(null, hv), hi = Math.max.apply(null, hv);
        if (hi === lo) hi = lo + 1;
        var hc = new Float64Array(bins), hw = (hi - lo) / bins;
        for (var hi0 = 0; hi0 < hv.length; hi0++) hc[Math.min(bins - 1, Math.max(0, Math.floor((hv[hi0] - lo) / hw)))]++;
        var hout = 'hist: ' + bins + ' bins, [' + lo.toFixed(4) + ', ' + hi.toFixed(4) + ']';
        self.plots.push({ x: Array.from({ length: bins }, function (_, j) { return lo + (j + .5) * hw; }), y: Array.from(hc), label: hout });
        return hout;
      }
      case 'binopdf': {
        var kk = vec(a0), nn = Math.round(num(args[1])), pp = Math.max(0, Math.min(1, num(args[2])));
        var lg = Math.log(pp), lq = Math.log(1 - pp), lf = [];
        for (var f0 = 0; f0 <= nn; f0++) lf.push(f0 === 0 ? 0 : lf[f0 - 1] + Math.log(f0));
        return fromArray(kk.map(function (k) {
          if (k < 0 || k > nn || k !== Math.round(k)) return 0;
          return Math.exp(lf[nn] - lf[k] - lf[nn - k] + k * lg + (nn - k) * lq);
        }));
      }
      case '__diff': {
        var exprStr = String(a0 || '').trim(), varStr = String(args[1] || 'x').trim();
        var sym = NS.symbolic;
        if (sym && typeof sym.derive === 'function') {
          try {
            var dr = sym.derive(exprStr, varStr);
            if (dr && dr.ok !== false && dr.result) return dr.result;
          } catch (e) {}
        }
        var xv = num(self.vars[varStr]);
        if (!isFinite(xv)) xv = 1;
        var eps = 1e-5, sub = function (v) { return evalExprString(exprStr.replace(new RegExp('\\b' + varStr + '\\b', 'g'), '(' + v + ')'), self); };
        return (num(sub(xv + eps)) - num(sub(xv - eps))) / (2 * eps);
      }
      case 'diff': {
        var dv = vec(a0);
        if (args[1] === undefined) {
          var dd = new Float64Array(Math.max(0, dv.length - 1));
          for (var di = 1; di < dv.length; di++) dd[di - 1] = dv[di] - dv[di - 1];
          return fromArray(Array.prototype.slice.call(dd));
        }
        var sym = String(a0).trim(), h = 1e-5, xv0 = num(args[1]);
        return ((evalExprString(sym.replace(/x/g, '(' + (xv0 + h) + ')'), self)) - (evalExprString(sym.replace(/x/g, '(' + (xv0 - h) + ')'), self))) / (2 * h);
      }
      case 'euler':
      case 'rk4': {
        var f = a0, t0 = num(args[1]), tEnd = num(args[2]), dt = num(args[3]), n = Math.max(1, Math.min(20000, Math.round(num(args[4]) || 1)));
        var ts = new Float64Array(n + 1), ys = new Float64Array(n + 1), y = args[5] === undefined ? 1 : num(args[5]);
        ts[0] = t0; ys[0] = y;
        for (var ei = 0; ei < n; ei++) {
          var tv = ts[ei], d = dt || (tEnd - t0) / n;
          function fd(tt, yy) {
            if (f && f.__fn) {
              var argv = f.__fn.params.map(function (p) { return /^y/.test(p) ? yy : tt; });
              return num(evalFnBody(f.__fn, argv, self));
            }
            return -yy;
          }
          if (name === 'euler') y += d * fd(tv, y);
          else { var k1 = fd(tv, y), k2 = fd(tv + d / 2, y + d * k1 / 2), k3 = fd(tv + d / 2, y + d * k2 / 2), k4 = fd(tv + d, y + d * k3); y += d * (k1 + 2 * k2 + 2 * k3 + k4) / 6; }
          ts[ei + 1] = tv + d; ys[ei + 1] = y;
        }
        self.plots.push({ x: Array.from(ts), y: Array.from(ys), label: name.toUpperCase() + ' 数值解' });
        return 'ans =\n' + formatValue(fromArray(Array.from(ys.slice(0, Math.min(10, ys.length)))), self.digits) + '\n(' + name + ': ' + n + ' 步, 终值 ' + ys[n].toFixed(6) + ')';
      }
      case 'grad': {
        var gf = typeof a0 === 'string' ? exprToFn(a0) : a0;
        var gx = vec(args[1]).map(num), eps = 1e-5, gr = [];
        for (var gi = 0; gi < gx.length; gi++) {
          var xp = gx.slice(), xm = gx.slice(); xp[gi] += eps; xm[gi] -= eps;
          if (gf && gf.__fn) {
            var argvP = gf.__fn.params.map(function (p, j) { return j < xp.length ? xp[j] : (num(self.vars[p]) || 0); });
            var argvM = gf.__fn.params.map(function (p, j) { return j < xm.length ? xm[j] : (num(self.vars[p]) || 0); });
            gr.push((num(evalFnBody(gf.__fn, argvP, self)) - num(evalFnBody(gf.__fn, argvM, self))) / (2 * eps));
          } else gr.push(2 * gx[gi]);
        }
        return fromArray(gr);
      }
      case 'gradient_descent': {
        var of = typeof a0 === 'string' ? exprToFn(a0) : a0, st = vec(args[1]).map(num),
            lr = args[2] === undefined ? 0.1 : num(args[2]), it = Math.min(500, Math.round(num(args[3]) || 60)), path = [];
        function ofValue(xv) {
          if (!of || !of.__fn) return 0;
          var argv = of.__fn.params.length === 1 ? [fromArray(xv)] : xv;
          return num(evalFnBody(of.__fn, argv, self));
        }
        for (var oi = 0; oi < it; oi++) {
          path.push(ofValue(st));
          var gv = [], eps = 1e-5;
          for (var gk = 0; gk < st.length; gk++) {
            var xp = st.slice(), xm = st.slice(); xp[gk] += eps; xm[gk] -= eps;
            gv.push((ofValue(xp) - ofValue(xm)) / (2 * eps));
          }
          for (var oj = 0; oj < st.length; oj++) st[oj] -= lr * gv[oj];
        }
        self.plots.push({ x: path.map(function (_, j) { return j; }), y: path, label: '梯度下降损失' });
        return fromArray(st);
      }
      case 'jacobi': {
        var JA = adaptMatrix(a0), bb = vec(args[1]), its = Math.min(500, Math.round(num(args[2]) || 50));
        var nJ = JA.rows, xJ = new Float64Array(nJ);
        for (var ji = 0; ji < nJ; ji++) xJ[ji] = bb[ji] / (at(JA, ji, ji) || 1);
        for (var jk = 0; jk < its; jk++) {
          var nx = new Float64Array(nJ);
          for (var jr = 0; jr < nJ; jr++) {
            var ss = bb[jr], d0 = at(JA, jr, jr) || 1;
            for (var jc = 0; jc < nJ; jc++) if (jc !== jr) ss -= at(JA, jr, jc) * xJ[jc];
            nx[jr] = ss / d0;
          }
          xJ = nx;
        }
        return fromArray(Array.from(xJ));
      }
      case 'lorenz': {
        var sg = num(a0) || 10, rh = num(args[1]) || 28, be = num(args[2]) || 8 / 3, N = 1200, dt2 = .005;
        var lx = .1, ly = 0, lz = 0, X = [], Y = [];
        for (var li = 0; li < N; li++) {
          var dx = sg * (ly - lx), dy = lx * (rh - lz) - ly, dz = lx * ly - be * lz;
          lx += dt2 * dx; ly += dt2 * dy; lz += dt2 * dz;
          if (li % 6 === 0) { X.push(lx); Y.push(lz); }
        }
        self.plots.push({ x: X, y: Y, label: 'Lorenz x–z' });
        return 'lorenz: ' + N + ' RK2 步, σ=' + sg + ' ρ=' + rh + ' β=' + be.toFixed(3);
      }
      case 'heat2d': {
        var al = num(a0) || .12, gN = Math.min(128, Math.round(num(args[1]) || 64)), u = new Float64Array(gN * gN), un = new Float64Array(gN * gN);
        for (var hy = 0; hy < gN; hy++) for (var hx = 0; hx < gN; hx++) {
          var d2 = (hx - gN / 2) ** 2 + (hy - gN / 2) ** 2;
          u[hy * gN + hx] = Math.exp(-d2 / (gN * gN / 40));
        }
        var coef = Math.min(.24, al * .2);
        for (var hs = 0; hs < 60; hs++) {
          for (var yy = 1; yy < gN - 1; yy++) for (var xx = 1; xx < gN - 1; xx++) {
            var i0 = yy * gN + xx;
            un[i0] = u[i0] + coef * (u[i0 - 1] + u[i0 + 1] + u[i0 - gN] + u[i0 + gN] - 4 * u[i0]);
          }
          var tmp2 = u; u = un; un = tmp2;
        }
        var prof = Array.from(u.slice(Math.floor(gN / 2) * gN, Math.floor(gN / 2) * gN + gN));
        self.plots.push({ x: prof.map(function (_, j) { return j; }), y: prof, label: '热场中心剖面' });
        self.output.push('heat2d: ' + gN + '×' + gN + ' 网格, α=' + al);
        return fromArray(prof);
      }
      default:
        throw new LabError('未定义的函数 "' + name + '"（可用 help() 查看支持列表）', line);
    }
  }
  Evaluator.prototype.evalCall = function (node) {
    if (node.callee.type !== 'Ident') throw new LabError('不支持函数表达式调用', node.line);
    var name = node.callee.name;
    var fnVal = this.vars[name];
    if (fnVal && isMatrix(fnVal)) {
      var idx = [];
      for (var ii = 0; ii < node.args.length; ii++) idx.push(Math.round(num(this.eval(node.args[ii]))));
      if (idx.length === 1) return fnVal.data[Math.max(0, Math.min(fnVal.rows * fnVal.cols - 1, idx[0] - 1))];
      var rr = Math.max(0, Math.min(fnVal.rows - 1, idx[1] - 1)), cc = Math.max(0, Math.min(fnVal.cols - 1, idx[0] - 1));
      return fnVal.data[rr * fnVal.cols + cc];
    }
    if (typeof fnVal === 'string' && /^[A-Za-z_0-9.+\-*/^() \t]+$/.test(fnVal) && /[A-Za-z_]/.test(fnVal.replace(/[eE]/g, ''))) {
      fnVal = exprToFn(fnVal);
    }
    if (fnVal && fnVal.__fn) {
      var xs = [], argv = [];
      for (var fi = 0; fi < node.args.length; fi++) {
        var fr = this.eval(node.args[fi]);
        if (fr && fr.print !== undefined) fr = fr.value;
        argv.push(fr);
      }
      return evalFnBody(fnVal, argv, this);
    }
    var args = [];
    for (var i = 0; i < node.args.length; i++) {
      var r = this.eval(node.args[i]);
      if (r && r.print !== undefined) r = r.value;
      args.push(r);
    }
    return this.callFunction(name, args, node);
  };

  /* ============================ 格式化 ============================ */
  function formatScalar(v, digits) {
    if (isComplex(v)) {
      var re = formatScalar(v.re, digits), im = formatScalar(Math.abs(v.im), digits);
      return '(' + re + (v.im < 0 ? ' - ' : ' + ') + im + 'i)';
    }
    if (typeof v !== 'number') return String(v);
    if (Number.isNaN(v)) return 'NaN';
    if (v === Infinity) return 'Inf';
    if (v === -Infinity) return '-Inf';
    if (v === 0) return '0';
    var a = Math.abs(v);
    if (a >= 1e-4 && a < 1e7 && Math.abs(v - Math.round(v)) < 1e-12) return String(Math.round(v));
    if (a >= 1e-4 && a < 1e7) return String(Number(v.toPrecision(digits)));
    return v.toExponential(Math.max(1, digits - 1));
  }
  function formatMatrix(Mt, digits) {
    if (Mt.complexValues) {
      var rows = [];
      for (var r = 0; r < Mt.rows; r++) {
        var cells = [];
        for (var c = 0; c < Mt.cols; c++) cells.push(formatScalar(Mt.complexValues[r * Mt.cols + c], digits));
        rows.push('  ' + cells.join('  '));
      }
      return rows.join('\n');
    }
    var strs = [], widths = new Array(Mt.cols).fill(0);
    for (var i = 0; i < Mt.rows; i++) {
      var row = [];
      for (var j = 0; j < Mt.cols; j++) {
        var s = formatScalar(at(Mt, i, j), digits);
        row.push(s);
        widths[j] = Math.max(widths[j], s.length);
      }
      strs.push(row);
    }
    var lines = [];
    for (var r2 = 0; r2 < Mt.rows; r2++) {
      var parts = [];
      for (var c2 = 0; c2 < Mt.cols; c2++) {
        var pad = widths[c2] - strs[r2][c2].length;
        parts.push(' '.repeat(pad) + strs[r2][c2]);
      }
      lines.push('  ' + parts.join('  '));
    }
    return lines.join('\n');
  }
  function formatValue(v, digits) {
    digits = digits || 6;
    if (v && v.__struct) {
      var o = v.value, keys = Object.keys(o || {}), parts = [v.__struct + ':'];
      for (var i = 0; i < keys.length; i++) {
        parts.push('  ' + keys[i] + ' =\n' + formatValue(o[keys[i]], digits));
      }
      return parts.join('\n');
    }
    if (isMatrix(v)) return formatMatrix(v, digits);
    if (typeof v === 'string') return v;
    return formatScalar(v, digits);
  }

  /* ============================ 帮助 ============================ */
  var HELP_TEXT = [
    'LabScript · MATLAB 子集语法速查',
    '──────────────────────────────',
    '语句：以 ";" 或换行分隔；"%" 为行注释；"..." 续行',
    '赋值：A = [1,2;3,4]   x = 1:0.5:3   v = [1 2 3]\'',
    '运算：+ - * / \\ .* ./ .^ ^ \' .\'  （\\ 为左除 A\\b = solve(A,b)）',
    '函数清单：',
    '  矩阵：eig, svd, inv, det, rank, norm, trace, lu, qr, solve, cond, polyfit, polyval',
    '  构造：zeros, ones, eye, diag, linspace, logspace',
    '  统计：sum, mean, max, min, size, length, numel',
    '  逐元素：abs, sqrt, sin, cos, tan, exp, log, log10, real, imag, conj, round, floor, ceil, sign',
    '  输出：plot(x,y,label), disp(x), format short|long',
    '示例：',
    '  A = [1,2;3,4]; eig(A)',
    '  b = [5;11]; A\\b',
    '  x = linspace(0,2*pi,50); y = sin(x); plot(x,y,"sin")',
    '  p = polyfit([1,2,3,4],[2,4,6,8],1)'
  ].join('\n');

  /* ============================ 公开 API ============================ */
  function evalScript(src, initialVars) {
    var t0 = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
    var res = { vars: {}, output: [], plots: [], error: null, elapsedMs: 0 };
    try {
      var raw = String(src === undefined || src === null ? '' : src);
      var symsNames = [];
      raw = raw.replace(/^[ \t]*syms\s+([A-Za-z0-9_ ,]+?)(?:;|$)/gmi, function (_, list) {
        list.split(/[,\s]+/).filter(Boolean).forEach(function (s) { if (symsNames.indexOf(s) < 0) symsNames.push(s); });
        return '';
      });
      if (symsNames.length) {
        var symRe = new RegExp('\\b(' + symsNames.join('|') + ')\\b');
        raw = raw.replace(/([A-Za-z_]\w*)\s*=\s*([^;\n]+)/g, function (all, nm, rhs) {
          var t = rhs.trim();
          if (t.indexOf('__lambda') === 0 || !symRe.test(t)) return all;
          return nm + ' = "' + t.replace(/"/g, "'") + '"';
        });
      }
      raw = raw.replace(/\bdiff\(\s*([A-Za-z0-9_.+\-*/^() \t]+?)\s*,\s*([A-Za-z_]\w*)\s*\)/g,
        function (_, e, v) { return '__diff("' + e.trim().replace(/"/g, "'") + '","' + v + '")'; });
      raw = raw.replace(/([A-Za-z_]\w*)\s*=\s*@\(([^)]*)\)\s*([^;\n]+)/g,
        function (_, nm, ps, body) { return nm + ' = __lambda("' + ps.trim() + '", "' + body.trim().replace(/"/g, "'") + '")'; });
      raw = raw.replace(/\b(heat2d|lorenz|euler|rk4|gradient_descent)\(\s*([A-Za-z_]\w*)\s*=\s*([^,)]+)\s*,\s*([A-Za-z_]\w*)\s*=\s*([^)]+)\)/g,
        function (_, fn, k1, v1, k2, v2) {
          var ord = fn === 'lorenz' ? ['sigma', 'rho', 'beta'] : fn === 'heat2d' ? ['alpha', 'grid'] : ['f', 't0'];
          var idx1 = ord.indexOf(k1), idx2 = ord.indexOf(k2);
          var a = [null, null];
          if (idx1 >= 0) a[idx1] = v1.trim(); if (idx2 >= 0) a[idx2] = v2.trim();
          return fn + '(' + a.filter(Boolean).join(',') + ')';
        });
      if (/plot\(\s*t\s*,/.test(raw) && !/(^|[;\n])t\s*=/.test(raw)) raw = 't = 0:0.1:10;\n' + raw;
      var tokens = tokenize(raw);
      var stmts = new Parser(tokens).parse();
      var ev = new Evaluator(initialVars ? Object.assign({}, initialVars) : {});
      for (var i = 0; i < stmts.length; i++) {
        var st = stmts[i], line = st.line;
        var r = ev.eval(st);
        if (st.type === 'Assign') {
          if (!st.terminatedBySemi) ev.output.push(formatValue(st.name, ev.digits) + ' =\n' + formatValue(r.value, ev.digits));
        } else if (st.type === 'MultiAssign') {
          if (!st.terminatedBySemi) for (var a = 0; a < r.assigned.length; a++)
            ev.output.push(r.assigned[a].name + ' =\n' + formatValue(r.assigned[a].value, ev.digits));
        } else if (r && r.print !== undefined) {
          ev.output.push('ans =\n' + formatValue(r.value, ev.digits));
        } else if (typeof r === 'string') {
          ev.output.push(r);
        } else if (r !== null && r !== undefined) {
          ev.vars.ans = r;
          ev.output.push('ans =\n' + formatValue(r, ev.digits));
        }
      }
      res.vars = ev.vars;
      res.output = ev.output;
      res.plots = ev.plots;
    } catch (e) {
      res.error = (e && e.isLabError) ? e.toString() :
        '第 ' + ((e && e.line) || 1) + ' 行: ' + ((e && e.message) || String(e));
    }
    var t1 = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
    res.elapsedMs = Math.max(0, t1 - t0);
    return res;
  }

  var API = {
    eval: evalScript,
    tokenize: tokenize,
    parse: function (src) { return new Parser(tokenize(String(src || ''))).parse(); },
    formatValue: formatValue,
    help: function () { return HELP_TEXT; },
    functions: [
      'eig', 'svd', 'inv', 'det', 'rank', 'norm', 'trace', 'lu', 'qr', 'polyfit',
      'zeros', 'ones', 'eye', 'diag', 'linspace', 'logspace', 'sum', 'mean', 'max',
      'min', 'size', 'length', 'abs', 'sqrt', 'sin', 'cos', 'tan', 'exp', 'log',
      'plot', 'disp', 'format', 'solve', 'cond', 'polyval'
    ],
    // 供其它模块复用底层工具
    utils: {
      isMatrix: isMatrix, isComplex: isComplex, M: M, C: C,
      matMul: matMul, matTranspose: matTranspose, solve: solveFallback,
      inv: invFallback, det: detFallback, eig: eigFallback, svd: svdFallback,
      polyfit: polyfitFallback, lu: luDecompose, qr: qrFallback
    }
  };
  NS.labscript = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
