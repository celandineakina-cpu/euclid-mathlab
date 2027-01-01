# 发布与传播指南（Traffic Playbook）

本文件是给仓库维护者用的「一次配置 + 首发传播」清单，目标：让仓库在 GitHub 搜索、社交平台与
教学社区获得最大自然流量。内容可直接复制使用。

## 1. GitHub 仓库元数据（发布时一次填好）

**About 描述（建议一句话，含关键词）：**

> 28 interactive 3D math experiments in one HTML file — Manim-style animation director, MATLAB-subset matrix workbench, step-by-step symbolic CAS, WebGL2 GPU PDE solvers and 6 fused course packages. Zero runtime deps.

中文备选：

> 浏览器里的 3D 数学实验室：28 个交互实验 + Manim 风格动画导演 + MATLAB 风格矩阵脚本 + 步骤化符号推导 + WebGL2 GPU-PDE + 6 门开放资料融合课程包；单文件零依赖。

**Website（Live Demo）：** `https://celandineakina-cpu.github.io/euclid-mathlab/`

**Topics（全部填满，GitHub 搜索权重主要来源）：**

```text
mathematics  math-education  interactive-visualization  threejs  webgl2
manim  matlab  symbolic-computation  computer-algebra  partial-differential-equations
gpu-computing  katex  mathjs  educational-technology  calculus  linear-algebra
probability  numerical-methods  optimization  visualization
```

**Social preview：** 上传 `docs/social-preview.png`（Settings → General → Social preview）。

**其他开关：**
- Settings → Features：勾选 **Discussions**（承接使用问答，提升互动信号）
- Releases：基于 tag `v3.0.0` 发布 Release，标题 `v3.0.0 — Dual-Engine Release`，正文粘贴 `CHANGELOG.md` 的 `3.0.0` 段落
- Settings → Pages → Source：选 **GitHub Actions**（推送后 `pages.yml` 自动部署在线演示）
- 仓库首页右上角 Pin 到个人主页（Profile → Customize your pins）

## 2. 首发 Release 说明（直接粘贴）

```markdown
## Euclid Math Lab v3.0.0 — Dual-Engine Release

**One HTML file. 28 interactive 3D math experiments. Zero runtime dependencies.**

### Highlights
- 28 experiments across 8 areas — including 3 GPU PDE scenes (heat / wave / Schrödinger) on WebGL2
- Manim-style animation director: native timeline + lazy manim-web / ecmanim bridges, everything degrades gracefully
- MATLAB-subset workbench (`eig`, `svd`, `polyfit`, `trapz`, `rk4`, anonymous functions, comparison ops)
- Step-by-step symbolic derivation with plain-language explanations; Algebrite-backed exact integration
- 6 course packages (35 chapters, 273 fused items) built from openly licensed material
- 2.47 MB single-file build, offline capable, runs from `file://`
- 19 automated checks, 28/28 headless browser regression, 35/35 course scripts runnable

### Try it
- Live demo: https://celandineakina-cpu.github.io/euclid-mathlab/
- Single file: `python3 src/build/build.py --desktop dist/euclid-mathlab.html`

Code: MIT · Course content: CC BY-NC-SA 4.0
```

## 3. 首发文案（按平台可直接改写）

### Hacker News — Show HN

标题：`Show HN: Euclid Math Lab – 28 3D math experiments in one HTML file, zero deps`

正文（英文）：

> I built a browser-native 3D math lab: 28 interactive experiments (calculus, linear algebra,
> probability, ODEs, optimization, PDEs on WebGL2) plus a Manim-style animation director, a
> MATLAB-subset workbench, and step-by-step symbolic derivation — all in a 2.47 MB single HTML file
> with zero runtime dependencies.
>
> Interesting bits: the frozen kernel shell gets only 4 minimal patches; all engines are classic
> IIFEs that lazy-load manim-web / ecmanim / Algebrite / Pyodide and fall back to built-in
> implementations when unavailable. The WebGL2 PDE solver degrades RGBA32F → 16F → RGBA8 → CPU.
>
> Demo: https://celandineakina-cpu.github.io/euclid-mathlab/ · Source: GitHub link in comments.
> Feedback welcome, especially from math teachers.

### Reddit — r/math / r/learnmath / r/InternetIsBeautiful

标题：`I made a browser 3D math lab with 28 interactive experiments (calculus to GPU PDEs) — free, offline-capable, MIT`

> Everything runs in one HTML file (no install). Highlights: Galton board, Fourier epicycles,
> Lorenz attractor, heat/wave/Schrödinger equations on the GPU, a MATLAB-style console, and
> step-by-step derivative explanations. Would love feedback from people teaching with it.

### X / Twitter

```text
Euclid Math Lab v3.0 — 28 interactive 3D math experiments in ONE HTML file.

Manim-style director + MATLAB-subset console + symbolic steps + WebGL2 GPU PDEs.
2.47 MB. Zero runtime deps. Works offline. MIT.

Live demo: https://celandineakina-cpu.github.io/euclid-mathlab/

#math #opensource #threejs #webgl
```

### 知乎 / 少数派 / V2EX

标题：`我做了个浏览器里的 3D 数学实验室：28 个交互实验 + Manim 动画导演 + MATLAB 脚本 + GPU 偏微分方程`

卖点顺序：① 单文件 2.47MB 即可离线用 ② 28 个实验覆盖到 PDE ③ 像 MATLAB 一样写矩阵脚本、
像 3Blue1Brown 一样讲故事 ④ 6 门课程包全部来自开放教学资料、署名合规 ⑤ 源码 MIT、架构清晰可二次开发。

### B 站动态 / 视频简介

> 开源一个浏览器里的 3D 数学实验室：28 个可交互实验（微积分 / 线代 / 概率 / 动力系统 / 最优化 /
> 生活建模 / 偏微分方程），内置 Manim 风格动画导演、MATLAB 风格矩阵脚本、逐步符号推导和 WebGL2 GPU
> 偏微分方程求解器。单文件 2.47MB，离线可用，在线直接玩：链接。源码在 GitHub（MIT）。

## 4. 推给「发现渠道」的清单（开源项目常见自然流量来源）

- **HelloGitHub**（月刊收录，中文社区曝光最大）—— 投稿项目链接与一句话介绍
- **GitHub Trending** 无法直接操作，但首发 48 小时内的 star 增速、完整 topics、清晰 README 会显著提高入选概率
- **awesome-* 列表**：awesome-math、awesome-educational-games、awesome-webgl、awesome-visualization、
  awesome-education 等，按各仓库贡献指南提 PR 加入条目
- **知乎问题**「有哪些惊艳的数学可视化项目？」类回答附上项目链接与截图
- **Reddit**：r/math、r/learnmath、r/mathematics、r/InternetIsBeautiful、r/javascript（间隔发布，不要同日刷屏）
- **Hacker News**：Show HN（周二至周四早 8–10 点 ET 发布效果较好）
- **Product Hunt**：以「Education / Developer Tools」类别上线
- **V2EX 分享创造节点**、**少数派 Matrix**、**Indie Hackers**

## 5. 转化率优化（让进来看的人愿意点 Star）

- README 首屏 3 秒内把「是什么 / 好在哪 / 立刻能用」讲完（已按此结构编排）
- Live Demo 放在徽章与标题正下方
- 截图紧跟卖点，避免纯文字长段落
- 保持 Release、CHANGELOG、Issues 响应及时；欢迎 Issue 中回复并感谢
- 在 README 中写明 `Contributing` 与「新增一个实验」入口，便于外部贡献者参与
