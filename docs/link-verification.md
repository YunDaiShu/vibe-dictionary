# 外链核验手册

给词条的 `further`（延伸阅读）加链接时用这份手册。写它的原因是：这个站有 893 个外链，维护过程中反复在同样几个坑里摔倒，而每次都要重新发现一遍。

**核心结论：最容易犯的错不是漏掉坏链，而是把好链当成坏的换掉。**

---

## 一、九种假信号

用 `curl` 判链时，有九种情况会让人做出错误判断。**前六种会导致「好链被换掉」**，这是真损失。

### 1 · 200 但落到区域封锁页

有些站在某些地区返回 200 和一个「本服务在你所在地区不可用」的页面。

```bash
curl -sSL --compressed -o p.html -w "%{http_code} %{url_effective}\n" "$URL"
```

必须看 `%{url_effective}`——如果最终地址不是你要的地址，就是被重定向到了别处。

### 2 · 200 但标题为空

两种情况正常：

- **微信文档强制 gzip**，不加 `--compressed` 拿到的标题可能是空的。
- **纯 `<pre>` 的 RFC 页、裸 Markdown 文件本来就没有 `<title>`**。

判据：抓正文数关键词。RFC 2119 那页没有标题，但正文里 `MUST` 出现 9 次、`SHALL` 4 次，就是它。

### 3 · 403 是 Cloudflare 人机挑战，不是死链

`w3.org` 会用 Cloudflare 挡掉疑似浏览器的请求。**方向是站点特定的**：

| 站点 | curl 默认 UA | 浏览器 UA |
|---|---|---|
| `w3.org` | ✅ 200 | ❌ 403 `Just a moment...` |
| `uxpatterns.dev` | ❌ 403（9 字节） | ✅ 200 |

**两个方向都试，以拿到正文为准。** 别一概伪装浏览器 UA——那对 W3C 反而更容易触发。

### 4 · 200 但是 SPA 占位标题

`ant.design` 这类站的 `curl` 结果里 `<title>` 是真的，但正文是 JS 渲染出来的，抓不到。

判据：读正文关键词。但注意第 9 条——有些 SPA 壳对真实用户是正常的。

### 5 · 000 是并发限速

一次全站扫描里，首轮 19 条 `000` 中有 **7 条串行复测就恢复 200**。必须串行复测。

### 6 · `<title>` 跨多行或带属性

```bash
# 错：按行 grep 会漏掉跨行标题
grep -i "<title>" p.html

# 对：跨行匹配 + 允许属性
grep -o "<title[^>]*>[^<]*</title>" p.html
```

`grafana.com` 的标题跨行，`react.dev` 是 `<title data-next-head="">`。

### 7 · 200 + 正文极短 + `<title>Redirecting...</title>` 或 meta refresh

占位页，真内容在下一层。实测：

| 占位页 | 正文字节 | 下一层 |
|---|---|---|
| `top10.owasp.org/A01_.../` | 410 | `/2021/A01_.../index.html` |
| `keepachangelog.com/zh-CN/` | 248（连 title 都没有） | `/zh-CN/1.1.0/` |
| `conventionalcommits.org/zh-hans/` | 244 | `/zh-hans/v1.0.0/` |

**只有量字节数拦得住**——只看状态码会放行，只看标题会误判成「空标题」。

### 8 · 字节数不能判生死

反直觉但重要：

- **NN/g 的 404 页有 170 KB**，带完整正文。
- **Atlassian 的 404 页有 948 KB**，`<title>` 是 `" | Atlassian"`。

所以**判死链只能看状态码**，别用体积。

### 9 · 大站把 JSON 内联进 HTML

Godot 与 MDN 把搜索索引嵌在页面里，`grep` 整文件会严重虚高：`collision` 整文件 96 次、**正文只有 35 次**。

还有一类：`developer.apple.com`、`m3.material.io` 的 `curl` 结果是 "requires JavaScript" 提示，但**真实用户在浏览器里能看到完整内容**。这类不许动。

---

## 二、关键词计数：三个必须避开的坑

判「这条链接是不是真的在讲这个主题」，只能抓正文数关键词。但计数本身有三个坑。

### 坑 1 · `grep -c` 统计的是行数

单行压缩 HTML 上它恒为 0 或 1。用：

```bash
grep -o -i -w "keyword" p.html | wc -l
```

### 坑 2 · 子串会虚高

MDN 某页 `ORM` 子串命中 71 次——**全来自 `form` / `platform`**，整词 0 次。

`table` 那页：子串 28 次，整词 7 次（虚高 4 倍）。

所以必须加 `-w`（整词）。

### 坑 3 · 整文件会虚高

`docs.npmjs.com/about-npm`：`npm` 整文件 ×**1391**，**正文 ×18**——差 77 倍。

正确做法是剥掉导航再数：

```
去 script/style/noscript/svg/template
→ 取 main / article / [role=main] / 剥掉 nav/header/footer/aside 的 body
→ 去标签转文本
→ 整词匹配
```

CJK 没有词界，中文关键词用子串，但要人眼复核。

---

## 三、三档缺陷，一档比一档难查

| 层级 | 判据 | 能自动化吗 |
|---|---|---|
| **失效** | 404 / 000 / 403 | 能，但九种假信号会误判 |
| **漂移** | 200 但重定向到别处 | 半能，看 `url_effective` |
| **错配** | 200、地址对、**主题不对** | **不能，只能抓正文数关键词** |

第三类最隐蔽。实例：

| 词条 | 链到哪 | 落地页核心词 |
|---|---|---|
| `tag` | MDN ARIA 属性一级目录 | `tag` ×0 |
| `stepper` | APG toolbar 模式 | `step`/`wizard`/`progress` 各 ×0 |
| `level-design` | MDN Games/Tutorials | `level design` ×0 |
| `npm` | npm 文档首页 | 正文仅 195 字符 |

---

## 四、索引页 vs 共用同一个来源

**这两件事在统计上长得一样（一个 URL 多条词条），但性质完全不同。**

✅ 合理共用——一个权威来源被多条相关词条共引，甚至说明这个来源确实标准：

| 链接 | 词条数 | 内容 |
|---|---|---|
| `WCAG/contrast-minimum.html` | 9 | 全是讲对比度的词条 |
| `prefers-reduced-motion` | 6 | 全是动效类 |
| `box-shadow` | 5 | 全是阴影 / 拟物风格 |

❌ 不合理——**目录页被当正文页用**：

| 目录页 | 被挂到 | 结果 |
|---|---|---|
| `WCAG22/Understanding/` | 5 条互不相关的词条 | 各自核心词 ×0 |
| `MDN /Games` | 4 条游戏词条 | `camera`/`difficulty`/`pathfinding` 各 ×0 |

**如果只按「共用就坏」去删，会把上面那 9 条好链接一起砍掉。**

还有一个成因值得记：MDN 的 `/docs/Games` 整棵树里**没有** particle / pathfinding / level-design / sprite 任何叶子页。所以当初不是偷懒，是**找不到**——于是挂了最近的栏目页。行为合理，结果错了，修法是**换到别的来源**而不是继续在同一个站里找。

---

## 五、取材黑名单

这些域名本机不可达或会给出不稳定结果，**不要引用**：

```
sre.google            整站
web.dev
developer.chrome.com
developers.google.com
dev.mysql.com         403
docs.docker.com       不稳定
platform.openai.com   403
docs.anthropic.com    软拦截（但 /engineering/* 会 301 到 www.anthropic.com/research/*，那是可用通道）
cloud.google.com      整站连接超时（与 developers.google.com 同类）
```

`en.wikipedia.org`、`huggingface.co`、`firebase.google.com`、`x.com`、`youtube.com` 在本机探测为 TCP 不通——**不是死链**，是这台机器到那些主机的路不通。遇到这类只记录，不换链。

---

## 六、机检能管到哪一步

`tools/check.mjs` 里有 `further` 守卫，分两层：

**判失败**（机器能确定是错的）：

- 不是绝对 https 地址
- 缺标签，或标签直接写成网址
- 同一条词条内重复引用同一外链
- 地址无法解析

**只报数**（需要人看）：

- 路径以 `Understanding` / `Techniques` / `Tutorials` / `articles` / `blog` / `docs` / `guide` / `patterns` / `concepts` / `learn` 结尾——目录页形态，但个别文章 URL 天生就这样（NN/g 的文章都以 `/` 结尾）

**管不到**：「这条链接讲不讲这条词条」。那只能靠读正文数关键词。

---

## 七、一轮全站体检的实际数字

893 个唯一外链、155 个主机、串行抓取约 40 分钟：

| 状态 | 条数 | 占比 |
|---|---|---|
| 200 | 870 | 97.4% |
| 404 | 7 | 0.8% |
| 000（本机不通） | 12 | 1.3% |
| 403（挑战） | 2 | 0.2% |
| 308（跳到不可达主机） | 2 | 0.2% |

**97.4% 是好的。** 这个数字值得记住：看到「链接有问题」时先假设多数是好的，问题集中在少数几处。
