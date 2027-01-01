# NOTICE · 第三方组件与内容许可

本仓库包含三类不同许可的资产，请按类别遵守对应条款：

## 1. 原创代码 —— MIT

> Scope note: the root `LICENSE` (MIT) covers the original source code in this repository
> (`src/engine`, `src/gpu`, `src/ui`, `src/build`, `src/pipeline`, `scripts`, `docs`).
> It does not re-license third-party software or educational content (sections 2–4 below).


`src/engine/`、`src/gpu/`、`src/ui/`、`src/v2/`、`src/build/`、`src/pipeline/`、`scripts/`、
`docs/` 中的原创代码以 [MIT](LICENSE) 许可发布。

## 2. 运行期内嵌的开源库（`base/euclid-lab.base.html` 内联）

基础壳文件内嵌了以下开源库的压缩分发，均为逐字内联、未修改其主体逻辑：

| 库 | 许可 | 版权 |
|---|---|---|
| Three.js r160 | MIT | © 2010–2023 three.js authors |
| math.js | Apache-2.0 | © 2013–2024 Jos de Jong |
| KaTeX | MIT | © 2013–2024 Khan Academy |

## 3. 按需懒加载的第三方引擎（不入库，`scripts/fetch-engines.mjs` 运行时拉取）

| 引擎 | 版本 | 许可 | 用途 |
|---|---|---|---|
| manim-web | 0.42.0 | MIT | 动画导演主引擎（懒加载，可降级） |
| ecmanim | 0.28.0 | MIT | 公式变形动画引擎（懒加载，可降级） |
| Algebrite | 1.4.0 | MIT | 精确符号积分兜底（懒加载，可降级） |
| Pyodide | 0.27.5 | MPL-2.0 | 可选 Python/NumPy 深度模式（CDN 懒加载，可降级） |

## 4. 课程包内容（`src/courses/*.json`）—— CC BY-NC-SA 4.0

课程包为**资料聚合与深度融合**产物：章节骨架来自国家级在线开放课程公开大纲；
正文旁白、任务题干由开放许可教材改写融合而来（OpenStax Calculus Vol. 1–3、
MIT OCW 18.01/18.02/18.03/18.06 等，**CC BY-NC-SA 4.0**）。因此课程包内容整体以
**CC BY-NC-SA 4.0（署名—非商业性使用—相同方式共享）** 提供，完整署名、来源链接
与许可信息逐条保存在各课程包 `meta.credits[]` 中，并在应用「引擎 → 关于」页集中展示。

- 界面正文不显示来源标签；署名合规由 `src/pipeline/license-check.mjs` 在构建期强制校验。
- 视频类内容仅以官方渠道链接形式出现（如 3Blue1Brown 官方 B 站频道），不搬运本体。
- 国内版权教材仅以章节定位符引用（如「同济高数 §3.1」），正文不复制。

> 若未来将本项目用于商业用途，须整体重审并移除/替换所有 `nonCommercial: true` 的课程内容。
