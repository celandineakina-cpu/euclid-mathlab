## 变更说明

<!-- 简要描述这个 PR 做了什么、为什么 -->

Closes #

## 变更类型

- [ ] 新功能（feat）
- [ ] 缺陷修复（fix）
- [ ] 文档（docs）
- [ ] 重构 / 性能（refactor / perf）
- [ ] 测试 / CI（test / ci）
- [ ] 课程内容（courses，须符合 CC BY-NC-SA 4.0 与 `license-check`）

## 自查清单

- [ ] `node scripts/verify.mjs` 全部通过（语法检查 + 4 组单测 + 许可校验）
- [ ] `python3 src/build/build.py` 构建成功，`site/index.html` 与单文件体积正常（< 2.6 MB）
- [ ] 浏览器模块保持经典 IIFE，加载期无异常、无网络请求
- [ ] 外部引擎具备降级路径（native / 内置内核 / CPU）
- [ ] 新增/修改的课程内容已在 `meta.credits[]` 完整署名，界面无出处标签
- [ ] 如涉及内核补丁，已同步更新 `docs/ARCHITECTURE.md §2`
- [ ] 已用无头浏览器验证受影响的实验深链接（`#<labId>`）无 `Uncaught`

## 截图 / 录屏（可选）

<!-- 界面或动画改动请附前后对比 -->
