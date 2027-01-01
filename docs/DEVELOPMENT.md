# 开发指南

## 1. 环境

- Node.js ≥ 20（仅用于测试、引擎拉取与管线脚本；运行期零 npm 依赖）
- Python ≥ 3.9（仅用于拼装构建脚本 `src/build/build.py`）
- 任意现代浏览器（Chrome / Edge / Firefox / Safari，需 WebGL2 以获得 GPU-PDE 完整体验）

```bash
node scripts/verify.mjs          # 语法检查 + 4 组单测 + 许可校验（19 项）
python3 src/build/build.py       # 构建 site/
python3 src/build/build.py --desktop dist/euclid-mathlab.html
node scripts/fetch-engines.mjs   # 可选：拉取第三方引擎到 site/assets/engine/
python3 -m http.server 8080 --directory site
```

## 2. 编码约定

- **浏览器模块一律是经典 IIFE**：`(function (global) { "use strict"; … })(window)`，不要用
  ES `import/export`（因为要同时支持内联单文件）；挂载点统一为 `window.LabV3.<name>`，
  需要与内核交互时只通过 `window.__lab` 与 `window.__labV3Host`。
- 模块 **加载期** 不允许抛异常、不允许发网络请求；外部引擎只在 `use()/load()` 时懒加载。
- 所有公开方法对非法输入返回可读错误（或 `{ok:false, reason}`），不抛未捕获异常。
- 新建 DOM 的样式写在 `src/ui/labx_v3.css`（面板）或模块内联（如性能面板）。
- 中文文案直接写 UTF-8 中文字符；代码注释可中英混排。

## 3. 新增一个实验

**GPU / 独立引擎实验**（不改 `base` 壳）：

1. 在 `src/gpu/gpu_scenes.js` 的 `SPECS` 增加一项，并补充对应 `run()` 逻辑或复用现有模式；
2. 在 `src/ui/labx_v3.js` 的 `rebuildNavV3()` 列表里加入新 id；
3. 在 `src/courses/*.json` 相关章节的 `labs` 中挂接；
4. `npm test && python3 src/build/build.py`。

**普通 3D 实验**（复用闭包助手）：

1. 在 `src/v2/labx_scenes.js` 的 `Object.assign(Ai, { … })` 中按现有模板新增定义
   （`title / en / desc / formulas / insight / params / run()`，`run` 内用 `rn(), Je.add(...), nt("#panelStats").innerHTML=vr(...), en(...)`）；
2. 在 `src/v2/labx_ext.js` 的 `NEW_GROUPS` 或 `BASE_GROUPS` 中加入导航分组；
3. `npm test && python3 src/build/build.py`，用无头浏览器验证 `#<id>` 深链接无 `Uncaught`。

## 4. 修改 `base` 壳的注意事项

`base/euclid-lab.base.html` 是冻结基线，补丁锚点在 `src/build/build.py` 中硬编码且要求
**唯一匹配**（`count != 1` 直接构建失败）。若必须改动内核，请新增最小补丁并同步更新
`docs/ARCHITECTURE.md §2` 的补丁表。

## 5. 测试与调试

- 单元测试位于 `src/tests/`，纯 Node，零依赖，统一用 `node src/tests/test_*.mjs` 运行。
- 无头浏览器回归示例（Windows Git Bash）：

```bash
CH="C:/Program Files/Google/Chrome/Application/chrome.exe"
"$CH" --headless=new --disable-gpu --no-sandbox --timeout=6000 \
  --user-data-dir="$(mktemp -d)" --dump-dom \
  "file:///$PWD/dist/euclid-mathlab.html#heat" | grep -o '<b id="crumb">[^<]*'
```

- 注意：`--virtual-time-budget` 在无头软渲染下跑 GPU 场景可能长时间不返回，改用 `--timeout`（真实时间）。

## 6. 提交与发布

- 提交信息遵循 Conventional Commits（`feat:` / `fix:` / `docs:` / `chore:` / `test:`）。
- CI（`.github/workflows/ci.yml`）在 push/PR 时跑 `node scripts/verify.mjs` 与构建冒烟。
- 推送到 `main` 后，Pages 工作流（`.github/workflows/pages.yml`）会拉取引擎包并部署 `site/`。
  首次使用需在仓库 Settings → Pages → Source 选择 **GitHub Actions**。
