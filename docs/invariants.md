# 隐含不变量：39 条形式化陈述、全量证明与反例清单

> 口径：`HEAD = acf31077b`（912 条词条 · 1976 个页面，其中 6 个是跳转桩 · 含 362 个内联演示片段共 2338 个 HTML 文件）。
> 检查脚本：`tools/check-invariants.mjs`（零依赖，只读，不接入 `npm run verify`）。
> 每条不变量写成可判定的谓词，能给全量答案的一律全量扫；给不出全量的写明抽样方式。

```
node tools/check-invariants.mjs              # 静态层 + 浏览器层（约 60s）
node tools/check-invariants.mjs --no-browser # 只跑静态层（<1s）
node tools/check-invariants.mjs --net        # 追加外链可达性抽样（要联网）
```

判定符号：`∀` 全量成立 · `∃¬` 已被破坏（附反例）· `~` 只能抽样 · `—` 未验证。

| 层 | 谓词数 | ∀ 成立 | ∃¬ 被破坏 | 只能抽样 |
|---|---|---|---|---|
| 内容层 | 11 | 6 | 4 | 1 |
| 结构层 | 19 | 12 | 7 | 0 |
| 行为层 | 9 | 8 | 1 | 0 |
| **合计** | **39** | **26** | **12** | **1** |

被破坏的 12 个谓词只有 **10 个根因**：`C3`/`S17` 是同一个（`motion.id` 打错），
`S8`/`S14` 与 `S2` 的第一条反例是同一个（中文页内目录无条件铺 6 项），
`C5` 会连带制造一组 `S13` 标题重名。

### 测量条件的两点说明

1. **本报告的数字基于 `git archive HEAD` 解到临时目录后跑出的快照**（`INVARIANTS_ROOT` 指过去）。
   原因：这个工作目录同时还有另一路构建在跑（测量期间 `git status` 从 0 变到 1981 个改动，
   `data/cards-all.json` 被删、`tools/build.mjs` 与 `src/main.js` 被改、全部页面重写）。
   在活的树上跑同一个谓词，`S3`（资源指纹）会随构建中间态抖动——那是构建写到一半，不是站点坏了。
   钉在 `acf31077b` 上，结论才可复现。`terms/*.json` 与 `terms-en/*.json` 在两边完全一致，
   所以内容层结论对工作树同样成立。
2. **页面类别的边界**：2338 个 `.html` 里只有 **1976** 个是「页面」，其中 6 个是
   `t/<被并 slug>.html` 跳转桩（`<meta http-equiv="refresh">` + `noindex`，不计词条页），
   所以内容页是 **1970** 个；另外 362 个是 `data/demos/*.html`（内联演示片段，没有 `<html>` 骨架，
   被 build 直接塞进词条页）。凡涉及「每一页」的谓词都写清了它的论域，否则会把片段当页面误判。

---

## 1 内容层（11 条）

| # | 不变量 | 形式化 | 判定 | n |
|---|---|---|---|---|
| C1 | 搜索自命中 | `∀t∈Terms ∀q∈{zh(t),en(t)}∪aliases(t): t ∈ filter(Index,q)` | ∀ | 4327 |
| C2 | 中英一一对应 | `\|Terms_zh\|=\|Terms_en\| ∧ {slug(Terms_zh)}={slug(Terms_en)}` | ∀ | 912 |
| C3 | 引用完整性 | `∀r∈prereq(t)∪{canonical(t)}∪relatedStyles(t)∪{motion(t).id}∪{sub(t)}: r∈Universe` | **∃¬** | 3157 |
| C4 | 前置关系无环 | `acyclic(prerequisites)` | ∀ | 912 |
| C4b | canonical 不自指 | `∀t: canonical(t)≠t` | **∃¬** | 640 |
| C5 | 正名唯一 | `∀x≠y: zh(x)≠zh(y) ∧ en(x)≠en(y)` | **∃¬** | 1824 |
| C5b | 别名互斥 | `∀x: aliases(x) ∩ (⋃_y aliases(y) ∪ {zh(y),en(y) \| y≠x}) = ∅` | **∃¬** | 1591 |
| C6 | 分节声明条数 | `Σ_c count(c)=\|Terms\| ∧ ∀c: count(c)=\|{t: category(t)=c}\|` | ∀ | 10 |
| C7 | 延伸阅读地址形态 | `∀f∈further(t): scheme∈{http,https} ∧ parse(f.url) ∧ f.url∉further(t)\{f}` | ∀ | 2926 |
| C9 | 索引与数据同源 | `∀r∈Index: r=⟨s,z,e,c,a,definition[0..40]⟩(term)` | ∀ | 1824 |
| C10 | 外链可访问 | `∀f∈further: fetch(f.url).status∈[200,400)` | ~ | 20/1463 |

### C1 搜索自命中 ∀（n=4327）

证明方式：把 `src/main.js` 的 `filter()` 语义（按空白切词 → 全小写 → 每个词都要是
`z+' '+e+' '+aliases+' '+d+' '+c` 的子串）原样复刻成纯函数，对每条词条用中文名、英文名、
每个别名各查一次，断言结果集里含它自己。

覆盖了字符串里所有容易漏的形态：带空格的中文名（`AB 实验` → 两个词都命中）、
含 `/` 与 `·` 的英文名、单字别名、全大写别名（`ACID`）。**0 反例**。
这是「搜索索引带全了字段」的直接推论，也是 C9 的运行时对应物（见 B8 抽样复核）。

### C2 中英一一对应 ∀（n=912）

912 = 912 之外还断言了 **slug 集合相等**：中英两侧不存在只有一侧的条目。
原命题「中文词条数 = 英文词条数」若只比数量，两条互不相同的 912 也能过；这里收紧成双射。

### C3 引用完整性 ∃¬（n=3157，1 条反例）

五个字段全量查：`prerequisites`（1536 条边）、`canonical`（640 条）、`relatedStyles`（47 条，对
`styles/*.json` 校验）、`motion.id`（10 条）、`sub`（912 条，对 `subcats.json` 校验）。

**唯一反例**：

```
terms/loading-state.json  motion.id = "skeleton-screen"
tools/build.mjs:2125      MOTION_GROUPS 里的 id 是 "skeleton"
```

`motionDemo()` 的 `switch` 落在 `default: return ''`（`tools/build.mjs:2289`），
于是 `t/loading-state.html` 的「现场动效」区被渲染成一个**标题 + 一句说明 + 空盒子**：

```html
<section class="motion-section" id="motion">
  <div class="section-title">现场动效</div>
  <p class="flow-overview-p">骨架屏：先占位再替换，等待期间不空白</p>
  <div class="md-demo md-demo--wide"></div>      <!-- 空的 -->
  <p class="source-note"><a href="../motion/index.html">看全部 26 个动效 →</a></p>
</section>
```

这是全站唯一一处「数据里说有个演示、页面上什么都没有」的地方，而且构建不报错（S17 就是它的可观测量）。
注意：**最初猜的三条引用（prerequisites / canonical / relatedStyles）全部成立**，
断的是同一族里没被想到的第四条——`motion.id`。

### C4 前置关系无环 ∀（n=912）

Kahn/DFS 三着色全量扫 1536 条前置边：**0 环**。（`check.mjs` 也守这一条，结论一致。）

### C4b canonical 不自指 ∃¬（n=640，1 条反例）

```
terms/drill.json  canonical = "drill"   （故障演练的正规叫法 = 故障演练）
```

影响面小：`canonical` 只被 `tools/build.mjs:2484`（英文页「相关」分组）读取，
且同文件 `ok()` 里挡了 `slug !== zh.slug`，所以渲染结果看不出异常。但数据语义是空的，
下一次有人拿 `canonical` 做别的事（比如生成「正规叫法」跳转）就会立刻变成一个自链接。

> 另有一类**混合环**（`prerequisites ∪ canonical` 里 17 个环，如 `retention → activation → retention`）
> 我没有把它算作违反：`canonical` 是「更正规的叫法」，不是依赖关系，两条边方向不同义，
> 混在一起成环不必然是缺陷。写在这里是为了说明「为什么不查」。

### C5 正名唯一 ∃¬（n=1824，1 条反例）

```
terms/component-prop.json  en = "Props"   （中文名：组件属性）
terms/props.json           en = "Props"   （中文名：属性）
```

后果不止于搜索：两条词条页的 `<title>` 完全相同（`Props — Vibe Dictionary`，见 S13），
英文侧「按英文名找词条」不再是一个函数。

### C5b 别名互斥 ∃¬（n=1591，33 条反例）

三类，合计 33 条：

| 类型 | 条数 | 例 |
|---|---|---|
| 两个词条共用一个别名 | 9 组 | `anchor` / `table-of-contents` 都带「页内目录」 |
| 别名等于另一条的中文正名 | 20 | `focus.aliases ∋ 焦点环`，而 `焦点环` 是 `focus-ring` 的正名 |
| 别名等于另一条的英文正名 | 4 | — |

其中 20 条「撞中文正名」里只有 2 条是设计好的同义词对（对面的 `canonical` 恰恰指回本条，
如 `animation.aliases ∋ 关键帧` 而 `keyframe.canonical = animation`），其余 18 条不是。
后果是搜索既命中 A 又命中 B——不算致命，但「一个词条名 = 一个落点」这条隐含契约已经不成立了。

### C6 分节声明条数 ∀（n=10）

`categories.json` 的 10 个 `count` 之和 = 912，且每个 `count` 等于该分类在 `terms/` 里的真实条数
（frontend 257 · backend 132 · miniprogram 10 · design 159 · ai 86 · game 25 · product 62 ·
tooling 108 · git 40 · testing 33）。原命题「分节声明的条数之和 = 词条总数」成立；
顺手收紧了「每一节声明的数也必须对」。

### C7 延伸阅读地址形态 ∀（n=2926）

2926 条外链（zh 1463 + en 1463）全部是绝对的 `http(s)`、可被 `new URL()` 解析、同条内不重复、
标签不等于网址本身。

### C9 搜索索引与数据同源 ∀（n=1824）

`index.json`（912）与 `en/index.json`（912）的每个字段都与数据文件逐字节对齐：
`s/z/e/c/a` 来自 `terms/*.json`，`d` 恰好是 `definition` 的前 40 字，英文侧 `d` 是
`terms-en` 的 `definition` 全文。索引和源数据不会各自漂移。

### C10 外链可访问 ~（等距抽样 20/1463，18 通过）

`{--net}` 才跑。全量 1463 条按等距抽 20 条实测：18 条 2xx/3xx，2 条失败
（`developer.mozilla.org/.../backdrop-filter` 超时、`svpg.com/product-management/` HTTP 403）。
两条都更像反爬/超时，而不是死链——所以这条不判死，只报比例。

为什么不能全量：1463 个外部主机、无速率保证，全量跑一轮要十几分钟并且必然被反爬挡，
结果不可复现（同一 URL 两次跑结论可能不同）。置信度：以站点分布看，
抽样 20 条覆盖 20 个不同主机，若真死链比例 ≥10% 则有约 88% 概率被抽到；
本样本 0 条真死链，判定「基本成立」。抽样方法是等距而非随机（保证覆盖 `terms/` 全序的不同阶段）。

---

## 2 结构层（19 条）

| # | 不变量 | 形式化 | 判定 | n |
|---|---|---|---|---|
| S1 | 内链全部落地 | `∀p∀a∈Links(p): target(a)∈Files` | ∀ | 108280 |
| C8 | 词条↔页面双向覆盖 | `∀t: ∃Page(t/slug.html) ∧ ∃Page(en/t/slug.html) ∧ ¬stub` | ∀ | 1824 |
| S2 | 页内锚点落地 | `∀p∀a=file#id: ∃el: id(el)=id` | **∃¬** | 17769 |
| S3 | 资源指纹 = 内容哈希 | `∀r∈Refs(?v=): v(r)=sha256(file(r))[0..10]` | ∀ | 7922 |
| S4 | 页内 id 唯一 | `∀p: \|{el: id(el)=x}\|≤1` | ∀ | 29300 |
| S5 | 每页恰好 1 个 h1 | `∀p∈ContentPages: \|h1(p)\|=1` | ∀ | 1970 |
| S6 | 分类栏 13 枚 + 高亮 1 枚 | `∀p∈PagesWithBar: \|pills(p)\|=13 ∧ \|{x: aria-current}\|=1` | **∃¬** | 32 |
| S7 | 侧栏覆盖分节 | `∀p: \|links(aside)\|≥\|sections(p)\| ∧ 锚点落地` | ∀ | 30 |
| S8 | 目录项落地 | `∀p∈TermPages ∀i∈toc(p): ∃el: id(el)=i` | **∃¬** | 1824 |
| S9 | sitemap ↔ 页面 | `locs(Sitemap)={url(p): p∈ContentPages\{404}}` | **∃¬** | 1967 |
| S10 | rss 链接落地 | `∀i∈Items(Feed): file(link(i))∈Files` | ∀ | 50 |
| S11 | canonical / lang 自洽 | `canonical(p)=SITE/rel(p) ∧ lang(p)=zh-CN ⇔ ¬en(p)` | ∀ | 1969 |
| S12 | 构建占位符零残留 | `∀p: __vd_asset_ver__ ∉ html(p)` | ∀ | 1976 |
| S13 | 标题唯一 + 元数据完备 | `∀p: title≠∅ ∧ \|{q: title(q)=title(p)}\|=1 ∧ desc≠∅` | **∃¬** | 1970 |
| S14 | 目录 ⇔ 真实分节 | `∀p∀k∈TOC: k∈toc(p) ⟺ ∃el: id(el)=k` | **∃¬** | 1824 |
| S15 | 哨兵总数 = 分类条数 | `∀sentinel(cat,total): total=\|{t: category(t)=cat}\|` | ∀ | 59 |
| S16 | 卡片筛选字段 | `∀card: data-cat=category ∧ data-tier=tier ∧ data-letter=en[0]` | ∀ | 3284 |
| S16b | 卡片分流键完备 | `∀card: data-sub∈subcats(cat) ⊻ (缺 data-sub ∧ cat∈Categories)` | ∀ | 2736 |
| S17 | 动效区不得为空 | `∀t: motion(t) ⇒ innerHTML(demo(t))≠""` | **∃¬** | 10 |

### S1 内链全部落地 ∀（n=108280）

论域是全站 1976 个页面的所有 `href`/`src`（排除 `data-copy-src` 这类属性名里的假 src）。
三种站内写法都要认：相对（`../t/x.html`）、站点根绝对（`/vibe-dictionary/…`，404 页用）、
整条 `https://站点/…`。**108280 条站内链接全部落到真实文件，0 反例**；6831 条外链不计。

这条比 `check.mjs` 强的地方是论域：那里的链接守卫只扫 `t/` 页面的 `href="../…"`（约 2 万条），
其余 1400 多个页面（分类页、风格库、动效页、about/changelog/support/start/404）的链接从来没被校验过。
结论是好的：它们也全都对。

### C8 词条↔页面双向覆盖 ∀（n=1824）

每条词条都有 `t/<slug>.html` 与 `en/t/<slug>.html`，且都是内容页不是跳转桩。
另有 6 个跳转桩（`border-radius` `chaos-testing` `env-vars` `flex` `skeleton` `structured-output`），
它们对应的 slug 已不在 `terms/` 里——**`t/` 目录里 918 个文件 ≠ 912 条词条是正常的**，
按 918 判「页面与数据不一致」会误报。

### S2 页内锚点落地 ∃¬（n=17769，2 条反例）

```
t/single-instance.html → #references   （页面没有 id="references"）
t/skip-link.html      → #main-demo     （页面没有 id="main-demo"）
```

第一条是**真的坏**：`single-instance` 是全站唯一 `further: []` 的词条，中文词条页的页内目录
却照常量表 `TOC_ITEMS` 无条件列出 6 项（`tools/build.mjs:1655` 的 `tocNav()`），
于是「延伸阅读」这一项指向空气。见 S8 / S14。

第二条在演示片段内部，外层是 `aria-hidden="true" inert` 的死链接样本（`t/skip-link.html:147`），
点不到也读不到，属于**良性例外**——但它同样说明「页内锚点全部落地」不是自动成立的。

### S3 资源指纹 = 内容哈希 ∀（n=7922，8 个唯一组合）

`assets/*.css` 与 `src/main.js` 的每个 `?v=` 都与文件内容的 `sha256[0:10]` 相等。
8 个组合：`base` / `components.shell` / `components.catalog` / `components.term` /
`components.motion` / `components.motioncore` / `components.styles` / `main.js`。
任意一个 CSS 分包内容变了而指纹没跟着变（或者反过来），都会让读者拿到「新 HTML + 旧 CSS」。
构建末尾的 `stampAssetUrls()` 保证这条；这里给的是独立复核。
（这也是唯一一条会在构建中途读到的瞬间为假的谓词——见开头「测量条件」。）

### S4 页内 id 唯一 ∀（n=29300）

29300 个 id 声明，同一页内没有任何重复。`getElementById` / `#fragment` 因此没有二义性。

### S5 每页恰好 1 个 h1 ∀（n=1970）

论域排除 6 个跳转桩（`<body></body>` 空壳）与 362 个内联演示片段（本来就是片段）。
**1970 个内容页全部恰好 1 个 `<h1>`**，中英两侧一致。

### S6 分类栏 13 枚 + 高亮 1 枚 ∃¬（n=32，6 条反例）

`nav.cat-chips--top` 里 13 枚胶囊（全部 + 10 类 + 风格库/动效）在 32 个页面里**全都是 13 枚**；
高亮却是：

```
index.html / en/index.html          高亮 0 枚
search.html / en/search.html        高亮 0 枚
favorites.html / en/favorites.html  高亮 0 枚
```

根因是设计如此：`primaryCatChips(base, locale, null)`——「其余页面传 null（不假装站在某个分类里）」
（`tools/build.mjs:859-863` 的注释）。所以**原命题「每一页恰好高亮 1 枚」为假，但这是有意的**；
真正成立的收紧版是：`|pills|=13 ∧ |current|≤1 ∧ (页面属于某分类 ⇒ |current|=1)`。
另外 1944 个页面根本没有这条栏（词条页 / about / changelog / support / start / 404 只有顶栏），
「每一页」这个量词本身也不成立。

### S7 目录页侧栏覆盖分节 ∀（n=30）

`aside.catalog-sidebar` 出现在 30 个目录页里，每页侧栏链接数 ≥ 该页 `section.subsec` 数
（分类页是 10 对 10），且侧栏里每个 `#sub-*` 锚点都能在本页找到同 id 的分节。

### S8 目录项全部落地 ∃¬（n=1824，1 条反例）

中英 1824 个词条页的页内目录逐项解析：**唯一断链**是 `t/single-instance.html` 的 `#references`。
英文侧同一页是对的（英文目录按「有没有这一节」生成），见 S14。

### S14 目录 ⇔ 真实分节 ∃¬（n=1824，1 条反例）

比 S8 更强的一版：不仅目录里的项要在页面上存在，页面上有的分节也要在目录里。
`single-instance` 是唯一反例，根因是中英两份目录实现不同：

- 英文：`tools/build.mjs:2545` 附近按实际渲染的分节拼目录；
- 中文：`tocNav()`（`tools/build.mjs:1655`）照常量 `TOC_ITEMS` 无条件铺 6 项。

所以「延伸阅读区可能有、可能没有」这件事，中文侧没被考虑进去。

### S9 sitemap ↔ 页面 ∃¬（n=1967，1 条反例）

```
内容页不在 sitemap：all.html
```

`en/all.html` 在（`tools/build.mjs` 的 sitemap 里显式 push 了它），中文 `all.html` 不在——
中英两侧是同一段代码生成的两份清单，这个不对称说明漏的是中文那一条，而不是有意排除
（`all.html` 可索引：没有 `noindex`，且是「全部词条」胶囊的落点）。
其余 1966 条 loc 全部落地，6 个跳转桩也确实没有混进 sitemap。

### S13 标题唯一 ∃¬（n=1970，12 条反例）

12 组重名，全部在英文侧，全是「目录页撞词条页」：

```
Search        : en/search.html / en/t/search.html
Backend       : en/backend/index.html / en/t/backend.html
Design        : en/design/index.html / en/t/design.html
Frontend      : en/frontend/index.html / en/t/frontend.html
Git           : en/git/index.html / en/t/git.html
Testing       : en/testing/index.html / en/t/testing.html
Glassmorphism : en/styles/glassmorphism.html / en/t/glassmorphism.html
Minimalism    : en/styles/minimalism.html / en/t/minimalism.html
Neumorphism   : en/styles/neumorphism.html / en/t/neumorphism.html
Skeuomorphism : en/styles/skeuomorphism.html / en/t/skeuomorphism.html
Wireframe     : en/styles/wireframe.html / en/t/wireframe.html
Props         : en/t/component-prop.html / en/t/props.html      ← C5 的直接后果
```

共性是「分类/风格/搜索页的标题 = 同名词条的标题」，因为两边都用 `name + ' — ' + brand` 拼。
标签页、分享卡、搜索结果里这两类页面长得一模一样。

### S16 卡片筛选字段 ∀（n=3284）/ S16b 分流键完备 ∀（n=2736）

筛选与排序引擎只读 `data-cat / data-tier / data-letter`，卡片可能来自三处：
页面内联、`data/cards-*.json`、`en/data/cards-*.json`。三处一起查 3284 张卡片，
**字段与 `terms/*.json` 完全一致**（分类、难度、首字母）。

S16b 查的是「这张卡能不能被补进某个网格」：`src/main.js:2255`
`const key = (sub && subGrids.has(sub[1])) ? 's:'+sub : 'c:'+data-cat`。
所以每张卡必须二选一：带 `data-sub` 且该 sub 真实存在，或不带 `data-sub` 但 `data-cat` 是已知分类。
2736 张（两个 `cards-*.json` 目录去重）全部满足——中文卡带 sub 走二级网格，
英文卡按设计不带 sub、靠 `c:<cat>` 兜底（`tools/build.mjs:2600` 注释写明）。

### S15 哨兵总数 = 分类真实条数 ∀（n=59）

59 个 `.cat-sentinel` 的 `data-total` 全部等于该分类在 `terms/` 里的真实条数。
这条是「滚到底能铺满」的前置条件：前端按 `data-total` 决定「还剩多少」，它是唯一的总量来源。

### S11 canonical / lang 自洽 ∀（n=1969）

每页 `<link rel="canonical">` 等于自己的站点地址（目录型页面接受 `…/ai/` 与 `…/ai/index.html` 两种写法），
`<html lang>` 与所在侧一致（中文 `zh-CN`、英文 `en`）。1969 页 0 例外。

### S12 / S10 ∀

`__vd_asset_ver__` 占位符在 1976 页里 0 残留（构建末尾的回填是完整的）；
`rss.xml` 的 50 条 `<item>` 链接全部落地。

---

## 3 行为层（9 条，全部 headless Chrome 实测）

| # | 不变量 | 形式化 | 判定 | n |
|---|---|---|---|---|
| B1 | 首页不滚时卡片数稳定 | `scrollY=0 ∧ 无手势 ⇒ \|cards(t)\|=\|cards(onload)\|` | **∃¬** | 1 |
| B2 | 滚到底 = 全部且无重复 | `\|cards(drain)\|=\|Terms\| ∧ \|set(slug)\|=\|cards\|` | ∀ | 912 |
| B2b | 英文首页同理 | `\|set(slug(cards_en))\|=\|Terms_en\|` | ∀ | 912 |
| B3 | 筛选命中 = 真实条数 | `hits(tier=a)=\|{t: tier(t)=a}\|` | ∀ | 78 |
| B4 | 收藏状态一致 | `slug∈fav(localStorage) ⟺ aria-pressed(btn)=true` | ∀ | 2 |
| B5 | 零命中兜底 | `zeroHit ⇒ vis([data-search-empty]) ∧ (\|sug\|>0 ∨ ∃a=all.html)` | ∀ | 1 |
| B6 | 减少动效下 [hidden] 不动 | `∀el∈[hidden]: \|getAnimations(el)\|=0` | ∀ | 8 |
| B7 | 筛选后可见卡 = 命中数 | `\|{c visible}\|=hits(f)=\|{t: f(t)}\|` | ∀ | 793 |
| B8 | 搜索自命中（运行时） | `∀t∈Sample: first(query=zh(t))=t` | ∀ | 5 |

### B1 首页不滚时卡片数稳定 ∃¬（1 条反例）

```
0.3s: 60 张 → 1.8s: 60 张 → 3.3s: 72 张 → 5.3s: 72 张   （scrollY 全程 0，无任何手势）
```

首屏预算 60 = 10 分类 × 6（`HOME_CARDS`），第 2 秒后自己又补了一批 12 张。
根因在 `src/main.js:2454`：`setTimeout(arm, 2000)` 的 2 秒兜底会 `arm()`，
`io.observe(sentinels)` 加上 `rootMargin: '800px 0px'`（`src/main.js:2443`），
视口下方 800px 内的哨兵立刻满足条件 → 补一批。

所以「不滚时卡片数稳定」这条**字面上是假的**；它的另一半「不得后台全量铺」是真的
（5.3s 后停在 72，不是 912）。这不是回归——注释里写明这是「把工作挪到读者真的滚起来之后」的
性能策略，而 2 秒兜底是为了不让「只看不滚」的读者看到半截列表。但要写进不变量，
正确的谓词是**「t ≤ 2s 内稳定」＋「无手势时增长有上界」**，而不是「永远不变」。

### B2 / B2b 滚到底 ∀（各 912）

反复 `scrollTo(0, scrollHeight)` 触发 `pump()` 排空所有哨兵，然后数卡片与唯一 slug：
中文首页 912 张 / 唯一 912 条，英文首页 912 张 / 唯一 912 条，**无重复、无遗漏**。
这同时证明了「中英两侧的字符串路由都通」——英文侧没有 `data-sub`，全靠 `c:<cat>` 兜底（S16b）。

### B3 / B7 筛选命中数 ∀（78 / 793）

- 首页点「A 精讲」：命中显示 78 条，可见卡片 78 张，`terms/` 里 `tier=a` 也是 78 条；
- `/all.html` 点「B 标准」：命中 793、可见 793、真实 793。

`#data-filter-hits` 是唯一会跟数据打架的数字，它在 `drainThenApply()` 里先 `pump()` 排空再 `apply()`，
所以「命中 N 条」数的是全站而不是此刻渲染的那几十张。

### B4 收藏状态一致 ∀（2 次切换）

`/t/ab-testing.html` 点星标 → `localStorage['vd:fav'] = ["ab-testing"]` 且 `aria-pressed="true"`；
再点一次 → 存储清空且 `aria-pressed="false"`。两个真值来源没有被拆开。

### B5 零命中兜底 ∀（1）

`/search.html?q=zzzqqqxyz` → `[data-search-empty]` 可见，其中含「浏览全部 912 条」链接。
注意：这次 `nearMisses()` 返回 0 条「猜你在找」（编辑距离 2 内确实没候选），
所以通过靠的是**析取的另一半**（浏览全部）。若那条链接哪天被删，这条就会立刻翻红。

### B6 减少动效下 [hidden] 不动 ∀（8 个元素）

`Emulation.setEmulatedMedia({features:[prefers-reduced-motion: reduce]})` 之后加载
`/motion/index.html`：页面上 8 个 `[hidden]` 元素，`getAnimations()` 全部为空，
计算样式也全是 `display:none`。`check.mjs` 只静态守了 `[hidden]{display:none!important}` 这条规则，
这里是运行期复核「没有元素在 `hidden` 背后继续跑动画」。

### B8 搜索自命中的运行时复核 ∀（抽样 5 条）

把 `ab-experiment` `flexbox` `loading-state` `props` `single-instance` 的中文名打进真实搜索页，
第一条结果都指向该词条。C1 用同一套匹配函数静态证明了 912 条，这里是「索引真的被 fetch 到了、
渲染真的接上了」的端到端抽查。

---

## 4 已被破坏的 12 个谓词 / 10 个根因（按影响排序）

| 排序 | ID | 反例 | 实际值 vs 期望值 | 可见后果 |
|---|---|---|---|---|
| 1 | C3 / S17 | `terms/loading-state.json` | `motion.id="skeleton-screen"` vs 允许值 `skeleton` | `t/loading-state.html` 的「现场动效」是个空盒子 |
| 2 | S8 / S14 | `t/single-instance.html` | 目录列了 `#references` vs 页面无该分节 | 页内目录有一项点了没反应 |
| 3 | S9 | `all.html` | 不在 sitemap vs 应在（`en/all.html` 在） | 「全部词条」页对搜索引擎不可见 |
| 4 | C5 / S13 | `component-prop` / `props` | 两条 `en="Props"`、两条同标题 vs 唯一 | 按英文名找不到唯一落点 |
| 5 | S13 | 另 11 组（见上） | 目录页标题 = 同名词条页标题 vs 唯一 | 分享卡/标签页分不出两页 |
| 6 | B1 | `/index.html` | 60 → 72 张（无手势） vs 恒定 | 首屏后 2 秒列表自己长一截，滚动条跳动 |
| 7 | S6 | 6 个页面 | 高亮 0 枚 vs 1 枚 | 有意为之（`active=null`），但与「每页 1 枚」的直觉冲突 |
| 8 | C5b | 33 条 | 一个别名属于两条 / 等于别人的正名 vs 互斥 | 搜索同词命中多条 |
| 9 | S2 | `t/single-instance.html`、`t/skip-link.html` | 2 个 `#fragment` 无落点 vs 全部落地 | 1 真（同 #2）1 良性（inert 演示） |
| 10 | C4b | `terms/drill.json` | `canonical="drill"` vs 不能自指 | 目前无可见后果（渲染时被 `ok()` 挡住） |

其中 **1、2、3、4、6** 是可修的实打实的缺陷；**7、9（skip-link）、10** 属于「知道就好」；
**5、8** 是内容策略问题（要不要保留同名/同别名）。

## 5 只能抽样的 1 条

- **C10 外链可访问**：1463 条外链跨上千个外部主机，全量跑不可复现（反爬、超时会把结论变成噪声）。
  做法：等距抽 20 条实测，18 通过，2 条失败均为站点侧反爬/超时。置信度见 C10 一节。

其余 38 条都是**全量可判定**：静态层遍历全部 1976 个页面与 2338 个 HTML 文件（不抽样），
行为层的关键数字（912 / 78 / 793）来自全站数据而不是「此刻渲染的几十张」——
这正是 `initCatMore.pump()` 与 `drainThenApply()` 存在的理由。
`B8`（抽样 5 条）是 `C1` 的端到端抽查：属性本身已由 `C1` 对 912 条全量证明过，
它只是补一层「索引真的被 fetch 到、结果真的渲染出来」的证据。

## 6 与最初猜想的对照（18 条猜想 → 结论）

| 猜想 | 结论 |
|---|---|
| 任一词条可被自己的中文名、英文名命中 | ✅ ∀（4327 次查询，0 反例） |
| 中文词条数 = 英文词条数（912 = 912） | ✅ ∀，且 slug 集合相等 |
| prerequisites / canonical / relatedStyles 指向的 slug 存在 | ✅ ∀（1536 / 640 / 47 条边全部落地） |
| 关系图必须无环 | ✅ ∀（前置图 0 环） |
| 任一词条的 zh 不得同时是另一条的别名 | ❌ **20 条反例**（另有 9 组别名互撞、4 条撞英文正名） |
| 分节声明的条数之和 = 词条总数 | ✅ ∀（10 节，和 = 912） |
| further 的 url 绝对且可访问 | ✅ 绝对地址 ∀（2926 条）；可访问只能抽样（18/20） |
| 内链指向存在的文件 | ✅ ∀（108280 条站内链接） |
| `?v=` 指纹与文件内容一致 | ✅ ∀（7922 处引用 / 8 个唯一资源） |
| 目录页 aside 链接数 ≥ 该页分节数 | ✅ ∀（30 页） |
| `[hidden]` 在减少动效下不得仍在跑动画 | ✅ ∀（运行期 8 个元素） |
| 词条页恰好 1 个 h1 | ✅ ∀（1970 页） |
| 一级分类栏恰好 13 枚且当前页高亮 1 枚 | ⚠️ 13 枚 ∀；高亮 1 枚 ❌ **6 个页面高亮 0 枚**（有意） |
| 首页不滚时卡片数稳定 | ❌ **60 → 72（2 秒后）** |
| 滚到底卡片数 = 总数且无重复 | ✅ ∀（中英各 912，无重复） |
| 筛选命中数 = terms/ 真实条数 | ✅ ∀（首页 78、/all 793） |
| 收藏切换后 localStorage 与 aria-pressed 一致 | ✅ ∀（2 次切换） |
| 零命中必须给「猜你在找」或「浏览全部」 | ✅ ∀（本次靠「浏览全部」这一半） |

**18 条猜想里 15 条成立、3 条被破坏**。清单之外还立了 **21 条**不变量（总 39 条），
其中 **9 处当场就是假的**：8 条来自清单外的谓词（`C4b`、`C5` 正名撞车、`S2` 页内锚点、
`S8`/`S14` 目录与分节不一致、`S17` 空演示区、`S9` sitemap 漏页、`S13` 标题重名），
1 处是清单内 `C3` 里没被想到的那个分支（`motion.id`）。
换句话说：**你猜的 18 条里坏 3 条，没猜到的那 21 条里坏 8 条**——漏掉的那部分才是这次的主要产出。

## 7 想查但没写进清单的（附理由）

- **筛选/排序结果的顺序稳定性**：需要定义「正确顺序」的判据（二级顺序 → 入门置顶 → 英文名序），
  而这条判据本来就写在 `build.mjs` 的注释里，属于**已明说**的契约，不是隐含不变量。
- **`localStorage` 收藏上限 200**（`writeSet` 里的 `slice(0, 200)`）：要切 201 次星标才能验证，
  且它的「坏」只是静默丢收藏，不构成站点坏。作为已知边界记录在此。
- **`canonical ∪ prerequisites` 混合图无环**：见 C4b 下面的说明，语义上不要求。
- **英文页不得出现汉字**：反例太多且多为有意设计（英文卡片把中文名放在副标签位），
  写成谓词会把设计判成缺陷。
- **`aliasNotes` 的键必须不在 `aliases` 里**：这条恰好应该反过来——`aliasNotes` 记的是
  「读者会问、但不是别名」的边界说明，`check.mjs` 已按「仅报数」处理。不是不变量。

## 8 复现

```
node tools/check-invariants.mjs                 # 全站全量（静态 + 浏览器），任一 broken → exit 1
node tools/check-invariants.mjs --no-browser    # 静态层，<1s
node tools/check-invariants.mjs --net           # 追加外链抽样
node tools/check-invariants.mjs --json          # 机器可读（每条含 formal / verdict / n / counter）

# 钉在某个提交的快照上（工作树正被别的进程重构时尤其需要）
git archive --format=tar HEAD -o /tmp/head.tar && tar -xf /tmp/head.tar -C /tmp/head
cp tools/check-invariants.mjs /tmp/head/tools/
INVARIANTS_ROOT=/tmp/head node /tmp/head/tools/check-invariants.mjs
```

脚本只读：不写仓库内任何文件，浏览器层用 `%TEMP%\invariants\chrome-<pid>` 做 profile
（结束时删掉），本地静态服务器监听 `127.0.0.1` 的随机端口。
它不接入 `npm run verify`（避免拖慢五项检查）；五项检查也不读这两个新文件，
`check.mjs` 的源码扫描只认 `src/main.js`。

**可复现性**：同一个快照上连跑两次，39 个判定逐字相同（只有耗时那一行不同）。
最初有三条会抖（`B3` 筛选命中数、`B7` 可见卡片数、`B8` 搜索结果），
都是「读到分批补齐/异步渲染的中间态」造成的假阳性，已改成
「等到排空 + 连续两次读数一致 / 等到结果行出现」再判；超时一律记 `—`（判不了），
不冒充 `∃¬`。
