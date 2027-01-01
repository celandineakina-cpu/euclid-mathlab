<div align="center">

# Euclid Math Lab · 欧氏实验室

**28 interactive 3D math experiments in one HTML file — add a Manim-style animation director, a MATLAB-subset matrix workbench, step-by-step symbolic derivation and WebGL2 GPU PDE solvers.**

Zero install · Zero runtime dependencies · 2.47 MB single file · Works offline · Degrades gracefully at every layer

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/code-MIT-3da639.svg)](LICENSE)
[![Content: CC BY-NC-SA 4.0](https://img.shields.io/badge/courses-CC%20BY--NC--SA%204.0-f5c97b.svg)](NOTICE.md)
[![Version](https://img.shields.io/badge/version-3.0.0-63e6e2.svg)](CHANGELOG.md)
[![Runtime deps](https://img.shields.io/badge/runtime%20deps-0-blue.svg)](package.json)
[![Live Demo](https://img.shields.io/badge/demo-live-2ea44f.svg)](https://celandineakina-cpu.github.io/euclid-mathlab/)

[**▶ Live Demo**](https://celandineakina-cpu.github.io/euclid-mathlab/) · [中文说明](#中文说明) · [Architecture](docs/ARCHITECTURE.md) · [Engine API](docs/ENGINES.md) · [Course pipeline](docs/COURSES.md)

<img src="docs/screenshots/01-overview.png" alt="Euclid Math Lab overview" width="100%">

</div>

## Why Euclid Math Lab?

Most math teaching stacks are fragmented: slides for narrative, Python/MATLAB for computation, a
separate CAS for derivations, another tool for 3D visualization. Euclid Math Lab puts **all four in
one browser tab**, designed for live classroom projection and self-paced exploration:

- **See it** — 28 manipulable 3D experiments (calculus, linear algebra, probability, dynamical systems,
  optimization, real-life modelling, PDEs), each with live readouts, KaTeX formulas and a 12-second timeline.
- **Direct it** — a Manim-style animation director with `Create / Write / FadeIn / TransformMatchingTex /
  LaggedStart ...` primitives. Lazy-bridges to [manim-web](https://www.npmjs.com/package/manim-web)
  and [ecmanim](https://www.npmjs.com/package/ecmanim); falls back to a built-in native engine so
  experiments never break.
- **Compute it** — a MATLAB-subset workbench (`A = [1,2;2,1]; eig(A)`), a zero-dependency linear
  algebra kernel (LU / QR / Jacobi / shifted-QR eig / SVD / least squares), and an optional
  Pyodide + NumPy deep mode.
- **Prove it** — step-by-step symbolic differentiation with per-step explanations, Algebrite-backed
  exact integration (lazy), limits, equation solving.
- **Simulate it** — a raw WebGL2 double-buffered FBO solver (heat / wave / Schrödinger / reaction–diffusion)
  up to 512², with four fallback tiers down to CPU.
- **Teach it** — 6 course packages (35 chapters, 273 fused items) fused from openly licensed teaching
  material, with full attribution kept in metadata.

## Highlights

| Area | What you get |
|---|---|
| **Experiments** | 28 scenes in 8 groups: Calculus (5) · Vectors & Series (3) · Probability & Dynamics (7) · Optimization & Chaos (2) · Linear Algebra (2) · Data & AI (2) · Math in Life (4) · Fields & PDEs (3, GPU) |
| **Teaching layer** | Variable speed 0.25×–4× + frame stepping · animated step-by-step mode · 56 "Try it" challenges with local progress · 7 course routes with check-ins |
| **Classroom** | Projector light theme (`?proj=1`) · PNG snapshot · WebM recording · CSV data import · render quality tiers · room-code collaboration (online build) |
| **Animation** | `LabV3.anim`: native timeline + lazy manim-web / ecmanim bridges, 5 sample narrative sequences, unidirectional fallback |
| **Computation** | `LabV3.labscript` (MATLAB subset + course stdlib), `LabV3.linalg`, `LabV3.symbolic` (steps + Algebrite), `LabV3.py` (Pyodide Worker) |
| **GPU / Workers** | `LabV3.gpu` WebGL2 PDE solver (RGBA32F → 16F → RGBA8 → CPU) · `LabV3.pool` blob-worker pool (8 kernels) · `LabV3.perf` P50/P95 + auto-downscale |
| **Lightweight** | 2.47 MB single file including inlined Three.js r160, math.js, KaTeX and 6 course packages; heavy engines are lazy and optional |

## Screenshots

| Workbench (matrix script + plots) | Animation director | Course packages | GPU heat equation |
|---|---|---|---|
| ![Workbench](docs/screenshots/02-workbench.png) | ![Director](docs/screenshots/05-director.png) | ![Courses](docs/screenshots/03-courses.png) | ![GPU heat](docs/screenshots/04-gpu-heat.png) |

## Quick Start

**Try online** — open the [Live Demo](https://celandineakina-cpu.github.io/euclid-mathlab/).
No install, no account. Add `?tab=course` to land on course packages, `?proj=1` for classroom projection.

**Single-file build (offline, double-click)**

```bash
git clone https://github.com/celandineakina-cpu/euclid-mathlab.git
cd euclid-mathlab
node scripts/fetch-engines.mjs                 # optional: lazy engines (~13 MB), app runs without them
python3 src/build/build.py --desktop dist/euclid-mathlab.html
# open dist/euclid-mathlab.html
```

**Run the site locally**

```bash
python3 src/build/build.py
python3 -m http.server 8080 --directory site   # http://localhost:8080
```

**Verify the project**

```bash
npm test        # node scripts/verify.mjs — syntax check + 4 test suites + license check (19 checks)
npm run engines # download pinned manim-web 0.42.0 / ecmanim 0.28.0 / Algebrite 1.4.0 into site/assets/engine
npm run build   # build site/
```

> Requirements: Node.js ≥ 20 and Python ≥ 3.9. There is **no `npm install`** — the runtime has zero
> third-party dependencies.

## Engine API at a glance

```js
// Animation director (Manim-style)
await LabV3.anim.use('manim-web');              // 'native' (default) | 'manim-web' | 'ecmanim'
LabV3.anim.play('derivative');                  // 5 narrative sequences
LabV3.animate(obj).fadeIn(0.6).then(scaleTo(1.2, 0.4));

// MATLAB-subset workbench (offline, zero deps)
LabV3.labscript.eval('A = [1,2;2,1]; eig(A)');  // => ans = 3  -1

// Symbolic derivation with step explanations
LabV3.symbolic.derive('x^2*sin(x)', 'x');       // => { result, latex, steps[] }

// WebGL2 GPU PDE
const solver = LabV3.gpu.create({ preset: 'heat', N: 256 });

// Worker pool
await LabV3.pool.run('lorenz', { steps: 20000 });
```

Full reference: [`docs/ENGINES.md`](docs/ENGINES.md).

## Architecture

```text
┌──────────────────────────────────────────────────────────────┐
│ Courses   src/courses/*.json  (6 courses · 35 chapters · 273 fused items) │
├──────────────────────────────────────────────────────────────┤
│ Scenes    28 experiments (3 GPU scenes registered at runtime) │
├──────────────────────────────────────────────────────────────┤
│ Engines   LabV3.anim · labscript · symbolic · linalg · py ·   │
│           pool · gpu · perf · courses                         │
├──────────────────────────────────────────────────────────────┤
│ Kernel    window.__lab  (frozen API: registry / timeline / camera) │
├──────────────────────────────────────────────────────────────┤
│ Render    Three.js r160 + KaTeX + math.js (inlined in base)    │
└──────────────────────────────────────────────────────────────┘
```

Design rules:

1. **Frozen kernel** — the base shell gets only 4 minimal patches; all new capability is attached
   through the public `window.__lab` interface. The 25 legacy experiments are untouched.
2. **Classic scripts, zero bundler** — every engine is an IIFE on `window.LabV3`, so the same modules
   inline into a single file and load as separate files on the web.
3. **Graceful degradation everywhere** — missing engines fall back to built-in implementations with a
   readable reason; no hard failures.
4. **Performance budget** — numeric kernels run in blob workers (`file://` safe), PDEs run on the GPU,
   the main thread only renders and schedules.

## Verification

| Check | Result |
|---|---|
| `node --check` across 13 browser modules | all pass |
| `test_linalg.mjs` (matrix kernel + perf panel + worker kernels) | 66 assertions |
| `test_anim.mjs` (director primitives / 3-backend fallback / 5 sequences) | 15 groups |
| `test_symbolic.mjs` (LabScript / symbolic steps / Py adapter) | 16 items |
| `test_gpu.mjs` (GPU PDE engine + 3 scene definitions) | 15 checks |
| `license-check.mjs` (6 course packages, attribution + zero visible source tags) | PASS |
| Headless Chrome regression across 28 experiments | 28/28, 0 uncaught errors |
| 35 course `labscript` snippets executed in a REPL session | 35/35 runnable |
| Browser ESM engine probe | manim-web 1237 exports · ecmanim 922 exports · Algebrite OK |
| Single-file build size | 2.47 MB (budget 2.6 MB) |

## Keyboard shortcuts & URL parameters

| Key / param | Action |
|---|---|
| `Space` | play / pause timeline |
| `←` / `→` | previous / next experiment |
| `R` | regenerate experiment |
| `H` | reset camera |
| `?proj=1` | light projector theme for classrooms |
| `?tab=work, symbol, director, course, perf, about` | open an engine panel tab |
| `#<labId>` | deep link to an experiment (e.g. `#heat`, `#fourier`) |

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — layering, patches, boot sequence, data flow, performance
- [Engine API](docs/ENGINES.md) — full `LabV3.*` reference and fallback contracts
- [Course pipeline](docs/COURSES.md) — aggregation → fusion → license gate and package schema
- [Development guide](docs/DEVELOPMENT.md) — how to add an experiment, run tests, build
- [Launch & promotion kit](docs/LAUNCH.md) — ready-to-post blurbs, topics, social preview
- [Contributing](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [Third-party notice](NOTICE.md)

## License & Credits

- **Original code**: [MIT](LICENSE)
- **Course packages**: [CC BY-NC-SA 4.0](NOTICE.md) — full attribution lives in each package's
  `meta.credits[]` and in the in-app "Engine → About" page; the UI itself carries no source labels.
- **Third-party**: Three.js · math.js · KaTeX (inlined) + manim-web · ecmanim · Algebrite · Pyodide
  (lazy, optional). See [NOTICE.md](NOTICE.md).

---

## 中文说明

**欧氏实验室**：浏览器里的 3D 数学实验室。**28 个可交互实验** + Manim 风格**动画导演** +
MATLAB 风格**矩阵脚本工作台** + **逐步符号推导** + **WebGL2 GPU 偏微分方程** + 由真实开放教学资料
深度融合的 **6 门课程包**。

- **不想装环境**：直接打开 [在线演示](https://celandineakina-cpu.github.io/euclid-mathlab/)；课堂投影加 `?proj=1`。
- **断网使用**：`python3 src/build/build.py --desktop dist/euclid-mathlab.html` 生成 2.47MB 单文件，双击即用。
- **实验**：微积分(5) · 向量与无穷(3) · 概率与动力(7) · 优化与混沌(2) · 线性代数(2) · 数据与智能(2) ·
  数学在生活(4) · 方程与场(3，GPU)。
- **v3 引擎**：`LabV3.anim`（native + manim-web/ecmanim 懒加载）· `LabV3.labscript`（MATLAB 子集）·
  `LabV3.symbolic`（步骤化推导）· `LabV3.py`（Pyodide）· `LabV3.gpu`（WebGL2 FBO）· `LabV3.pool` ·
  `LabV3.perf`。
- **课程**：高等数学 · 线性代数 · 概率论与数理统计 · 常微分与偏微分方程 · 数值分析 · 最优化方法
  （35 讲，界面零出处标签，署名完整保存在元数据与「引擎 → 关于」页）。
- **验证**：19 项检查全绿；28/28 实验无头回归零报错；单文件 2.47MB。

> 运行要求：Node.js ≥ 20、Python ≥ 3.9（仅测试与构建需要）；运行期**零第三方依赖**，无需 `npm install`。
