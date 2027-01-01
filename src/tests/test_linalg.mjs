import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sb = {
  console, Math, Date, Promise, Function, Error, Number, String, Array, Object, JSON,
  Float64Array, Float32Array, Int32Array, Uint8Array, ArrayBuffer, isFinite,
  setTimeout, clearTimeout, performance: { now: () => Date.now() },
  navigator: { hardwareConcurrency: 2 }, location: { protocol: 'file:' }
};
sb.window = sb; sb.self = sb;
vm.createContext(sb);
for (const rel of ['engine/linalg.js', 'workers/sim.worker.js', 'engine/workerpool.js', 'engine/perf.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), sb, { filename: rel });
}
const L = sb.LabV3.linalg;
const K = sb.LabV3.kernels;
const pool = sb.LabV3.pool;
const perf = sb.LabV3.perf;
const TOL = 1e-6;

let pass = 0, fail = 0;
function ok(cond, name, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.error('  FAIL  ' + name + (extra ? ' — ' + extra : '')); }
}
function near(a, b, tol = TOL) { return Number.isFinite(a) && Math.abs(a - b) <= tol; }
function mat(a) { return L.matrix(a); }
function eqMat(A, B, tol = TOL) {
  if (!L.isMatrix(A) || !L.isMatrix(B) || A.rows !== B.rows || A.cols !== B.cols) return false;
  for (let i = 0; i < A.data.length; i++) if (!near(A.data[i], B.data[i], tol)) return false;
  return true;
}
function mulC(a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }; }

console.log('== linalg ==');
const p1 = L.parse('[1,2;3,4]');
ok(L.isMatrix(p1) && p1.rows === 2 && p1.cols === 2 && eqMat(p1, mat([[1, 2], [3, 4]])), 'parse MATLAB matrix');
const p2 = L.parse('1:0.5:3');
ok(L.isMatrix(p2) && eqMat(p2, mat([[1, 1.5, 2, 2.5, 3]])), 'parse colon step');
ok(eqMat(L.parse('1:5'), mat([[1, 2, 3, 4, 5]])), 'parse colon unit step');
ok(eqMat(L.parse('[1 2\n 3 4]'), mat([[1, 2], [3, 4]])), 'parse newline & space separators');
ok(L.parse('[1,2;3]').error, 'parse rejects inconsistent rows');

ok(eqMat(L.transpose(mat([[1, 2, 3], [4, 5, 6]])), mat([[1, 4], [2, 5], [3, 6]])), 'transpose');
ok(eqMat(L.add(mat([[1, 2]]), mat([[3, 4]])), mat([[4, 6]])), 'add');
ok(eqMat(L.sub(mat([[1, 2]]), mat([[3, 4]])), mat([[-2, -2]])), 'sub');
ok(eqMat(L.scale(mat([[1, 2]]), 3), mat([[3, 6]])), 'scale');
ok(eqMat(L.hadamard(mat([[1, 2]]), mat([[3, 4]])), mat([[3, 8]])), 'hadamard');
ok(eqMat(L.matmul(mat([[1, 2], [3, 4]]), mat([[5, 6], [7, 8]])), mat([[19, 22], [43, 50]])), 'matmul');
ok(eqMat(L.eye(3), mat([[1, 0, 0], [0, 1, 0], [0, 0, 1]])), 'eye');
ok(eqMat(L.diag([2, 3]), mat([[2, 0], [0, 3]])), 'diag');
ok(eqMat(L.zeros(2, 3), mat([[0, 0, 0], [0, 0, 0]])), 'zeros');
ok(eqMat(L.ones(2, 2), mat([[1, 1], [1, 1]])), 'ones');
ok(L.matmul(mat([[1, 2], [3, 4]]), mat([[1, 2, 3]])).error, 'matmul dimension error');

const A = mat([[1, 2], [3, 4]]);
ok(near(L.det(A), -2), 'det 2x2', L.det(A));
ok(near(L.det(mat([[6, 1, 1], [4, -2, 5], [2, 8, 7]])), -306), 'det 3x3', L.det(mat([[6, 1, 1], [4, -2, 5], [2, 8, 7]])));
ok(near(L.det(mat([[1, 2], [2, 4]])), 0), 'det singular');
const Ai = L.inv(A);
ok(eqMat(L.matmul(A, Ai), L.eye(2)), 'inv A * A = I');
const lu = L.lu(A);
ok(eqMat(L.matmul(lu.P, A), L.matmul(lu.L, lu.U)), 'lu P*A = L*U');
ok(eqMat(L.solve(A, mat([[5], [11]])), mat([[1], [2]])), 'solve A x = b');
const xs = L.solve(A, mat([[5, 11], [11, 25]]));
ok(eqMat(xs, mat([[1, 3], [2, 4]])), 'solve multi-RHS');
ok(L.solve(mat([[1, 2], [2, 4]]), mat([[1], [2]])).error, 'solve singular guarded');

function eigResidual(A, vals, vecs) {
  const n = A.rows;
  for (let i = 0; i < vals.length; i++) {
    const lam = typeof vals[i] === 'number' ? { re: vals[i], im: 0 } : vals[i];
    const v = vecs[i], vr = v.data, vi = v.imag || new Float64Array(n);
    for (let k = 0; k < n; k++) {
      let ar = 0, ai = 0;
      for (let j = 0; j < n; j++) {
        ar += A.data[k * n + j] * vr[j];
        ai += A.data[k * n + j] * vi[j];
      }
      const p = mulC(lam, { re: vr[k], im: vi[k] });
      if (!near(ar, p.re, 1e-6) || !near(ai, p.im, 1e-6)) return false;
    }
  }
  return true;
}
const sym = mat([[2, 1], [1, 2]]), es = L.eig(sym);
ok(near(es.values[0], 3) && near(es.values[1], 1), 'eig symmetric 2x2', es.values);
ok(eigResidual(sym, es.values, es.vectors), 'eig symmetric eigenvectors');
const rot = mat([[0, -1], [1, 0]]), er = L.eig(rot);
ok(er.values.some(v => typeof v === 'object' && near(v.re, 0) && near(Math.abs(v.im), 1)), 'eig complex eigenvalues', er.values);
ok(eigResidual(rot, er.values, er.vectors), 'eig complex eigenvectors');
const gen = mat([[4, 1], [2, 3]]), eg = L.eig(gen);
ok(eg.values.some(v => near(v, 5)) && eg.values.some(v => near(v, 2)), 'eig general real 2x2', eg.values);
ok(eigResidual(gen, eg.values, eg.vectors), 'eig general eigenvectors');
const gen3 = mat([[1, 2, 3], [4, 5, 6], [7, 8, 10]]), eg3 = L.eig(gen3);
ok(eigResidual(gen3, eg3.values, eg3.vectors), 'eig general 3x3 eigenvectors');

const B = mat([[1, 1], [1, 2], [1, 3]]), q = L.qr(B);
ok(eqMat(L.matmul(L.transpose(q.Q), q.Q), L.eye(3)), 'qr Q^T Q = I');
ok(eqMat(L.matmul(q.Q, q.R), B), 'qr Q R = A');

const S = mat([[3, 0], [0, 4]]), sv = L.svd(S);
ok(near(sv.S[0], 4) && near(sv.S[1], 3), 'svd singular values', sv.S);
ok(eqMat(L.matmul(sv.U, L.matmul(L.diag(sv.S), L.transpose(sv.V))), S), 'svd U S V^T = A');
const sv2 = L.svd(B);
ok(eqMat(L.matmul(sv2.U, L.matmul(L.diag(sv2.S), L.transpose(sv2.V))), B), 'svd rectangular 3x2');

const X = mat([[1, 1], [2, 1], [3, 1], [4, 1]]), Y = mat([[3], [5], [7], [9]]);
const ls = L.leastSquares(X, Y);
ok(near(ls.data[0], 2) && near(ls.data[1], 1), 'leastSquares exact line', Array.from(ls.data));
ok(ls.residual < 1e-6, 'leastSquares residual');
ok(L.rank(mat([[1, 2], [2, 4]])) === 1 && L.rank(L.eye(3)) === 3, 'rank');
ok(near(L.norm(mat([[3], [4]]), 2), 5), 'norm vector p=2');
ok(near(L.norm(mat([[3, 0], [0, 4]]), 'fro'), 5), 'norm Frobenius');
ok(near(L.cond(mat([[3, 0], [0, 4]])), 4 / 3), 'cond');
ok(typeof L.toString(A, 4) === 'string' && L.toString(A, 4).includes('3'), 'toString');

console.log('== sim kernels ==');
const g = K.galton({ balls: 5000, levels: 10, bias: 0.5, seed: 11 });
ok(g.hist.reduce((a, b) => a + b, 0) === 5000, 'galton histogram count');
ok(near(g.mean, 5, 0.15) && g.trails.length === g.trailCount * g.trailStride, 'galton mean & trails', g.mean);

const c = K.clt({ sampleSize: 25, samples: 4000, dist: 'uniform', seed: 11 });
ok(c.hist.reduce((a, b) => a + b, 0) === 4000 && c.means.length === 4000, 'clt histogram & means');
let cm = 0; for (const v of c.means) cm += v;
ok(near(cm / 4000, 0.5, 0.01), 'clt sample mean', cm / 4000);

const mPi = K.monte({ points: 50000, mode: 'pi', seed: 7 });
ok(near(mPi.value, Math.PI, 0.08), 'monte pi estimate', mPi.value);
ok(mPi.estimate.length >= 100 && mPi.points.length === 4000, 'monte sequence & points');
const mInt = K.monte({ points: 30000, mode: 'integral', expr: 'x*x', a: 0, b: 2, seed: 7 });
ok(near(mInt.value, 8 / 3, 0.1), 'monte integral', mInt.value);

const lor = K.lorenz({ steps: 500, dt: 0.005 });
ok(lor.trajectory.length === 1500 && lor.trajectory.every(Number.isFinite), 'lorenz RK4 trajectory');
const ode = K.ode({ f: ['v', '-x'], initials: [[1, 0], [0, 1]], steps: 314, dt: 0.01 });
ok(ode.Y.length === 2 * 315 * 2 && near(ode.Y[314 * 2], -1, 5e-3), 'ode multi-initial RK4', ode.Y[314 * 2]);

const fit = K.datafit({ x: [0, 1, 2, 3, 4, 5], y: [1, 3, 5, 7, 9, 11], degree: 1 });
ok(near(fit.coeffs[0], 1, 1e-6) && near(fit.coeffs[1], 2, 1e-6) && fit.r2 > 0.999, 'datafit coefficients & R²', Array.from(fit.coeffs));

const bf = K.buffon({ needles: 50000, length: 0.8, spacing: 1, seed: 7 });
ok(near(bf.pi, Math.PI, 0.2), 'buffon pi estimate', bf.pi);
for (const type of ['heat', 'wave', 'schrodinger']) {
  const f = K.pdeCPU({ type, N: 32, steps: 20 });
  ok(f.field.length === 1024 && f.field.every(Number.isFinite), 'pdeCPU ' + type);
}

console.log('== workerpool & perf ==');
ok(Object.keys(K).length === 8, 'pool exposes 8 kernels');
const pStats = pool.stats();
ok(['threads', 'active', 'queued', 'done', 'failed'].every(k => k in pStats), 'pool.stats shape');
const r = await pool.run('datafit', { x: [0, 1, 2], y: [2, 4, 6], degree: 1 });
ok(near(r.coeffs[0], 2) && near(r.coeffs[1], 2), 'pool.run fallback chunking', Array.from(r.coeffs));
await pool.warm();
ok(pool.stats().done >= 1, 'pool.warm');
pool.terminate();
ok(pool.cancel(999999) === false, 'pool.cancel unknown id');

perf.mark('kernel', 3.2);
perf.mark('kernel', 4.8);
ok(near(perf.get().marks.kernel.avg, 4), 'perf.mark average');
let slowFired = false;
perf.onSlow(() => { slowFired = true; });
for (let i = 0; i < 36; i++) perf.frame(30);
const pg = perf.get();
ok(['fps', 'p50', 'p95', 'p99', 'frameMs', 'longTasks', 'workers', 'gpuPass', 'quality'].every(k => k in pg), 'perf.get shape');
ok(pg.frames <= 240 && near(pg.p95, 30) && slowFired && pg.quality === 'medium', 'perf ring buffer & auto downgrade', JSON.stringify({ frames: pg.frames, p95: pg.p95, quality: pg.quality }));
perf.setQuality('high');
ok(perf.get().quality === 'high', 'perf.setQuality');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail > 0) process.exit(1);
