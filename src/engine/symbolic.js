/* LabV3 · symbolic — 符号推导与教学步骤（math.js + 可选 Algebrite + KaTeX 桥）
 * 经典 IIFE / 无顶层 throw / 无加载期网络请求
 * 挂载 window.LabV3.symbolic
 */
(function (root) {
  'use strict';
  var NS = (root.LabV3 = root.LabV3 || {});
  var ALGEBRITE_LOCAL = 'assets/engine/algebrite.bundle-for-browser.js';
  var ALGEBRITE_CDN = 'https://cdn.jsdelivr.net/npm/algebrite@1.4.0/dist/algebrite.bundle-for-browser.js';

  function mathApi() { return root.math || null; }
  function katexApi() { return root.katex || null; }
  function algebriteApi() { return root.Algebrite || (root.LabV3 && root.LabV3.Algebrite) || null; }
  function str(v) {
    if (v === undefined || v === null) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'object' && typeof v.toString === 'function') {
      try { return v.toString(); } catch (e) { return ''; }
    }
    return String(v);
  }
  function cleanExpr(s) {
    return String(s || '').replace(/\s+/g, '').replace(/\*\*/g, '^').replace(/[×·]/g, '*').replace(/÷/g, '/');
  }
  function addImplicitMul(s) {
    // 2x -> 2*x, (x+1)(x-1) -> (x+1)*(x-1)，保留 sin(x) 等函数名
    try {
      var raw = rawTokens(String(s || '').replace(/\s+/g, ''));
      var out = [];
      for (var i = 0; i < raw.length; i++) {
        var t = raw[i], p = out[out.length - 1];
        if (p && (p.t === 'num' || p.t === 'sym' || p.t === ')') &&
            (t.t === 'num' || t.t === 'sym' || t.t === '(') &&
            !(p.t === 'sym' && FUNCS.indexOf(p.v) !== -1 && t.t === '(')) {
          out.push({ t: '*' });
        }
        out.push(t);
      }
      return out.map(function (tk) { return tk.t === 'num' ? String(tk.v) : tk.v; }).join('');
    } catch (e) { return String(s || ''); }
  }
  function normMath(s) {
    var m = mathApi();
    if (m && typeof m.parse === 'function') {
      try { return str(m.parse(String(s))); } catch (e) { /* 使用原文 */ }
    }
    return String(s);
  }
  function simplifyText(s) {
    var m = mathApi();
    if (m && typeof m.simplify === 'function') {
      try { return str(m.simplify(String(s))); } catch (e) { /* 保留未化简形式 */ }
    }
    return String(s);
  }
  function latexFromMath(s) {
    var m = mathApi();
    if (m && typeof m.latex === 'function') {
      try {
        var node = typeof m.parse === 'function' ? m.parse(String(s)) : String(s);
        var tex = str(m.latex(node));
        if (tex) return tex;
      } catch (e) { /* 降级 */ }
    }
    return '\\text{' + String(s).replace(/[{}#$%&_]/g, '\\$&') + '}';
  }
  /** 将表达式转为 LaTeX；若有 KaTeX 则返回其渲染 HTML，否则返回纯 LaTeX */
  function toLatex(expr) {
    var tex = latexFromMath(expr);
    var k = katexApi();
    if (k && typeof k.renderToString === 'function') {
      try { return k.renderToString(tex, { throwOnError: false, displayMode: false }); }
      catch (e) { return tex; }
    }
    return tex;
  }
  function toTex(expr) { return latexFromMath(expr); }

  /* ============================ 轻量表达式 AST（步骤化用，零依赖） ============================ */
  var FUNCS = ['sin', 'cos', 'tan', 'exp', 'log', 'sqrt', 'abs', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'ln'];
  function rawTokens(s) {
    var out = [], i = 0;
    while (i < s.length) {
      var ch = s[i];
      if (/[0-9.]/.test(ch)) {
        var m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
        out.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        var j = i;
        while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
        out.push({ t: 'sym', v: s.slice(i, j) }); i = j; continue;
      }
      if ('+-*/^(),'.indexOf(ch) !== -1) { out.push({ t: ch }); i++; continue; }
      throw new Error('无法解析字符 "' + ch + '"');
    }
    return out;
  }
  function tokenizeExpr(src) {
    var raw = rawTokens(String(src || '').replace(/\s+/g, '')), out = [];
    for (var i = 0; i < raw.length; i++) {
      var t = raw[i], p = out[out.length - 1];
      if (p && (p.t === 'num' || p.t === 'sym' || p.t === ')') &&
          (t.t === 'num' || t.t === 'sym' || t.t === '(') &&
          !(p.t === 'sym' && FUNCS.indexOf(p.v) !== -1 && t.t === '(')) {
        out.push({ t: '*' });
      }
      out.push(t);
    }
    out.push({ t: 'end' });
    return out;
  }
  function parseExpr(src) {
    var toks = tokenizeExpr(cleanExpr(src)), pos = 0;
    function peek() { return toks[pos]; }
    function eat(t) { if (peek().t !== t) throw new Error('期望 "' + t + '"'); return toks[pos++]; }
    function parseAdd() {
      var n = parseMul();
      while (peek().t === '+' || peek().t === '-') {
        var op = toks[pos++].t;
        n = { type: 'bin', op: op, a: n, b: parseMul() };
      }
      return n;
    }
    function parseMul() {
      var n = parsePow();
      while (peek().t === '*' || peek().t === '/') {
        var op = toks[pos++].t;
        n = { type: 'bin', op: op, a: n, b: parsePow() };
      }
      return n;
    }
    function parsePow() {
      var n = parseUnary();
      if (peek().t === '^') { pos++; return { type: 'bin', op: '^', a: n, b: parsePow() }; }
      return n;
    }
    function parseUnary() {
      if (peek().t === '-') { pos++; return { type: 'neg', a: parseUnary() }; }
      if (peek().t === '+') { pos++; return parseUnary(); }
      return parsePrimary();
    }
    function parsePrimary() {
      var t = peek();
      if (t.t === 'num') { pos++; return { type: 'num', value: t.v }; }
      if (t.t === 'sym') {
        pos++;
        if (peek().t === '(' && FUNCS.indexOf(t.v) !== -1) {
          eat('(');
          var args = [parseAdd()];
          while (peek().t === ',') { pos++; args.push(parseAdd()); }
          eat(')');
          return { type: 'call', name: t.v === 'ln' ? 'log' : t.v, a: args[0], args: args };
        }
        return { type: 'sym', name: t.v };
      }
      if (t.t === '(') { pos++; var e = parseAdd(); eat(')'); return e; }
      throw new Error('表达式语法错误：' + t.t);
    }
    var ast = parseAdd();
    if (peek().t !== 'end') throw new Error('表达式末尾存在多余符号 "' + peek().t + '"');
    return ast;
  }
  function nodeStr(n) {
    switch (n.type) {
      case 'num': return String(n.value);
      case 'sym': return n.name;
      case 'neg': return '-' + wrap(n.a);
      case 'bin': return wrap(n.a) + n.op + wrap(n.b);
      case 'call': return n.name + '(' + n.args.map(nodeStr).join(', ') + ')';
      default: return '';
    }
  }
  function wrap(n) {
    var s = nodeStr(n);
    if (n.type === 'bin' || n.type === 'neg') return '(' + s + ')';
    return s;
  }
  function hasVar(n, x) {
    if (!n) return false;
    if (n.type === 'sym') return n.name === x;
    if (n.type === 'num') return false;
    if (n.type === 'neg') return hasVar(n.a, x);
    if (n.type === 'bin') return hasVar(n.a, x) || hasVar(n.b, x);
    if (n.type === 'call') return n.args.some(function (a) { return hasVar(a, x); });
    return false;
  }
  function isConst(n, x, val) { return !hasVar(n, x) && (val === undefined || Number(nodeStr(n)) === val); }

  /* ============================ 步骤化求导 ============================ */
  var RULES = {
    sin: { rule: '链式法则 · 正弦', why: '链式法则与正弦导数：(sin u)\' = cos(u)·u\'', apply: function (u, du) { return 'cos(' + nodeStr(u) + ')*(' + du + ')'; } },
    cos: { rule: '链式法则 · 余弦', why: '链式法则与余弦导数：(cos u)\' = -sin(u)·u\'', apply: function (u, du) { return '-sin(' + nodeStr(u) + ')*(' + du + ')'; } },
    tan: { rule: '链式法则 · 正切', why: '链式法则与正切导数：(tan u)\' = u\'/cos(u)^2', apply: function (u, du) { return '(' + du + ')/cos(' + nodeStr(u) + ')^2'; } },
    exp: { rule: '链式法则 · 指数', why: '链式法则与指数导数：(e^u)\' = e^u·u\'', apply: function (u, du) { return 'exp(' + nodeStr(u) + ')*(' + du + ')'; } },
    log: { rule: '链式法则 · 对数', why: '链式法则与自然对数导数：(ln u)\' = u\'/u', apply: function (u, du) { return '(' + du + ')/(' + nodeStr(u) + ')'; } },
    sqrt: { rule: '链式法则 · 平方根', why: '链式法则与幂法则：(√u)\' = u\'/(2√u)', apply: function (u, du) { return '(' + du + ')/(2*sqrt(' + nodeStr(u) + '))'; } },
    abs: { rule: '链式法则 · 绝对值', why: '绝对值导数：(|u|)\' = sign(u)·u\'（u≠0）', apply: function (u, du) { return 'sign(' + nodeStr(u) + ')*(' + du + ')'; } }
  };

  function diffSteps(ast, x) {
    var steps = [];
    function dx(n) {
      var before = 'd/dx [' + nodeStr(n) + ']';
      if (n.type === 'num' || (n.type === 'sym' && n.name !== x)) {
        steps.push({ rule: '常数法则', before: before, after: '0', why: '常数的导数为 0：(c)\' = 0' });
        return '0';
      }
      if (n.type === 'sym' && n.name === x) {
        steps.push({ rule: '自变量法则', before: before, after: '1', why: '对自变量本身求导：(x)\' = 1' });
        return '1';
      }
      if (n.type === 'neg') {
        var d1 = dx(n.a);
        steps.push({ rule: '和差法则 · 负号', before: before, after: '-(' + d1 + ')', why: '常数倍法则取 c = -1：(-u)\' = -u\'' });
        return '-(' + d1 + ')';
      }
      if (n.type === 'bin') {
        if (n.op === '+' || n.op === '-') {
          var da = dx(n.a), db = dx(n.b);
          var out = '(' + da + ')' + n.op + '(' + db + ')';
          steps.push({ rule: '和差法则', before: before, after: out, why: '和差法则：(u ' + n.op + ' v)\' = u\' ' + n.op + ' v\'' });
          return out;
        }
        if (n.op === '*') {
          var cu = !hasVar(n.a, x), cv = !hasVar(n.b, x);
          if (cu || cv) {
            var cn = cu ? n.a : n.b, dn = cu ? n.b : n.a;
            var dd = dx(dn);
            var out2 = '(' + nodeStr(cn) + ')*(' + dd + ')';
            steps.push({ rule: '常数倍法则', before: before, after: out2, why: '常数可以提到导数外：(cu)\' = c·u\'' });
            return out2;
          }
          var dA = dx(n.a), dB = dx(n.b);
          var out3 = '(' + dA + ')*' + wrap(n.b) + '+' + wrap(n.a) + '*(' + dB + ')';
          steps.push({ rule: '乘法法则', before: before, after: out3, why: '乘法法则：(uv)\' = u\'v + uv\'' });
          return out3;
        }
        if (n.op === '/') {
          if (!hasVar(n.b, x)) {
            var dc = dx(n.a);
            var out4 = '(' + dc + ')/(' + nodeStr(n.b) + ')';
            steps.push({ rule: '常数倍法则', before: before, after: out4, why: '除以常数等于乘以其倒数：(u/c)\' = u\'/c' });
            return out4;
          }
          var dN = dx(n.a), dD = dx(n.b);
          var out5 = '((' + dN + ')*' + wrap(n.b) + '-' + wrap(n.a) + '*(' + dD + '))/(' + wrap(n.b) + ')^2';
          steps.push({ rule: '商法则', before: before, after: out5, why: '商法则：(u/v)\' = (u\'v - uv\') / v²' });
          return out5;
        }
        if (n.op === '^') {
          var base = n.a, expn = n.b;
          if (!hasVar(expn, x)) {
            var db2 = dx(base);
            var out6 = wrap(expn) + '*' + wrap(base) + '^(' + nodeStr(expn) + '-1)*(' + db2 + ')';
            steps.push({ rule: '幂法则 + 链式法则', before: before, after: out6, why: '幂法则与链式法则：(u^n)\' = n·u^(n-1)·u\'' });
            return out6;
          }
          if (!hasVar(base, x)) {
            var de = dx(expn);
            var out7 = wrap(base) + '^' + wrap(expn) + '*log(' + nodeStr(base) + ')*(' + de + ')';
            steps.push({ rule: '指数法则 + 链式法则', before: before, after: out7, why: '一般指数求导：(a^u)\' = a^u·ln(a)·u\'' });
            return out7;
          }
          var db3 = dx(base), de3 = dx(expn);
          var out8 = wrap(base) + '^' + wrap(expn) + '*((' + de3 + ')*log(' + nodeStr(base) + ')+' + wrap(expn) + '*(' + db3 + ')/' + wrap(base) + ')';
          steps.push({ rule: '对数微分法', before: before, after: out8, why: '对数微分：(u^v)\' = u^v·(v\'·ln u + v·u\'/u)' });
          return out8;
        }
      }
      if (n.type === 'call') {
        var r = RULES[n.name];
        if (r && n.args.length === 1) {
          var du2 = dx(n.a);
          var out9 = r.apply(n.a, du2);
          steps.push({ rule: r.rule, before: before, after: out9, why: r.why });
          return out9;
        }
        throw new Error('暂不支持函数 "' + n.name + '" 的步骤化求导');
      }
      throw new Error('暂不支持该表达式结构的步骤化求导');
    }
    try {
      var raw = dx(ast);
      return { ok: true, raw: raw, steps: steps };
    } catch (e) {
      return { ok: false, error: e.message, steps: steps };
    }
  }

  function derive(expr, x) {
    var xv = x || 'x';
    var input = str(expr);
    var fail = function (msg) {
      return { input: input, result: '', latex: '', steps: [], ok: false, error: msg };
    };
    try {
      var m = mathApi();
      if (!m || typeof m.derivative !== 'function') return fail('window.math 未加载，无法进行符号求导');
      var ast = parseExpr(input);
      var res = str(m.derivative(input, xv));
      var st = diffSteps(ast, xv);
      var steps = st.steps.slice();
      if (st.ok) {
        steps.push({
          rule: '化简',
          before: st.raw,
          after: res,
          why: '代入各基本导数并合并同类项，得到最终导函数'
        });
      } else {
        steps.push({
          rule: '符号引擎直接求导',
          before: 'd/' + xv + ' [' + input + ']',
          after: res,
          why: '该表达式超出分步规则库范围，由 math.js 符号引擎直接给出结果'
        });
      }
      return {
        input: input,
        result: res,
        latex: toLatex(res),
        tex: latexFromMath(res),
        steps: steps,
        ok: true,
        error: null
      };
    } catch (e) {
      return fail((e && e.message) || String(e));
    }
  }

  /* ============================ Algebrite 懒载 ============================ */
  var algebritePromise = null;
  function loadScript(src, timeoutMs) {
    return new Promise(function (resolve) {
      if (typeof document === 'undefined' || !document.createElement) {
        resolve({ ok: false, reason: '当前环境无 DOM，无法动态加载脚本' });
        return;
      }
      var el = document.createElement('script');
      var done = false, timer = setTimeout(function () {
        if (done) return;
        done = true;
        el.onerror = el.onload = null;
        if (el.parentNode) el.parentNode.removeChild(el);
        resolve({ ok: false, reason: '加载超时: ' + src });
      }, timeoutMs || 10000);
      el.src = src;
      el.async = true;
      el.onload = function () {
        if (done) return;
        done = true; clearTimeout(timer);
        resolve(algebriteApi() ? { ok: true, source: src } : { ok: false, reason: '脚本已加载但未暴露 Algebrite' });
      };
      el.onerror = function () {
        if (done) return;
        done = true; clearTimeout(timer);
        if (el.parentNode) el.parentNode.removeChild(el);
        resolve({ ok: false, reason: '无法加载: ' + src });
      };
      (document.head || document.body || document.documentElement).appendChild(el);
    });
  }
  function localUrl() {
    var base = ALGEBRITE_LOCAL;
    try {
      if (typeof document !== 'undefined' && document.baseURI) {
        base = new URL(ALGEBRITE_LOCAL, document.baseURI).href;
      } else if (typeof location !== 'undefined' && location.href) {
        base = new URL(ALGEBRITE_LOCAL, location.href).href;
      }
    } catch (e) { /* 使用相对路径 */ }
    // 分享码门控：同源静态资源需透传 query
    try {
      if (typeof location !== 'undefined' && location.search && /sharecode=/.test(location.search)) {
        base += (base.indexOf('?') >= 0 ? '&' : '?') + location.search.replace(/^\?/, '');
      }
    } catch (e2) { /* 透传失败则原样返回 */ }
    return base;
  }
  function loadAlgebrite() {
    if (algebriteApi()) return Promise.resolve({ ok: true, source: 'existing' });
    if (algebritePromise) return algebritePromise;
    algebritePromise = loadScript(localUrl(), 8000).then(function (r) {
      if (r.ok) return r;
      return loadScript(ALGEBRITE_CDN, 12000);
    }).then(function (r) {
      if (!r.ok && algebriteApi()) return { ok: true, source: 'existing' };
      return r;
    }).catch(function (e) {
      return { ok: false, reason: (e && e.message) || String(e) };
    });
    return algebritePromise;
  }
  function algebriteRun(cmd) {
    var A = algebriteApi();
    if (!A || typeof A.run !== 'function') return null;
    try { return str(A.run(cmd)).replace(/\n+$/, '').trim(); }
    catch (e) { return null; }
  }

  /* ============================ 内置规则积分（离线降级） ============================ */
  function integrateBuiltin(ast, x) {
    function anti(n) {
      if (n.type === 'num' || (n.type === 'sym' && n.name !== x)) return '(' + nodeStr(n) + ')*' + x;
      if (n.type === 'sym' && n.name === x) return x + '^2/2';
      if (n.type === 'neg') return '-(' + anti(n.a) + ')';
      if (n.type === 'bin') {
        if (n.op === '+' || n.op === '-') return '(' + anti(n.a) + ')' + n.op + '(' + anti(n.b) + ')';
        if (n.op === '*') {
          if (!hasVar(n.a, x)) return '(' + nodeStr(n.a) + ')*(' + anti(n.b) + ')';
          if (!hasVar(n.b, x)) return '(' + nodeStr(n.b) + ')*(' + anti(n.a) + ')';
          return null;
        }
        if (n.op === '/') {
          if (!hasVar(n.b, x)) return '(' + anti(n.a) + ')/(' + nodeStr(n.b) + ')';
          if (n.type === 'bin' && n.b.type === 'sym' && n.b.name === x && !hasVar(n.a, x)) {
            return '(' + nodeStr(n.a) + ')*log(abs(' + x + '))';
          }
          return null;
        }
        if (n.op === '^') {
          var e = n.b;
          if (!hasVar(e, x)) {
            var p = Number(nodeStr(e));
            if (isFinite(p)) {
              if (Math.abs(p + 1) < 1e-12) return 'log(abs(' + x + '))';
              if (hasVar(n.a, x) && n.a.type === 'sym' && n.a.name === x) {
                return x + '^(' + (p + 1) + ')/(' + (p + 1) + ')';
              }
            }
          }
          return null;
        }
      }
      if (n.type === 'call') {
        var u = n.a;
        if (n.name === 'exp' && u.type === 'bin' && u.op === '*' && !hasVar(u.a, x) && u.b.name === x) {
          return 'exp(' + nodeStr(u) + ')/(' + nodeStr(u.a) + ')';
        }
        if (n.name === 'sin' && u.type === 'sym' && u.name === x) return '-cos(' + x + ')';
        if (n.name === 'cos' && u.type === 'sym' && u.name === x) return 'sin(' + x + ')';
      }
      return null;
    }
    var r = anti(ast);
    return r === null ? null : simplifyText(r) + ' + C';
  }
  function integrateDetailed(expr, x) {
    var xv = x || 'x', input = str(expr);
    var m = mathApi();
    if (m && typeof m.integrate === 'function') {
      try {
        var r0 = str(m.integrate(input, xv));
        if (r0) return { ok: true, result: r0, latex: toLatex(r0), tex: latexFromMath(r0), method: 'math.js', error: null };
      } catch (e) { /* 继续 */ }
    }
    var A = algebriteApi();
    if (A) {
      var r1 = algebriteRun('integrate(' + addImplicitMul(cleanExpr(input)) + ', ' + xv + ')');
      if (r1 && !/^0$|error|undefined|integrate\(/i.test(r1)) {
        if (!/\+ *C\b/.test(r1) && !/^C$/.test(r1)) r1 += ' + C';
        return { ok: true, result: r1, latex: toLatex(r1), tex: latexFromMath(r1), method: 'Algebrite', error: null };
      }
    }
    try {
      var r2 = integrateBuiltin(parseExpr(input), xv);
      if (r2) return { ok: true, result: r2, latex: toLatex(r2), tex: latexFromMath(r2), method: 'builtin', error: null };
    } catch (e) { /* 降级 */ }
    loadAlgebrite(); // 异步预载，绝不阻塞
    return { ok: false, result: '', latex: '', tex: '', method: '', error: '无法求精确不定积分（已异步尝试加载 Algebrite）' };
  }
  function integrate(expr, x) {
    var r = integrateDetailed(expr, x);
    return r.ok ? r.result : null;
  }
  function integrateAsync(expr, x) {
    return loadAlgebrite().then(function () { return integrateDetailed(expr, x); });
  }

  /* ============================ 其它符号运算 ============================ */
  function simplifyDetailed(expr) {
    var input = str(expr), m = mathApi();
    if (m && typeof m.simplify === 'function') {
      try {
        var r = str(m.simplify(input));
        return { ok: true, result: r, latex: toLatex(r), tex: latexFromMath(r), error: null };
      } catch (e) {
        return { ok: false, result: '', latex: '', tex: '', error: (e && e.message) || String(e) };
      }
    }
    return { ok: false, result: '', latex: '', tex: '', error: 'window.math 未加载' };
  }
  function simplify(expr) { var r = simplifyDetailed(expr); return r.ok ? r.result : null; }

  function numericEval(expr, scope) {
    var m = mathApi();
    if (m && typeof m.evaluate === 'function') {
      try { return m.evaluate(String(expr), scope || {}); } catch (e) { return NaN; }
    }
    return NaN;
  }
  function evaluateDetailed(expr, scope) {
    var input = str(expr), m = mathApi();
    if (!m || typeof m.evaluate !== 'function') return { ok: false, result: null, latex: '', error: 'window.math 未加载' };
    try {
      var v = m.evaluate(input, scope || {});
      return { ok: true, result: v, latex: toLatex(str(v)), tex: latexFromMath(str(v)), error: null };
    } catch (e) {
      return { ok: false, result: null, latex: '', error: (e && e.message) || String(e) };
    }
  }
  function evaluate(expr, scope) {
    var r = evaluateDetailed(expr, scope);
    return r.ok ? r.result : null;
  }

  function tidyNumber(v) {
    if (typeof v !== 'number') return v;
    if (Number.isNaN(v)) return NaN;
    if (!isFinite(v)) return v;
    if (Math.abs(v) < 1e-10) return 0;
    if (Math.abs(v - Math.round(v)) < 1e-8) return Math.round(v);
    return Number(v.toPrecision(10));
  }
  function limitDetailed(expr, x, a) {
    var xv = x || 'x', input = str(expr);
    var at = a === 'inf' || a === '+Inf' || a === Infinity ? Infinity :
      (a === '-inf' || a === '-Infinity' || a === -Infinity ? -Infinity : Number(a));
    var scope = {};
    function val(t) {
      scope[xv] = t;
      var v = numericEval(input, scope);
      return typeof v === 'number' ? v : Number(v);
    }
    var samples;
    if (!isFinite(at)) {
      var dir = at > 0 ? 1 : -1;
      samples = [1e2, 1e3, 1e4, 1e5, 1e6, 1e7].map(function (k) { return val(dir * k); });
    } else {
      samples = [];
      for (var k = 3; k <= 9; k++) {
        var h = Math.pow(10, -k);
        samples.push(val(at - h), val(at + h));
      }
    }
    var finite = samples.filter(function (v) { return isFinite(v); });
    if (finite.length < 3) {
      return { ok: false, result: null, latex: '', error: '极限不存在或发散' };
    }
    var last = finite.slice(-4);
    var spread = Math.max.apply(null, last) - Math.min.apply(null, last);
    var scale = Math.max(1, Math.max.apply(null, last.map(Math.abs)));
    if (spread > 1e-3 * scale) {
      var growing = Math.abs(last[last.length - 1]) > Math.abs(last[0]) * 2;
      if (growing) {
        var inf = last[last.length - 1] > 0 ? Infinity : -Infinity;
        return { ok: true, result: inf, latex: inf > 0 ? '+\\infty' : '-\\infty', tex: inf > 0 ? '+\\infty' : '-\\infty', error: null };
      }
      return { ok: false, result: null, latex: '', error: '极限不存在（左右极限或序列未收敛）' };
    }
    var avg = last.reduce(function (s, v) { return s + v; }, 0) / last.length;
    var res = tidyNumber(avg);
    return { ok: true, result: res, latex: toLatex(String(res)), tex: latexFromMath(String(res)), error: null };
  }
  function limit(expr, x, a) { var r = limitDetailed(expr, x, a); return r.ok ? r.result : null; }

  // 多项式系数（降幂），用于 solve 降级
  function polyCoeffs(ast, x) {
    function collect(node, coeffs) {
      if (node.type === 'num') { coeffs[0] = (coeffs[0] || 0) + node.value; return true; }
      if (node.type === 'sym') {
        if (node.name !== x) return false;
        coeffs[1] = (coeffs[1] || 0) + 1; return true;
      }
      if (node.type === 'neg') return collectNeg(node.a, coeffs);
      if (node.type === 'bin') {
        if (node.op === '+' || node.op === '-') {
          if (!collect(node.a, coeffs)) return false;
          return node.op === '-' ? collectNeg(node.b, coeffs) : collect(node.b, coeffs);
        }
        if (node.op === '*') return collectMul(node.a, node.b, coeffs);
        if (node.op === '/') {
          if (hasVar(node.b, x)) return false;
          var d = Number(nodeStr(node.b)), sub = [];
          if (!collect(node.a, sub) || !isFinite(d) || d === 0) return false;
          for (var i = 0; i < sub.length; i++) coeffs[i] = (coeffs[i] || 0) + sub[i] / d;
          return true;
        }
        if (node.op === '^') {
          var p = Number(nodeStr(node.b));
          if (!isFinite(p) || p < 0 || p !== Math.round(p) || p > 12) return false;
          if (node.a.type !== 'sym' || node.a.name !== x) return false;
          coeffs[p] = (coeffs[p] || 0) + 1;
          return true;
        }
      }
      return false;
    }
    function collectNeg(node, coeffs) {
      var sub = [];
      if (!collect(node, sub)) return false;
      for (var i = 0; i < sub.length; i++) coeffs[i] = (coeffs[i] || 0) - sub[i];
      return true;
    }
    function collectMul(a, b, coeffs) {
      var ca = [], cb = [];
      if (!collect(a, ca) || !collect(b, cb)) return false;
      for (var i = 0; i < ca.length; i++) for (var j = 0; j < cb.length; j++)
        coeffs[i + j] = (coeffs[i + j] || 0) + ca[i] * cb[j];
      return true;
    }
    var c = [];
    if (!collect(ast, c)) return null;
    var deg = c.length - 1;
    while (deg > 0 && Math.abs(c[deg] || 0) < 1e-12) deg--;
    var out = new Array(deg + 1); // 降幂：最高次系数在前
    for (var k = 0; k <= deg; k++) out[deg - k] = c[k] || 0;
    return out;
  }
  function complexStr(z) {
    if (Math.abs(z.im) < 1e-9 * Math.max(1, Math.abs(z.re))) return tidyNumber(z.re);
    return { re: tidyNumber(z.re), im: tidyNumber(z.im), isComplex: true };
  }
  function polyRoots(coeffs) {
    // Durand-Kerner 求根（降幂系数，首项非零）
    var n = coeffs.length - 1;
    if (n <= 0) return [];
    var lead = coeffs[0];
    var c = coeffs.map(function (v) { return v / lead; });
    var scale = Math.max(1, Math.max.apply(null, c.map(Math.abs)));
    function evalP(z) {
      var acc = { re: 0, im: 0 };
      for (var i = 0; i < c.length; i++) {
        acc = { re: acc.re * z.re - acc.im * z.im + c[i], im: acc.re * z.im + acc.im * z.re };
      }
      return acc;
    }
    function sub(a, b) { return { re: a.re - b.re, im: a.im - b.im }; }
    function mul(a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }; }
    function div(a, b) {
      var d = b.re * b.re + b.im * b.im;
      return d < 1e-300 ? { re: 0, im: 0 } : { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
    }
    var roots = [];
    for (var k = 0; k < n; k++) roots.push({ re: scale * Math.cos(2 * Math.PI * k / n + 0.3), im: scale * Math.sin(2 * Math.PI * k / n + 0.3) });
    for (var it = 0; it < 400; it++) {
      var next = [], maxStep = 0;
      for (var i2 = 0; i2 < n; i2++) {
        var den = { re: 1, im: 0 }, p = evalP(roots[i2]);
        for (var j = 0; j < n; j++) if (i2 !== j) den = mul(den, sub(roots[i2], roots[j]));
        var step = div(p, den);
        next.push(sub(roots[i2], step));
        maxStep = Math.max(maxStep, Math.hypot(step.re, step.im));
      }
      roots = next;
      if (maxStep < 1e-11 * scale) break;
    }
    return roots.map(complexStr);
  }
  function solveDetailed(expr, x) {
    var xv = x || 'x', input = str(expr);
    var m = mathApi();
    if (m && typeof m.solve === 'function') {
      try {
        var r0 = m.solve(input, xv);
        var arr0 = (Array.isArray(r0) ? r0 : [r0]).map(function (v) { return typeof v === 'number' ? tidyNumber(v) : str(v); });
        return { ok: true, roots: arr0, result: arr0.join(', '), latex: toLatex(arr0.join(', ')), method: 'math.js', error: null };
      } catch (e) { /* 继续 */ }
    }
    var A = algebriteApi();
    if (A) {
      var r1 = algebriteRun('roots(' + addImplicitMul(cleanExpr(input)) + ', ' + xv + ')');
      if (r1 && !/error|undefined/i.test(r1)) {
        var parts1 = r1.replace(/^\[|\]$/g, '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        if (parts1.length) {
          return { ok: true, roots: parts1, result: parts1.join(', '), latex: toLatex(parts1.join(', ')), method: 'Algebrite', error: null };
        }
      }
    }
    try {
      var coeffs = polyCoeffs(parseExpr(input), xv);
      if (coeffs && coeffs.length > 1) {
        var roots = polyRoots(coeffs);
        var txt = roots.map(function (r) { return typeof r === 'number' ? String(r) : '(' + r.re + ' + ' + r.im + 'i)'; }).join(', ');
        return { ok: true, roots: roots, result: txt, latex: toLatex(txt), method: 'builtin', error: null };
      }
    } catch (e) { /* 数值扫描降级 */ }
    // 非多项式：在 [-30,30] 扫描变号区间并用二分法求实根
    var scope = {}, found = [];
    function f(t) { scope[xv] = t; var v = numericEval(input, scope); return typeof v === 'number' ? v : Number(v); }
    var prevX = -30, prevY = f(prevX);
    for (var s = -29.9; s <= 30; s += 0.1) {
      var y = f(s);
      if (isFinite(prevY) && isFinite(y) && prevY * y < 0) {
        var lo = prevX, hi = s, flo = prevY;
        for (var k = 0; k < 60; k++) {
          var mid = (lo + hi) / 2, fm = f(mid);
          if (flo * fm <= 0) hi = mid; else { lo = mid; flo = fm; }
        }
        found.push(tidyNumber((lo + hi) / 2));
      }
      prevX = s; prevY = y;
    }
    if (found.length) {
      return { ok: true, roots: found, result: found.join(', '), latex: toLatex(found.join(', ')), method: 'numeric', error: null };
    }
    loadAlgebrite();
    return { ok: false, roots: [], result: '', latex: '', method: '', error: '未能求得方程的根（已异步尝试加载 Algebrite）' };
  }
  function solve(expr, x) { var r = solveDetailed(expr, x); return r.ok ? r.roots : null; }

  var API = {
    derive: derive,
    simplify: simplify,
    simplifyDetailed: simplifyDetailed,
    integrate: integrate,
    integrateDetailed: integrateDetailed,
    integrateAsync: integrateAsync,
    limit: limit,
    limitDetailed: limitDetailed,
    solve: solve,
    solveDetailed: solveDetailed,
    evaluate: evaluate,
    evaluateDetailed: evaluateDetailed,
    toLatex: toLatex,
    toTex: toTex,
    loadAlgebrite: loadAlgebrite,
    available: function () {
      return { math: !!mathApi(), katex: !!katexApi(), algebrite: !!algebriteApi() };
    },
    parse: parseExpr,
    help: function () {
      return [
        'LabV3.symbolic · 符号计算 API',
        '  derive(expr, x="x") → {input,result,latex,steps:[{rule,before,after,why}],ok,error}',
        '  simplify(expr) → 化简后的表达式字符串',
        '  integrate(expr, x) → 不定积分（math.js / Algebrite / 内置规则）',
        '  integrateAsync(expr, x) → Promise<详细结果>，先尝试 Algebrite',
        '  limit(expr, x, a) → 数值极限（支持 a = ±Infinity）',
        '  solve(expr, x) → 方程根数组',
        '  evaluate(expr, scope) → 数值求值',
        '  toLatex(expr) → KaTeX 渲染 HTML 或纯 LaTeX',
        '  loadAlgebrite() → 异步懒载，失败自动降级'
      ].join('\n');
    }
  };
  NS.symbolic = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
