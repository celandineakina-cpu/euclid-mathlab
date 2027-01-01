# 课程包与资料管线

## 1. 原则

课程内容**不自创正文**，而是「资料聚合 + 深度融合」：

| 层 | 来源 | 产物 |
|---|---|---|
| 章节骨架 | 国家级在线开放课程公开大纲（同济高数系列、同济/清华线性代数等） | 课程包章节树（`chapters[]`） |
| 正文改写源 | OpenStax Calculus Vol. 1–3、MIT OCW 18.01/18.02/18.03/18.06、LibreTexts（CC BY-NC-SA 4.0） | 实验旁白 `narration`、分步 `steps`、任务 `tasks`、`labscript` 示例 |
| 可视化 | 3Blue1Brown 官方 B 站频道等（仅链接） | `videoLinks[]`（`type: "link"`，不搬运视频） |
| 定位符 | 国内版权教材 | 仅 `outline_source` 章节号（如「同济高数 §3.1」），不复制正文 |

**界面零出处标签**：应用内不显示「来源：xxx」；所有署名、链接、许可完整保存在课程包
`meta.credits[]`，并在应用「引擎 → 关于」页统一展示（CC BY-NC-SA 4.0 的署名要求）。

## 2. 管线

```text
src/pipeline/
  fetch.mjs          采集：限速抓取 OpenStax GitHub 结构树 / MOOC 公开大纲 / LibreTexts 许可页
                     → cache/sources.json（每条含 {id,title,url,license,attribution,snippet}）
  map.mjs            映射：大纲知识点 ↔ 28 个实验 ID ↔ 3B1B 视频 ↔ 教材章节
                     → cache/map.json
  fuse.mjs           融合：按章节把资料改写成旁白/任务/分步/实验脚本
                     → src/courses/*.json + index.json
  license-check.mjs  校验：credits 完整性、NC 标记、仅链接约束、界面零出处字样
  upload.mjs         发布：刷新 index.json、生成云端写入 SQL / 清单
```

执行顺序：

```bash
npm run courses:build      # fetch → map → fuse → license-check（完整重建，需要网络）
npm run courses:license    # 只跑许可校验（CI 使用）
```

> `fetch.mjs` 对不可达或缺少逐页许可标签的源会如实记录为 `unreachable` / `license_excluded`，
> 不会伪造内容；重跑时已缓存的页面在 `src/pipeline/cache/`（已被 `.gitignore` 排除）。

## 3. 课程包结构

```jsonc
{
  "id": "calculus",
  "title": "高等数学",
  "meta": {
    "credits": [
      {
        "source": "OpenStax Calculus Volume 1",
        "url": "https://openstax.org/details/books/calculus-volume-1",
        "license": "CC BY-NC-SA 4.0",
        "attribution": "Strang, G. & Herman, E. ... Access for free at openstax.org. (CC BY-NC-SA 4.0)",
        "type": "content",
        "nonCommercial": true
      }
    ]
  },
  "chapters": [
    {
      "index": 1,
      "title": "……",
      "outline_source": "同济高数 §1.1",
      "labs": ["surface", "datafit"],
      "narration": "融合改写后的教学旁白（无出处标签）",
      "steps": ["……"],
      "tasks": ["……"],
      "labscript": "x=-3:0.2:3; y=x.^2-2; plot(x,y)",
      "videoLinks": [{ "title": "微积分的本质 · 系列合集", "url": "https://www.bilibili.com/video/…", "type": "link" }]
    }
  ]
}
```

每门课的 `labscript` 示例都能在「工作台」中直接运行（35/35 实测通过；需按章节顺序在同一个
REPL 会话里执行时，变量会自然延续）。

## 4. 校验规则（`license-check.mjs`）

1. 每条非原创条目必须有 `source / url / license / attribution`。
2. 视频条目必须 `type: "link"`，禁止内嵌视频文件。
3. 国内版权教材只能出现章节定位符，不得复制正文。
4. NC 许可条目必须带 `nonCommercial: true`。
5. `narration / steps / tasks / title` 等界面字段不得出现「来源：」「Source:」「OpenStax」等出处字样。
6. 任一规则失败 → 退出码 1，阻断构建。

## 5. 新增课程

1. 在 `map.mjs` 的 `COURSE_BLUEPRINT` 增加课程定义（章节 → 实验映射）。
2. 运行 `npm run courses:build`；或手工在 `src/courses/` 新增 JSON 并跑 `npm run courses:license`。
3. `src/build/build.py` 会自动内嵌所有 `src/courses/*.json` 并拷贝到 `site/courses/`。
