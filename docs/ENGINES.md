# 引擎 API 参考

所有浏览器模块都是**经典 IIFE 脚本**，挂载到 `window.LabV3`，无 ES `import/export`、无顶层异常、
加载期零网络请求，可直接内联进单文件或在站点上分文件加载。

## 目录

- [`LabV3.anim` 动画导演](#labv3anim-动画导演)
- [`LabV3.animScenes` 叙事序列](#labv3animscenes-叙事序列)
- [`LabV3.linalg` 矩阵内核](#labv3linalg-矩阵内核)
- [`LabV3.labscript` 矩阵脚本](#labv3labscript-矩阵脚本)
- [`LabV3.symbolic` 符号推导](#labv3symbolic-符号推导)
- [`LabV3.py` Pyodide 深度模式](#labv3py-pyodide-深度模式)
- [`LabV3.gpu` GPU-PDE](#labv3gpu-gpu-pde)
- [`LabV3.gpuScenes` GPU 实验定义](#labv3gpyscenes-gpu-实验定义)
- [`LabV3.pool` 数值 Worker 池](#labv3pool-数值-worker-池)
- [`LabV3.perf` 性能面板](#labv3perf-性能面板)

---

## `LabV3.anim` 动画导演

| 方法 | 说明 |
|---|---|
| `use(backend)` → `Promise<{backend, ok, reason}>` | 切换后端：`'native'`（默认，零依赖）\| `'manim-web'` \| `'ecmanim'`。在同源 http(s) 下优先动态 `import` 本地 `assets/engine/`（自动透传 `?sharecode=` 等 query），失败再走 jsDelivr，再失败自动回退 `native` 并记录原因 |
| `backend()` / `engines()` | 当前后端名；各后端 `{available, loaded, reason, global}` |
| `animate(obj)` | 链式构建器：`.fadeIn(d) .fadeOut(d) .create(d) .write(d) .transform(target,d) .transformMatchingTex(target,d) .shift([x,y,z],d) .scaleTo(s,d) .rotate(a,d) .indicate(d) .circumscribe(color,d) .flash(d) .then(next)` |
| `register(id, seq)` / `unregister(id)` / `registered()` | 注册/查询叙事序列 |
| `play(id, opts)` | 播放序列；`opts`: `{onProgress(t01), onCaption(html), onDone()}` |
| `playSequence(seq, opts)` / `seek(t01)` / `pause()` / `resume()` / `stop()` / `state()` | 时间轴控制（12s 基准，`hostSync` 可绑定宿主时间轴） |
| `structuredClone` 无关的动画类 | `Create / Write / FadeIn / FadeOut / Transform / TransformMatchingTex / ReplacementTransform / LaggedStart / Circumscribe / Indicate / GrowArrow / Flash / ShowPassingFlash` |
| `attachSteps(STEPS)` | 把 v2 分步节点点击包一层「先播该步动画再恢复显隐」，失败不阻塞原功能 |
| `caption(html, ms)` / `formula(tex)` | 底部字幕条与 KaTeX 公式渲染 |

**对象类型**：`THREE.Object3D`、DOM 元素、或 `{katex, el}`。

**降级**：`native` 后端实现全部原语（Three.js 材质透明度/缩放/位移/旋转；DOM opacity/transform；
KaTeX 逐 token 变形插值），即使所有外部引擎不可用，动画序列依然可完整播放。

---

## `LabV3.animScenes` 叙事序列

- `scenes[id]` → `{title, narration, duration, build(api)}`
- `ids`：`['derivative', 'fourier', 'lorenz', 'galton', 'surface']`
- `intro(id, opts)`：等价于 `LabV3.anim.play(id, opts)`

---

## `LabV3.linalg` 矩阵内核

矩阵对象统一为 `{rows, cols, data: Float64Array}`（行主序）。

| 分组 | API |
|---|---|
| 构造 | `parse(text)`（解析 `[1,2;3,4]` 与 `1:0.5:3`）、`matrix(rows)`、`zeros(m,n)`、`ones(m,n)`、`eye(n)`、`diag(v)` |
| 运算 | `get/set`、`transpose`、`add`、`sub`、`mul`（矩阵乘）、`scale`、`hadamard` |
| 分解与求解 | `det`、`inv`、`solve(A,b)`、`lu`、`qr`、`eig`（对称→Jacobi；一般实矩阵→位移 QR，复特征值以 `{re,im}` 表示）、`svd`、`leastSquares`、`rank`、`norm`、`cond` |
| 输出 | `toString(A, digits)` |

异常不会炸掉调用方：数值失败返回带 `error` 的结果或抛出可捕获的 `Error`。

---

## `LabV3.labscript` 矩阵脚本

```js
const r = LabV3.labscript.eval(src, initialVars?);
// r = { vars, output: string[], plots: [{x, y, label}], error: string|null, elapsedMs }
```

**语法**：语句分隔 `;` 或换行；`%` 注释；`A = [1,2;3,4]`；`x = 1:0.5:3`；转置 `'`；
`+ - .* * ./ / .^ ^ \`；比较 `< <= > >= == ~=`（返回 0/1，可用于 `mean(x<0.5)`）；
复数 `1+2i`；匿名函数 `f = @(x,y) x.^2+y.^2`；矩阵索引 `x(1)`；多输出 `[m,i] = min(cost)`、`[L,U,P] = lu(A)`；
`syms x; L = x^2+y^2+lam*(x+y-2)`（以表达式字符串保存，可传给 `grad`）；
`diff(expr, x)`（浏览器内走 `LabV3.symbolic.derive`，否则数值求导）。

**内置函数**：
`eig, svd, inv, det, rank, norm, trace, lu, qr, solve, cond, polyfit, polyval, zeros, ones, eye,
diag, linspace, logspace, sum, mean, max, min, size, length, abs, sqrt, sin, cos, tan, exp, log,
round, floor, ceil, sign, real, imag, conj, disp, format, plot`

**课程扩展库**：
`trapz, simpson, cumsum, rand, hist, binopdf, euler, rk4, grad, gradient_descent, jacobi,
lorenz, heat2d, diff`

`eval` 接受 `initialVars` 以支持 REPL 会话变量延续（工作台默认保留上次变量，可一键清空）。

---

## `LabV3.symbolic` 符号推导

| 方法 | 返回 |
|---|---|
| `derive(expr, x='x')` | `{input, result, latex, tex, steps:[{rule, before, after, why}], ok, error}` |
| `simplify(expr)` / `simplifyDetailed(expr)` | 化简结果 / 带步骤 |
| `integrate(expr, x)` / `integrateAsync(expr, x)` | math.js 优先，失败懒载 Algebrite 精确积分 |
| `limit(expr, x, a)` / `solve(expr, x)` / `evaluate(expr, scope)` | 极限 / 解方程 / 求值 |
| `toLatex(expr)` | 安全 KaTeX 字符串 |
| `loadAlgebrite()` | 异步懒载，失败自动降级 |

步骤规则覆盖：和差、常数倍、乘积、商、幂、链式、`sin/cos/tan/exp/log/sqrt`，每步附中文「为什么」。

---

## `LabV3.py` Pyodide 深度模式

```js
await LabV3.py.load();                    // 首次加载 ~10MB（HTTP 缓存后离线可用）
const r = await LabV3.py.run('import numpy as np\nprint(np.linalg.eigvals([[1,2],[2,1]]))');
// r = { ok, stdout, result, buffers, error, elapsedMs }
```

- Worker 常驻，Blob Worker 内 `importScripts` Pyodide；`runBatch` 合并微任务。
- `file://` 下跨源受限会返回 `{ok:false, reason}`，工作台给出明确提示并保留矩阵脚本模式。
- `numpy.getBuffer()` 结果以 `Float64Array` 零拷贝带回。

---

## `LabV3.gpu` GPU-PDE

```js
const solver = LabV3.gpu.create({ preset: 'heat', N: 256, params: {...}, renderer /* 可选宿主 Three 渲染器 */ });
solver.step(dt, substeps);
solver.field();      // Float32Array N*N（读数用，少量同步）
solver.texture();    // 双缓冲纹理句柄（Three 包装由 threeTexture 提供）
solver.stats();      // { backend, format, N, fps, passMs, max, energy, ... }
solver.destroy();
```

- 预设：`heat`、`wave`、`schrodinger`、`reactionDiffusion`
- 后端降级链：WebGL2 + RGBA32F → WebGL2 + RGBA16F → WebGL2 + RGBA8 编码 → CPU（`LabV3.pool` 的 `pdeCPU`）
- 共享宿主 GL 时以 `_saveState/_restoreState` 保存/恢复外部状态；恢复前用 `gl.isProgram()` 守卫，
  销毁时 `useProgram(null)` 后再删除程序。

---

## `LabV3.gpuScenes` GPU 实验定义

- `LabV3.gpuScenes.define(host)` → `{heat, wave, schrodinger}`，每个对象都是 Ai 兼容实验定义：
  `{title, en, desc, formulas, insight, params, run() → {update(dt,t), dispose(), ...}}`
- `host` 为内核闭包暴露的 3D 助手（`window.__labV3Host`）；`define` 同时通过
  `LabV3.gpu.threeBridge(host)` 从宿主对象反推 THREE 构造器，无需全局 `THREE`。

---

## `LabV3.pool` 数值 Worker 池

```js
await LabV3.pool.run('lorenz', { sigma: 10, rho: 28, beta: 8/3, steps: 20000 }); // Promise<result>
LabV3.pool.stats();      // { threads, active, queued, done, failed }
LabV3.pool.cancel(id);   LabV3.pool.terminate();   LabV3.pool.warm();
```

- 计算核同时暴露在 `LabV3.kernels` 供降级与单测直接调用。
- 内核：`galton / clt / monte / lorenz / ode / datafit / buffon / pdeCPU`。返回 TypedArray 走零拷贝 transfer。
- Worker 构造失败时自动用 `setTimeout` 分片在主线程执行，不阻塞 UI。

---

## `LabV3.perf` 性能面板

| 方法 | 说明 |
|---|---|
| `start()` / `stop()` | 启动/停止采样（自带 rAF 循环与 PerformanceObserver longtask 监听） |
| `frame(ms)` / `mark(name, ms)` | 手动记录帧耗/阶段耗时 |
| `get()` | `{fps, p50, p95, p99, frameMs, longTasks, workers, gpuPass, quality}` |
| `setQuality(q)` / `onSlow(fn)` / `togglePanel()` | 画质档位、持续慢帧回调、浮动面板开关 |

---

## 全局门面（由 `src/ui/labx_v3.js` 挂到 `window.__lab`）

```js
lab.play('derivative')            // → LabV3.anim.play
lab.animate(obj).fadeIn(0.5)      // → LabV3.anim.animate
lab.matrix('A=[1,2;2,1]; eig(A)') // → LabV3.labscript.eval
lab.symbolic('x^2*sin(x)', 'x')   // → LabV3.symbolic.derive
lab.py('print(2**10)')            // → LabV3.py.run
```
