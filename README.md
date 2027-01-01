# 欧氏实验室 · Euclid Math Lab

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/code-MIT-3da639.svg)](LICENSE)
[![Content: CC BY-NC-SA 4.0](https://img.shields.io/badge/courses-CC%20BY--NC--SA%204.0-f5c97b.svg)](NOTICE.md)
[![Version](https://img.shields.io/badge/version-3.0.0-63e6e2.svg)](CHANGELOG.md)

> 浏览器里的 3D 数学实验室：**28 个可交互实验**（微积分 / 线代 / 概率 / 动力系统 / 最优化 / 生活建模 / 偏微分方程）
> + Manim 风格的**动画导演层** + MATLAB 风格的**矩阵脚本工作台** + **逐步符号推导** + **WebGL2 GPU-PDE**
> + 基于真实开放教学资料融合的 **6 门课程包**。单文件桌面版双击即用，在线版零安装。

*English abstract: a browser-native 3D math lab combining an interactive experiment suite, a Manim-style
animation director (lazy-bridged to manim-web / ecmanim), a MATLAB-subset matrix workbench with a
step-by-step symbolic CAS, WebGL2 GPU PDE solvers and six course packages fused from openly licensed
teaching material. Zero build toolchain, zero runtime dependency, graceful degradation at every layer.*

![总览](docs/screenshots/01-overview.png)

## 目录

- [功能特性](#功能特性)
- [截图](#截图)
- [快速开始](#快速开始)
- [仓库结构](#仓库结构)
- [架构](#架构)
- [引擎层](#引擎层)
- [课程包](#课程包)
- [验证结果](#验证结果)
- [快捷键](#快捷键)
- [开发与贡献](#开发与贡献)
- [许可与致谢](#许可与致谢)

## 功能特性

### 实验（28 个，8 大类）

| 分类 | 实验 |
|---|---|
| 微积分（5） | 函数地形 · 重积分 · 导数与极限 · 定积分 · 旋转体 |
| 向量与无穷（3） | 向量场 · 傅里叶级数 · 级数 |
| 概率与动力（7） | 高尔顿板 · 蒙特卡罗 · 中心极限定理 · 常微分方程 · 蒲丰投针 · 马尔可夫链 · 单摆 |
| 优化与混沌（2） | 拉格朗日乘数 · 洛伦兹吸引子 |
| 线性代数（2） | 线性变换 · 二次型 |
| 数据与智能（2） | 回归 · 神经网络 |
| 数学在生活（4） | 悬链拱桥 · 抛体投篮 · 传染病 SIR · 我的数据拟合 |
| 方程与场（3，GPU） | 热传导方程 · 波动方程 · 薛定谔方程 |

每个实验都带参数面板、KaTeX 公式区、12 秒时间轴与实时读数；v2/v3 增强层还提供：

- **教学增强**：倍速播放（0.25×–4×）与单帧步进、分步教学、56 个「试一试」目标挑战（本地存档）、7 条课程路线打卡
- **课堂交付**：投影浅色模式（`?proj=1`）、PNG 截图、WebM 录制、CSV 数据导入、渲染画质分档
- **协作**（在线版）：房间码创建/加入、实验/参数/视角/播放实时同步、学生举手
- **双引擎工作台**（v3）：矩阵脚本 REPL、逐步符号推导、动画导演、课程包、性能面板、统一致谢页

### 双引擎新增能力（v3）

| 引擎 | 对标 | 实现 | 降级策略 |
|---|---|---|---|
| **动画导演** `LabV3.anim` | Manim | native 时间轴 + 懒加载桥接 manim-web / ecmanim（ManimCE 原语：Create/Write/FadeIn/TransformMatchingTex/LaggedStart…），5 条样板叙事动画，分步教学可挂动画 | 引擎不可用自动回退 native，实验不中断 |
| **矩阵计算** `LabV3.labscript` | MATLAB | 自研 Tokenizer + 递归下降解释器：矩阵字面量、`a:b:c`、`A\b`、eig/svd/lu/qr/polyfit/trapz/euler/rk4/梯度下降/匿名函数/比较运算 | 纯 JS 零依赖，完全离线 |
| **矩阵内核** `LabV3.linalg` | LAPACK 子集 | 列主元 LU、Householder QR、Jacobi 对称特征、位移 QR 一般特征、幂迭代 SVD、最小二乘、条件数 | 纯 JS，28.9 KB |
| **符号推导** `LabV3.symbolic` | Symbolic Toolbox | math.js 求导/化简/极限/求解 + 规则步骤讲解（中文「为什么」）+ Algebrite 精确积分 | Algebrite 懒加载失败回退 math.js |
| **Python 深度** `LabV3.py` | NumPy/SciPy | Pyodide 0.27.5 Worker 懒加载，`getBuffer()` 零拷贝 | 不可用给出明确提示，核心功能不受影响 |
| **GPU-PDE** `LabV3.gpu` | — | 原始 WebGL2 双缓冲 FBO：热传导 / 波动 / 薛定谔（复双通道）/ 反应扩散，128²–512² | RGBA32F → 16F → RGBA8 编码 → CPU Worker 四级降级 |
| **数值 Worker 池** `LabV3.pool` | — | Blob Worker 池（file:// 可用），8 个计算核：galton/clt/monte/lorenz/ode/datafit/buffon/pdeCPU | Worker 不可用自动切主线程分片执行 |
| **性能面板** `LabV3.perf` | — | P50/P95/P99 帧耗、longtask 计数、自动降档、浮动面板 | — |

## 截图

| 计算工作台 | 动画导演 | 课程路线 | GPU 热传导 |
|---|---|---|---|
| ![工作台](docs/screenshots/02-workbench.png) | ![导演](docs/screenshots/05-director.png) | ![课程](docs/screenshots/03-courses.png) | ![GPU](docs/screenshots/04-gpu-heat.png) |

## 快速开始

**方式一：桌面单文件（零依赖）**

```bash
git clone https://github.com/celandineakina-cpu/euclid-mathlab.git
cd euclid-mathlab
node scripts/fetch-engines.mjs                 # 可选：拉取懒加载引擎（~13MB，不拉也能跑）
python3 src/build/build.py --desktop dist/euclid-mathlab.html
# 双击 dist/euclid-mathlab.html 即可使用
```

**方式二：在线站点**

```bash
python3 -m http.server 8080 --directory site   # 已构建好的站点在 site/
# 或重新构建： python3 src/build/build.py
```

> 桌面单文件断网完整可用；`manim-web / ecmanim / Algebrite / Pyodide` 在首次使用时才会联网加载，
> 加载失败自动回退内置实现。在线版所有静态资源走同源 `site/assets/engine/`，无外部 CDN 依赖。

**质量校验**

```bash
npm test          # 等价于 node scripts/verify.mjs：语法检查 + 4 组单测 + 许可校验（19 项）
npm run engines   # 拉取第三方引擎包
npm run build     # 构建 site/index.html
```

> 环境要求：Node.js ≥ 20、Python ≥ 3.9。项目**没有** `npm install` 步骤——运行期零第三方依赖。

## 仓库结构

```text
euclid-mathlab/
├── base/euclid-lab.base.html     冻结内核壳（内联 Three.js r160 / math.js / KaTeX，v2 基线）
├── src/
│   ├── engine/                   引擎层（IIFE 经典脚本，挂载 window.LabV3.*）
│   │   ├── linalg.js             矩阵内核
│   │   ├── workerpool.js         数值 Worker 池（内嵌 worker 源码）
│   │   ├── perf.js               性能监视与自动降档
│   │   ├── labscript.js          MATLAB 子集解释器 + 课程扩展标准库
│   │   ├── symbolic.js           符号推导与步骤讲解
│   │   ├── py.js                 Pyodide 懒加载适配
│   │   ├── anim.js               动画导演门面（native/manim-web/ecmanim）
│   │   ├── scenes_anim.js        5 条样板叙事序列
│   │   └── gpu_pde.js            WebGL2 FBO PDE 求解器
│   ├── gpu/gpu_scenes.js         3 个 GPU 实验（注册进冻结内核）
│   ├── workers/sim.worker.js     计算核源码（与 workerpool 内嵌副本保持一致）
│   ├── ui/labx_v3.{js,css}       引擎面板 UI 与样式
│   ├── v2/                       v2 增强层（倍速/分步/任务/协作/投影/导出/路线）
│   ├── build/build.py            双产物构建脚本
│   ├── pipeline/                 fetch → map → fuse → license-check → upload
│   ├── courses/                  6 门课程包 + index.json
│   └── tests/                    Node 单元测试（零依赖）
├── scripts/
│   ├── fetch-engines.mjs         拉取锁定版本的懒加载引擎
│   └── verify.mjs                一键验收
├── docs/                         架构 / 引擎 / 课程管线 / 开发指南 + 截图
├── site/                         构建产物（GitHub Pages 可直接托管）
└── .github/                      CI、Pages 部署、Issue/PR 模板、Dependabot
```

## 架构

```text
┌──────────────────────────────────────────────────────────┐
│ 课程层  src/courses/*.json（6 门课 · 35 讲 · 273 条融合内容）│
├──────────────────────────────────────────────────────────┤
│ 实验层  28 个实验（3 个 GPU 实验在引擎加载后注入冻结内核）    │
├──────────────────────────────────────────────────────────┤
│ 引擎层  LabV3.anim / labscript / symbolic / linalg /      │
│         pool / gpu / py / perf / courses                  │
├──────────────────────────────────────────────────────────┤
│ 内核层  window.__lab（冻结 API：实验注册表 / 时间轴 / 相机）  │
├──────────────────────────────────────────────────────────┤
│ 渲染层  Three.js r160 + KaTeX + math.js（内联于 base 壳）    │
└──────────────────────────────────────────────────────────┘
```

设计原则：

1. **冻结内核** —— `base/euclid-lab.base.html` 仅做 4 处最小补丁（记录初始 hash、倍速乘数、
   重建事件、runtime.update 钩子），其余全部通过 `window.__lab` 公开接口外挂，25 个旧实验行为零改动。
2. **经典脚本外挂，零打包** —— 所有引擎模块是 classic IIFE，挂到 `window.LabV3`；无需打包器即可
   内联进单文件，也可作为独立文件在站点上并行加载。
3. **全链路可降级** —— 每个外部引擎缺失/失败时回退到内置实现（native 导演、JS 矩阵内核、
   CPU PDE），并给出可读的原因提示。
4. **性能预算** —— 数值计算进 Worker（Blob Worker 兼容 `file://`），PDE 进 GPU；主线程仅渲染与调度；
   `LabV3.perf` 监控 P50/P95 并在持续慢帧时自动降档。

## 引擎层

各模块的公开 API、事件与降级契约详见 [`docs/ENGINES.md`](docs/ENGINES.md)。速览：

```js
// 动画导演
await LabV3.anim.use('manim-web');            // 或 'native' / 'ecmanim'
LabV3.anim.play('derivative');                // 5 条样板叙事之一
LabV3.animate(obj).fadeIn(0.6).then(scaleTo(1.2, 0.4));

// 矩阵工作台
LabV3.labscript.eval('A = [1,2;2,1]; eig(A)'); // => ans = 3  -1

// 符号推导
LabV3.symbolic.derive('x^2*sin(x)', 'x');      // {result, latex, steps[]}

// GPU PDE
const solver = LabV3.gpu.create({ preset: 'heat', N: 256 });

// 数值 Worker 池
await LabV3.pool.run('lorenz', { steps: 20000 });
```

## 课程包

课程内容**全部来自真实教学资料的聚合与深度融合**，不自创正文：

- 章节骨架 ← 国家级在线开放课程公开大纲（同济高数系列、同济/清华线性代数等）
- 正文旁白/任务/分步 ← OpenStax Calculus Vol. 1–3、MIT OCW、LibreTexts（CC BY-NC-SA 4.0）改写融合
- 可视化 ← 官方渠道链接映射（不搬运视频本体）
- 界面零出处标签；全部署名、来源链接、许可收进 `meta.credits[]` 与「关于」页，由
  `src/pipeline/license-check.mjs` 在构建期强制校验

| 课程 | 章 | 融合条目 | 署名条目 |
|---|---|---|---|
| 高等数学 | 8 | 64 | 57 |
| 线性代数 | 6 | 48 | 57 |
| 概率论与数理统计 | 6 | 46 | 57 |
| 常微分与偏微分方程 | 5 | 36 | 57 |
| 数值分析 | 5 | 39 | 57 |
| 最优化方法 | 5 | 40 | 57 |

管线与许可策略详见 [`docs/COURSES.md`](docs/COURSES.md)。

## 验证结果

| 项 | 结果 |
|---|---|
| 语法检查（`node --check`，13 个浏览器模块） | 全部通过 |
| `test_linalg.mjs`（矩阵内核 + 性能面板 + Worker 内核） | 66 项通过 |
| `test_anim.mjs`（导演层原语 / 3 后端降级 / 5 叙事序列） | 15 组断言通过 |
| `test_symbolic.mjs`（LabScript / 符号推导 / Py 适配） | 16 项通过 |
| `test_gpu.mjs`（GPU PDE 引擎与 3 场景定义） | 15 项通过 |
| `license-check.mjs`（6 门课程包许可与零出处标签） | PASS |
| 无头 Chrome 回归（28 个实验逐一加载） | 28/28 · 0 Uncaught |
| 课程包 35 条 `labscript` 在 REPL 会话中执行 | 35/35 可运行 |
| 浏览器端双引擎 ESM 实测 | manim-web 1237 导出 OK · ecmanim 922 导出 OK · Algebrite OK |
| 桌面单文件体积 | 2.47 MB（预算红线 2.6 MB） |

已知提示：GPU 实验首次加载时 Three.js 内部会打印一条无害的 `useProgram: attempt to use a
deleted object` 警告（截图与守恒测试均正常），不影响功能。

## 快捷键

| 按键 | 作用 |
|---|---|
| `Space` | 播放 / 暂停时间轴 |
| `←` / `→` | 上一个 / 下一个实验 |
| `R` | 重新生成实验 |
| `H` | 复位视角 |

URL 参数：`?proj=1` 投影浅色模式；`?tab=work|symbol|director|course|perf|about` 直接打开引擎面板对应标签；
`#<labId>` 深链接到指定实验（如 `#heat`、`#fourier`）。

## 开发与贡献

见 [`CONTRIBUTING.md`](CONTRIBUTING.md) 与 [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)。
新增一个实验的最小流程：在 `src/gpu/gpu_scenes.js`（GPU 实验）或 `src/v2/labx_scenes.js`（普通实验）
添加定义 → 在 `src/courses/*.json` 中挂接章节 → `npm test` → `npm run build`。

## 许可与致谢

- **原创代码**：[MIT](LICENSE)
- **课程包内容**：[CC BY-NC-SA 4.0](NOTICE.md)（署名信息完整保存于 `meta.credits[]`）
- **第三方组件**（Three.js / math.js / KaTeX / manim-web / ecmanim / Algebrite / Pyodide）：见 [NOTICE.md](NOTICE.md)

教学资料致谢列表集中展示在应用内「引擎 → 关于」页与各课程包 `meta.credits` 中。
