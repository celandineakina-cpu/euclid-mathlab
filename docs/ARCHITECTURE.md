# 架构说明

## 1. 总览

欧氏实验室 v3 采用「**冻结内核 + 外挂引擎**」架构，刻意不做整站重写：

```text
base/euclid-lab.base.html      ← v2 单文件壳（Three.js r160 / math.js / KaTeX 内联 + 25 个旧实验）
        │  4 处最小补丁（见 §2）
        ▼
src/v2/                        ← v2 增强层（倍速 / 分步 / 任务 / 协作 / 投影 / 导出 / 路线）
        │  读取 window.__lab 公开接口
        ▼
src/engine/* + src/gpu/*       ← v3 引擎层（LabV3.*，IIFE 经典脚本）
        │  UI 通过 <script> 标签顺序装配
        ▼
src/ui/labx_v3.js              ← 引擎面板（工作台 / 推导 / 导演 / 课程 / 性能 / 关于）
```

`src/build/build.py` 负责把上述分层拼成一个 HTML：

- `site/index.html` + `site/courses/*.json`：在线站点（懒加载引擎放 `site/assets/engine/`，不入库）
- `--desktop dist/euclid-mathlab.html`：同样的内容写成单文件，双击即用

核心构建约 2.47 MB（含内联的 Three.js / math.js / KaTeX / KaTeX 字体与课程包），
低于 2.6 MB 预算红线；重引擎一律懒加载。

## 2. 冻结内核的 4 处补丁

| 标签 | 目标 | 作用 |
|---|---|---|
| `capture-initial-hash` | `<head>` | 宿主启动时会把 `location.hash` 改写为 `#surface`，因此在主脚本执行前保存 `window.__LABV3_INITIAL_HASH`，供 v3 深链接到 GPU 实验 |
| `speed` | 主循环 `JP=n,lO(e)` → `lO(e*(window.__labSpeed||1))` | 时间轴倍速乘数 |
| `rebuild-hook` | `window.__lab.ready=!0}` → 附带 `window.__labGroup=Je` 与 `lab:rebuild` 事件 | 暴露场景组给外部脚本；场景重建后可重新同步导航 |
| `runtime-update` | `let r=_r?Ai[_r].runtime:null;try{` → 追加 `r.update(n,t)` 调用 | 允许实验返回 `runtime.update(dt, t)`，GPU 实验与动画序列都依赖它 |

除此之外不改动旧代码：`window.__lab` 的字段（`switchLab / tick / state / current / elapsed /
experiments / renderer / scene / camera / controls / errors / group`）保持原样，v3 只做**新增**
（`lab.play / lab.animate / lab.matrix / lab.symbolic / lab.py`）。

此外构建时在主闭包中注入 `window.__labV3Host = { rn, Je, nt, vr, en, Ke, ... }`，
使外挂的 GPU 实验能在引擎加载完成后用闭包内的 3D 助手 `Object.assign(Ai, gpuScenes.define(host))`
注册进实验表——这是「外挂引擎复用内核私有助手」的唯一通道。

## 3. 启动顺序

1. 浏览器解析 `base` 壳，主闭包执行，`window.__lab.ready = true`。
2. v2 增强层轮询到 ready → 建导航、倍速条、分步/任务卡、协作入口。
3. v3 引擎脚本（IIFE）按顺序求值，仅定义 `LabV3.*`，不做网络请求。
4. `labx_v3.js` 轮询到 ready → 用 `LabV3.gpuScenes.define(__labV3Host)` 注册 3 个 GPU 实验 →
   建顶栏「引擎」按钮与抽屉 → 补「方程与场」导航组 → 按 `__LABV3_INITIAL_HASH` 切入深链接场景 →
   启动 `LabV3.perf`。
5. 用户首次点开「导演 / 工作台 / 推导」相应功能时才懒加载 manim-web / ecmanim / Algebrite / Pyodide。

## 4. 数据流

```text
参数面板 ──▶ Le(state) ──▶ Sl() 场景重建 ──▶ run() ──▶ runtime.update(dt,t) 每帧
                                                     ├─ GPU-PDE: solver.step + uploadToThreeMesh
                                                     └─ 动画导演: LabV3.anim 时间轴片
工作台/推导 ──▶ LabV3.labscript / symbolic / py ──▶ DOM 输出 + 2D 曲线画布
课程包 ──▶ 构建期内嵌 window.LABV3_COURSES ──▶ 课程面板（界面零出处标签）
```

## 5. 性能设计

| 手段 | 位置 |
|---|---|
| 数值模拟进 Worker（Blob Worker，`file://` 可用；队列/超时/取消/统计） | `src/engine/workerpool.js` |
| PDE 进 GPU（WebGL2 双缓冲 FBO；RGBA32F 优先，逐级降级至 CPU） | `src/engine/gpu_pde.js` |
| 共享宿主 WebGL 上下文时用 `onBeforeRender` 注入零拷贝纹理包装，避免每帧 `readPixels` | `uploadToThreeMesh` |
| 帧耗环形缓冲（240 帧）+ P50/P95/P99 + longtask 监控 + P95 连续超标自动降档 | `src/engine/perf.js` |
| 渲染分辨率分档（v2） | `src/v2/labx_ext.js` |
