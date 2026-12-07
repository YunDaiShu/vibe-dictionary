# 更新记录

## 2026-12-07 — 修掉空白页、统一一级分类栏与横向溢出

- **空白页**：`content-visibility:auto` 让屏幕外卡片只画占位框，整页截图/打印得到成片空框（用户截图里后端页尤甚）。全站卡片改为始终绘制，删掉 `data-cards` 分级；剩余卡片在首屏之后按「一帧共 12 张」自动补齐，不再必须滚到底，进度条会走到 `已加载 755 / 755`。
- **一级分类栏**：新增 `primaryCatChips` 唯一来源，32 个中英目录页共用同一行（全部 + 10 分类 + 风格库 + 动效，共 13 枚同款胶囊）。全部改成换页链接，取消 `all.html` 的就地筛选按钮与分组页整行替换；本页分组筛选另占 `.cat-chips--groups` 一行。风格库与动效按一级分类统一渲染，不加分隔线或箭头——动作语义已由元素区分（其余是 `<button>` 筛选，这两个是 `<a>` 跳转）。
- **两种渲染界面**：英文搜索页不再落成 `data-page="en"`，胶囊造型也不再由 `html[data-page="home"]` 或 ≤960 媒体查询决定；全站一律胶囊形、换行布局、同一套吸顶行为。
- **横向溢出**：分类栏不再用栏内横向滚动（右侧会露半枚胶囊），改为 `flex-wrap: wrap` + `overflow-x: clip`；≤720px 取消吸顶，避免换行后吃掉半个屏幕。
- **脚本报错**：删掉旧的 `initLongPage` 滚动高亮（一级栏已是换页链接，`aria-current` 会打架，也是 `getBoundingClientRect` 空引用来源）。
- **守卫**：`check.mjs` 把分类栏检查从抽样 10 页扩到 32 页，并新增「不许再出现 `content-visibility:auto` / `data-cards`」的空白页回归守卫；`RULES.md` 与 `docs/list-virtualization.md` 同步改口径。

## 0.28.0 — 英文覆盖 100%（742/742）、外链全站体检与清理

### 英文：最后 161 条

11 批并行，英文 **581 → 742（100%）**，sitemap 1395 → 1556。10 个分类全部有英文，含此前一条都没有的**游戏分类**。

### 外链：第一次全站体检

`fix-n6` 把全站 **893 个唯一外链、155 个主机**串行跑了一遍：

| 状态 | 条数 | 占比 | 性质 |
|---|---|---|---|
| 200 | **870** | **97.4%** | 正常 |
| 404 | 7 | 0.8% | 真死链 |
| 000 | 12 | 1.3% | 本机 TCP 不通，非死链 |
| 403 | 2 | 0.2% | Cloudflare 挑战，非死链 |
| 308 | 2 | 0.2% | 跳到不可达主机 |

清理结果：**7 条 404 全部换到对得上的来源**（一条没删）、**14 条占位页换成下一层真实地址**。当前 404 归零。

### 九种假信号

外链核验这件事上，最容易出错的方向不是「漏掉坏链」，而是**把好链当成坏的换掉**。这一轮总结出九种：

| # | 假信号 | 判别 |
|---|---|---|
| 1 | 200 但落到区域封锁页 | 看 `url_effective` |
| 2 | 200 但标题为空 | 微信强制 gzip 要 `--compressed`；**纯 `<pre>` 的 RFC 与裸 Markdown 本来就没 title** |
| 3 | 403 但是人机挑战 | 换 UA 重试。**方向是站点特定的**：`w3.org` 要 curl 默认 UA，`uxpatterns.dev` 反而要浏览器 UA |
| 4 | 200 但是 SPA 占位标题 | 读正文关键词 |
| 5 | 000 是并发限速 | **串行复测**：首轮 19 条 000 里 7 条恢复 200 |
| 6 | `<title>` 跨多行 | 别按行 grep |
| 7 | `<title>` 带属性 | 正则写 `<title[^>]*>` |
| 8 | 200 + 正文极短 + meta refresh | **只有量字节数拦得住**：OWASP 410 B、keepachangelog 248 B |
| 9 | **字节数不能判生死** | NN/g 的 404 页有 **170 KB**，Atlassian 的 404 页有 **948 KB**；只能看状态码 |

### 第三类外链问题：相关性错配

可达、地址对、**主题不对**。只能抓正文数核心词：

```
tag             → ARIA 属性一级目录    tag 0 次
stepper         → APG toolbar 模式     step/wizard/progress 各 0 次
level-design    → MDN Games/Tutorials  level design 0 次
```

修掉 30 余条，全部附关键词计数。**计数方法本身也有坑**：Godot 与 MDN 把搜索索引内联在 HTML 里，`grep` 整文件会虚高——`collision` 整文件 96 次、正文只有 35 次。正确做法是剥掉 `nav/aside/header/footer` 与 `script/style`，再数正文容器。

### 新守卫：`further` 形状校验

这一轮之前，`check.mjs` 对 `further` **零校验**——数量、可达性、标签、重复，一概不卡。**这就是 30 余条错配能长期存在的结构性原因。**

新增两层：

- **判失败**：绝对 https、标签非空且不是网址、同条词条内不重复、URL 可解析。上线即抓到 `margin` 的两条外链指向同一页。
- **只报数**：路径以 `Understanding`/`Techniques`/`Tutorials`/`articles`/`blog`/`docs`/`guide`/`patterns`/`concepts`/`learn` 结尾的（目录页形态，但个别文章 URL 天生如此）。当前 9 条。

守卫总数 **12 条**。

### 内容修复

- **误引原文**：`drill` 把混沌工程纲领的「系统范围的异常行为」写成了「事故」，而源页 `incident` 出现 0 次。已改回逐字引用。
- **自相矛盾**：`selection` 的 3:1 应为 4.5:1、`shadow-dom` 说插槽是「唯一出口」却又教自定义属性、`hot-cold-storage` 的「三年前」与「近三个月」互斥、`fitts-law` 的「边缘无限大」只在垂直方向成立。
- **双正确答案**：`three-way-merge` 的自测题有两条都能成立（「两边都删掉该文件」同样不需要人）。改问法后唯一。
- **不可复现的读数**：`garbage-collection` 的 3.85/19.11 MB 三个环境三个数（另两处实测 4.23 与 4.38），改成量级；`rag` 的「400 字切 16 段」本仓没有一篇文档能复现，改成「任取一篇 + 写死口径」；`rerank` 的余弦 0.488094 无法复跑（用字符二元组算同一对句子得 0.957 与 0.833，差 0.124，与原文「几乎并列」相反，证明原数只能来自神经嵌入模型），降级为「构造的例子」。
- **过薄**：`prompt-chain` 的 `example` 13 字、三个要点 17/18/15 字，补到 142 与 116/135/160；`prompt-injection`、`provider`、`sandbox`、`fine-tune`、`plugin` 同样补写。

### 合并方法

11 批英文 + 13 个修复批，各自基于同一提交、改不同字段、可能撞同一批文件。做法是**以 HEAD 的干净检出为基线，逐文件比对顶层字段，只应用本批改过的键**。全部合并后同键冲突 7 处，其中 3 处是两个 agent 独立指向同一个正确地址，1 处（`stateless-service`）经人工裁决取 12factor，其余为同值覆盖。

### 遗留

- 9 条目录页形态的外链（守卫报数项，需人工再看）。
- 12 条本机不可达的外链（Wikipedia、Google 系、huggingface、modelcontextprotocol.io 等）——不是死链，是这台机器到那些主机的路不通。
- 全站 44 条词条出现「本机」但只有少数给出可复现路径，这一轮处理了 `rag`、`rerank` 两条，其余待清。

## 0.27.0 — 英文到 78%（581/742）、五个修复批合并、外链全面规范化

### 英文：又一轮 150 条

10 批并行、各 15 条，英文 **431 → 581（78%）**，sitemap 1260 → 1395。剩 161 条，下一轮收尾。

### 五个修复批（合并时按顶层字段应用，不是整文件覆盖）

| 批次 | 内容 | 规模 |
|---|---|---|
| 相关性错配 | 链接 200 但落地页讲的是另一件事 | 7 条 |
| 规范化跳转源 | 存的是 301 源地址，改成 `url_effective` | **383 条**（涉 304 个词条） |
| 重复表述 | 同一条里同一件事说两遍（字面不同，守卫抓不到） | 4 处 |
| 出处与标签 | 标签与落地页对不上、无出处的具体数值 | 3 条 |
| 事实与矛盾 | `selection` 的 3:1 应为 4.5:1、`shadow-dom` 自相矛盾等 | 4 条 |
| 前置关系 | 见下 | 净 −36 条边 |

### 前置关系：1284 → 1248 条，跨分类零重叠 62 → 25

判定只看一件事：**B 是不是 A 的机制前提**。落进「实例当前置／并列兄弟／方向颠倒／上位当下位／同形异义」就改或删。典型的两类：

- **同形异义**：`font-pairing`（字体搭配）← `type-system`（**编程**类型系统）
- **方向颠倒**：`embedding`（嵌入）← `rag`（检索增强）——RAG 依赖嵌入，不是反过来

删 40 条、增 4 条，并保留了 25 条"看着可疑但确实是机制前提"的边（`undo ← soft-delete`、`deprecation ← semver`、`bug-repro ← log-aggregation`）。

### 外链核验方法定型：七种假信号

这一轮之前所有"换外链"的操作都建立在「`curl` 拿到 200 就算可达」上，而实际有七种情况会误判：

| 假信号 | 判别 | 踩过的域名 |
|---|---|---|
| 200 但落到区域封锁页 | 看 `url_effective` | `docs.anthropic.com` → `claude.com/app-unavailable-in-region` |
| 200 但标题为空 | 加 `--compressed`；裸 Markdown 本来没标题 | `developers.weixin.qq.com`（强制 gzip） |
| 403 但是人机挑战 | 换 curl 默认 UA（**别伪装浏览器 UA**，那更容易触发） | `w3.org`、`iso.org` |
| 200 但是 SPA 占位标题 | 读正文关键词 | `ant.design` |
| 000 但是并发限速 | 串行复测 | MDN、`github.com` |
| `<title>` 跨多行 | 别按行 grep | `grafana.com` |
| `<title>` 带属性 | 正则写 `<title[^>]*>` | `react.dev` 的 `<title data-next-head="">` |

**前五种都会让人把好链接当坏的换掉。** 这一轮里差点误伤两次：一次是我让 agent 给微信文档加"抓不到正文"的说明（它实测发现是 gzip 假信号，拒绝照做）；一次是另一个 agent 报告某条 README 里查不到 `opsz`，第三个 agent 实测发现原文白纸黑字在第 61 行——它取的是 404 页面。

### 第三类外链问题：相关性错配

可达、地址对、**主题不对**。判定只能抓正文数关键词：

```
tag             → ARIA 属性一级目录        tag 出现 0 次
stepper         → APG toolbar 模式         step/wizard/progress 各 0 次
typing-indicator→ APG feed 模式            正在输入/status 0 次
z-pattern       → grid-template-areas      视线/z 型 0 次
```

七条全部换成落地页里本词条核心词真实出现的来源（`tag` → Ant Design Tag，`tag` 出现 33 次；`stepper` → Ant Design Steps，`步骤` 出现 73 次）。

### 合并方法：按顶层字段应用

五个修复批各自基于同一提交、改不同字段、**可能撞同一批文件**。整文件覆盖会让后合并的把前面的改回去（上一轮已经踩过一次）。做法是：以 HEAD 的干净检出作基线，逐文件比对**顶层字段**，只应用本批真正改过的键。最终 314 个文件、533 个字段，同字段冲突 0 处。

### 遗留

- 英文剩 161 条。
- `lease` 的唯一外链 404（`martinfowler.com/.../leader-election.html`）。
- 4 条"可达但主题不对"的弱相关外链（`masonry`、`throttle`、`skeuomorphism`、`rule-of-thirds`）。
- `oklch` 的「彩度 0 到 0.37」与现行 MDN 不符。
- 6 条 301 落到栏目索引、内容已下线（`amplitude.com/blog/*` 等），语义被稀释。
- 480 条 `quiz.explain` 未逐字点名两个错项（只报数）。

## 0.26.0 — 渲染叫法说明、删掉两个死字段

### `aliasNotes` 从死数据变成页面区块

之前这个字段写了没人看：`build.mjs` 从不读它，全站 611 条说明没有任何地方显示。现在渲染成词条页上的「叫法与区别」区块，**480 条词条**会有这个块。

关键设计决定：**以 `aliasNotes` 的键为准，不由 `aliases` 过滤**。因为这里的说明有两种价值：

- **同义叫法**：「变基」之于 rebase、「核采样」之于 top-p。
- **根本不是别名、但读者会问到它**：「部分应用」之于柯里化、「关系数据库」之于 PostgreSQL、「与批量写入的区别」之于批量操作。

后一类恰恰是词典最该回答的，按 `aliases` 过滤会把它们全丢掉。全站有 17 条属于这一类。

### 删掉两个死字段

| 字段 | 规模 | 为什么删 |
|---|---|---|
| `annotations` | 32 条，**取值全是 `null`** | 里面没有数据，补不出任何功能 |
| `subcategory` | 26 条（3.5%） | 66 个二级分类已经承担分组职能；只在 3.5% 页面上多出一层反而不一致 |

### 守卫调整

新增「叫法说明超出别名的条数」为只报数指标（17 条）——这类是刻意的边界说明，不是错。守卫总数 **10 条**。

### 验证

五项全绿；新块在 1920/1440/375 三个视口下无溢出、暗色对比度通过、运行时零报错。CSS gzip 42.8 → 43.0 KB（预算 48 KB）。
## 0.25.0 — 黑名单外链清零（55 + 2 条）

### 结果

全站 `terms/` 与 `styles/` 里**黑名单域名引用归零**：

```
修前 67 条（docs.anthropic.com 28 · web.dev 15 · platform.openai.com 11 · dev.mysql.com 7
             sre.google 3 · docs.docker.com 2 · developers.google.com 1）
修后 0 条
```

其中 54 条换成实测 200 的一手来源、1 条删除（同文件已有等价来源）、2 条是我合并后补的漏网（`list-virtualization` 与 `styles/bento.json` 各一条 web.dev）。

### 各域名的替换去向

| 原域名 | 条数 | 去向 |
|---|---|---|
| `docs.anthropic.com` | 23 | `anthropic.com/research/*`、`claude.com/resources/articles/*`、arXiv、RFC 2119 |
| `web.dev` | 10 | MDN、W3C TR / WAI |
| `platform.openai.com` | 9 | arXiv、`github.com/openai/*`、12factor.net、JSON Schema、AWS Bedrock |
| `dev.mysql.com` | 7 | PostgreSQL、SQLite、Redis 官方手册 |
| `sre.google` | 3 | Prometheus、martinfowler.com、AWS Builders' Library |
| `docs.docker.com` | 2 | Kubernetes、man7.org |
| `developers.google.com` | 1 | RFC 9309 |

`docs.anthropic.com` 有一条关键发现：该域的 `/engineering/*` 路径会 **301 到 `www.anthropic.com/research/*`**，是绕开区域封锁的可用通道——不是所有路径都被拦。

### 这一轮核验方法的完整教训

七种假信号，前五种会让人把好链接当坏的换掉：

| 假信号 | 判别 | 实例 |
|---|---|---|
| 200 但落到区域封锁页 | 看 `url_effective` | `docs.anthropic.com` → `claude.com/app-unavailable-in-region` |
| 200 但标题为空 | 加 `--compressed` | `developers.weixin.qq.com` 强制 gzip；裸 Markdown 本来没标题 |
| 403 但是人机挑战 | 换普通 UA（别伪装浏览器 UA） | `w3.org`、`iso.org` |
| 200 但是 SPA 占位标题 | 读正文关键词 | `ant.design` |
| 000 但是并发限速 | 串行复测 | MDN |
| `<title>` 跨多行 | 别按行 grep | `grafana.com` |
| `<title>` 带属性 | 正则要写成 `<title[^>]*>` | `react.dev` 的 `<title data-next-head="">` |

### 遗留（结构性，不是缺陷）

- `annotations`（33 条）与 `subcategory`（27 条）两个死字段，`tools/` 里零引用。
- `aliasNotes` 是死数据（`build.mjs` 不读它），453 条缺说明属于"填了也不显示"。
- `step.highlight` 同样是死数据：2812 步携带，0 步生效。
- 480 条 `quiz.explain` 未逐字点名两个错项（只报数，未修）。
- 40 条自测题选项长度差 >4 倍（只报数，最离谱的 14 条已修）。

这三处"死数据"值得单独决定：要么让渲染器真的消费它们，要么整字段删掉——现在是纯负担，还诱使 agent 把内容写进看不见的地方（`fix-gj` 就踩过：把「部分应用」移进 `aliasNotes` 等于没写）。

## 0.24.0 — 修 51 处外链与内容（六个修复批合并）

### 外链：约 38 条失效链接换成实测可达的一手来源

这批的核验方法变了：不能只看状态码。五种假信号在这一轮全部出现过，前四种都会让人把好链接当坏的换掉：

| 假信号 | 判别方式 | 实例 |
|---|---|---|
| 200 但落到区域封锁页 | 看 `url_effective` | `docs.anthropic.com` → `claude.com/app-unavailable-in-region` |
| 200 但标题为空 | 加 `--compressed` | `developers.weixin.qq.com`（**强制 gzip，不带也回 gzip**） |
| 403 但是人机挑战 | 换普通 UA 重试 | `w3.org`、`iso.org` |
| 200 但标题是 SPA 占位符 | 读正文关键词 | `ant.design` |
| 000 但是并发限速 | 串行复测 | MDN |

另有三条更细的：`grafana.com` 的 `<title>` 跨三行、按行 grep 读出来是空的；裸 Markdown（`raw.githubusercontent.com`）本来就没有 `<title>`；`react.dev` 的 `<title data-next-head="">` 带属性，简单正则匹配不到。

**MDN 改过路径结构**：`ARIA/Roles/*` → `ARIA/Reference/Roles/*`、`HTML/Element/*` → `HTML/Reference/Elements/*`。全站 10 条这类 404 已修，其中 4 条中文侧没有对应新路径，改指英文页并在 label 里写明。

### 修掉的几处内容问题

1. **`bfcache` 删掉一个没有依据的断言**：原文说"`beforeunload` 也会阻止 bfcache"，实测 MDN 的 bfcache 页只提 `unload`（en/zh 两版 `beforeunload` 均出现 0 次），`beforeunload` 页里也没有 bfcache 相关内容。已删除该断言。
2. **`responsive-image` 把宽度比当成了体积比**：原文说 400px 与 1600px"流量差四倍"，实际**字节数跟面积走**——宽度差 4 倍，面积差 16 倍。已改成面积口径，并把演示里的条形数值一并改（否则文字说 1/16、图说 1/4.5，又成新缺陷）。
3. **`auth-login` 的 `openId` 应为 `openid`**：`api_code2session.html` 正文里 `openId` 出现 0 次、`openid` 4 次。
4. **`lazy-load` 的例子用了中文弯引号**：`loading=“lazy”` 贴进 HTML 属性不生效且不报错。已改半角。
5. **`local-storage` 的引用指错了页**：正文说"MDN 原话如此"，但 UTF-16 那句只在**英文条目**里，中文条目全文 0 次。已把中英两页都挂上，并在正文写明该去哪页核对。
6. **`real-device-debug` 删掉一个查不到出处的断言**："『不校验合法域名』开关默认勾上"在两份微信文档里都找不到，改为引用文档原文（"可以临时开启…跳过服务器域名校验"）并提示读者去看当前状态。
7. **`chart` 的算式被写轻了**：截断纵轴到 3 万起之后，32,000→47,000 变成两根 2,000 与 17,000 的柱子，视觉差 **8.5 倍**，而原文写"翻了两倍多"。
8. **`heap-snapshot`、`image-format` 的绝对值不可复现**：堆快照字节数随 Node 版本变（三个环境测得 9.0 / 4.8 / 4.77 倍三种），图片压缩比随编码器与内容变（PNG/JPEG 倍数 5.50 / 8.19 / 16.02 三种，WebP 与 JPEG 谁更小甚至会翻转）。两处都降级为量级，并保留"第二张才看得见多出来的对象""无损存照片必然大得多"这类稳态结论。
9. **`currying` 的「部分应用」、`image-format` 的 `WebP`/`AVIF` 不是别名**：已移出 `aliases`。副作用是这三个词的搜索召回下降（它们仍留在正文里）。

### 合并时处理的两个陷阱

1. **重叠文件**：`response-speed` 被两个批各改一处（换外链 / 清拼接），整文件覆盖会丢一方。按字段合并：取后者的正文改动 + 重放前者的 `further`。
2. **修复批基于旧提交，会把已清的残留带回来**：这批 worktree 都基于 `472bf851`，而「。」+空格 的清理是在 `0b65db38` 做的。合并后重跑归一化，又清出 4 条被带回来的。

### 遗留

- `fix-gn` 正在清扫剩余的黑名单域名外链（统计在 61–71 条之间，取决于是否把"能打开但不是文档页"算进去）。
- `annotations`（33 条）与 `subcategory`（27 条）两个死字段，`tools/` 里零引用。
- `aliasNotes` 是死数据（`build.mjs` 不读），453 条缺说明属于"填了也不显示"。
- `step.highlight` 同样是死数据：2812 步携带，0 步生效。

## 0.23.0 — 英文 10 批 × 15 条（281 → 431）、清 66 条拼句残留、补 2 条守卫

### 英文：一轮 150 条

10 个 agent 并行、各 15 条，英文 **281 → 431（58%）**，sitemap 1095 → 1245。

选词规则先吃"分类页可见区"（那池子只剩 48 条），其余 102 条按分类与二级分类顺序取长尾。

**并发上限是硬约束**：同会话最多 8 个并发子 agent，所以"10 批"实际是 8 批并行 + 有位置就补派第 9、10 批。总产出仍是 150 条/轮。

### 清掉 66 条「。」+空格拼句残留（88 处）

三个不同 agent 独立报过这个形状：作者补写句子时带了前导空格，页面上读起来像两段没接上。已脚本清掉，并把该形状加进拼接守卫。

### 新增 2 条守卫

| 守卫 | 抓什么 | 为什么现在加 |
|---|---|---|
| 句号后跟空格 | `。 ` 拼句残形 | 已有守卫只查「。，」「连续句号」「相邻重复」，这个形状漏了 66 条 |
| `updated` 缺失 | 字段不存在 | 之前只查"是不是未来日期"，不查"有没有" |

守卫共 **9 条**。

### 外链核验方法被彻底改写（这轮最大的收获）

这轮 agent 报出**五种假信号**，前四种都会让人把好链接当坏的换掉：

| 假信号 | 判别方式 | 踩过的域名 |
|---|---|---|
| 200 但落到区域封锁页 | 看 `url_effective` | `docs.anthropic.com` → `claude.com/app-unavailable-in-region` |
| 200 但标题为空 | 加 `--compressed` | `developers.weixin.qq.com`（**强制 gzip，不带也回 gzip**） |
| 403 但是人机挑战 | 换普通 UA 重试（伪装浏览器 UA 反而更易触发） | `w3.org` |
| 200 但标题是 SPA 占位符 | 读正文关键词 | `ant.design` |
| 000 但是并发限速 | 串行复测 | MDN |

另外两条：`grafana.com` 的 `<title>` **跨三行**，按行 grep 读出来是空的；裸 Markdown（`raw.githubusercontent.com`）本来就没有 `<title>`。

**我自己也踩了第二次**：给 `fix-gl` 的任务书里写了"微信文档是 SPA 空壳，抓不到正文"，它实测发现那是 gzip 假信号——同一个站、同一秒，只差 `--compressed`。它因此**没有**照我说的加那句说明（加了就是假断言）。

### 这轮 agent 纠出我的三处错误前提

1. **`relatedStyles` 不是死字段**：我让它"确认无消费方再删"，它 grep 出三处消费方，拒绝删。
2. **`favicon`/`wireframe` 并不缺 `updated`**：它看的是 `terms-en/` 的文件，而英文结构里本来就没有这个字段。全站中文 742 条无一条缺。
3. **`aliasNotes` 是死数据**（`build.mjs` 不读它），所以把内容写进 `aliasNotes` 等于没写——agent 自行改为同时写进正文。

## 0.22.0 — 清遗留：关系 38 处、自测题 21 条、事实漂移 9 条、外链 9 条、答案位置 687 条

### 新增 5 条守卫（先量化，再修）

这一轮先把缺陷变成可数的输出，再派人修——否则「修完了吗」只能靠感觉。

| 守卫 | 级别 | 当前值 |
|---|---|---|
| 关系完整性（`canonical` / `prerequisites` 指向必须存在、不得成环） | **判失败** | 指向有效、无环 |
| 自测题含非干扰项（「看心情」这类） | **判失败** | 合规 |
| `answer` 位置分布（某个下标超过 60% 即失败） | **判失败** | 0:246 1:246 2:250（最高 33.7%） |
| 自测题选项长度差 >4 倍 | 报数 | 40 条 |
| 解析未逐字点名两个错项 | 报数 | 481 条 |
| 别名说明覆盖率 | 报数 | 455 条（该字段**从未被 `build.mjs` 读取**，是死数据） |

### 修掉的

- **关系 38 处**：5 条 `canonical` 指向不存在的 slug（3 条改指真实上位词、2 条删除——站内确实没有那个上位概念）、11 处 `prerequisites` 成环（`dev-server↔hmr`、`permission-mode↔sandbox`、`retention↔activation`、`miniprogram↔wxml/wxss` 等）、1 处 `drill` 自环、1 条玩笑选项（`ci-cd` 的「看心情」）、36 步缺 `target`/`highlight`（9 条词条各 4 步）、4 个文件键序。
- **自测题 21 条**：14 条「答案被长度暴露」（最高 `skip-link` 15.5 倍 → 1.45 倍），7 条 `explain` 只反驳一半（`animation` 43 字 → 235 字）。
- **事实漂移 9 条**：`regression-scope` 的页面计数（写 725/306，实测 717/302）、`regression-test` 的「0.97 秒」（实测 1.05 秒）、`bento-grid` 错别字、`event-tracking` 重复句、`env-var` 的环境矛盾、`image-crop` 过薄（1288 → 1440 汉字）、`backpressure` 的可算算术、`validation-timing` 的精确计数、`env-separation` 的 POSIX 限定。
- **外链 9 条**：`pricing`（NN/g 404）、`breadcrumb`（zh-CN 404 → en-US）、`base-url`（openai 403）、`chain-of-thought`、`font-fallback` 把推荐值当规范值、`brute-force` 的 scrypt 区间（按十次实测改成 25–35）、`color-palette` 换成站内令牌色号并复算 2.55:1、`e2e` 去掉无法验证的署名、`css-container-query` 的 prompt 与要点对齐。

### 顺手清掉的两类系统性问题（脚本化）

1. **`answer` 位置严重偏斜**：中文 **732/742（98.6%）** 的正确答案都在第一项，英文 275/281。读者永远选第一项就能命中九成以上——这比「选项长度暴露」省事得多。已按 slug 哈希做确定性旋转（687 条），分布变为 246/246/250。
2. **16 条词条的读者可见文本里有字面反引号**：渲染器不解析行内代码，页面上原样显示成 `` ` ``。已全部清除。

### 三次合并事故（记下来避免重犯）

1. **未提交的守卫改动到不了 worktree**：我先在主树改 `check.mjs` 再建 worktree，agent 拿到的是没有守卫的旧版，`fix-ga` 因此报告"任务书前提不成立"。工具改动应先提交再开工。
2. **`ls | xargs basename` 在含空格的路径上会静默失败**：`E:/AAA DeepWork` 有空格，拆开后 `cp` 什么也没拷，且不报错。
3. **整目录复制会让最后一批覆盖前面的**：每个 worktree 里都有全部 742 个文件，按 worktree 顺序整拷会让后一批把前一批的修复盖回去。正确做法是 `git diff --name-only` 只取各自实际改动的文件。

### 已知遗留

- 69 条 `further` 指向黑名单主机（`docs.anthropic.com` 28 条等）；且 `docs.anthropic.com` 对任意路径都 302 到区域封锁页并返回 **200**——**只看状态码的可达性检查不可靠**，要比对 `url_effective` 与 `<title>`。
- 站点 CSS 自身有令牌漂移：`tokens.css` 是 `--n-2: #f0ece1` / `--n-3: #e5dfd1`，而 `components*.css` 里用了 `#f0ecdf` 六次、`#e5dfd3` 六次——正是 `color-palette` 词条批评的「差 2/255」模式。
- `step.highlight` 是全站死数据：2812 步携带，0 步生效。
- 8 对 `canonical` 互指，其中 5 对与刚修的 `prerequisites` 环同构，怀疑当初是从 `prerequisites` 抄过来的。
- 40 条自测题选项长度差仍 >4 倍；481 条解析未逐字点名两个错项。

## 0.21.0 — 英文 5×15（206 → 281）、修复批 34 条

### 英文

第二轮 5 个 agent 并行，各 15 条，英文 **206 → 281（38%）**，sitemap 1020 → 1095。

### 修复批（34 条缺陷，分两个 agent）

**硬伤 7 条**

1. `radius` 的三套圆角档位统一到站点真实令牌（`--r-1/2/3` = 8/12/18px + 999px）：`flow`、`mock`、`quiz`、`demo` 全部对齐，`10px`/`14px` 归零。
2. `radius`、`color-palette` 的仓库实时计数改成量级（"大约两百处"），保留不漂的事实（`2/255` 差、`2.7:1`、`4.5:1`）。
3. `chain-of-thought` 的「百亿」改为「千亿」，并补齐区间（8B–100B 持平或更差），依据 arXiv:2201.11903。
4. `async-job` 的「十分钟 → 一百多次」改为「600 次」。
5. `hallucination` 从 1328 汉字重写到 **2872** 汉字（`example` 17 字 → 330 字，三点从单句到 317–349 字），并补 TruthfulQA 的数量级（817 题、最好模型 58% vs 人类 94%）。
6. `bundler.prerequisites` 从 `["api"]` 改为 `["dependency-graph","cache-invalidation"]`——**放弃 `npm` 是因为 `npm` 的前置已经指向 `bundler`，会成环**（它跑了环检测确认）。
7. `css-container-query` 的 flow 第 4 步不再建议"回退到媒体查询"，与要点二的口径一致。

**死链 5 条**：`page-lifecycle`（微信 404 → `page.html` 200）、`asset-fingerprint`（web.dev → MDN）、`artifact-cleanup`（docs.docker.com → AWS ECR 生命周期策略）、`multimodal`（platform.openai.com 403 → Flamingo arXiv）、`monetization-ads`（admob 超时 → IAB 指南）。

**中低 22 条**：`coverage`↔`mutation-testing` 互指并各自主张不同侧重、`color-harmony` 补两条一手来源并把无源断言弱化为经验法则、`commit-convention` 删掉会漂的「56 条提交全中」、`acceptance-automation` 统一到「三到五项」、`color-mix` 补齐五种状态、`foit` 把 `font-display` 落进正文、`assertion-style` 的省略号片段改成完整可运行示例（并按实测把 10/8/4 行改成 9/6/3 行）、`persona.example` 由列表残句改成连贯叙述、`flexbox` 删掉与要点一重复的段落、`postgresql.example` 连贯化并把上位概念移出 `aliases`、`feature-rollout` 的「站点」改成「代码库」、`title-tag` 补跨语言换算（30 汉字 ≈ 60 字符）、`merge-rebase` 补齐 `highlight`、两条补 `aliasNotes`、miniprogram 分类 10 条的 `canonical` 按三条判定规则统一。

### 顺带做的两件事

- **`updated` 统一提到 2026-12-01**：本轮改过的 33 条词条原日期停在 11-22~11-29，改内容不改日期会让「最近更新」说谎。
- **合并冲突按字段解决**：`page-lifecycle` 被两个修复批各改一处（死链 vs `canonical`），整文件覆盖会丢掉一方，最终保留两者。

### 已知遗留（下一轮修）

- 前置关系**全站 21 处成环**：`activation↔retention`、`hmr↔dev-server`、`wxml↔miniprogram`、`paint↔layout-thrash`、`output-schema↔output-parsing` 等。「先知道」链接成环意味着读者在两条词条间来回跳，永远学不到头。
- 5 条 `canonical` 指向不存在的 slug：`css-nesting→style-isolation`、`layout-thrash→reflow`、`quality-gate→check`、`scroll-snap→overflow`、`stateless-service→session`。
- 262 条有 `aliases` 但 `aliasNotes` 是空对象。
- 拼接守卫阈值偏松：「事务是招牌」（5 字）这类短重复句漏网。
- 自测题质量问题：`ci-cd` 有「看心情」这种玩笑选项、`ai-agent` 的选项长度差一个数量级（答案被长度暴露）。
- `regression-scope` 的页面计数已漂（写 725/306，实测 717/302）；`regression-test` 的「0.97 秒」实测已不成立（1.06–1.13 秒）。

## 0.20.0 — 英文并行 5×15（131 → 206）、修 58 条 summary 拼接痕迹并加守卫

### 英文：一轮 75 条

按「站点自身展示顺序取未译词条」派出 5 个 agent 并行，各 15 条，英文 **131 → 206（28%）**。sitemap 945 → 1020。

- 选词规则暴露了一个数字：**分类页可见的未译词条只有 198 条**（每类只展开前几张卡，其余折叠），而实际未译 611 条。所以前约 2.6 轮先吃高曝光区，之后转长尾。
- 每批混不同分类（前端/产品、设计/测试、后端/Git、小程序/构建、AI/游戏），避免一个 agent 在同一主题里滑过去。

### 修掉 58 条 summary 的拼接痕迹（并加了守卫）

`en-e1` 报 `persona.summary` 是「同一片段重复 + 句号后紧跟逗号」，顺着扫全站发现**这不是孤例，53 条词条的 `summary` 尾部被重复拼接**，全站在页面上直接可见：

```
anchor:    …；目录是地图，不是按钮列表。，不是按钮列表。
animation: …；动画是调味，不是主菜。，不是主菜。
changelog: …升级者的地图。，更新日志是升级者的地图。，链接到提交工单…
```

规律是每段「。」+「，」后面先重复上一句的尾巴、再接新内容。修法两步：

1. **机械修复 53 条**：对每个「。，X。」段，剥掉 X 开头与上一句结尾的重叠部分（去标点后比较，`小按钮大耐心` 与 `小按钮，大耐心` 视为同一句），剩下的当新句子；重叠为 0 时只修标点。
2. **手修 5 条**：`cursor`、`image`、`prototype`、`workspace`、`base-url` 的重复句是同义改写（`和`/`与` 互换），机械比对漏判，逐条手改。

新增守卫：`summary`/`definition`/`example` 里不许出现「句号紧跟逗号」「连续句号」「相邻两句重复（去标点后比较）」。已实证会响。

### 英文 agent 从中文侧照出的下一批缺陷（尚未修）

这批 5 个 agent 除了翻译，还报了 27 条中文问题。已确认的硬伤：

- `radius` 有**三套互相矛盾的圆角档位**（`example` 8/12/18/999、`flow.steps` 6/10/14、`quiz` 6px），而站点 R9 令牌是 8/12/18/999。
- `radius`、`color-palette` 把仓库实时计数（199 处、178 个颜色）写成固定事实，改一行 CSS 就假。
- `chain-of-thought` 写「收益要到**百亿**参数级才出现」——Wei et al. 2022 是 ~100B（千亿），差一个数量级。
- `async-job` 写「每秒查一次，跑十分钟 → 一百多次无用请求」——10 分钟 = 600 秒，是 600 次。
- `bundler.prerequisites` 是 `["api"]`，与词条内容无关。
- 三条死链：`page-lifecycle`（微信文档 404）、`asset-fingerprint`（web.dev 000）、`artifact-cleanup`（docs.docker.com 000），另 `multimodal`（platform.openai.com 403）、`monetization-ads`（support.google.com 000）。
- `css-container-query` 的 flow 第 4 步建议「回退到媒体查询」，而它的要点正在主张不要写两套。

这一批留作下一轮的修复批。

## 0.19.0 — 第十五轮：最后 27 条清空，模板填充句归零

### 结果

`模板填充句` 从 **286 → 0**。这条指标从 0.6.0 引入（用来量"用模板句凑字数"的存量），到 0.19.0 归零，共 15 轮。

```
模板填充句                 0 条待重写（共 742 条）
```

逐文件复核：全站 742 条里，`这一条的验收标准`、`的定义再读一遍`、`先把它要解决的问题写清楚`、`这里真的需要它吗` 四种套话命中数均为 **0**。

### 内容

- 最后 27 条分 3 批并行重写：测试与协作（bug-repro、defect-severity、test-double-miss、trunk-based）、安全主线（secret-scanning、session-fixation、tls-cert、two-factor、security-baseline、session-store、sql-injection）、数据与设计（soft-delete、unique-index、repo-structure、focus-ring、optical-alignment、double-diamond）、AI 与增长（rag、rerank、cost-estimate、growth-loop、content-review、recommendation-slot）、工程（slow-query、security-headers）、令牌（token）、替身（mock-double）。
- 这 27 条同样全部落到"可查的东西"：零宽字符绕过（`'微\u200b信红包'.includes('微信')` → false，NFKC + 去零宽后 true）、两万行表 `SCAN` 485µs 对 `SEARCH` 56µs、双端口 `curl -D-` 对照响应头、`git for-each-ref` 量分支寿命、RFC 6238 的 TOTP 向量复算（8 位 94287082 / 6 位 287082）、`node:sqlite` 拼串返回 3 行而参数化返回 0 行、等价面积换算（π/4≈78.5%，24px 图标需 27.08px 才等面积）。

### `token` 的一处中英冲突

中文原写「access 15 分钟 + refresh **7 天**」，英文版写「15-minute access token and a **30-day** refresh token」。两组数字都没有一手来源（RFC 6749 不规定寿命）。已统一到英文版的 **15 分钟 / 30 天**，并把示例、流程第 1 步、要点三、demo 四处对齐；另补进中文版缺的两条有据事实：失效令牌回 `401` + `WWW-Authenticate: error="invalid_token"`（RFC 6750 §3.1，本地 curl 实测），以及"签名不对也是 401"。

### 四条款式

15 轮下来，内容缺陷稳定地分成四类，每类都有了对应的自查手段：

1. **拼接痕迹**——同一事实在一处改过、另一处没跟；靠"把数字与判据列出来逐个对照"。
2. **判据冲突**——同一概念两套标准；靠"数支撑点，孤证改掉"。
3. **演示拆台**——论证与演示互相反对；靠"写完 mock 回头读要点，问它是支持还是反驳"。
4. **问句与正文脱节 / 自测题拼装**——`question`、三个 `options`、`explain` 来自两套题；靠"把四者连成一段话读一遍"。

这四类**没有一类能被 `check.mjs` 的断言覆盖**——它们的所有字段都合法，只是彼此不一致。真正抓住它们的是"换个语言重写一遍"和"逐条自查表"，而这两件事都已经写进 `CONTRIBUTING.md` 和每轮任务书。

### 剩下的

- 英文 131/742（18%）——剩 611 条未译，是下一个长期工程。
- 三条已知待修：`vite` 的 slug 与标题、三条 `canonical` 指向、`vertical-rhythm` 的外链（前两条已于 0.16.0 处理）。

## 0.18.0 — 第十四轮：并行重写 52 条（存量 79 → 27）

### 内容

- 4 个 agent 并行、各 13 条，存量 79 → **27**。下一轮（第十五轮）清空。
- 分配时把同主题词条**刻意拆到不同批**：`capacity-planning` / `capacity-review` / `capacity-watermark` 三条容量主题、`isolation-level` / `optimistic-lock` / `pessimistic-lock` 三条锁主题，各落在不同 agent 手里。上一轮的教训是同批的 `circuit-breaker` 与 `dead-letter` 对"阈值"说法不一致而彼此看不见——分开写、我合并时并排核对，反而更容易发现矛盾。
- 这轮几乎全是"本机可复现"的数字：分钟峰值 900 请求/分 vs 均值 180（5 倍）、单机压测吞吐 183→195 请求/秒而 P95 6→417 ms（拐点）、`UV_THREADPOOL_SIZE` 默认 4 与 8 的 244 ms vs 155 ms、日志 20 万行 20,043,489 B 压到 1,611,436 B（8.0%）、`node:sqlite` 五万行 `SCAN` 16,667 行/11.62 ms 对 `SEARCH` 7 行/0.01 ms、`SET … NX PX` 与 fencing token、`heapUsed` 3.85→19.11→3.85 MB、并发 4/40×50 ms → p95 514 ms。

### 顺手修掉的问题

1. **`type-system` 的三个要点演示与论点无关**。原 `points[].demo` 是排版内容（字号阶梯 / 字重 / 行高），与"类型系统在运行时不检查"毫无关系——属于"演示不支持论点"的典型，已全部换掉。
2. **`capacity-planning` 的 mock 与正文两套写法**：「七到八成」与「七折」、「1200」与「1,200」。
3. **`observability` 的 flow 与正文冲突**：flow 写「P95 涨到 1.4s、DB 1.2s」，正文写「P95 稳 200ms、DB 占 1.15s」，已统一。
4. **`process-guardian` 的 mock 是另一套退避**：「1s→2s→4s→8s、上限 60s」与正文的 systemd `RestartSteps` 实际序列（10s/20s/40s/80s/160s，第 10 次累计 5,120 秒）不一致，已换成同一套。
5. **`graceful-degradation` 的流量拆不开**：原写 300 QPS 全给推荐服务，又写下单占 50，总数超了；已拆成推荐 250 + 下单 50。

### 失效外链

这批实测否掉 14 条：`sre.google`（三个页面，`schannel TLS handshake failed`，加 `--tlsv1.2 --ssl-no-revoke` 仍失败）、`dev.mysql.com` 两个页面（403，换 UA 仍拒）、`en.wikipedia.org`（443 超时）、PagerDuty / Atlassian / incident.io 的 on-call 交接文档（全 404）、`docs.docker.com`（5 次里 2 次 200，其余 `Connection was reset`）。

至此**本机取材黑名单**已明确：`sre.google` 整站、`web.dev`、`developer.chrome.com`、`developers.google.com`、`dev.mysql.com`（403）、`docs.docker.com`（抖动）。这些一律改挂 MDN / W3C / RFC / 官方 GitHub raw。

### 需要你知悉的一处操作事故

`rw-c1` 在清理自己的临时文件时执行了 `rm /tmp/*.html`，而 `/tmp` 是多个会话共享的目录，里面同时段有别的产物（`access.log`、`aws.txt`、`k6.html` 之类）。它删了 `vd*` 前缀与自己的文件，也一并删掉了共享目录下所有 `.html`。目前没发现影响本仓库的东西（构建、检查、五项测试全绿），但这是**越界删除**——它自己也主动报告了。后续任务书会明确要求：临时文件只许放在自己独占的子目录，清理只能删自己那个目录。

## 0.17.0 — 第十三轮：并行重写 52 条（存量 131 → 79）

### 提速

从这一轮起改成**只推重写 + 4 个 agent 并行**，每个 agent 仍按 13 条/批的标准作业、四条纪律逐条自查，但同时在 4 个独立 worktree 里跑；合并时只拷 `terms/*.json`，主树一次性重建并跑完整五项。

- 单轮消掉 **52 条**（原为 13 条），存量 131 → **79**。
- 按此节奏，剩余两轮即可清零（79 → 27 → 0）。
- 每轮的正文抽查量没有下降：单 agent 时每 13 条抽 1–2 条，这轮抽了 4 条（每批 1 条）。

### 内容

52 条按分类成块分配，避免重叠：前端 39 条里的 26 条、后端 39 条里的 13 条、技术栈 38 条里的 13 条在前两轮吃掉，测试 / AI / 设计 / 产品 / Git 的 15 条留给最后一轮。

重写标准不变：删净模板句、三个要点各补一种"能查的东西"且句式不同构、自测解析点名另两项错在哪、页内汉字 ≥600、外部事实 `curl -sSL` 实测 200 才写。这轮 52 条的页内汉字落在 1653–2721。

### 顺手修掉的事实错误与过时说法

批量重写的副作用是**强迫逐句读懂原文**，于是照出四类硬伤：

1. **`aria-label` 的可访问名称优先级写反了**。原文说「文字内容优先于 aria-label，再退到 labelledby 关联」；W3C accname 1.2 的顺序恰恰相反：`aria-labelledby` → `aria-label` → 原生标注 → 内容文本 → `title`。也就是说**写了 `aria-label` 会盖住可见文字**。一条专门讲「无障碍名称怎么算」的词条把计算顺序讲反，按它改会把界面播报改错，而 `check.mjs`、五项浏览器测试、`audit.mjs` 全都查不出来（`audit` 只查按钮有没有可读名称，不查名称从哪来）。
2. **`map-component` 的结论已过时**。原文断言「原生组件层级最高、普通元素盖不住」；微信文档现在写的是「原生组件均已支持同层渲染，建议使用 view 替代」，`map` 从 2.8.0 起支持同层渲染。要点与演示一并重写。
3. **`circuit-breaker` 有两套判据**。`example` 说「连续 20 次失败熔断 30 秒」，要点三说「失败率 >50% 且样本 >20 → 打开 30 秒」；已统一到 Hystrix 官方默认值（20 次样本 / 50% 错误率 / 5000ms 冷却）。
4. **`dead-letter` 的演示在拆自己的台**。要点二写「阈值别只写大于 0」，而演示原文是「死信条数 > 0 就告警」；演示改为「持续 10 分钟 > 0」。

另有 `data-modeling` 的 `further` 指向无关的分布式模式文章、`compression` 的 `question` 写「四分之一」而实测是 31.4%、`dns` 写了两处非实测的 TTL 值，都一并改正。

### 失效外链

这批实测否掉 12 条链接：`web.dev` 与 `developer.chrome.com` 在**本机整段不可达（000）**，微信 `code2Session` 文档已 **404**，AWS 某个 S3 页面 200 但只是兜底跳转页，`prisma.io` 一篇首次 200、复测超时（证据不稳）。全部换成实测 200 的一手来源，正文里不留任何依赖旧链接的说法。

### 英文

- 131 条（18%）不变（本轮不推英文）。
- `cookie` 的英文孪生同步两处：`SameSite=Lax` 的**两分钟例外**（MDN 明写：两分钟内刚下发的 cookie 在跨站 POST 上仍会带），以及容量从「约 4KB」改成 RFC 6265 §6.1 的「**至少 4096 字节、每域至少 50 个**」。

## 0.16.0 — 重写第十一批、英文 121 条、修未来日期并加守卫

### 修掉未来日期（并加了守卫）

`en-r11` 报"48 条词条的 `updated` 是未来日期"。核实后：**数字对、结论错**——它按 UTC 算（`2026-11-30`），而这台机器本地是 `2026-12-01`；按本地算真正在未来的只有 **16 条**（`2026-12-02`）。

这类错的后果不在页面上，在排序：`updated` 写进未来的词条会恒定霸占「最近更新」的头部，永远不下来，而页面完全看不出异常。

- 16 条已钳到本地今天。
- `check.mjs` 新增更新日期守卫：`updated` 必须是 `YYYY-MM-DD`，且不许晚于本地今天。已实证会响（注入明天日期立即 `CHECK 失败`）。

### 内容

- 重写第十一批 13 条：file-upload、form-usability、grid-system、max-width、eval-set、retention、output-naming、script-organization、conditional-update、connection-pool、submodule、test-fixture、test-readability。存量模板填充句 157 → **144**。
- 这批第一次用四条纪律逐条自查（13 行 × 4 列），结果自查本身抓出 10 处问题，其中 5 处是前几轮同类病灶的复发：
  1. `max-width` 一个词条两套数字：示例与 mock 是 1920px / 38em=608px，但 `flow.steps` 的四个 label 还写着 1900px / 720px / 320px，而这些 label 是页面上可见文字（渲染为「本页重点」）。
  2. `max-width` 的 mock 在拆自己的台：pane1 把 `width: 100%` 标成 bad，而要点二恰恰建议「把 100vw 换成 100%」。
  3. `eval-set` 的 mock 数字与正文差 4 题（38/50→44/50 却写「差距 10 题」）。
  4. `grid-system` 的解析点名「三栏」，选项写的是「三列」——正是上一轮那种"三部分来自两套题"的痕迹。
  5. `form-usability` 的解析在驳**答案本身**：题目问「最不能做」，解析却用「「清空…」错在…」否定正确选项。
- 另修：`form-usability` 的「11 项表单」与「手机号第 11 位」撞值（表单改成 12 项）、`file-upload` 的 MB 与字节混用（统一成 MiB/GiB 并重算片数）、`connection-pool` 的三套配置（收敛成一条判据）、7 处 caption 与 label 复述。
- 一手来源 27 个 URL 全部 curl 实测 200；另记录 4 个被否掉的链接（`web.dev` 本机不可达、Anthropic 文档返回地区拦截页、两个 URL 在 3 次测试中抖动、2 个 404），避免下一批重复踩。

### 英文

- 121 条（16%）。本批 10 条：scroll-snap、view-transition、rate-limit-algo、retry、multi-target-build、vite、type-measure、vertical-rhythm、model-routing、funnel。

### 已知待修

- `vite` 的 slug 用工具名，但 `zh`/`en` 是通用技术名「按需编译构建 / On-Demand Build」——URL 是 `/t/vite.html`，标题却是通用名。
- 三条 `canonical` 指向不相关词条：`model-routing → context-compression`、`multi-target-build → env-var`、`funnel → mvp`。`check.mjs` 只校验 C 层必须有 `canonical`，守不住指向是否合理。
- `vertical-rhythm` 的唯一 `further` 只挂了一个二手说明页，没有规范或官方文档出处。

## 0.15.0 — 修 3 处自相矛盾、重写第十批、英文 111 条

### 修掉 3 处"词条自己反对自己"（第三类缺陷）

前几类缺陷是拼接痕迹（同一事实两个值）、判据冲突（同一概念两套标准）。这一类更隐蔽：**词条的论证与它的演示/示例互相拆台**，两段各自都合法，`check.mjs` 全部放行。

1. `error-code`：`points[2]` 论证「提示文案必须由客户端决定，服务端只给机器可读的码」，但 `flow.mock` 演示的恰恰是服务端返回 `"message": "订单已超时"`。已把 mock 从 `network` 改成 `duo` 两栏对照：左边服务端响应只有 `{ "code": "ORDER_EXPIRED" }` 且注明"响应里没有任何给人看的句子"，右边客户端文案表按码映射。论点一个字没改，改的是演示——让它支持论点而不是反驳。
2. `type-scale-ratio`：一条教"用 1.2 倍比值生成字号阶梯"的词条，示意梯级却是 12 / 16 / 21 / 28（16×1.2=19.2，21 不属于任何一档）。已按它自己教的方法重算（16 / 19 / 23 / 28），并把正文里 1.067 那组取整结果从 `16/17/18/19/20`（四像素内五档，与自己的判据矛盾）改成 `16/17/18/19/21`，同时把"分界在 1.2 左右"这种含糊判断换成可算的判据：**相邻两档至少差 2 像素，按基准反推需要多大比值**（16 要 1.125、12 要 1.167）。
3. `circular-import`：报错引号写成双引号（Node 实际输出单引号）、`example` 写死"b.mjs 第 2 行"（行号会漂）、同一条命令两种写法（`madge --circular src` 与 `npx madge --circular src/`）。三处都已按实测统一。

### 内容

- 重写第十批 13 条：scroll-snap、view-transition、rate-limit-algo、retry、multi-target-build、vite、type-measure、vertical-rhythm、model-routing、refusal-policy、funnel、protected-branch、test-data-isolation。存量模板填充句 170 → **157**。
- 一手来源：MDN `scroll-snap-type`/`scroll-snap-stop`/`@view-transition`、Stripe 的限流文章（令牌桶 + 集中式 Redis 桶）、AWS 的 timeout/retry/backoff with jitter、Metro 的 `.ios.js → .native.js → .js → .jsx` 解析顺序、Vite 的 `cacheDir` 默认值与 `--force`、WCAG 2.2 的 1.4.8（西文 80 / CJK 40）与 C20、8-Point Grid、OpenRouter 的路由排序、OWASP LLM09、PostHog 的漏斗口径、pytest fixtures 与 pytest-randomly。
- 顺手换掉 5 条不可达或主题不对口的外链（`practicaltypography.com` 连不上、`platform.openai.com/docs/models` 403、`nngroup.com/articles/conversion-rate/` 404、`docs.taro.zone` 证书错误、`martinfowler.com/bliki/TestDouble.html` 主题不对）。

### 英文

- 111 条（15%）。本批 10 条：virtual-dom、scroll-anchoring、pagination-api、rate-limit、code-splitting、hmr、letter-spacing、line-height、temperature、snapshot-test。
- 中文侧 3 处修复中，`error-code` 与 `type-scale-ratio` 有英文孪生，已按同一口径同步（`circular-import` 的英文本来就是正确的，这次是中文向英文看齐）。

### 顺手修的一处坏自测题

`line-height` 的自测题是坏的：`question` 问「1.5 和 150% 差在哪」，三个选项却是「1.7–1.9 / 1.1–1.2 / 2.5 以上」（属于另一个问题），而 `explain` 在反驳「完全没有区别」「百分比不能用于 line-height」两个**不在选项里**的说法。三者来自两套不同的题。已按 `explain` 的实际论证回填选项（它本来就在反驳那两个具体说法），题目与解析未动。

这类缺陷 `check.mjs` 拦不住：题目、三个选项、解析**各自都是合法字符串**，`options.length === 3` 满足，`answer` 也是合法下标——**所有字段都合法，只是它们不在回答同一个问题**。自查办法是把 question、三个选项、explain 当一句话连起来读一遍。

`;
## 0.14.0 — 重写第九批、英文 101 条、修一处数据损坏并加守卫

### 修掉一处数据损坏（并加了守卫）

`component-prop` 的 `aliasNotes` 是**全站唯一一条字符串**（其余 741 条都是「别名 -> 说明」的对象），末尾还挂着 `[object Object]`——某次编辑把 JS 对象直接拼进了字符串。它今天不参与渲染，所以 `check.mjs` 的既有断言、五项浏览器测试、以及全部词条页的渲染**全都没发现**；是被"把 742 条的 `aliasNotes` 类型逐条列出来、与其余 741 条对照"这种方式照出来的。

- 已改回对象形式，旧说明拆成「别名 -> 说明」。
- `check.mjs` 新增别名说明守卫：必须是「别名 -> 说明」对象、说明必须是字符串、任何一条里出现 `[object Object]` 直接构建失败。守卫已实证会响。

### 内容

- 重写第九批 13 条：virtual-dom、scroll-anchoring、pagination-api、rate-limit、code-splitting、hmr、letter-spacing、line-height、temperature、multi-turn-rewrite、feedback-loop、pr-template、snapshot-test。存量模板填充句 183 → **170**。
- 这批第一次严格执行"同一事实只有一个值"的自查，结果在同一批内顺手修掉 6 处既有口径不一致：`letter-spacing` 的 0.06em 与 0.04em 两套、`scroll-anchoring` 的"第 12 条"与"第 20 行"、`pagination-api` 的"第 100 页"与"第 37 页"及 OFFSET 2000 与 20000、`line-height` 的 1.8 档注释会被读成第二个阈值、`temperature` 的 0.2 与 0 两个值。
- 一手来源：MDN `overflow-anchor`（默认开启原文）、PostgreSQL LIMIT/OFFSET（大 OFFSET 低效原文）、RFC 6585 的 429、webpack splitChunks 的 `minSize` 默认 20000、Vite HMR API、MDN `letter-spacing`（字距非零会关掉连字）、WCAG 2.1 1.4.12、Jest 的 SnapshotTesting 源文、NN/g 启发式 1。
- 本地实测写进正文：node:sqlite 二十万行的 OFFSET 曲线（0.01 / 0.11 / 0.51 / 0.97 ms）、固定窗口与令牌桶的 120 vs 60、浏览器里 scrollTop 400→600 与 400→400 的对照、`letter-spacing` 的 −0.64px 计算值。

### 英文

- 101 条（14%）。本批 10 条：event-delegation、component-prop、type-scale、type-scale-ratio、error-code、idempotent-endpoint、bundle-size、circular-import、output-parsing、rebase。
- 英文侧主动放弃三处会漂的写法：`circular-import` 原本要写"b.mjs 第 2 行"（行号会漂）、`error-code` 与 `output-parsing` 的中国式报错文案引用（直译会变成英文里的中文句子）。按"量级优先、形状优先"改写，事实未丢。

### 已知待修

- `circular-import`：报错引号用错（中文写 `"a"`，Node 实际输出 `'a'`）；`example` 写死"第 2 行"；同一条命令两种写法（`madge --circular src` 与 `npx madge --circular src/`）。
- `error-code`：`flow.mock` 展示服务端返回 `"message": "订单已超时"`，与 `points[2]`「文案必须由客户端决定」的论点矛盾。
- `type-scale-ratio`：示意梯级 12 / 16 / 21 / 28 并不按它教的 1.2 倍递增（16×1.2=19.2，21 不属于任何一档）。

## 0.13.0 — 清掉 6 处"同一词条两套判据"、重写第八批、英文 91 条

### 修掉 6 处判据冲突（这一轮的重点）

前七轮修的都是"同一事实写了两遍、值不一样"，这一轮修的是更隐蔽的一类：**同一个概念用了两套判断标准**，两个说法各自都讲得通，所以 `check.mjs` 完全看不见。

1. `error-message-level`：`definition` 说「按影响范围分级」，`summary` 说「按改正成本」，`points[2]` 说「标准是恢复成本，不是错误有多严重」。判定依据是支撑数量——`example` 的三档（内联 / 横幅 / 弹窗）、`points[2]` 标题「可恢复性决定形式」、`flow.mock` 的 note「就近改正，不打断」三处都指向恢复成本，而「影响范围」只在 definition 与 precise 里出现，是孤证。统一到**恢复成本**，并把「改正成本」也收敛到同一个词（现在全文「恢复成本」4 处、「影响范围」0 处、「改正成本」0 处）。
2. `authz-review`：`flow` 标题说「两关」，实际四步。判定结果是**三关 + 一次实测**——前三步（是否登录 = 认证、角色是否允许 = 授权、资源是否属于他 = 归属）各自是一关，第四步"交叉验证"是手法不是关。标题改为「先过三关，再换号实测」，而不是把四步硬压成两关（合并会丢掉"角色"与"归属"的分野，那恰恰是这条词条最核心的第三关）。
3. `breakpoints`：`prompts.precise` 要「三档」，`flow.steps[1]` 说「三到四档」。判定为三档——`example` 只描述两处切换点、`flow.mock` 就是三档、`points[0]` 的 chips 已写「三档足够」，只有 steps 一处是孤证。
4. `password-hashing`：数字精度混排（「六十万」vs「600,000」、「87 毫秒」vs「87.3 ms」、「六万多倍」vs「67,154」）。全部统一成阿拉伯数字 + 实测精度，并把 explain 里两个推算值也改成实数：`10,000,000 ÷ 771,286 = 13.0 s`、`10,000,000 × 87.3 ms = 10.1 天`。
5. `revert-commit`：三条要点分工偏斜（P1/P2 都在讲 revert vs reset）。重排为：P1 只讲 revert 本身（往前追加反向提交、历史不动），P2 讲取舍（已推送用 revert、未推送用 reset），P3 讲实操（`-m 1`/`-m 2`、冲突时 `--continue`/`--abort`、`--stat` 复核）。事实一条未丢，另补了本机实测：`error: commit … is a merge but no -m option was given.` + `fatal: revert failed`（exit 128）、`-m 2` 撤掉主线一侧。
6. `change-window`：`further` 指向 `sre.google/sre-book/release-engineering/`，本机 curl 超时（整站不可达）。换成 AWS Systems Manager Change Calendar（curl 200），其正文原话「避开高峰时段、避开无人值守期」与词条的两条考虑一一对应。

### 内容

- 重写第八批 13 条：event-delegation、component-prop、type-scale、type-scale-ratio、error-code、idempotent-endpoint、bundle-size、circular-import、output-parsing、prompt-template、priority-score、rebase、testability。存量模板填充句 196 → **183**。
- 顺手换掉 4 条已失效的外部链接（`sre.google`、`cloud.google.com/apis/design/errors`、`web.dev` 的 code-splitting 一篇、`martinfowler.com/bliki/Testability.html`），全部 curl 实测后替换。

### 英文

- 91 条（12%）。本批 10 条：web-component、event-bubbling、batch-api、batch-write、build-cache、build-fingerprint、prompt-cache、token-budget、shadow、spacing-scale。
- 修掉两处"会漂的数字"：`token-budget` 正文写死 `index.json` 86,329 字符（实测已 86,343，且它随词条数增长而变），改成「约 8.6 万字符」；`build-cache` 的分项 4+3+1=8 却称"十分钟"，补上漏掉的「测试两分钟」。两处中英同步。

### 待办

6 处判据冲突的中文已定，`terms-en/` 里对应的 6 条英文孪生需要按同一口径同步（尤其 `revert-commit` 的三条要点要整篇重排），这一项在下一批做。

## 0.12.0 — 重写第七批、英文 81 条、修 paint / git-stash / dev-server

### 内容

- 重写第七批 13 条（按分类页文档顺序往后取，大分类 2 条、小分类 1 条）：web-component、event-bubbling、batch-api、batch-write、build-cache、build-fingerprint、prompt-cache、token-budget、shadow、spacing-scale、requirement-layering、commit-signing、test-pyramid。存量模板填充句 209 → **196**。
- 这批继续把"可查的东西"写实：本机实测（5 次串行 1.58 ms vs 合并 0.30 ms、742 个文件 3.67 MB 逐文件 sha256 18.3 ms、CONTRIBUTING.md 5,525 字符 / 1,830 汉字 / 9,874 字节）、规范原文（Postgres 单查询参数上限 65,535、GitHub 构建缓存 10 GB / 7 天、AWS Bedrock 提示缓存的 TTL 5 分钟与 1 小时档 / 最多 4 个缓存点 / 最小前缀 512–4096 token、css-backgrounds-3 的 σ = 模糊半径的一半、8-Point Grid、RICE、SLSA、MDN SRI 的 base64 规则）。

### 修掉 3 条词条缺陷

1. `paint`：`question` 问「只改 opacity 为什么整页重画」，但正文只讲 left 与 transform 的对比，没回答这个问题。补上机制：没有独立合成层时，opacity 每帧都在主线程重绘，且因为新建堆叠上下文把重绘区域从元素扩到周围整块；提升为独立层（或改用 transform）后只剩合成开销。`will-change` 的分寸按 MDN 原文写（"最后手段"、过度使用会占内存），没有写成"到处加就快了"。**英文孪生同步补了同一段。**
2. `git-stash`：中文名「暂存改动」与 Git 的「暂存区（index）」撞词。依据 git 官方中文 po 术语表（`stage | 暂存区（即索引）`、`stash | 储藏`）改为「储藏改动」，旧名进 `aliases` 并注明区别；工具输出原文（`Saved working directory and index state`、`Dropped refs/stash@{0}`）一字未动。
3. `dev-server`：正文写死「`tools/serve.mjs` 第 17 行」，改成按代码结构描述（"给成功响应设头的那个 `writeHead`，除了 `Content-Type` 还写了 `no-store`"），脚本再动也不会失效。
4. 顺带修死链：`paint` 的 `further` 原指向 `Animation_performance_and_frame_rate`（curl 404），换成 MDN 的《浏览器如何渲染页面》与《will-change》两条（均 200）。

### 英文

- 81 条（11%）。本批 10 条是上一批刚洗干净的高曝光词条（error-message-level、compositing-layer、password-hashing、authz-review、change-window、config-center、breakpoints、image-ratio、debounce、issue-template）。
- 硬数字逐条双向对照：OWASP 密码存储三组参数、Bootstrap 5.3.3 五档断点、WICG 位移公式、md5 1.30 µs / PBKDF2 600,000 次 87.3 ms / 67,154 倍、GitHub Issue Forms 的 `required`/`dropdown`/`upload`、lodash 的 debounce 语义。

### 已知待修（后续批次，均为"同一词条内两套判据"类）

- `error-message-level`：`definition` 说按影响范围分级，`summary` 与 `points[2]` 说按改正/恢复成本分档——两套判据并存。
- `authz-review`：`flow` 标题说「两关」，实际四步（后两步是复查与交叉验证，不是"关"）。
- `breakpoints`：`prompts.precise` 要「三档」，正文说「三到四档」。
- `password-hashing`：数字精度混排（「六十万」vs「600,000」、「87 毫秒」vs「87.3 ms」、「六万多倍」vs「67,154」）。
- `revert-commit`：三条要点分工偏斜，P1/P2 都在讲 revert vs reset，可操作的 `-m 1`/`--stat` 全挤在 P3。
- `change-window`：`further` 指向 `sre.google/sre-book/release-engineering/`，本机 curl 不可达。

## 0.11.0 — 重写第六批、英文 71 条、修 stack-trace 与 guardrails

### 内容

- 重写第六批 13 条（按分类均匀补，每类取文档顺序最靠前的脏卡）：error-message-level、compositing-layer、password-hashing、authz-review、change-window、config-center、few-shot、ai-agent、breakpoints、image-ratio、regression-test、issue-template、debounce。存量模板填充句 222 → **209**。
- 这一批核实了一件值得记的事：**tier 为 a 的 61 条里已无一条带模板句**；十个分类页前 12 张卡也已全部干净，最早一张脏卡分别出现在 backend #14、ai #13、testing #13、tooling #13、git #13、product #16、frontend #18、design #19（game 与 miniprogram 一条都没有）。也就是说高曝光区确实清完了，剩下的是长尾。
- 一手证据：OWASP 密码存储手册的三组参数（Argon2id 19 MiB/2 迭代、bcrypt ≥10、PBKDF2 600,000 次）、OWASP 授权手册的 Deny by Default、12factor 的 config、Anthropic 对 agent 与 workflow 的区分、Bootstrap 5.3.3 源码里的五档断点、WICG 的位移公式、GitHub Issue Forms 的 `required`/`dropdown`/`upload`、lodash 的 debounce 语义。本地实测：md5 1.30 µs/次（771,286/s）vs PBKDF2 600,000 次 87.3 ms，两者差 67,154 倍。
- 顺手修了一个死链：`regression-test` 的 `further` 原来指向 `martinfowler.com/bliki/RegressionTest.html`（curl 404），改成 `articles/practical-test-pyramid.html`（200）。

### 修掉 2 条词条的结构缺陷

1. `stack-trace`：`summary` 是拼接事故（同一句出现两次，中间夹 `。，`），`example` 是四条独立规范被压进一个字符串。重写后事实一条不丢，规范条文压成尾句。另外 `zh` 从「堆栈信息」统一为「堆栈跟踪」（与 `en` 的 `Stack Trace` 对齐），旧名加进 `aliases` 并注明。
2. `guardrails`：全文对"几层"有四种说法（`definition` 输入+输出、`prompts` 输入/输出/工具、`flow` 四步含模型层、`points[0]` 说提示词是三层里的一层）。以 `definition`、`prompts`、`summary`、`quiz` 的多数口径定为**三层 = 输入 / 输出 / 工具**，`flow` 从四步改为三步，「模型层」的内容降级并入要点正文（提示词在模型内部，不算独立的一道校验）。
3. **英文侧同步**：`terms-en/guardrails.json` 原来也是四步 + "The prompt is one of the three layers"，已按同一口径改成三步并把那句话重写。中英现在讲的是同一件事。

### 英文

- 71 条（10%）。本批 10 条把 `/start` 第三条路线（把改动落到自己项目）翻到 8/10，仍缺 `commit-granularity` 与 `smoke-test`。
- 这批的中文原文里带大量本地实测输出（`Saved working directory and index state WIP on main: 080b1c0`、`Dropped refs/stash@{0}`、`No local changes to save`、`EADDRINUSE` 原文、ESLint `--max-warnings` 默认 `-1`、CORS 原文、ECMA-426），英文版逐字保留，只把用户自己的提交主题（`初版`、`合并 feature`）译成英文——它们是使用者数据而非工具输出，且"英文页不出现汉字"是硬约束。

### 已知待修（后续批次）

- `paint` 的 `question` 问「只改透明度为什么整页重画」，但三条要点讲的是重排/重绘/合成的顺序与 transform 优化，没有回答这个具体问题。
- `git-stash` 的中文名「暂存改动」与 Git 的「暂存区（index）」撞词，读者找 index 会撞上这条。
- `revert-commit` 的三条要点分工偏斜：P1/P2 都在讲 revert vs reset，可操作的 `-m 1`/`--stat` 全挤在 P3。
- `dev-server` 正文写死「本站 `tools/serve.mjs` 第 17 行」，脚本一动就静默失效。
- `change-window` 的 `further` 指向 `sre.google/sre-book/release-engineering/`，本机 curl 不可达（既有链接，未被本批内容依赖）。

## 0.10.0 — 重写第五批、英文 61 条（五条路径全贯通）、修 3 处缺陷

### 内容

- 重写第五批 13 条：semantic-html、render-blocking、paint、prompt-layering、output-schema、dev-server、source-map、lint、git-stash、commit-granularity、revert-commit、css-specificity（全站仅剩的 `tier a` 带模板句的词条）、touch-target（自选）。存量模板填充句 235 → **222**。
- 这批的选取规则变了：「分类页前 12 张卡」那批 37 条已全部清完，改为**优先重写 `/start` 起步路线里出现的词**——11 条来自三条路线，读者按路线走时会连着读到它们。
- `touch-target` 顺手纠正了一个流传很广但没有出处的数字：原文写"最小应有 40 到 44px"，实际规范是 WCAG 2.2 SC 2.5.8 的 **24×24 CSS 像素**（原文 `24 by 24 CSS pixels`，curl 实测拿到）。已同步改掉 `definition`、`prompts`、`flow.mock.hint` 三处，44 只保留为 24+2×10 的本地算术结果。
- 一手证据密度继续提高：`git-stash` / `revert-commit` / `commit-granularity` 的正文全是本地临时 git 仓库的实测输出（`Saved working directory and index state WIP on main: 080b1c0`、`Dropped refs/stash@{0}`、`No local changes to save`、`fatal: revert failed`）；`lint` 用 ESLint CLI 文档的 `--max-warnings` 默认值 `-1`；`source-map` 引 ECMA-426 的 `sourcesContent`。

### 修掉 3 处缺陷（`check.mjs` 查不出来）

1. `merge-conflict` 的 `points[0].demo` 写 HEAD=3000，而 `example` 与 `points[2]` 说的是 HEAD=8000 —— 这是我上一批重写 `example` 时没同步 `demo` 留下的，已对齐（分支名也统一成 `feat`）。
2. `mvp` 的 `prompts.precise` 写"砍掉的五项"，与 `flow` 的"12 项砍到 3 项"矛盾（应为九项）。
3. `mvp` 的 `further` label 写「Martin Fowler · 关于 MVP 的讨论」，URL 却指向 TestPyramid。已换成 Eric Ries 的 MVP 原文（`startuplessonslearned.com`，curl 200，label 与 `<title>` 一致）；martinfowler.com 上实测无 MVP 文章（三条候选路径均 404）。
4. 顺带补了 `git-branch` 正文对 `prompts` 里两个悬空问题（"一个人的项目要不要开分支""什么情况可以直接在主线上改"）的回答。

### 英文

- 61 条（8%）。本批 10 条：user-story、ab-experiment（补完 product 路径）、prompt、vibe-coding、acceptance-criteria、context-window、context-engineering、guardrails、stack-trace、rollback。
- **五条学习路径在英文侧全部贯通**：frontend（html → css → dom）、design（design-token → contrast → grid）、testing（unit-test → tdd → flaky-test）、git（commit-message → git-branch → merge-conflict）、product（user-story → mvp → ab-experiment）。读者从任一分类总论顺着"先看这三条"走到底，不会掉回中文页。

### 已知待修（下一批）

- `stack-trace` 的 `summary` 是拼接事故：同一句出现两次，中间夹 `。，`。`example` 则是四条独立规范被压进一个字符串。`zh` 叫「堆栈信息」而 `en` 是 `Stack Trace`，页面 H1 因此显示 "Stack Trace 堆栈信息"。
- `guardrails` 的"三层"定义自相矛盾：`summary` 说输入/输出/工具，`points[0]` 说提示词是三层里的一层，`flow` 又是输入层/模型层/输出层/工具层四步。

## 0.9.0 — 重写第四批、英文 51 条、修掉 4 处内容硬伤

### 内容

- 重写第四批 13 条：cherry-pick、git-blame、merge-rebase、code-ownership、smoke-test、assertion-style、contract-test、property-test、e2e、regression-scope、tdd、dom、flaky-test。存量模板填充句 248 → **235**。
- 这批的"可查的东西"密度是四批里最高的：本地造临时 git 仓库实测 `cherry-pick -x` 后的作者/提交者日期差异与拣合并提交的原始报错、`git blame --ignore-rev` 前后归属变化、rebase 后两个哈希全换而 `git cat-file -t` 仍可寻回、自写固定种子生成 10 万条字符串跑 base64 往返（45,609 条失败，最小反例缩到三个码点，去掉孤立代理项后 0 失败）、对本站 742 个词条页实测引用面（725 页含 `class="chip"`、306 页含 `duo`、742 页含 `fj-step`）。
- `tdd`、`dom`、`flaky-test` 三条此前已有英文版（由英文侧先按实质内容写成），这次中文重写后逐条比对，**无事实冲突**。

### 修掉 4 处 `check.mjs` 查不出来的内容硬伤

这四处都是"字数够、字段齐、无死链，但内容是错的"：

1. `grid` 的 `prompts.precise` 尾部挂着两句上一版残留的"实现时…"，与要点重复 —— 删掉，恢复完整的"目标 / 边界 / 验收"三段。
2. `grid` 的 `summary` 是两段不同总结拼在一起 —— 合成一句，保留 minmax / gap / 二维三个具体信息。
3. `unit-test` 的 `summary` 整段在讲集成测试该管什么 —— 改成总结单元测试本身，集成测试压成后半句对比。
4. `contrast` 同一页出现 11.5 / 12 / 12.4 三个"高对比"数字 —— 统一到 11.5（WCAG 公式独立复算 11.5094），并在 `flow.steps` 与 `flow.mock` 同步。

### 英文

- 51 条（7%）。本批 10 条：git-branch、merge-conflict（补完 git 路径）、mvp、localhost、monitoring、go-live、ab-testing、header、testimonial、landing-page。
- frontend / design / testing / git **四条路径在英文侧贯通**（读者从总论顺「先看这三条」走到底不会掉回中文页）。product 路径未贯通：`user-story`、`ab-experiment` 尚无英文版，下一批补。

### 已知待修

- `merge-conflict` 的 `points[0].demo` 代码块写 HEAD=3000，而 `example` 与 `points[2]` 说的是 HEAD=8000（同一冲突两个版本号）。这处是我在 0.7.0 重写 `example` 时没同步 `demo` 造成的。
- `mvp` 的 `prompts.precise` 写"列出砍掉的**五项**"，但 `flow` 是 12 项砍到 3 项（应为九项）。
- `mvp` 的 `further` label 写「Martin Fowler · 关于 MVP 的讨论」，URL 却指向 TestPyramid（测试金字塔）。

## 0.8.0 — 重写第三批、英文三条学习路径贯通、老总论补齐

### 内容

- 重写第三批 13 条：css-container-query、css-nesting、font-fallback、context-compression、chain-of-thought、feature-rollout、metric-tree、activation、churn、lockfile、semver、cdn、cache-penetration。存量模板填充句 261 → **248**。
- 本批外部事实全部落到一手来源：CSS 嵌套与 `@container` 的落地版本（MDN BCD）、`font-display` 各档的可视期（CSS Fonts Level 4）、思维链在 GSM8K 上的 17.9% → 56.9%（Wei et al. 2022）与自一致性的 56.5% → 74.4%（Wang et al. 2022）、长上下文里答案落在中段时的准确率下降（Liu et al. 2023, arXiv:2307.03172）、npm lockfileVersion 3 与 `npm ci` 的同步报错、node-semver 的五条范围语义（含本地实跑 `satisfies` 验证）。布隆过滤器那 0.77% 误判是本机实跑出来的（12.5KB、1 万 key、7 个哈希）。
- 修掉一处原文事实错误：`css-nesting` 原写"变量与混入仍需工具"，但自定义属性 `var()` 2017 年就是原生能力；改成"真正还没被原生补上的是混入与编译期循环，`@apply` 提案已被放弃"。
- 补齐三条**老总论**的学习路径：`frontend`（html → css → dom）、`miniprogram`（h5 → wxml → wxss）、`product`（user-story → priority-score → mvp）。这三条是提层的老词条，此前 `prerequisites` 只有 1–2 个且正文没有"先看三条"那句，而它们恰好是各自分类的第一屏——新人看到的第一个总论，反而是唯一没有出发点的。改动严格限于 `prerequisites` 数组与正文那一句。

### 英文

- 41 条（6%）。本批 10 条不是随手挑的，而是**沿着总论点名的路径补断点**：html、css、dom（frontend 路径）、design-token、contrast、grid（design 路径）、unit-test、tdd、flaky-test（testing 路径）、commit-message（git 路径首站）。
- 结果：frontend、design、testing 三条路径在英文侧**首尾贯通**——读者从总论顺着"先看这三条"走到底，不会掉回中文页。git 路径还缺 git-branch 与 merge-conflict。

### 发现的缺陷（已排期）

英文重写顺带照出 4 处 `check.mjs` 查不出来的中文内容硬伤，已确认待修：`grid` 的 `prompts.precise` 尾部挂着两句上一版残留的"实现时…"；`grid` 的 `summary` 是两段不同总结拼在一起；`unit-test` 的 `summary` 整段在讲集成测试；`contrast` 同一页出现 11.5 / 12 / 12.4 三个"高对比"数字。

## 0.7.0 — 重写第二批（最显眼位置）、英文扩到 31 条

### 内容

- 重写第二批 13 条，选取标准是**新人最先看到的位置**：从生成页面里抓出各分类页前 12 张卡的顺序，与仍有模板句的 274 条求交集，得到 37 条"最显眼"的词条，取其中最靠前的 13 条——unit-test、acceptance-criteria（还在 /start 路线里）、rest、service-audit、radius、artifact-verify、competitor-analysis、asset-fingerprint、commit-convention、color-palette、merge-conflict、npm、backlog-grooming。
- 补进的都是可核的东西：RFC 9110 §9.2.1/§9.2.2 对安全方法与幂等的定义、RFC 6585 的 429、Conventional Commits 1.0.0 的类型表、node-semver 的范围语义；本地实跑的真报错（`node --check` 的 `Unexpected token '<<'`、`git diff --check` 的 `leftover conflict marker`）；本站自己数出来的数（`border-radius` 199/82/12/113/48 处、178 个不同色值、56 条提交零不合规）。
- 顺带修掉 `radius` 的示例：原文写"按钮 6px、卡片 10px、弹层 14px"，与本站自己的三档令牌（8/12/18px）不符——示例违反了词条自己教的规则，改成真实档位并写明"手写 13px 直接构建失败"。
- 存量指标：模板填充句 274 → **261 条**。

### 英文

- 英文 21 → **31 条**：十个一级分类现在都有英文总论（frontend、backend、design、tech-stack、git、testing、game-dev、product-basics、miniprogram、product），每条把"先看哪三条"写成学习顺序，例如 frontend 是 html → css → dom，git 是 commit-message → git-branch → merge-conflict。
- 去掉新文件里 60 个反引号：英文页是纯文本渲染，反引号会字面显示，且既有 21 条一个都没有。
- 覆盖率 3% → 4%；sitemap 835 → 845。

### 遗留

- 中文侧三条老总论（前端、小程序、产品经理）的 `prerequisites` 只有 1–2 个，也没有"先看三条"那句——它们是提层的老词条，没经过新总论的模板。这三条恰好是各自分类第一屏，下一批补。
- `terms-en/rest.json` 的要点二只写了 GET/HEAD，RFC 9110 §9.2.1 的完整安全方法集是 GET、HEAD、OPTIONS、TRACE；英文版是子集不算错，建议补一句。

## 0.6.0 — 重写 13 条模板填充词条，立下写法标准

### 内容

- 全站 742 条里有 **286 条**用同一批模板句凑字数：三个要点末尾各一句「这一条的验收标准：把「<标题>」变成可检查的清单项……」，自测解析尾部一句「回到「<词条名>」的定义再读一遍……」，`example` 与 `summary` 各一句同构套话。抽样：`ab-experiment` 整条 748 汉字，其中套话 212 字；删掉后剩 536，**低于 600 的下限**——套话成了过检的唯一手段，而 `check.mjs` 只数字数，抓不出来。
- 第一批重写 13 条（覆盖 8 个分类）：ab-experiment、acceptance-automation、acid、alert-fatigue、api-gateway、async-await、bfcache、branch-naming、context-window、contrast、design-token、http-status、json。删掉 2577 字套话，补进等量以上的实质内容，13 条全部 ≥600 汉字。
- 顺带修掉 `json` 的一个真错：它的 `example` 用单引号写键名（`{'orderId': …}`），违反本词条要点一「键名不带引号就不是 JSON」。改后示例可通过 `JSON.parse`，仍讲清「金额写成字符串 vs 数字」的差别。
- 中英对齐 2 条（本批只有 `json`、`http-status` 有英文版）：`json` 修正了「128.5012.30」这个算错的字符串拼接结果；`http-status` 按英文版补上 400 与 503 的重试差别、401 与 403 的区分，依据 RFC 9110。

### 工程

- `check.mjs` 新增一行**不失败**的存量指标：`模板填充句 274 条待重写（共 742 条）`。删掉套话会让字数跌破下限，所以这条只能逐条重写、不能批量删除——指标就是进度条。
- `CONTRIBUTING.md` 补上写法标准：字数必须由检查动作 / 失败场景 / 数量级 / 差异对比承担；三条要点句式不得同构；自测解析必须点名另外两个选项错在哪；示例必须遵守词条自己教的规则。

### 说明

- 剩余 274 条按同样标准分批重写，每批报一次存量指标。
- 这批还发现两处口径问题：我曾按「13 条都带模板句」估算，实测 `json` 本来就没有（286 → 273 是错的，正确是 274）；我曾说 13 条里 9 条有英文版，实际只有 2 条。

## 0.5.0 — 分类总论、英文扩容到 21 条

### 内容

- 新增 7 条**分类总论**词条：后端、设计、技术栈、Git、测试、游戏开发、产品。每条回答四件事——这个领域管什么、为什么存在、由哪几块组成、先看哪三条（给出真实 slug 链接）。此前 10 个分类里有 7 个没有"这类词本身是什么"的词条，技术栈 / Git / 测试 / 游戏四个分类连一条 A 层都没有，合计 160 条词没有任何入门台阶。
- `subcats.json` 新增 7 个 `intro`（入门）首组：后端、设计、技术栈、Git、产品、测试、游戏。分类页按二级分组渲染、第一组才给 6 张卡，不加首组总论进不了第一屏。测试与游戏两个分类也必须加：`testing/basics` 里 `unit-test`、`tdd` 在 STARTER 名单里恒排前，`game/game-basics` 按字母序会被 `Ad Monetization` 压过。
- 「前端」「小程序」两条总论由 `tier b` 提为 `a`（它们本来就在各自分类的第一组，提层是为了让首页「难度 = 入门」筛选也认它们）。
- 十个分类的第一屏现在都是总论：前端、小程序、设计、AI 基础、游戏开发、产品、技术栈、后端、Git、测试。

### 英文

- 英文词条 13 → **21**：补全 9 条半页（cookie、cors、empty-state、http-status、index-db、loading-state、rest、state-management、token 此前缺 `points`/`flow`/`quiz` 三块），新增 8 条（json、url、deploy、llm、pull-request、version-control、readme、devtools）。
- `check.mjs` 新增英文守卫：8 个字段齐全、`points` 恰 3 条、`flow.steps` 3–6、`quiz.options` 恰 3 且 `answer` 合法、slug 必须在 `terms/` 里存在、**面向读者的文字不许出现汉字**。此前 `terms-en/` 一个字都不校验，9 条半页就这样待着没人拦。守卫已实证会红。

### 工程

- 词条 735 → 742，sitemap 820 → 835，CSS gzip 42.8KB 不变。
- `subcats.json` 在 README 里被误标为"生成"，实际是唯一手写来源（`build.mjs` 只读它），文档已更正。

## 0.4.0 — CI 跑浏览器测试、404 兜底页、预填反馈入口

### 工程

- **CI 现在会跑浏览器测试**。此前 `.github/workflows/ci.yml` 只有构建与 `check.mjs`，视口、交互、无障碍三项只在本机跑，`RULES.md` R1/R9/R11 的守卫离开本机就失效。新增 `browser` job：在 ubuntu 上探测 runner 自带的 Chrome（没有就装），再跑三项实测。
- `tools/browser.mjs`：浏览器查找与启动收成一份（`CHROME_PATH` 覆盖 → Windows / Linux / macOS 候选），三个测试脚本不再各写一份 Edge 路径。找不到浏览器时给出可读报错并 `exit 1`——此前 `audit.mjs` 会打印「跳过」并 `exit 0`，那等于在 CI 里假装通过。
- 新增 404 兜底页守卫：`check.mjs` 检查 `404.html` 存在、单 h1、无 `href="#"`、站内链接必须带站点根前缀、且不进 sitemap。守卫已实测会红（注入一条相对路径即失败）。

### 页面

- 新增 `/404.html`：任意未命中的地址落到这里，说明"地址没了"之后给三条出路（站内搜索 / 起步路线 / 全部词条）。占位与文案共 5 个短函数，样式复用叙事页那套，没有新增 CSS。
- 404 页的站内链接全部写成站点根相对路径（`/vibe-dictionary/…`）。GitHub Pages 会在**任意深度**的 URL 上返回这一页，写相对路径在 `/foo/bar/baz` 下会解析错，而这条错在本地直接打开时看不出来。
- 每个词条页底部加「这一条哪里不对？」：链接指向预填好标题与正文的 Issue 新建页（含词条名、slug、页面地址），中文完整 `encodeURIComponent`，纯 `<a>` 不用 JS。位置在「官方外链」之后、页脚之前——读者是读完才可能发现哪句话不对。

### 文档

- 修掉四处"CI 不跑浏览器测试、需要有本机 Edge"的过期说法（`ci.yml` 注释、`README` 两处、PR 模板）。
- README 补 404 页与反馈入口的说明，RULES R2 注明 CI 里的两个 job 各守什么。
- 体积：CSS 合计 gzip 42.8KB（预算 48KB），首屏 JS 18.1KB；sitemap 仍为 820 条（404 不进 sitemap）。

## 0.3.0 — 起步路线、15 条起步词、一致性守卫、支持页

### 内容

- 新增 15 条起步词，全站 720 → 735 条：部署、上线、JSON、URL、浏览器开发者工具、大语言模型、拉取请求、版本控制、README、本地服务器、监控、页头、用户评价、落地页、A/B 测试。这批词是「新手第一周一定会撞到、站里却一条都没有」的缺口。
- 15 条全部是定制演示，全站定制占比仍是 100%；页面汉字数最少 1028，下限仍是 600。
- 一级分类计数变为：前端 204、小程序 10、设计 129、AI 81、游戏 24、产品 47、技术栈 84、后端 104、Git 27、测试 25。

### 浏览与交互

- 新增「从这里开始」`/start.html`：三条路线（10 分钟看懂一个网页 / 30 分钟把需求说清楚 / 半天把改动落到自己项目上）串起 28 条已有词条，每个词条后跟一句「为什么在这一步」。入口放在首页首屏与页脚，主导航仍是 5 项。
- `/start.html` 的缺口块随内容自动变：词条补齐后，原先「只列名字」的 15 个词自动变成可点链接，不靠手改文案。
- 新增「支持本站」`/support.html`：如实写清 GitHub Pages 免费托管、本站没有服务器账单、真实成本是写与校对的时间；明确不接广告、不卖词条位置、不做付费墙。收款渠道未开通时，该区块不渲染任何链接，不留假按钮。
- 导航首项文案统一为「术语词典」：此前首页与 720 个词条页各自写死一份「全部词条」，同一链接两个名字。

### 工程

- 圆角按 R9 落地：103 处非令牌取值改到 8/12/18px 与胶囊，11 处细线与重置例外逐条注明原因。
- `check.mjs` 新增两条守卫：圆角守卫（非令牌值直接构建失败，例外必须同行有注释）、导航首项守卫（基准从 `build.mjs` 的 `UI_STRINGS.navTerms` 读取，不在检查脚本里另抄一份）。两条都做过「故意违规 → 红 → 还原 → 绿」的实证。
- 三个浏览器测试的页面清单补入 `/start.html` 与 `/support.html`，并为叙事页补上「正文列 1080px」这一版面类别。首次纳入即暴露这两页在外框 1840 下没有被任何断言覆盖的问题。
- `/about` 去掉不可核实的「228 条初稿由 AI 起草」硬编码数字，改成不依赖计数的说法；新增词条后这个数无法计算，写死就是假精度。
- 体积：全站 CSS 合计 gzip 42.5KB（预算 48KB），首屏 JS 18.1KB；sitemap 803 → 820 条。

### 文档

- README 与 CONTRIBUTING 的数字全部对齐实测（735 条、10 个一级分类、820 条 URL、CSS 42.5KB），并修正词条页区块顺序的描述——实际渲染顺序是提示词 → 分步演示 → 自测 → 三条要点 → 延伸阅读。
- RULES 补两处：R1 增加「叙事页正文列 1080px」判据，R9 说明圆角由 `check.mjs` 的圆角守卫执行。

## 0.2.0 — 720 条与两级分类

### 内容

- 词条从 632 条增加到 720 条，净增 88 条。新增两个一级分类：小程序 10 条、游戏 24 条，一级分类由 8 个变成 10 个。
- 新增 59 个二级分类，分类页按二级分组，侧栏带二级目录；入门词排在各分类最前面。
- 每条仍是首版那八块内容。720 条全部是定制演示，占比 100%；页面汉字数最少 1023，下限仍是 600。
- 52 种设计风格与 50 个动效细节沿用首版，动效页现有 12 组交互示例。
- 英文词条 13 条，与中文页互相 hreflang 指向。

### 浏览与交互

- 主题色：12 组预设加一条自绘色相滑杆，任意色相都能派生亮暗两套变量；选择存 localStorage，首屏预置防闪。
- 更新日志页重做：左边时间定位与统计，右边面包屑、标题、筛选与时间轴，条目可折叠；要点图标改用站内同款线条 SVG。
- 面包屑全站统一，根固定为「术语词典」指向首页，分隔符用 ›；英文页同步，导航首项与首页标题一并改为「术语词典」。
- 分类胶囊回到内容区顶部；首页去掉空侧栏，筛选内联到内容区上方。
- 原生控件清零：色相条与首字母筛选改为自绘，指针、键盘与 aria 齐备；页面里 color、range、select、checkbox 原生件数量为 0。

### 工程

- 首屏：卡片渐进渲染（首页每类 12 张、分类页 24 张、全部词条页 40 张，其余按需加载 data/cards-*.json），星标改用 SVG 精灵，加 content-visibility。首页 gzip 从 111.6KB 降到 21.5KB，DOM 从 17,486 个节点降到 2,931 个。
- 体积：全站 CSS 合计 gzip 40.1KB，首屏 JS 18.1KB。CSS 预算从 40KB 上调到 48KB，原因写在 check.mjs 与 RULES.md 里。
- 重构：main.js 从 1815 行减到 1575 行，删掉选择器永不匹配的死函数，事件改委托，重复的小工具抽成 prefersReduce、urlParam、basePath、onEsc；sections.mjs 从 94 行减到 18 行；CSS 变量层合并，删 205 条死规则与 10 个孤儿 keyframes；三份 head 合并为 layoutHead 一处来源。
- 构建产物仍随仓库提交，CI 继续检查构建之后工作区是否干净。
- sitemap 从 711 条 URL 增加到 803 条。

## 0.1.0 — 首版

首版发布：632 个词条、8 个分类、52 种设计风格、50 个动效细节，全部是静态页面。

### 内容

- 632 个词条，分属 8 个分类：前端 182、设计 119、后端 98、技术栈 78、AI 66、产品 42、Git 24、测试 23。
- 每个词条固定八块内容：一句口语提问、一句话定义、具体例子、两档可复制提示词、分步演示、三条要点（各带内联演示）、三道选项的自测、官方外链。
- 52 种设计风格，每种带令牌值、真实排版样例、三条原则、适用与不适用的场景、参考来源。
- 50 个动效细节，分成 10 组交互示例，每个都能在页面上直接操作。
- 13 条英文词条（`en/` 目录），与中文词条互相 hreflang 指向。

### 浏览与交互

- 首页目录：按分类分组，左侧分类导航带条数，支持筛选与排序。
- 全部词条 `all.html` 按字母索引；搜索页 `search.html` 走构建时生成的 `index.json`，纯前端。
- 收藏：词条与动效都能收藏，存在浏览器本地，刷新不丢。
- 词条页左侧本页目录，右上角「复制为 Markdown」，提示词卡一键复制。
- 暗色模式：跟随系统，也可手动切换；暗色下的语义色单独给值。

### 工程

- 零构建依赖：`terms/*.json` + `styles/*.json` → `node tools/build.mjs` 生成全部页面，没有打包器、没有 `node_modules`。
- 纯原生 HTML/CSS/JS，无第三方运行时；页面正文写在静态 HTML 里，断网可读。
- 全站 CSS 合计 gzip 39.1KB（预算上限 40KB，以 `node tools/check.mjs` 输出为准），首屏 JS gzip 15.2KB。
- 五条校验：`build`（生成）、`check`（字段 / 页面 / 字数 / 死链 / sitemap / 体积）、`audit`（浏览器全局规则与无障碍）、`test-viewport`（1920×1080 基准 + 三档回归视口）、`test-ui`（复制 / 步进 / 自测 / 键盘）。
- CI 在 GitHub Actions 上跑 `build` + `check` + 构建产物一致性检查；需要浏览器的三项在本地跑。
- `sitemap.xml` 711 条 URL，另有 `rss.xml` 与 `robots.txt`。

### 已知限制

- 632 条词条中，英文版只覆盖 13 条。
- 词条正文由人撰写，AI 只做校对；口径按当前浏览器与文档状态，规范变动时以「官方外链」为准。
