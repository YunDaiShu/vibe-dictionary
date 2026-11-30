## 这次改了什么

<!-- 一句话说清。涉及词条/风格请给 slug，涉及页面请给路径。 -->

## 检查清单

数据与构建：

- [ ] 跑过 `node tools/build.mjs`，构建产物已一起提交
- [ ] 跑过 `node tools/check.mjs`，输出里没有失败项
- [ ] 改了样式或页面结构时，跑过 `node tools/audit.mjs`、`node tools/test-viewport.mjs`、`node tools/test-ui.mjs`（CI 的 `browser` job 也会跑这三项；本地跑需要有 Edge/Chrome）

内容质量：

- [ ] 没有新增站内死链（`check.mjs` 的「站内死链」为 0）
- [ ] 新增词条的页面汉字数 ≥600
- [ ] 没有为凑模板硬塞演示：新增的 `flow.mock.kind` 用定制演示（CUSTOM_KINDS），需要模板时已在描述里说明理由
- [ ] 三条要点各带内联演示，自测三道选项且 `explain` ≥40 字

截图：

- [ ] 改了可见页面的话，附改动前后的截图（1920×1080）

## 实测数字

<!-- 贴 check.mjs 的关键输出：词条总数、定制演示占比、最少汉字数、死链数、sitemap 条数、CSS/JS gzip 体积 -->

```text

```

## 相关 Issue

<!-- Fixes #xx -->
