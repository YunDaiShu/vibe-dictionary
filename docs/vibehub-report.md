# VibeHub（vibe-hub.org）完整体验报告

> 实测时间：本次会话。方法：直连抓取 `/zh`（141KB）、`/state`（52KB）、`/frontend`（72KB）、`/sitemap.xml`，
> 下载 6 个 CSS（合计 333KB）与 JS 分包，读规则与变量；再对照你此前提供的三张截图核对视觉。
> 本文只写实测到的内容，不含猜测。

## 一、能不能访问（实测）

| 方式 | 结果 |
|---|---|
| Node 直连 `https://vibe-hub.org/zh` | **200 / 144,687 字节**（早期失败，现已可达） |
| `/state` 词条页 | 200 / 52KB |
| `/frontend` 分类页 | 200 / 72KB |
| `/sitemap.xml` | 753 条 URL（中英各半，约 375 条中文词条） |
| ego 浏览器 | 可用（`ego_status` 返回 available） |

## 二、技术栈（从产物反推）

| 项 | 实测证据 |
|---|---|
| 框架 | Next.js（`/_next/static/...`、`app/[locale]/layout` 分包、`?dpl=` 部署标记） |
| 渲染 | SSR/SSG 混合：HTML 里直接有正文与标题，不是空壳 |
| 样式 | 12 个 CSS 文件，合计约 333KB（未压缩），大量 CSS 变量 |
| 字体 | `Manrope Variable`（拉丁）+ `-apple-system, PingFang SC, Microsoft YaHei`（中文） |
| 图标 | 内联 SVG（`<svg>` 9 处）+ 图标字体类（`ti ti-ai-agent`） |
| 多语言 | `/zh` 与 `/en` 双路由，同一套模板 |

## 三、设计令牌（从 CSS 变量实测）

**亮色**：
```css
--bg: #ffffff;      --bg-soft: #fafafa;   --bg-hover: #f4f4f5;
--text: #18181b;    --text-2: #52525b;    --text-3: #686e79;
--border: #e4e4e7;  --theme-bg: #f7f8fb;  --theme-panel: #fff;
```

**暗色**（同一套变量换值）：
```css
--theme-bg: #11151c; --theme-panel: #191f29;
--theme-text: #f1f4f9; --theme-muted: #aab3c2; --theme-border: #303846;
```

**圆角**：实测出现 3/4/5/6/8/10/12/16px 与 99px 多档，没有收敛成三档——这一点与我们不同。

**阴影**：只用两层，且都很轻：
```css
box-shadow: 0 1px 3px rgba(29,33,41,.15);
box-shadow: 0 1px 4px rgba(0,0,0,.18);
box-shadow: -4px 0 14px rgba(29,33,41,.12);  /* 侧栏浮层 */
```

**导航高度**：`--site-nav-height: 60px`（另有 108px 的展开态）。

## 四、动效（实测过渡与关键帧）

**过渡时长集中在 0.2–0.3 秒，全部用 `ease`**：
```css
transition: background .2s ease;
transition: max-height .25s ease, padding .25s ease, opacity .2s ease;
transition: transform .3s ease;
```

**关键帧动画 12 组**，命名直接说明用途：
`toast-in` / `toast-out`、`fade-in`、`modal-in`、`vibe-pop`、
`vt-fade-in` / `vt-detail-body-in` / `vt-root-out` / `vt-slide-out-l` / `vt-slide-in-r`（页面转场）、
`backlog-move` / `gantt-shift`（演示动画）。

值得注意的是 **`vt-*` 这一组**：它是**页面级转场**（旧页滑出、新页滑入），不是单个元素的过渡。这是他们动效上最明显超出普通站的一点，也是我们目前完全没有的。

## 五、页面结构（词条页实测）

抓到的标题层级只有三层，说明正文以卡片分块而非靠标题分层：
```
h1  状态 State
h2  你可以这样告诉 AI Agent
h2  用户点击保存后，页面立刻显示「已保存」，但请求随后失败。应该怎样修改？
```

抓到的关键区块类名：
```
agent-prompt-card / -head / -titles / -title / -sub / -actions   ← 提示词卡
references-section                                               ← 延伸阅读
section-title                                                    ← 分节标题
```

**可交互按钮实测**（`/state` 页）：`术语图鉴`、`默认`、`保存中`、`成功`、`失败`、`保存昵称`。
→ 分步演示不是自动播放，而是**可点选的标签 + 可点的真实按钮**，用户自己触发状态变化。

## 六、无障碍与 SEO（实测计数）

| 项 | 实测 |
|---|---|
| `aria-*` 属性数量 | **81 处**（单页） |
| JSON-LD 结构化数据 | **2 段** |
| meta 标签 | `robots=index,follow`、`author`、`publisher`、`theme-color=#4338ca`、`og:title`、`og:url` 齐全 |
| 图片 | 6 个 `<img>`，内联 SVG 9 个 |
| sitemap | 753 条 URL |

`og:title` 的格式值得照抄：`状态（State）是什么｜网页基础 · VibeHub` —— **术语（英文）是什么｜分类 · 站名**。

## 七、与我们（Vibe 术语词典）的逐项对比

| 维度 | VibeHub 实测 | 我们实测 | 差距判断 |
|---|---|---|---|
| 词条数 | 约 375（sitemap 753 含英文） | 255 | 差 120 条中文 |
| 技术栈 | Next.js SSR，12 个 CSS 共 333KB | 零构建静态，CSS 11.5KB(gzip) | 我们更轻，他们更易扩展 |
| 多语言 | `/zh` `/en` 双路由 | 只有中文 | **缺一整个语种** |
| 字体 | Manrope + 系统中文 | 思源宋体（自托管）标题 + 系统中文 | 各有取舍；他们拉丁字形更好 |
| 圆角档位 | 9 档（3–16px + 99px） | 3 档（8/12/18）+ 99px + 连续曲率 | 我们更克制 |
| 动效 | 0.2–0.3s ease + **页面级转场 vt-*** | 0.12–0.24s ease-out，无页面转场 | **缺页面转场** |
| 演示交互 | 标签 + 可点按钮，用户自己触发 | 上一步/下一步分步 | 我们更线性，他们更可探索 |
| 无障碍 | 单页 81 处 aria | 有 skip link、aria-pressed 等，未逐项计数 | 需要补一次 a11y 审计 |
| SEO | 2 段 JSON-LD + og 全套 | 1 段 DefinedTerm JSON-LD + og | 需补 Organization/BreadcrumbList |
| 商业化 | Skill 推广、GPT 账号广告 | 无 | 我们保持干净 |

## 八、可以直接照搬且不冲突的 6 条

1. **页面级转场**：进入词条页时旧内容淡出、新内容淡入（0.2s），只用 CSS，不加依赖。
2. **演示改成可点标签**：我们的演示是「上一步/下一步」，可再加一排状态标签（如 `默认/保存中/成功/失败`），点标签直接跳到该步。
3. **`og:title` 格式**：`术语（英文）是什么｜分类 · 站名`，我们当前已接近，可统一。
4. **补第二段 JSON-LD**：`BreadcrumbList`（面包屑）或 `Organization`。
5. **theme-color**：亮色与暗色各一个，移动端地址栏会跟随。
6. **字体分工**：拉丁用无衬线（Manrope 类），中文标题用宋体。我们现在标题全用宋体，拉丁字形偏弱。

## 九、不该照搬的 3 条

1. **圆角 9 档**：与 R9（三档令牌 + 连续曲率）冲突，不采纳。
2. **12 个 CSS 共 333KB**：我们用零构建 + 11.5KB，不应为此改架构。
3. **商业化区块**（Skill 推广、账号广告）：按你的要求不做。

## 十、结论

他们赢在**规模（375 条 × 双语）、页面转场、可探索的演示交互、完整的 SEO/无障碍细节**；
我们赢在**工程约束（零构建、11.5KB、四条自动检查）、内容密度（每页 800+ 汉字、三要点全配内联演示）、干净无商业化**。

最值得先补的三件：**页面转场 → 演示可点标签 → 补 JSON-LD 与 theme-color**。
