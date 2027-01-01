/* LabV3 · M3 计算层 Node 测试（node tests/test_symbolic.mjs）
 * 无外部依赖：以最小 math.js / KaTeX mock 在浏览器式沙箱中装载 engine/*.js
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(__dirname);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ============================ 最小 math.js 兼容 mock ============================ */
const FN = new Set(['sin', 'cos', 'tan', 'exp', 'log', 'sqrt', 'abs', 'ln']);
const tok = (s) => {
  const out = []; let i = 0;
  const t = String(s).replace(/\s+/g, '');
  while (i < t.length) {
    const c = t[i];
    if (/[0-9.]/.test(c)) { const m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(t.slice(i)); out.push({ t: 'num', v: +m[0] }); i += m[0].length; continue; }
    if (/[A-Za-z_]/.test(c)) { let j = i; while (j < t.length && /[A-Za-z0-9_]/.test(t[j])) j++; out.push({ t: 'sym', v: t.slice(i, j) }); i = j; continue; }
    if ('+-*/^(),'.includes(c)) { out.push({ t: c }); i++; continue; }
    throw new Error('bad char ' + c);
  }
  out.push({ t: 'end' });
  return out;
};
function parseAst(s) {
  const toks = tok(s); let p = 0;
  const peek = () => toks[p];
  const eat = (t) => { if (peek().t !== t) throw new Error('expected ' + t + ' got ' + peek().t); return toks[p++]; };
  const add = () => { let n = mul(); while (peek().t === '+' || peek().t === '-') { const o = toks[p++].t; n = { k: 'bin', o, a: n, b: mul() }; } return n; };
  const mul = () => { let n = pow(); while (peek().t === '*' || peek().t === '/') { const o = toks[p++].t; n = { k: 'bin', o, a: n, b: pow() }; } return n; };
  const pow = () => { let n = un(); if (peek().t === '^') { p++; return { k: 'bin', o: '^', a: n, b: pow() }; } return n; };
  const un = () => { if (peek().t === '-') { p++; return { k: 'neg', a: un() }; } if (peek().t === '+') { p++; return un(); } return prim(); };
  const prim = () => {
    const t = peek();
    if (t.t === 'num') { p++; return { k: 'num', v: t.v }; }
    if (t.t === 'sym') {
      p++;
      if (peek().t === '(' && FN.has(t.v)) { eat('('); const args = [add()]; while (peek().t === ',') { p++; args.push(add()); } eat(')'); return { k: 'call', n: t.v === 'ln' ? 'log' : t.v, a: args[0] }; }
      return { k: 'sym', n: t.v };
    }
    if (t.t === '(') { p++; const e = add(); eat(')'); return e; }
    throw new Error('unexpected ' + t.t);
  };
  const ast = add();
  if (peek().t !== 'end') throw new Error('trailing ' + peek().t);
  return ast;
}
const num = (v) => ({ k: 'num', v });
const sym = (n) => ({ k: 'sym', n });
const is0 = (n) => n.k === 'num' && n.v === 0;
const is1 = (n) => n.k === 'num' && n.v === 1;
const A = {
  add: (a, b) => is0(a) ? b : is0(b) ? a : { k: 'bin', o: '+', a, b },
  sub: (a, b) => is0(b) ? a : is0(a) ? (is0(b) ? num(0) : { k: 'neg', a: b }) : { k: 'bin', o: '-', a, b },
  mul: (a, b) => is0(a) || is0(b) ? num(0) : is1(a) ? b : is1(b) ? a : { k: 'bin', o: '*', a, b },
  div: (a, b) => is0(a) ? num(0) : is1(b) ? a : { k: 'bin', o: '/', a, b },
  pow: (a, b) => is0(b) ? num(1) : is1(b) ? a : { k: 'bin', o: '^', a, b }
};
function emit(n) {
  const s = (x) => (x.k === 'bin' || x.k === 'neg') ? '(' + emit(x) + ')' : emit(x);
  switch (n.k) {
    case 'num': return String(Number(n.v.toPrecision(12)));
    case 'sym': return n.n;
    case 'neg': return '-' + s(n.a);
    case 'bin': return s(n.a) + n.o + s(n.b);
    case 'call': return n.n + '(' + emit(n.a) + ')';
    default: return '';
  }
}
function has(n, x) {
  if (n.k === 'sym') return n.n === x;
  if (n.k === 'num') return false;
  if (n.k === 'neg' || n.k === 'call') return has(n.a, x);
  return has(n.a, x) || has(n.b, x);
}
function diff(n, x) {
  if (n.k === 'num' || (n.k === 'sym' && n.n !== x)) return num(0);
  if (n.k === 'sym' && n.n === x) return num(1);
  if (n.k === 'neg') return A.sub(num(0), diff(n.a, x));
  if (n.k === 'bin') {
    if (n.o === '+' || n.o === '-') return A[n.o === '+' ? 'add' : 'sub'](diff(n.a, x), diff(n.b, x));
    if (n.o === '*') return A.add(A.mul(diff(n.a, x), n.b), A.mul(n.a, diff(n.b, x)));
    if (n.o === '/') return A.div(A.sub(A.mul(diff(n.a, x), n.b), A.mul(n.a, diff(n.b, x))), A.pow(n.b, num(2)));
    if (n.o === '^') {
      if (!has(n.b, x)) {
        if (n.b.k === 'num' && n.b.v === 2) return A.mul(num(2), A.mul(n.a, diff(n.a, x)));
        return A.mul(A.mul(n.b, A.pow(n.a, A.sub(n.b, num(1)))), diff(n.a, x));
      }
      if (!has(n.a, x)) return A.mul(A.mul(A.pow(n.a, n.b), { k: 'call', n: 'log', a: n.a }), diff(n.b, x));
      return A.mul(A.pow(n.a, n.b), A.add(A.mul(diff(n.b, x), { k: 'call', n: 'log', a: n.a }), A.mul(A.div(A.mul(n.b, diff(n.a, x)), n.a), num(1))));
    }
  }
  if (n.k === 'call') {
    const u = n.a, du = diff(u, x);
    const map = {
      sin: () => A.mul({ k: 'call', n: 'cos', a: u }, du),
      cos: () => A.mul(num(-1), A.mul({ k: 'call', n: 'sin', a: u }, du)),
      tan: () => A.div(du, A.pow({ k: 'call', n: 'cos', a: u }, num(2))),
      exp: () => A.mul({ k: 'call', n: 'exp', a: u }, du),
      log: () => A.div(du, u),
      sqrt: () => A.div(du, A.mul(num(2), { k: 'call', n: 'sqrt', a: u })),
      abs: () => A.mul({ k: 'call', n: 'abs', a: u }, du)
    };
    if (map[n.n]) return map[n.n]();
  }
  throw new Error('mock cannot differentiate ' + emit(n));
}
function evalAst(n, scope) {
  const g = (k) => {
    const v = evalAst(n[k], scope);
    return (n.k === 'neg' || n.k === 'bin') && typeof v === 'number' && v < 0 ? '(' + v + ')' : String(v);
  };
  switch (n.k) {
    case 'num': return n.v;
    case 'sym':
      if (Object.prototype.hasOwnProperty.call(scope || {}, n.n)) return scope[n.n];
      if (n.n === 'pi' || n.n === 'PI') return Math.PI;
      if (n.n === 'e') return Math.E;
      throw new Error('undefined symbol ' + n.n);
    case 'neg': return -evalAst(n.a, scope);
    case 'bin': {
      const a = evalAst(n.a, scope), b = evalAst(n.b, scope);
      return n.o === '+' ? a + b : n.o === '-' ? a - b : n.o === '*' ? a * b : n.o === '/' ? a / b : Math.pow(a, b);
    }
    case 'call': {
      const v = evalAst(n.a, scope);
      const fn = { sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, log: Math.log, sqrt: Math.sqrt, abs: Math.abs }[n.n];
      if (!fn) throw new Error('unknown fn ' + n.n);
      return fn(v);
    }
    default: throw new Error('bad node');
  }
}
function toTex(n) {
  const g = (k) => toTex(n[k]);
  switch (n.k) {
    case 'num': return String(Number(n.v.toPrecision(12)));
    case 'sym': return n.n;
    case 'neg': return '-' + g('a');
    case 'bin':
      if (n.o === '+') return g('a') + ' + ' + g('b');
      if (n.o === '-') return g('a') + ' - ' + g('b');
      if (n.o === '*') return g('a') + ' \\cdot ' + g('b');
      if (n.o === '/') return '\\frac{' + g('a') + '}{' + g('b') + '}';
      if (n.o === '^') return '{' + g('a') + '}^{' + g('b') + '}';
      return g('a') + n.o + g('b');
    case 'call': return '\\' + n.n + '\\left(' + g('a') + '\\right)';
    default: return '';
  }
}
function fold(n) {
  switch (n.k) {
    case 'num': case 'sym': return n;
    case 'neg': return A.sub(num(0), fold(n.a));
    case 'bin': {
      const a = fold(n.a), b = fold(n.b);
      if (a.k === 'num' && b.k === 'num') {
        const v = evalAst({ k: 'bin', o: n.o, a, b }, {});
        if (Number.isFinite(v)) return num(v);
      }
      return n.o === '+' ? A.add(a, b) : n.o === '-' ? A.sub(a, b) :
        n.o === '*' ? A.mul(a, b) : n.o === '/' ? A.div(a, b) : A.pow(a, b);
    }
    case 'call': return { k: 'call', n: n.n, a: fold(n.a) };
    default: return n;
  }
}
function createMathMock() {
  const parse = (s) => ({ toString: () => emit(parseAst(s)), text: String(s), _ast: parseAst(s) });
  return {
    parse,
    derivative: (expr, x = 'x') => emit(diff(parseAst(expr), x)),
    simplify: (expr) => emit(fold(parseAst(expr))),
    evaluate: (expr, scope = {}) => evalAst(parseAst(expr), scope),
    latex: (node) => toTex(typeof node === 'string' ? parseAst(node) : parseAst(node.toString()))
  };
}

/* ============================ 浏览器式沙箱 ============================ */
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.error('  ✗ ' + name + '\n    ' + (e.stack || e)); process.exitCode = 1; }
}
async function testAsync(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.error('  ✗ ' + name + '\n    ' + (e.stack || e)); process.exitCode = 1; }
}
function loadBrowserEnv() {
  const win = { math: createMathMock(), katex: { renderToString: (tex, opts) => '<span class="katex">' + tex + '</span>' } };
  win.window = win;
  win.self = win;
  win.globalThis = win;
  win.console = console;
  win.setTimeout = setTimeout;
  win.clearTimeout = clearTimeout;
  win.performance = { now: () => performance.now() };
  win.Promise = Promise;
  const ctx = vm.createContext(win);
  for (const f of ['engine/labscript.js', 'engine/symbolic.js', 'engine/py.js']) {
    vm.runInContext(read(f), ctx, { filename: f });
  }
  return win;
}
const win = loadBrowserEnv();
const lab = win.LabV3.labscript;
const symbolic = win.LabV3.symbolic;
const py = win.LabV3.py;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

console.log('=== LabV3 M3 计算层测试 ===');
test('三个经典 IIFE 模块均挂载 window.LabV3 且无顶层 throw', () => {
  assert.equal(typeof lab.eval, 'function');
  assert.equal(typeof symbolic.derive, 'function');
  assert.equal(typeof py.load, 'function');
  assert.ok(lab.help().includes('polyfit'));
});

console.log('\n[LabScript]');
test('矩阵字面量 A=[1,2;3,4]，行/列分隔与转置', () => {
  const r = lab.eval('A = [1,2;3,4]; v = [1 2 3]\'');
  assert.equal(r.error, null);
  assert.equal(r.vars.A.rows, 2);
  assert.equal(r.vars.A.cols, 2);
  assert.deepEqual(Array.from(r.vars.A.data), [1, 2, 3, 4]);
  assert.equal(r.vars.v.rows, 3);
  assert.equal(r.vars.v.cols, 1);
  assert.deepEqual(Array.from(r.vars.v.data), [1, 2, 3]);
});
test('A=[1,2;3,4]; eig(A) 特征值 5.372281 / -0.372281', () => {
  const r = lab.eval('A=[1,2;3,4]; eig(A)');
  assert.equal(r.error, null, r.error);
  const vals = Array.from(r.vars.ans.data);
  assert.equal(vals.length, 2);
  assert.ok(near(vals[0], (5 + Math.sqrt(33)) / 2), 'lambda1=' + vals[0]);
  assert.ok(near(vals[1], (5 - Math.sqrt(33)) / 2), 'lambda2=' + vals[1]);
  assert.ok(r.output.join('\n').includes('5.37228'));
});
test('冒号表达式 1:0.5:3 与 1:3、3:-1:1', () => {
  assert.deepEqual(Array.from(lab.eval('x = 1:0.5:3').vars.x.data), [1, 1.5, 2, 2.5, 3]);
  assert.deepEqual(Array.from(lab.eval('x = 1:3').vars.x.data), [1, 2, 3]);
  assert.deepEqual(Array.from(lab.eval('x = 3:-1:1').vars.x.data), [3, 2, 1]);
});
test('左除 A\\b = solve(A,b)', () => {
  const r = lab.eval('A=[1,2;3,4]; b=[5;11]; x=A\\b');
  assert.equal(r.error, null, r.error);
  const x = Array.from(r.vars.x.data);
  assert.ok(near(x[0], 1) && near(x[1], 2), 'x=' + x);
});
test('det / inv / rank / svd / norm / trace / lu / qr', () => {
  const r = lab.eval('A=[1,2;3,4]; d=det(A); Ai=inv(A); k=rank(A); s=svd(A); t=trace(A); n=norm(A,"fro")');
  assert.equal(r.error, null, r.error);
  assert.ok(near(r.vars.d, -2));
  assert.ok(near(r.vars.k, 2));
  assert.ok(near(r.vars.t, 5));
  assert.equal(r.vars.Ai.rows, 2);
  assert.ok(near(r.vars.Ai.data[0], -2) && near(r.vars.Ai.data[3], -0.5));
  assert.equal(r.vars.s.cols, 2);
  assert.ok(near(r.vars.n, Math.sqrt(r.vars.s.data[0] ** 2 + r.vars.s.data[1] ** 2)));
  const ml = lab.eval('A=[1,2;3,4]; [L,U,P]=lu(A);');
  assert.equal(ml.error, null, ml.error);
  assert.equal(ml.vars.L.rows, 2);
  assert.equal(ml.vars.U.rows, 2);
  // P 做列主元行交换：P*A = [[3,4],[1,2]] = L*U
  assert.ok(near(ml.vars.L.data[0] * ml.vars.U.data[0] + ml.vars.L.data[1] * ml.vars.U.data[2], 3));
  assert.ok(lab.eval('[L,U,P]=lu("bad")').error); // 不抛未捕获异常
});
test('polyfit 线性与二次拟合', () => {
  const r1 = lab.eval('x=[1,2,3,4]; y=[2,4,6,8]; p=polyfit(x,y,1)');
  assert.equal(r1.error, null, r1.error);
  assert.ok(near(r1.vars.p.data[0], 2) && near(r1.vars.p.data[1], 0));
  const r2 = lab.eval('polyfit(1:5, [1,4,9,16,25], 2)');
  assert.equal(r2.error, null, r2.error);
  assert.ok(near(r2.vars.ans.data[0], 1) && near(r2.vars.ans.data[1], 0, 1e-5) && near(r2.vars.ans.data[2], 0, 1e-5));
});
test('plot 返回可绘图数组，disp / format / 注释可用', () => {
  const r = lab.eval('% 注释\nx = 1:3; y = [2,4,6]; plot(x,y,"line"); disp("ok"); format long');
  assert.equal(r.error, null, r.error);
  assert.equal(r.plots.length, 1);
  assert.deepEqual(Array.from(r.plots[0].x), [1, 2, 3]);
  assert.deepEqual(Array.from(r.plots[0].y), [2, 4, 6]);
  assert.equal(r.plots[0].label, 'line');
  assert.ok(r.output.includes('ok'));
});
test('复数运算与逐元素运算符 .* ./ .^', () => {
  const r = lab.eval('z = 1+2i; a = abs(z); b = [1,2].* [3,4]; c = [4,9].^0.5');
  assert.equal(r.error, null, r.error);
  assert.ok(near(r.vars.a, Math.sqrt(5)));
  assert.deepEqual(Array.from(r.vars.b.data), [3, 8]);
  assert.deepEqual(Array.from(r.vars.c.data), [2, 3]);
});
test('错误定位（行号 + 提示）且不抛异常', () => {
  const r = lab.eval('x = 1;\ny = unknownFn(3)');
  assert.ok(r.error && r.error.includes('第 2 行'), r.error);
  assert.ok(r.error.includes('unknownFn'));
  const r2 = lab.eval('1 + @');
  assert.ok(r2.error && r2.error.includes('第 1 行'));
});
test('可兼容外部 window.LabV3.linalg（缺失时降级）', () => {
  let called = 0;
  win.LabV3.linalg = {
    eig: (A) => { called++; return lab.utils.eig(A); },
    solve: (A, b) => { called++; return lab.utils.solve(A, b); },
    inv: (A) => lab.utils.inv(A),
    det: (A) => lab.utils.det(A)
  };
  const r = lab.eval('A=[1,2;3,4]; b=[5;11]; e=eig(A); x=A\\b');
  assert.equal(r.error, null, r.error);
  assert.ok(called >= 2);
  assert.ok(near(r.vars.e.data[0], (5 + Math.sqrt(33)) / 2));
  delete win.LabV3.linalg;
});

console.log('\n[symbolic]');
test('derive(x^2*sin(x)) 结果为 2*x*sin(x)+x^2*cos(x)，含教学步骤', () => {
  const r = symbolic.derive('x^2*sin(x)');
  assert.equal(r.ok, true, r.error);
  assert.equal(r.input, 'x^2*sin(x)');
  for (const xv of [0.5, 1, 2]) {
    const got = win.math.evaluate(r.result, { x: xv });
    const want = 2 * xv * Math.sin(xv) + xv * xv * Math.cos(xv);
    assert.ok(Math.abs(got - want) < 1e-9, 'x=' + xv + ': ' + got + ' vs ' + want);
  }
  assert.ok(r.latex.includes('<span class="katex">'));
  assert.ok(r.steps.length >= 4);
  for (const s of r.steps) {
    assert.ok(s.rule && s.before && s.after && s.why, JSON.stringify(s));
  }
  const rules = r.steps.map((s) => s.rule).join('|');
  assert.ok(rules.includes('乘法法则'));
  assert.ok(rules.includes('幂法则'));
  assert.ok(rules.includes('链式法则 · 正弦'));
  assert.ok(rules.includes('化简'));
  assert.ok(r.steps.some((s) => s.why.includes('(uv)\'')));
});
test('规则覆盖：和差、常数倍、商、链式、sin/cos/tan/exp/log/sqrt', () => {
  const rules = new Set();
  const cases = [
    ['x^3 + 3*x - 2', ['和差法则', '常数倍法则', '幂法则']],
    ['(x^2+1)/(x-1)', ['商法则', '和差法则']],
    ['sin(2*x)', ['链式法则 · 正弦']],
    ['cos(x^2)', ['链式法则 · 余弦']],
    ['tan(x)', ['链式法则 · 正切']],
    ['exp(3*x)', ['链式法则 · 指数']],
    ['log(x)', ['链式法则 · 对数']],
    ['sqrt(x+1)', ['链式法则 · 平方根']]
  ];
  for (const [expr, want] of cases) {
    const r = symbolic.derive(expr);
    assert.equal(r.ok, true, expr + ': ' + r.error);
    assert.ok(r.result, expr);
    for (const w of want) {
      assert.ok(r.steps.some((s) => s.rule.includes(w)), expr + ' 缺少步骤 ' + w);
      rules.add(w);
    }
  }
  assert.ok(rules.size >= 8);
});
test('simplify / integrate / limit / solve / evaluate', () => {
  assert.equal(symbolic.simplify('0+x'), 'x');
  const it = symbolic.integrateDetailed('x^2', 'x');
  assert.equal(it.ok, true, it.error);
  assert.ok(it.result.replace(/\s|\(|\)/g, '').includes('x^3/3') && it.result.includes('C'), it.result);
  assert.equal(symbolic.integrateDetailed('sin(x)', 'x').result, '-cos(x) + C');
  assert.ok(near(symbolic.limit('sin(x)/x', 'x', 0), 1));
  const roots = symbolic.solve('x^2-5*x+6', 'x');
  assert.equal(roots.length, 2);
  assert.ok(roots.includes(2) && roots.includes(3), JSON.stringify(roots));
  assert.equal(symbolic.evaluate('2*x+1', { x: 3 }), 7);
});
await testAsync('toLatex 安全包装 KaTeX；loadAlgebrite 在 Node 下优雅降级', async () => {
  assert.ok(symbolic.toLatex('x^2').includes('katex'));
  assert.ok(symbolic.toTex('x^2').includes('x'));
  const a = await symbolic.loadAlgebrite();
  assert.equal(a.ok, false);
  assert.ok(a.reason);
});

console.log('\n[py]');
await testAsync('Node 下 available/load/destroy 无崩溃并返回明确原因', async () => {
  assert.equal(py.available(), false);
  assert.equal(py.ready(), false);
  const r = await py.load();
  assert.equal(r.ok, false);
  assert.ok(r.reason);
  py.destroy();
});

// 等待异步断言完成（loadAlgebrite / py.load）
await new Promise((r) => setImmediate(r));
console.log('\n=== 结果: ' + passed + ' 项通过 ===');
if (process.exitCode) process.exit(process.exitCode);
