# foundit.cn / howtovibe 布局与 UI 实现分析

> 分析对象：`https://www.foundit.cn/howtovibe/`（hash 路由 `#tab-frontend`）
> 方法：直接抓取该站 HTML（87,423 字节）与 CSS（518,726 字节），逐条读规则；再用 headless Edge 在 1920×1080 下打开截图核对。
> 本文只写实测到的数值，不写推测。

## 一、能直接量到的数字

| 项 | 实测值 | 出处（CSS 选择器） |
|---|---|---|
| 页面容器 | `max-width: 1580px`，`padding: 0 32px` | `.nav`、`.grid-wrap` 系列 |
| 列表页内容区 | `max-width: 1080px`（居中那一层） | `.grid-wrap` |
| 顶栏高度 | `60px`，`position: sticky; top: 0`，`backdrop-filter: blur(12px)` | `.nav` |
| 品牌标志块 | `26×26px`，`border-radius: 8px` | `.nav-logo .dot` |
| 主栅格 | `grid-template-columns: minmax(250px,310px) minmax(0,1fr)` | 分类页外壳 |
| 卡片栅格 | `repeat(auto-fill, minmax(300px,1fr))` | 分区卡片行 |
| 卡片 | `background: var(--bg)`、`border: 1px solid var(--border)`、`border-radius: var(--radius-lg)`、`padding: 20px 20px 16px` | `.card` |
| 卡片内距（大卡） | `padding: 26px 28px`、`border-radius: 11px` | 词条页主卡 |
| 卡片标题行 | `display:flex; justify-content:space-between; margin-bottom:4px` | `.card-head` |
| 卡片副标题 | `font-size: 14px; line-height: 1.65; margin-bottom: 16px` | `.card-tagline` |
| 分类小徽标 | `font-size: 12px`、`padding: 2px 8px`、`border-radius: 999px` | `.card-cat` |
| 分区标题 | `font-size: 17–18px; font-weight: 600; display:flex; gap:10px` | `.section-title` |
| 词条页正文宽度 | `max-width: 900–980px` | 词条页容器 |
| 搜索框 | 外层 `border-radius:999px`、`background: var(--header-search-bg)`、`padding: 0 5px 0 12px`、`min-height: 34px`；**内部 input 是 `border: 0; outline: 0; background: transparent`** | `.header-search` / `.header-search input` |
| 卡片悬停 | `transition: transform .25s, box-shadow .25s, border-color .25s` | `.card` |

## 二、页面骨架（自上而下）

```
┌ .nav  60px  sticky  毛玻璃  ───────────────────────────────┐
│ logo(26px 方块 + 文字)   分类 tab 平铺居中      搜索胶囊 34px  🌙 │
└───────────────────────────────────────────────────────────────┘
┌ 主栅格 1580px ──────────────────────────────────────────────┐
│ 侧栏 250–310px          │ 内容区 minmax(0,1fr)              │
│ sticky，逐项 36–40px     │  分区标题(名称 + N 个条目)         │
│ 当前项浅底圆角            │  卡片行 auto-fill 300px           │
└───────────────────────────────────────────────────────────────┘
```

**关键结论：这个站没有 hero 区。** 首页一进来就是「侧栏 + 分区卡片」，第一屏就是可点的内容，没有任何大标题 + 副标题 + 按钮的组合。所谓「首页」与「分类页」是同一个模板，只是分区数量不同。

## 三、卡片的构成（列表页）

```
┌ .card  border 1px  radius 11–16px  padding 20px ─────────┐
│ 中文名(16–18px 粗)  英文名(13px 灰)        [分类徽标 12px] │  ← .card-head 两端对齐
│ 一句话说明（14px，行高 1.65，下距 16px）                  │  ← .card-tagline
│ ┌ 演示区：浅底、圆角、内嵌迷你 UI，固定高度 ────────────┐ │
│ └────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────┘
```

悬停时整卡 `translateY` + 阴影 + 边框加深，`250ms`，缓动取自 `var(--ease)`。

## 四、词条页的构成

1. 面包屑一行：`术语图谱 › 链接`，右侧是 `← → 切换 · Esc 返回` 的键帽提示。
2. **每个区块一张白卡**：主卡（标题 + 徽标 + 定义 + 演示区）→ 「什么时候用」卡 → 用法卡 → 常见错误卡。
3. 卡内再嵌「内联演示块」：浅灰底、圆角、内部是一段真实可点的迷你界面。
4. 左右两侧有竖排的相邻词条浮标（`← 按钮` / `排版 →`）。

## 五、搜索框的实现要点（我上一版做错的地方）

他们的写法只有**一层可见圆角**：

```css
.header-search{ background: var(--header-search-bg); border-radius: 999px;
                 border: 1px solid transparent; padding: 0 5px 0 12px; }
.header-search input{ border: 0; outline: 0; background: transparent; }
```

外层负责“胶囊背景 + 圆角 + 内边距”，内层 `input` 把边框、外边距、背景全部清零。
**两层都画边框就会变成两个圈套在一起**——我上一版正好犯了这个错。

## 六、他们没做、我们也不该擅自加的

| 我擅自加的 | 参考站有没有 | 处理 |
|---|---|---|
| 首屏 hero 里塞「最近补充」侧卡 | 没有（他们根本没有 hero） | 删除 |
| 顶部一排「分类胶囊 + 条数」与左侧栏并存 | 没有（只有侧栏） | 删除 |
| 搜索框双层边框 | 没有（单层胶囊 + 内层清零） | 修为单层 |

## 七、可以照搬的实现清单

1. 顶栏：`height: 60px`、`position: sticky`、`backdrop-filter: blur(12px)`、底部 1px 分隔线。
2. 外壳：`max-width: 1580px`、`padding: 0 32px`、左栏 `250–310px`、右栏 `minmax(0,1fr)`。
3. 列表：每个分类一个分区，标题行「名称 + N 个条目」，下方 `auto-fill minmax(300px,1fr)`。
4. 卡片：`border 1px` + `radius 12px` + `padding 20px`，标题两端对齐，一句话说明，演示区浅底。
5. 词条页：面包屑 + 键帽提示，每个区块一张白卡，宽度 900–960px。
6. 搜索：单层胶囊，内层 input 全部清零。
