# Vibe 术语词典

742 条 AI 与开发术语的中文说明。每条都是一句话解释、一个能点开看的例子、两档可以直接抄给 AI 的提示词，外加一道三选一的自测。

![词条 742](https://img.shields.io/badge/terms-742-b34700)
![许可 MIT + CC BY 4.0](https://img.shields.io/badge/license-MIT%20%2B%20CC%20BY%204.0-2a251d)
[![CI](https://github.com/yundaishu/vibe-dictionary/actions/workflows/ci.yml/badge.svg)](https://github.com/yundaishu/vibe-dictionary/actions/workflows/ci.yml)

站点在 <https://yundaishu.github.io/vibe-dictionary/>，仓库在 <https://github.com/yundaishu/vibe-dictionary>。

![首页目录](docs/home.png)

## 为什么会有这个站

让 AI 改代码的时候，它常说「这里加个兜底」「这是乐观更新」。这些词听多了会以为自己懂了，真动手又不敢。去搜一遍，拿到的是英文文档、讲概念的文章，还有互相矛盾的博客。

所以每条词条都按同一个顺序写下来。这个词指什么，它在页面上长什么样，你要跟 AI 说什么它才做得对。正文用中文写，例子和演示放在本地，断网也能看。

## 一条词条里有什么

打开任意词条页，从上往下是这些内容。

- 一句口语提问，就是你在工位上真会问出口的那句，比如「复选框那个默认蓝，能不能换成品牌色又不自己画一个假的？」
- 一句话定义，40 字以内，说清它是什么
- 一个具体例子，说明这东西用在哪、省掉什么
- 两档提示词。左边是新手容易说错的口语版，右边是能直接粘给 Cursor 或 Claude Code 的版本，按做什么、边界、验收三段写，带一键复制
- 分步演示，3 到 6 步，每步高亮一个局部，讲这一步在管什么
- 一道三选一的自测，选完给解释，可以重做
- 三条要点，每条正文旁边配一个内联演示，有对比条、间距样张、代码块这些形态
- 官方外链，指向 MDN、web.dev 这类一手来源
- 一个「这一条哪里不对？」的链接，点开就是预填好词条名、slug 与页面地址的 Issue 新建页

页面左侧有本页目录，右上角可以把整条词条复制成 Markdown。

![词条页](docs/term.png)

## 站点里有哪些页

| 页面 | 路径 | 内容 |
| --- | --- | --- |
| 首页目录 | `index.html` | 742 条按 10 个一级分类分组（66 个二级分类），每个分类的第一组是「入门」，先回答这个分类在管什么；左边分类导航带条数，侧栏有筛选与排序 |
| 起步路线 | `start.html` | 三条路线串起 28 条已有词条：先看网页怎么来的，再学怎么把需求说清楚，最后把一处改动落到自己项目上 |
| 分类页 | `<分类>/index.html` | 前端 204、小程序 10、设计 130、AI 81、游戏 25、产品 48、技术栈 85、后端 105、Git 28、测试 26 |
| 词条页 | `t/<slug>.html` | 735 个词条页，正文直接写在静态 HTML 里；另有 7 个别名跳转页 |
| 全部词条 | `all.html` | 一页列完，按字母索引 |
| 风格库 | `styles/index.html` 与 `styles/<slug>.html` | 52 种成体系的视觉方向，每种带一个真实排版样例 |
| 动效 | `motion/index.html` | 12 组交互示例，共 50 个可以上手操作的动效细节 |
| 收藏 | `favorites.html` | 收藏的词条与风格，存在浏览器本地 |
| 搜索 | `search.html` | 站内搜索，索引是构建时生成的 `index.json` |
| 支持本站 | `support.html` | 成本结构与「不做什么」：不接广告、不卖词条位置、不做付费墙；收款渠道未开通时不渲染假按钮 |
| 兜底页 | `404.html` | 任意没命中的地址都落到这一页：说明地址没了，再给三条出路（站内搜索 / 起步路线 / 全部词条）。不进 sitemap |

另外有 581 条英文词条放在 `en/`（每条与中文版同源，`terms-en/` 有守卫校验字段完整与不混中文；十个分类的总论都有英文版，各条按「先看哪三条」给出学习顺序），还有 `rss.xml`、`sitemap.xml`（1395 条 URL）和 `robots.txt`。

![风格库](docs/styles.png)

## 跑起来

需要 Node 18 以上。没有第三方依赖，不用 `npm install`，仓库里也没有 `node_modules`。

```bash
node tools/serve.mjs 8100
```

打开 <http://127.0.0.1:8100/> 就能看。页面已经生成好提交在仓库里，克隆下来直接能用。

改过 `terms/*.json` 或 `styles/*.json` 之后要重新生成。

```bash
node tools/build.mjs
```

## 数据就是页面

站长这样，没有数据库，也没有后端。一个词条就是一个 JSON 文件，文件名就是 URL 里的 slug，构建脚本把它渲染成静态页面。想加词条，加一个文件再跑一次构建就行。

| 字段 | 说明 |
| --- | --- |
| `slug` | 词条标识，也是文件名与 URL。只能小写字母、数字、连字符 |
| `zh` / `en` | 中文名与英文名，页面上成对显示 |
| `category` | 所属分类，取 `frontend`、`design`、`backend`、`tooling`、`ai`、`product`、`git`、`testing` 之一 |
| `tier` | 分层，`a` 精选、`b` 标准、`c` 对照 |
| `question` | 一句口语提问 |
| `definition` | 一句话定义，40 字以内 |
| `example` | 一个具体例子 |
| `prerequisites` | 先要懂的相关词条 slug 数组，页面渲染成「先知道」链接 |
| `prompts` | 两档提示词，`vague` 是口语误区版，`precise` 含做什么、边界、验收三段 |
| `flow` | 分步演示。`kind` 决定演示骨架，`steps` 是 3 到 6 步，`mock` 是演示形态与数据 |
| `points` | 三条要点，每条有 `title`、`body` 和一个内联 `demo` |
| `quiz` | 自测题，`question` 加恰好三个 `options`，`answer` 是正确项下标，`explain` 是讲解 |
| `further` | 官方外链数组，每项有 `label` 和 `url` |
| `summary` | 一句话收尾 |

还有几个可选字段，`aliases` 是别名，`aliasNotes` 是叫法说明（**会渲染**成词条页上的「叫法与区别」区块，既写同义叫法，也写「不是别名、但读者会问到它」的边界，例如「部分应用」之于柯里化）、`canonical` 让 C 层对照词条指回主词条、`updated` 是最后更新日期。

## 五条校验

改完数据都要跑一遍。前两条只有 Node 就够；后三条要真实浏览器，本机装了 Edge 或 Chrome 即可，CI 里由 `browser` job 自动探测。

| 命令 | 作用 |
| --- | --- |
| `node tools/build.mjs` | 生成全部页面、`sitemap.xml`、`index.json`、`rss.xml` |
| `node tools/check.mjs` | 字段合规、词条页数量、最少汉字数（600）、单 h1、站内死链、分类计数、sitemap 条数、圆角令牌（R9）、导航首项文案一致性、404 兜底页（单 h1 / 站点前缀 / 不进 sitemap）、叫法说明 aliasNotes 的形状与内容、summary 等字段的拼接痕迹（句号后紧跟逗号 / 连续句号 / 句号后跟空格 / 相邻两句重复）、关系完整性（canonical 与 prerequisites 指向必须存在且不得成环）、自测题答案位置分布、CSS 与首屏 JS 的 gzip 体积 |
| `node tools/audit.mjs` | 用真实浏览器复查全局规则与无障碍，包括重复 id、按钮可读名称、圆角形状、`[hidden]` 是否真的隐藏、暗色对比度、减少动效下内容是否可见、外部请求数、控制台报错 |
| `node tools/test-viewport.mjs` | 1920×1080 基准视口逐条实测（词条页 980px、列表页 ≤1840px、叙事页正文列 1080px），再测 1440×900、1366×768、768×1024、375×812 四档回归视口 |
| `node tools/test-ui.mjs` | 交互实测，覆盖复制按钮、分步演示、自测、键盘聚焦 |

想一次跑完就执行 `npm run verify`。

CI 跑两个 job。`verify` 在 ubuntu 上做构建、`check.mjs`，再比一次「构建产物与提交内容一致」（`git status --porcelain`）——产物是提交进仓库的，构建完工作区必须干净。`browser` 同样在 ubuntu 上，先探测 runner 上的 Chrome（没有就装），再跑 `test-viewport`、`test-ui`、`audit` 三项。浏览器路径由 `tools/browser.mjs` 跨平台查找，可用 `CHROME_PATH` 覆盖。

体积数字以 `check.mjs` 的输出为准。最近一次实测是全站 CSS 合计 gzip 42.8KB，首屏 JS 18.1KB。CSS 预算上限 48KB，写在 `RULES.md` 里，调整要在 `check.mjs` 注明原因，改过样式之后这两个数字会有零点几 KB 的浮动。

## 部署到 GitHub Pages

先把仓库推到 GitHub，主分支用 `main`。仓库 Settings 里找 Pages，Source 选 Deploy from a branch，分支选 `main`，目录选 `/ (root)`，保存。等 `https://yundaishu.github.io/vibe-dictionary/` 能打开，站点里 canonical、RSS 和 sitemap 用的就是 `tools/build.mjs` 顶部的 `SITE` 常量。

接下来验证 Bing 站点所有权，两种方式挑一种。用文件的话，把根目录的 `BingSiteAuth.xml.example` 复制成 `BingSiteAuth.xml`，把 `<user>` 里的占位文字换成控制台给出的 code。这个文件必须公开提交，Bing 要能抓到它才能验证，里面的 code 本身不是密码。推送后确认 `https://yundaishu.github.io/vibe-dictionary/BingSiteAuth.xml` 能打开，再回 Bing 点 Verify。用 meta 标签的话，把控制台给出的 content 值填进 `tools/build.mjs` 顶部的 `BING_VERIFY` 常量，跑一次构建，全站 `<head>` 会带上 `<meta name="msvalidate.01" content="…">`。

验证过后提交 sitemap。Bing 控制台里找 Sitemaps，添加 `https://yundaishu.github.io/vibe-dictionary/sitemap.xml`。`robots.txt` 里已经写了同一行 `Sitemap:`，多数情况下会被自动发现。

IndexNow 已经自动接入了，不用手动 POST。仓库根目录的 `<key>.txt`（32 位小写十六进制，文件名与内容都是 key）由 `tools/build.mjs` 顶部的 `INDEXNOW_KEY` 常量在构建时写出，两边永远是同一个值。

`.github/workflows/indexnow.yml` 在每次推送到 `main` 后跑一次：先 `git fetch --depth=2`，再用 `git diff --name-only HEAD^ HEAD` 取出这次提交里新增或改动的 `*.html`，转成站点绝对 URL（`index.html` 结尾的转成目录形式，和页面 canonical 一致），非空时用一次 `curl` POST 到 `https://api.indexnow.org/indexnow`。

提交只打日志不打红：响应码会打印出来，200 / 202 之外（限流、key 未生效等）不影响 Pages 部署。换 key 时只改 `tools/build.mjs` 的 `INDEXNOW_KEY` 一行，重新构建会生成新的 `<key>.txt`，旧文件删掉即可。

## 目录结构

```text
Vibe Dictionary/
├── terms/                 742 个词条 JSON，一条一个文件
├── terms-en/              581 条英文词条 JSON
├── styles/                52 个风格 JSON，加一个 related-terms.json（相关术语映射，不算风格）
├── src/main.js            交互层，管复制、步进、自测、暗色切换、搜索、收藏
├── assets/tokens.css      颜色、间距、圆角、字号令牌
├── assets/base.css        排版与基础元素
├── assets/components.css  卡片、演示、词条页等组件样式
├── tools/build.mjs        构建脚本，读 JSON 生成全部页面
├── tools/check.mjs        验收自检
├── tools/audit.mjs        浏览器全局规则与无障碍复查
├── tools/test-viewport.mjs 基准视口与回归视口实测
├── tools/test-ui.mjs      交互实测
├── tools/serve.mjs        本地静态服务器
├── t/                     生成的 742 个词条页，加 7 个别名跳转页
├── ai/ backend/ design/   生成的 10 个分类页
│   frontend/ game/ git/
│   miniprogram/ product/
│   testing/ tooling/
├── styles/*.html          生成的 52 个风格页
├── en/                    生成的英文首页与 581 个英文词条页
├── index.html             生成的首页目录
├── all.html               生成的全部词条
├── search.html            生成的搜索页
├── favorites.html         生成的收藏页
├── motion/index.html      生成的动效演示
├── 404.html               生成的兜底页（站内链接写站点根前缀，任意深度 URL 都不会断）
├── start.html             生成的起步路线页（三条路线串已有词条）
├── support.html           生成的支持页（成本、不做什么、收款入口开关）
├── index.json             生成的搜索索引
├── categories.json        生成的分类与条数
├── subcats.json           二级分类的唯一手写来源（10 个一级分类共 66 个，各分类首组为「入门」）
├── data/start.json        起步路线的手写内容源（data/ 下其余 cards-*.json 是构建产物）
├── sitemap.xml             生成的 1395 条 URL
├── rss.xml                生成的订阅源
├── docs/                  文档配图
├── LICENSE                代码许可（MIT）
├── LICENSE-CONTENT        内容许可（CC BY 4.0）
├── .gitignore             忽略临时 profile、凭证与 Bing 验证文件
├── RULES.md               项目硬规定
├── CONTRIBUTING.md        贡献指南
├── CHANGELOG.md           版本记录
└── .github/               CI 配置与 Issue、PR 模板
```

改完数据记得重新构建，产物是提交进仓库的，CI 会检查构建之后工作区是否干净。

## 贡献

报错和提需求都走 <https://github.com/yundaishu/vibe-dictionary> 的 Issue，改内容走 Pull Request。字段要求、演示类型、提交信息风格写在 [CONTRIBUTING.md](CONTRIBUTING.md) 里。

## 许可

代码在 `tools/`、`src/`、`assets/`，用 [MIT 许可](LICENSE)。词条与风格数据，以及由它们生成的正文和分类页，用 [CC BY 4.0](LICENSE-CONTENT)，转载或改编要署名并链回本站。

## 致谢

选题时看过 [vibe-hub.org](https://vibe-hub.org) 和 [vocab.design](https://vocab.design) 的术语清单，用来确认哪些词值得写、按什么顺序写。正文、例子、提示词和演示都是原创，参考来源逐条列在各词条的官方外链里。
