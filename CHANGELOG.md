# Changelog

All notable changes to **欧氏实验室 · Euclid Math Lab** are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/).

## [3.0.0] - 2026-12-31

### Added

- **双引擎架构（M1–M4）**
  - `LabV3.linalg`：零依赖矩阵内核（LU / QR / Jacobi 特征 / 位移 QR / SVD / 最小二乘 / 条件数）
  - `LabV3.pool`：Blob Worker 数值池（galton / clt / monte / lorenz / ode / datafit / buffon / pdeCPU），主线程分片降级
  - `LabV3.perf`：帧耗 P50/P95/P99、longtask 监控、持续慢帧自动降档、浮动面板
  - `LabV3.anim`：Manim 风格动画导演门面，native 后端 + 懒加载桥接 manim-web / ecmanim，全原语可降级
  - `LabV3.animScenes`：5 条样板叙事序列（导数 / 傅里叶 / 洛伦兹 / 高尔顿 / 曲面）
  - `LabV3.labscript`：MATLAB 子集解释器 + 课程扩展标准库（数值积分、ODE、优化、概率、匿名函数、比较运算、符号 `diff`）
  - `LabV3.symbolic`：逐步推导（中文「为什么」）+ Algebrite 精确积分懒加载
  - `LabV3.py`：Pyodide 0.27.5 Worker 懒加载深度模式，`getBuffer()` 零拷贝
  - `LabV3.gpu` + `LabV3.gpuScenes`：WebGL2 双缓冲 FBO 求解器（热传导 / 波动 / 薛定谔 / 反应扩散），四级降级；新增 3 个 GPU 实验
- **引擎面板**：顶栏「引擎」入口，含工作台 / 推导 / 导演 / 课程 / 性能 / 关于 六个标签；支持 `?tab=` 直达
- **课程包**：6 门课程（高数 / 线代 / 概率 / ODE-PDE / 数值分析 / 最优化），35 讲、273 条融合内容，界面零出处标签，署名集中于 `meta.credits[]` 与「关于」页
- **资料管线**：`fetch → map → fuse → license-check → upload`，对不可达源如实记录
- **工程化**：可复现构建脚本（双产物）、`scripts/verify.mjs` 一键验收（19 项）、`scripts/fetch-engines.mjs` 锁定版本拉取引擎、GitHub Actions CI / Pages、Issue/PR 模板

### Changed

- 冻结内核仅增加 4 处最小补丁（初始 hash 捕获、倍速乘数、重建事件、runtime.update 钩子）
- `window.__lab` 新增 `play / animate / matrix / symbolic / py` 门面，原有字段保持不变
- 新增 3 个 GPU 实验后实验总数 25 → 28

### Fixed

- 数据拟合正规方程中矩项目填充缺陷导致 R² 为负
- 投影模式背景色通道错误与品牌标题浅色适配
- 源码初始化顺序（TDZ）导致的引导失败
- 课程包内 35 条 `labscript` 示例的可执行性（补充课程标准库与预处理）
- GPU 求解器共享宿主 WebGL 上下文时的状态恢复与程序生命周期保护

## [2.0.0] - 2026-12-31

### Added

- 倍速播放（0.25×–4×）与单帧步进
- 分步教学（25 个实验）
- 「试一试」任务平台：56 个目标挑战 + 本地进度存档
- 实景演示分类「数学在生活」：悬链拱桥、抛体投篮、传染病 SIR、我的数据拟合
- 云端房间协作（房间码、实时同步、举手）
- 投影浅色模式（`?proj=1`）、PNG 截图、WebM 录制、CSV 导入、课程路线打卡、公式模板、画质分档

## [1.0.0] - 2026-12-30

### Added

- 单文件 3D 数学实验室初版：21 个交互实验（微积分 / 向量与无穷 / 概率与动力 / 优化与混沌 / 线性代数 / 数据与智能）
- 内联 Three.js r160、math.js、KaTeX；参数面板、公式区、12 秒时间轴、实验导览与使用说明
