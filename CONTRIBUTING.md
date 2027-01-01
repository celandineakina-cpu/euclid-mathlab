# 贡献指南

感谢你有兴趣改进 **欧氏实验室 · Euclid Math Lab**！请先阅读本指南，再提交 Issue 或 Pull Request。

## 参与方式

- 🐛 **报告缺陷**：使用 [Bug Report](../../issues/new?template=bug_report.yml) 模板，附上实验 ID、浏览器版本、
  控制台报错与复现步骤（截图更好）。
- 💡 **功能建议**：使用 [Feature Request](../../issues/new?template=feature_request.yml) 模板，说明教学目标。
- 📚 **补充教学资料**：严格遵循 [`docs/COURSES.md`](docs/COURSES.md) 的许可规则，**只接受**可商用/可改编的
  开放许可资料（CC BY / CC BY-SA / CC BY-NC-SA / MIT 等），并附带完整 `source/url/license/attribution`。
- 🔧 **代码贡献**：Fork → 分支 → 修改 → `npm test` → PR。

## 开发流程

```bash
git clone https://github.com/celandineakina-cpu/euclid-mathlab.git
cd euclid-mathlab
node scripts/verify.mjs          # 必须全绿（19 项）
python3 src/build/build.py       # 确保可构建
git checkout -b feat/your-feature
```

## 编码约定

1. **浏览器模块一律经典 IIFE**，挂载 `window.LabV3.*`，不使用 ES `import/export`；
   加载期不得抛异常、不得发起网络请求。
2. 与冻结内核只通过 `window.__lab` / `window.__labV3Host` 交互；不直接修改 `base/` 壳。
3. 外部依赖必须**可降级**：能力探测 → 懒加载 → 失败回退内置实现并给出可读原因。
4. 新增算法必须有对应单测（`src/tests/`，纯 Node、零依赖）。
5. 文案使用简体中文；代码标识符使用英文。
6. 不提交 `site/assets/engine/`、`dist/`、`src/pipeline/cache/` 等生成物（见 `.gitignore`）。

## 提交信息

采用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)：

```text
feat(engine): add Runge-Kutta order 5 kernel
fix(gpu): guard program restore against deleted handles
docs(courses): document CC BY-NC-SA attribution rules
test(linalg): cover complex eigenvalues
```

## 许可

提交贡献即表示你同意以 **MIT** 许可发布代码贡献；若贡献涉及课程内容，则同意以
**CC BY-NC-SA 4.0** 发布，并保证你拥有相应授权或改动符合该许可。

## 行为准则

参与本项目即表示同意遵守 [行为准则](CODE_OF_CONDUCT.md)。
