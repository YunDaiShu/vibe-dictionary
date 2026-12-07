# 贡献指南

这个站没有后端、没有数据库、没有第三方依赖。所有内容都是 `terms/` 与 `styles/` 下的 JSON，页面由 `node tools/build.mjs` 从这些 JSON 生成，构建产物（`t/`、`index.html`、`sitemap.xml` 等）一并提交进仓库。

所以贡献流程很短：改 JSON → 构建 → 跑校验 → 提交。下面按「加词条」「加风格」「本地预览」「提交信息」四段写。

---

## 环境

- Node.js 18 或更新版本，不需要 `npm install`。
- 后三项浏览器校验需要本机装有 Microsoft Edge（`tools/*` 里的脚本会去 `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe` 与 `C:/Program Files/Microsoft/Edge/Application/msedge.exe` 找）。
- 硬规定都在 [RULES.md](RULES.md)，动笔前请扫一遍：视口基准 1920×1080、演示优先定制、圆角三档令牌、每批 50 条的批次规范。

---

## 加一个词条

### 1. 挑一个已有的词条当模板

`terms/` 下 912 个 JSON，一条一个文件。找一条和你准备写的词条类型相近的，整份复制过来再改，比从空文件开始写省事：

```bash
cp terms/accent-color.json terms/your-slug.json
```

文件名就是 slug，也是 URL（`t/<slug>.html`）。slug 只能小写字母、数字和连字符（`^[a-z0-9]+(-[a-z0-9]+)*$`），不能重名。

### 2. 字段要求

必填字段与硬性判据（这些不是建议，`tools/check.mjs` 逐条检查，不过就构建失败）：

| 字段 | 要求 |
| --- | --- |
| `slug` | 小写字母 / 数字 / 连字符，全站唯一，与文件名一致 |
| `zh` / `en` | 中文名与英文名都要有 |
| `category` | `frontend` `design` `backend` `tooling` `ai` `product` `git` `testing` 之一 |
| `tier` | `a` 精选 / `b` 标准 / `c` 对照；`c` 层必须写 `canonical` 指回主词条 |
| `question` | 一句口语提问，以「吗」「呢」「？」结尾 |
| `definition` | 一句话定义，**不超过 40 字** |
| `example` | 一句话场景例子 |
| `prerequisites` | 相关词条的 slug 数组，必须是已存在的 slug |
| `prompts.vague` | 模糊口语误区：别人可能会怎么说错、做错 |
| `prompts.precise` | 精准约束：必须包含「做什么」「边界」「验收」三段意思，检查脚本按关键词匹配（做什么/目标/要求、不要/仅/只/边界/限制、验收/确认/检查/验证） |
| `flow.kind` | 演示骨架，取 `mini-browser` / `sequence` / `code-compare` / `tree-diff` / `timeline` / `table` |
| `flow.steps` | 3–6 步，每步有 `label`、`caption`、`highlight` |
| `flow.mock` | 演示的形态与数据，见下一节 |
| `points` | **恰好 3 条**，每条 `title` + `body` + 内联 `demo` |
| `quiz` | `options` **恰好 3 个**，`answer` 为 0–2，`explain` **至少 40 字** |
| `further` | 官方外链数组，每项 `label` + `url`，优先 MDN / 规范原文。**加链接前先读 [`docs/link-verification.md`](docs/link-verification.md)**——那里面记着九种会把好链接误判成坏链接的假信号、关键词计数的三个坑，以及取材黑名单 |
| `summary` | 一句话收尾 |

可选字段：`aliases`（别名）、`aliasNotes`（叫法说明，会渲染成词条页的「叫法与区别」区块；可以写同义叫法，也可以写「不是别名但读者会问到」的边界，比如「部分应用」之于柯里化）、`canonical`、`updated`（改成你提交的**UTC**日期：`date -u +%F`。CI 跑在 UTC，用本地日期时若你在 +0800，00:00–08:00 之间会被判成未来日期）。

### 3. `flow.mock.kind` 只能取 CUSTOM_KINDS

演示分两类，`tools/check.mjs` 按 `flow.mock.kind` 统计。**新词条请用定制演示**：

```
CUSTOM_KINDS  = compare, spacing, spec, scope, panels, browser, network, pipeline, duo, workspace
TEMPLATE_KINDS = form, sequence, code-compare, tree-diff, timeline, table
```

- 取值只能落在这两张表里，写别的值直接报错「未知演示类型」。
- **模板六种（`form` / `sequence` / `code-compare` / `tree-diff` / `timeline` / `table`）不是优先项**，只留给「主线确实是流程或结构」的概念。判定顺序（RULES.md R4）：能用两张图并排对比讲清的 → 定制；主线是「先发生 A 再发生 B」的 → 模板；模板填进去需要补一句「这里只是示意」才自圆其说的 → 说明模板不贴合，改定制或者干脆不放演示。
- 定制演示占比下限 20%，由 `check.mjs` 统计，低于下限即失败。**当前 912 条里 910 条是定制演示（`check.mjs` 报 100%），剩 2 条是模板，不要把它拉低。**
- 三条要点里的内联演示（`points[].demo.kind`）目前用过：`bars`、`buttons`、`chips`、`code`、`pipeline`、`quote`、`workspace`。

### 4. 正文长度：每个词条页不少于 600 汉字

`tools/check.mjs` 会把生成后的词条页去掉标签、脚本、样式，数中文字符数，**最少的一条不足 600 汉字就算失败**（当前最少的一条是 `t/workspace.html`，1109 汉字）。写的时候不要盯着 600 这个数字凑，把 `example`、三条 `points.body`、`flow.steps[].caption`、`quiz.explain` 都写实，一般自然就过了；过不了说明内容还空。

**不许用模板句凑字数。** 站里曾有 286 条词条在每个要点正文末尾追加同一句「这一条的验收标准：把「<要点标题>」变成可检查的清单项，做到才算过，没做到就继续改。」，再加自测解析尾部的「回到「<词条名>」的定义再读一遍，三个选项的差别会更清楚。」，以及 `example` 与 `summary` 各自一句同构套话。这些句子换条词条只换名词，正是 RULES R6 禁的「用模板拼字符串」；更麻烦的是，它们恰好是那些词条过 600 字线的原因——删掉就掉到 500 出头。

`check.mjs` 会打印这条存量（只报数、不失败）：

```
模板填充句              0 条待重写（共 912 条）
```

**新写的词条不许把这个数字变大。** 判据：`grep -c '这一条的验收标准\|的定义再读一遍' terms/<slug>.json` 必须为 0。

字数该由什么承担：一个能当场做的检查动作、一个真实的失败场景、一个有一手来源的数量级、或一处差异对比。三条要点各挑一种，**同一词条里三句的句式结构要不同**——三条都写成「验收时看 X」，只是换了个模板。自测解析要讲清本题里另外两个选项错在哪，不写「回去读定义」。词条自己教的规则，示例第一条就得遵守（`json` 那条曾用单引号写键名，违反了它自己的要点一）。

### 5. 不要写成 AI 腔

具体禁止项（RULES.md R6）：紫色渐变、发光边缘、无理由的圆角与阴影、emoji 当图标、大标题配三列图标方格、「赋能 / 闭环 / 一站式」这类空话、每段都在排比。例子数据要像真的：写 1,238 位用户、+1.83%、昨天 16:12，不写 1,000 位用户、+10%、张三李四。

### 6. 构建与校验

```bash
node tools/build.mjs && node tools/check.mjs
```

加完一条就至少跑这两条。改动涉及样式或页面结构时，再跑浏览器三项：

```bash
node tools/audit.mjs
node tools/test-viewport.mjs
node tools/test-ui.mjs
```

或者一次跑完 `npm run verify`。

五条全绿再提 PR。构建产物（`t/`、`index.html`、`categories.json`、`sitemap.xml`、`rss.xml`、`index.json` 等）要一起提交——CI 会检查构建后工作区是否干净。

---

## 加一个风格

风格库在 `styles/` 下，一个风格一个 JSON，构建时生成 `styles/<slug>.html`。`styles/related-terms.json` 是「风格 → 相关术语」的映射文件，单独处理，不是风格，加风格时不要动它。

以 `styles/notes.json` 为例，字段是：

| 字段 | 说明 |
| --- | --- |
| `slug` | 风格标识，也是文件名与 URL |
| `zh` / `en` | 中文名与英文名 |
| `tag` | 标签，通常写 `设计风格` |
| `summary` | 一句话说清这个方向的视觉特征与感觉 |
| `tokens` | 令牌：`bg`、`panel`、`text`、`muted`、`accent`、`border`、`radius`、`shadow`、`font` |
| `preview` | 样例排版的内容：`nav`（导航项数组）、`h1`、`sub`、`cta`、`cards`（`title` + `line` 的数组） |
| `principles` | 三条原则，每条 `title` + `note` + `demo`（`color` / `space` / `type` 之类） |
| `whenToUse` | 适用场景，`title` + `desc` |
| `refs` | 参考来源，`label` + `url` |
| `avoid` | 什么场景不要用，`title` + `desc` |
| `updated` | 最后更新日期 |

要点：

- `tokens` 里的颜色与描边要真的体现这个风格。示例内容用英文短句（`preview.h1` 之类），长度接近真实站点的一句话标题，不要把整段中文塞进样例。
- 配色遵守 RULES.md 5.3：不用纯黑 `#000000` 与纯白 `#ffffff`；圆角值走三档令牌（8 / 12 / 18px）或 `0`。
- 加完跑 `node tools/build.mjs && node tools/check.mjs`，风格页数量由脚本统计。

---

## 本地预览

```bash
node tools/serve.mjs 8100
# 浏览器打开 http://127.0.0.1:8100/
```

`serve.mjs` 只读仓库文件，不写磁盘；它会打印本机 IP，手机也能连同一个地址看。

改完 JSON 记得重新构建，否则预览的还是旧页面：

```bash
node tools/build.mjs
```

---

## 提交信息风格

一行说清做了什么，中文，前缀用下面几个之一：

```
词条: 新增 accent-color（设计）
词条: 补 web-vitals 的验收提示词
风格: 新增 notes 笔记纸
样式: 词条页提示词卡圆角改为 15px
修复: 分类页死链 t/legacy-grid.html
构建: check.mjs 增加自定义演示占比统计
文档: README 补部署步骤
校验: 更新 test-viewport.mjs 的容差注释
```

规则：

- 一次提交只做一件事。加词条和改样式不要混在一个提交里。
- 不要写「update」「fix bug」「优化一下」这种看不出改了什么的信息。
- 涉及数字的改动（词条数、体积、占比）把实测数字写进提交信息或 PR 描述，方便复核。

---

## PR 检查清单

提交 PR 时按模板逐条勾选：五条校验跑过、无新增死链、无模板演示硬塞、词条正文 ≥600 汉字、附截图（改了页面时）。CI 只跑 `build` + `check` + 产物一致性，浏览器三项需要你在本地跑过并贴结果。
