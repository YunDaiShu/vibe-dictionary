// 全站图标：内联 SVG，不用 emoji（emoji 在不同系统上字形不一致）
const ICONS = {
  search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  top: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>',
  moon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9 12 3.5Z"/><path d="M18.5 16.5 19.2 18.8 21.5 19.5 19.2 20.2 18.5 22.5 17.8 20.2 15.5 19.5 17.8 18.8 18.5 16.5Z"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.2 2.6 2.6L16 9.3"/></svg>',
  wrench: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.5 3.5a5 5 0 0 0-4.4 7.3L3.8 18.1a1.7 1.7 0 0 0 2.4 2.4l7.3-7.3a5 5 0 0 0 6.2-6.6l-2.8 2.8-2.6-.6-.6-2.6 2.8-2.8a5 5 0 0 0-.9-.9Z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/></svg>',
  volume: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M19 6a8 8 0 0 1 0 12"/></svg>',
};

/* tools/build.mjs — 读 terms/*.json 生成：词条页 / 分类页 / 首页 / sitemap / index.json
   零依赖。用法：node tools/build.mjs */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { relatedTerms } from './sections.mjs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const TERMS_DIR = path.join(ROOT, 'terms');
const SITE = 'https://yundaishu.github.io/vibe-dictionary';
// 站点子路径（GitHub Pages 项目页前缀）。404.html 会在任意深度的 URL 上被返回，
// 页内链接必须写成站点根相对路径，用 index.html 这种相对路径在 /foo/bar/baz 下会解析错。
const SITE_PATH = new URL(SITE).pathname.replace(/\/$/, '') + '/';
const SITE_NAME = 'Vibe 术语词典';
// 页脚 GitHub 仓库地址：若仓库地址不同，改这一行
const REPO_URL = 'https://github.com/yundaishu/vibe-dictionary';
/* 顶栏仓库胶囊的星标数：读 data/repo.json，是**人手工更新的一份快照，不是实时数**。
   两条约束把自动取值这条路全堵死了：① 站点审计要求「外部请求 0 个」，运行期打 GitHub API
   就是第 1 个请求；② 构建期联网拉会让 CI 的「产物与工作树一致」检查因为星数在自己变而红一半。
   所以星数只能是一份提交在仓库里的静态记录。更新方式：改 data/repo.json 的 stars 与 updated
   （updated 填改这一行的那天，UTC），再 npm run build。stars 为 0 时胶囊不出数字也不出星形图标——
   真实值是 0，写「★ 0」比不写更难看，而写「★ 25」就是在撒谎。 */
const REPO_DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'repo.json'), 'utf8'));
const REPO_STARS = Number(REPO_DATA.stars) || 0;
// Bing Webmaster 验证位：把 Bing 控制台给的 content 值填进来（默认空 = 不输出该 meta）
const BING_VERIFY = '';
// IndexNow key：32 位小写十六进制。仓库根的 <key>.txt 与本常量同名同内容，由 build 一并写出，
// 保证「常量 / 文件 / workflow 里的 keyLocation」三处永远同一个值。
const INDEXNOW_KEY = '9f3c7d2a5b8e4f106d1c9a7b3e5f8d20';
// 社交卡片图：复用首页截图，不新增图片文件
const OG_IMAGE = SITE + '/docs/home.png';
const TIER_LABEL = { a: '精选', b: '标准', c: '对照' };

// 全站分类与条数，构建开始时算一次，供分类条与左侧导航使用
let CAT_COUNTS = [];
let TOTAL_COUNT = 0;
let LAST_UPDATED = '';   // 全站词条 updated 的最大值，页脚「最后更新」用
let STYLE_COUNT = 0;     // 风格库条目数，页脚「更多」用
let EN_SLUGS = new Set(); // 有英文对应页的 slug 集合，hreflang 双向声明用
let EN_MAP = new Map();   // slug → 英文词条 JSON，英文页正文取它
let EN_CATS = [];         // 英文分类分组（只含有英文页的词条），英文页脚分类栏与分类胶囊用
let EN_NAME_SET = new Set(); // 有英文页的词条的英文名（小写），英文目录页判撞名用
let SITEMAP_COUNT = 0;   // sitemap 实际 URL 条数，构建日志用

/* 英文词条页的标题恒为「<英文名> — Vibe Dictionary」。英文分类页/风格页/搜索页若与某个词条同名，
   <title> 会一字不差地撞上（en/backend/index.html 与 en/t/backend.html 就是这样），而词条页标题不动，
   所以撞名由目录页让路：补一个类型后缀（terms / style / all terms），没撞的页保持原样。
   判定源是「有英文页的词条」这一集合，将来新增同名英文词条时目录页会自动跟上。 */
function enIndexTitle(label, suffix) {
  return EN_NAME_SET.has(String(label).toLowerCase()) ? label + ' ' + suffix : label;
}

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');
const bingVerifyTag = () => (BING_VERIFY ? '<meta name="msvalidate.01" content="' + esc(BING_VERIFY) + '">\n' : '');

export function readTerms() {
  const files = fs.readdirSync(TERMS_DIR).filter((f) => f.endsWith('.json'));
  const terms = files.map((f) => {
    const data = JSON.parse(fs.readFileSync(path.join(TERMS_DIR, f), 'utf8'));
    data._file = f;
    return data;
  });
  // 确定性排序：不依赖 ICU（localeCompare 的中文排序随 Node/平台版本漂移，会让 CI 与本地产物不一致）
  const cmpKey = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  terms.sort((x, y) => cmpKey(String(x.category), String(y.category)) || cmpKey(String(x.en || x.slug).toLowerCase(), String(y.en || y.slug).toLowerCase()) || cmpKey(String(x.slug), String(y.slug)));
  return terms;
}

export function groupByCategory(terms) {
  const map = new Map();
  for (const t of terms) {
    if (!map.has(t.category)) map.set(t.category, []);
    map.get(t.category).push(t);
  }
  // 分类内顺序：二级顺序 → 入门置顶 → 英文名字母序（同一个比较器，页面与 data/cards-*.json 才切得齐）
  for (const [cat, list] of map) map.set(cat, orderTerms(cat, list));
  // 输出顺序按 CAT_ORDER 固定，未列出的分类按原顺序补在后面
  const ordered = new Map();
  for (const k of CAT_ORDER) if (map.has(k)) ordered.set(k, map.get(k));
  for (const [k, v] of map) if (!ordered.has(k)) ordered.set(k, v);
  return ordered;
}

/* 二级分类清单：subcats.json（{ 一级: [{ slug, name }] }）是唯一来源，
   数组顺序即分类页 section 与左侧目录的顺序（frontend 第一项固定「网页基础」）。 */
const SUBCATS = JSON.parse(fs.readFileSync(path.join(ROOT, 'subcats.json'), 'utf8'));
const SUB_NAME = (cat, sub) => ((SUBCATS[cat] || []).find((s) => s.slug === sub) || {}).name || sub;

/* 入门置顶：清单里的词在它所在的二级分类里排到最前，其余仍按英文名字母序 */
const STARTER = ['frontend', 'markdown', 'html', 'css', 'title-tag', 'favicon', 'dom', 'component', 'state', 'props', 'semantic-html', 'event-bubbling',
  'flexbox', 'grid', 'form', 'input', 'button', 'modal', 'toast', 'pagination', 'card', 'table',
  'design-token', 'color-palette', 'font-stack', 'contrast', 'responsive-web-design',
  'prompt', 'ai-basics', 'context-window', 'ai-agent', 'api-key',
  'user-story', 'mvp', 'ab-experiment', 'microcopy',
  'api', 'rest', 'postgresql', 'transaction', 'cache-penetration', 'sql-injection', 'password-hashing',
  'commit-message', 'git-branch', 'merge-conflict', 'code-review',
  'unit-test', 'tdd', 'flaky-test',
  'miniprogram', 'wxml', 'rpx', 'subpackage',
  'npm', 'bundler', 'ci-cd', 'env-var', 'log-level', 'oncall', 'closure', 'event-loop'];
const STARTER_RANK = new Map(STARTER.map((s, i) => [s, i]));

function orderTerms(cat, list) {
  const subs = SUBCATS[cat] || [];
  const subRank = new Map(subs.map((s, i) => [s.slug, i]));
  const key = (t) => [
    subRank.has(t.sub) ? subRank.get(t.sub) : subs.length,
    STARTER_RANK.has(t.slug) ? STARTER_RANK.get(t.slug) : STARTER.length,
    String(t.en || t.slug).toLowerCase(),
    String(t.slug),
  ];
  return [...list].sort((a, b) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < ka.length; i += 1) {
      if (ka[i] < kb[i]) return -1;
      if (ka[i] > kb[i]) return 1;
    }
    return 0;
  });
}

const CATEGORY_NAMES = {
  frontend: '前端', miniprogram: '小程序', backend: '后端', tooling: '技术栈',
  ai: 'AI', product: '产品', design: '设计', git: 'Git', testing: '测试', game: '游戏',
};
// 英文站分类名：键与 CATEGORY_NAMES 一一对应。英文词条页头部的分类名曾直接输出原始 slug（tooling），
// 「技术栈」的英文对应是 tech stack，不是 slug 原文。
const CATEGORY_NAMES_EN = {
  frontend: 'Frontend', miniprogram: 'Mini programs', backend: 'Backend', tooling: 'Tech stack',
  ai: 'AI', product: 'Product', design: 'Design', git: 'Git', testing: 'Testing', game: 'Games',
};

// 分类展示顺序：按初学者上手顺序固定，前端在最前，避免首屏落在后端接口类内容
// 后端紧跟前端：读者按「界面怎么写 → 数据怎么存」连着读最顺，后端因此在第 2 位（此前排第 8，
// 中间隔着设计/AI/游戏/产品/技术栈，读起来像被随手插进去的）。小程序退到第 3 位。
// 这一行是分类顺序的唯一来源：分类胶囊、首页分节、all.html 分节、收藏页侧栏都读它。
const CAT_ORDER = ['frontend', 'backend', 'miniprogram', 'design', 'ai', 'game', 'product', 'tooling', 'git', 'testing'];

const UI_STRINGS = {
  zh: { brand: 'Vibe 术语词典', navTerms: '术语词典', navAll: '全部', navFav: '收藏', navTopics: '专题', navStyles: '设计风格',
        skip: '跳到正文', searchPh: '搜索术语，试试「缓存」「闭包」…', theme: '切换暗色模式', langLabel: '语言',
        what: '它是什么', pre: '先知道', prompts: '给 AI 的提示词', flow: '分步演示', points: '三条要点',
        quiz: '理解自测', styles: '相关风格', related: '相关词条', nextup: '接下来学什么', further: '延伸阅读 · 权威出处',
        home: '首页', all: '全部词条', count: '条词条', copy: '收藏', copyMd: '复制为 Markdown',
        // 外壳（导航/搜索/页脚/主题色）的可见文案：全部走这里，页面里不再写死中文
        brandTag: '术语词典', navAria: '站点导航', searchAria: '搜索术语', langSwitch: '语言切换',
        primaryNavAria: '一级分类导航', groupFilterLabel: '本页分组',
        toTop: '回到顶部',
        accentMenu: '切换主题色', accentGroup: '主题色', accentPrefix: '主题色：', accentCustom: '自定义', accentHue: '自定义主题色：色相',
        footCats: '分类', footMore: '更多', footUpdated: '最后更新：', footRepo: '在 GitHub 上查看本站源码',
        // 顶栏仓库胶囊：repoPill 是可见文字（星数为 0 时胶囊上唯一的字），
        // repoStars 只在 data/repo.json 的 stars > 0 时拼进可访问名，胶囊上的数字另有视觉位置
        repoPill: '开源', repoStars: '星标',
        // 收藏页空态的第二句：收藏为 0 时这页只有一句话，看不出它已经支持分类分组与筛选
        savedEmptyHint: '收藏多了以后，这一页会按分类分组，左侧可以直接跳到某一类。' },
  en: { brand: 'Vibe Dictionary', navTerms: 'All terms', navAll: 'All', navFav: 'Saved', navTopics: 'Topics', navStyles: 'Styles',
        skip: 'Skip to content', searchPh: 'Search a term, try "cache" or "closure"…', theme: 'Toggle dark mode', langLabel: 'Language',
        what: 'What it is', pre: 'Prerequisites', prompts: 'Prompt for your AI', flow: 'Step by step', points: 'Three key points',
        quiz: 'Check yourself', styles: 'Related styles', related: 'Related terms', nextup: 'Learn next', further: 'Further reading',
        home: 'Home', all: 'All terms', count: 'terms', copy: 'Save', copyMd: 'Copy as Markdown',
        brandTag: 'Dictionary', navAria: 'Site navigation', searchAria: 'Search terms', langSwitch: 'Switch language',
        primaryNavAria: 'Primary categories', groupFilterLabel: 'On this page',
        toTop: 'Back to top',
        accentMenu: 'Change theme color', accentGroup: 'Theme colors', accentPrefix: 'Theme color: ', accentCustom: 'Custom', accentHue: 'Custom theme color: hue',
        footMore: 'More', footUpdated: 'Last updated: ', footRepo: 'View the source on GitHub',
        repoPill: 'Open source', repoStars: 'stars',
        quizReset: 'Try again', quizCorrect: 'Correct answer',
        // B 档补键：英文分类页/搜索页/收藏页/页脚用到的文案（zh 侧一个键都没动）
        footCats: 'Categories', contentType: 'Terms', searchTitle: 'Search', sitemap: 'Sitemap',
        searchLabel: 'Enter a keyword', searchPhShort: 'e.g. cache, state, CORS',
        searchIdle: 'Type to see results', searchHot: 'Try',
        searchLocal: 'Search runs entirely in your browser; the keywords never leave this device.',
        // 搜索零命中的兜底容器 + 首页分类节的出口链接：中文侧这两处照现有风格直接写在模板里，英文侧走键
        searchNoMatch: 'No terms match', searchBrowseAll: 'Browse all', showing: 'showing', viewAll: 'View all →',
        savedTitle: 'Saved', savedEmptyTitle: 'No saved terms yet',
        savedLede: 'Everything you save stays in this browser: nothing is uploaded and nothing is synced.',
        savedEmptyText: 'Tap the star in the top bar of any English term page to save it here.',
        savedEmptyHint: 'Once you have a few, this page groups them by category and the sidebar jumps straight to one.',
        savedNav: 'Saved by category', savedTerms: 'Terms',
        savedBrowse: 'Browse terms', allByCat: 'All terms by category', allGrouped: 'terms in English, grouped by category',
        termsInEnglish: 'terms in English', zhPage: 'Chinese version →',
        // C 档散文页（about / support / start）的导航文案：只加英文键，zh 侧一个键都没动
        // startHint：首屏引导胶囊的副标题，照中文那句「第一次来不用挑词，按三条路线走一遍」译。
        // 导航里已无 Start here 那一项，这枚胶囊是英文侧唯一入口，光三个字看不出点进去是什么。
        startNav: 'Start here', startHint: 'no need to pick a term on your first visit — walk the three routes',
        aboutNav: 'About', supportNav: 'Support',
        // 词条页补块（目录 / 收藏 / 纠错入口）的外壳文案：同样只加英文键
        toc: 'Contents', favAdd: 'Save this term', favRemove: 'Remove from saved',
        issue: 'Something wrong on this page?',
        issueLink: 'Open a prefilled issue — change two lines and submit ↗',
        // D 档：英文首页的卡片网格 + 侧栏筛选用到的键（中文侧一个键都没动，也不读这些键）
        filterTitle: 'Filter', filterTier: 'Level', filterLetter: 'Letter', filterClear: 'Clear filters',
        tierA: 'A · Deep dive', tierB: 'B · Standard', tierC: 'C · Contrast',
        sideLabel: 'Filters and shortcuts',
        // E 档：英文风格库（en/styles/）的外壳文案。内容全部取 styles/<slug>.json 的 *En 字段，
        // 这里只有页面骨架上的词；中文侧一个键都没动，也不读这些键。
        stylesLede: 'Each entry pairs a palette with a real layout sample.',
        stylesCountUnit: 'styles',
        styleGroups: 'Style groups',
        groupLight: 'Light', groupDark: 'Dark',
        designPrinciples: 'Design principles', whenToUse: 'When to use it', whenNotToUse: 'When not to use it',
        favStyle: 'Save style', stylesBack: 'Back to Styles', stylesAdjacent: 'Adjacent styles',
        demoTitle: 'Title', demoBody: 'Body', demoCaption: 'Caption',
        // F 档：英文动效页（en/motion.html）与英文更新日志页（en/changelog.html）的外壳文案。
        // 内容本体全部取 data/motion-en.json 与 data/log-milestones-en.json，这里只有页面骨架上的词；
        // 中文侧一个键都没动，也不读这些键。
        navMotion: 'Motion', navLog: 'Changelog', rssFeed: 'RSS feed',
        motionGroups: 'Motion groups', motionItems: 'items', favMotion: 'Save motion',
        motionH1: '{groups} groups · {items} interaction details',
        motionLede: 'Every one of them really works: hover it, click it, drag it, and watch how it responds.',
        logRailTitle: 'Timeline', logFilterAria: 'Filter by type',
        logFeature: 'Feature updates', logNew: 'New terms',
        logLede: 'See which terms are new, and which explanations and features have changed.',
        logStatIterations: 'major releases', logStatTerms: 'terms collected', logStatImproves: 'feature improvements',
        // G 档：英文动效页那三块演示外壳（抽屉 / 弹窗）的文案。演示本体 motionDemo 里的控件文案
        // 走另一张表 MOTION_DEMO_EN（按中文原文查英文），这里只管页面骨架上的三块外壳。
        drawerTitle: 'Filters',
        drawerText: 'A panel that slides in from the right — the usual home for filters or details.',
        drawerClose: 'Close',
        modalLabel: 'Confirm', modalTitle: 'Delete this?', modalText: 'This action cannot be undone.', modalCancel: 'Cancel',
        // 英文 RSS（en/rss.xml）的频道描述：与英文首页 og:description 同一句话，不另写
        feedDesc: 'Technical terms explained in plain English, each with a one-line summary.' },};

// 主题色名的英文对应：键是 ACCENTS 的 slug。英文页曾把 12 个中文色名塞进 aria-label。
const ACCENT_NAMES_EN = {
  orange: 'Brand orange', blue: 'Sea blue', green: 'Pine green', purple: 'Iris purple', teal: 'Peacock teal',
  rose: 'Carmine', indigo: 'Indigo', amber: 'Amber', olive: 'Olive', slate: 'Slate', plum: 'Plum', forest: 'Forest',
};

function ui(locale) { return UI_STRINGS[locale] || UI_STRINGS.zh; }

/* 英文站页面挂在 /en/ 下，且 base 一律是「站点根相对」（/en/<分类>/index.html 的 base 是 ../../）：
   所有英文页链接都得在 base 之上再补一层 en/ 才回得到英文页。zh 前缀为空串，中文页一字不变。 */
const locPrefix = (locale) => (locale === 'en' ? 'en/' : '');
/* 分类名：键与 CATEGORY_NAMES / CATEGORY_NAMES_EN 一一对应（zh 分支与原写法等价） */
const catName = (slug, locale) => (locale === 'en' ? CATEGORY_NAMES_EN[slug] : CATEGORY_NAMES[slug]) || slug;

/* ─────────────────────────── CSS 分包（渲染阻塞 CSS 变小） ───────────────────────────
   assets/components.css 是唯一源文件（人工维护入口不变）。build 期按「功能块 + 实测使用面」
   切出派生文件，页面按需 <link>。判定不靠正则猜：先按功能块解析（正确处理注释与嵌套 @media），
   再看每条规则的选择器 class 词在哪些页面组真的出现（页面组由产物路径决定）——
   只被一个页面组用到的规则才搬进该组的派生文件，被两个及以上页面组用到的留在 shell
   （shell 每页都加载，所以这样搬动不会让任何页面缺规则）。@media 内的块按族拆开并保留外层包裹。 */
/* 页面级补丁样式：唯一允许写在 build.mjs 里的样式段，按派生文件追加到末尾。
   模板改动自带样式时用它，而不是往 components.css 里塞页内特例，也不内联 <style>（那会让
   742×2 个词条页各背一份同样的字节）。追加在派生文件末尾 = 与源规则同一层叠顺序、同一份缓存条目，
   不新增请求；要改这里等于改 components.css 的末尾，改完 npm run build。 */
/* 专属演示外壳：demo 的 CSS 是逐词提取的、内联进页面的，外壳跟着 term 包走（只在词条页用）。
   放在 PAGE_CSS.term 而不是 components.css：`*` 选择器会被拆包逻辑判给 shell 包，
   让全站每页都多背一段只有词条页用得到的 CSS。 */
const VD_DEMO_SHELL = [
  '/* ============ 专属演示（参考站逐词 demo 的移植外壳） ============',
  '   data/demos/<词条>.css 里是提取出来的、只作用于该 demo 自身类名的规则；',
  '   下面这一段是承载它的站点外壳，不计入逐词提取结果：',
  '   ① 基底 reset——参考站的 `*{margin:0;padding:0;box-sizing:border-box}`，demo 的尺寸全按它算；',
  '   ② 排版基线——demo 是照着参考站 body 的 font-size/line-height/letter-spacing/color 排的；',
  '   ③ 圆角曲率拉回参考站值 superellipse(1)：本站全局 `*{corner-shape:squircle}`（=superellipse(2)）',
  '      是站点自己的设计决定，而 demo 是被复刻的对象，圆弧形状得跟参考站一致；',
  '   ④ prefers-reduced-motion 下停掉 demo 里的动画。 */',
  '.vd-demo {',
  '  margin: var(--sp-4) 0 0;',
  '  padding: var(--sp-4);',
  '  border: 1px solid var(--line);',
  '  border-radius: var(--r-2);',
  '  background: #fff;',
  '  overflow-x: auto;',
  '  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif;',
  '  font-size: 15px;',
  '  line-height: 1.7;',
  '  letter-spacing: .1px;',
  '  color: #18181b;',
  '  text-align: left;',
  '}',
  '.vd-demo *, .vd-demo *::before, .vd-demo *::after {',
  '  margin: 0; padding: 0; box-sizing: border-box;',
  '  corner-shape: superellipse(1);',
  '}',
  '/* 参考站只有一条表单控件基底：button{font-family:inherit}。不补这一条，demo 里的 <button>',
  '   会落到 UA 的 Arial 上，整块字宽都不一样。 */',
  '.vd-demo :is(button, input, select, textarea) { font-family: inherit; cursor: default; }',
  '@media (prefers-reduced-motion: reduce) {',
  '  .vd-demo *, .vd-demo *::before, .vd-demo *::after {',
  '    animation-duration: .001ms !important;',
  '    animation-iteration-count: 1 !important;',
  '    transition-duration: .001ms !important;',
  '  }',
  '}',
  '.vd-demo-section { margin-top: var(--sp-6); }',
  '',
].join('\n');

const PAGE_CSS = {
  // shell（每页都加载的派生文件）已无页面级补丁：英文顶栏那条 1024–1100 的两行折行补丁曾经在这里，
  // 风格库/动效挪进一级分类栏后英文侧只剩 5 项，实测 1024 顶栏 60px 单行、导航 354px，
  // 补丁删掉——留着会让读者在 1024–1100 看到一条没人需要的两行顶栏。
  catalog: [
    'html[data-page="home"] .cat-title .cat-more { font-size: 13px; font-weight: 500; color: var(--brand); text-decoration: none; }',
    'html[data-page="home"] .cat-title .cat-more:hover { text-decoration: underline; }',
    '[data-search-page] #searchResults { display: grid; gap: 12px; }',
    '[data-search-page] #searchResults .card { aspect-ratio: auto; content-visibility: visible; padding: 14px 16px; }',
    '[data-search-page] #searchResults .card-tagline { margin: 0 0 6px; font-size: 14px; }',
    '[data-search-page] #searchResults .card-demo { display: contents; }',
    '[data-search-empty] { padding: 16px 0; }',
    '[data-search-empty] p { margin: 0 0 10px; font-size: 15px; color: var(--text-2); }',
    '[data-search-empty] q { quotes: none; }',
    '[data-search-empty] ul { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 12px; padding: 0; list-style: none; }',
    '[data-search-empty] a { color: var(--brand); }',
  ].join('\n'),
  term: [
    ':is(html[data-page="term"],html[data-page="en"]) .float-nav[aria-disabled="true"] { opacity: 0.38; pointer-events: none; }',
    VD_DEMO_SHELL,
  ].join('\n'),
};
const CSS_DERIVED = {
  shell: 'components.shell.css',
  catalog: 'components.catalog.css',
  term: 'components.term.css',
  motioncore: 'components.motioncore.css',
  motion: 'components.motion.css',
  styles: 'components.styles.css',
};
// 页面组 → 基础派生文件（顺序即 <link> 顺序）；动效/风格预览两份按「本页真的用到」追加
const CSS_PAGE_FILES = {
  catalog: ['shell', 'catalog'],
  term: ['shell', 'term'],
  stylesSlug: ['shell'],
  stylesIndex: ['shell', 'catalog'],
  motion: ['shell', 'catalog'],
};
const CSS_USES_MOTION = (tok) => tok.startsWith('md-');
const CSS_USES_STYLES = (tok) => tok === 'sp' || tok.startsWith('sp--') || tok.startsWith('sp__') || tok.startsWith('scard');
// 本页 class 词决定要不要追加动效/风格预览两份（md-/sp/scard 前缀族判定，与分包口径同一套）
function pageExtraCss(group, tokens) {
  const extra = [];
  if (group === 'motion') extra.push('motioncore', 'motion');
  else if (tokens.some(CSS_USES_MOTION)) extra.push('motioncore');
  if (tokens.some(CSS_USES_STYLES)) extra.push('styles');
  return extra;
}
// 分包判定用的四个使用面组（stylesIndex 与 stylesSlug 同属 styles，两者都加载 styles.css）
const CSS_USAGE_GROUPS = ['catalog', 'term', 'styles', 'motion'];
const CSS_USAGE = Object.fromEntries(CSS_USAGE_GROUPS.map((g) => [g, new Set()]));
const CSS_USAGE_ALL = new Set();

function pageGroupOf(rel) {
  const p = String(rel == null ? '/' : rel).replace(/\\/g, '/').replace(/^\.\.\//, '/');
  // 英文动效页与中文动效页同一个页面组：md- 系样式只在 motion 组，判成 catalog 会让
  // 整套动效规则变成「两个组都要用」而退回 shell，等于白涨 13KB
  if (p === '/motion/index.html' || p === '/en/motion.html') return 'motion';
  if (p === '/styles/index.html' || p === '/en/styles/index.html') return 'stylesIndex';
  if (p.startsWith('/styles/') || p.startsWith('/en/styles/')) return 'stylesSlug';
  if (p.startsWith('/t/') || p.startsWith('/en/t/')) return 'term';
  return 'catalog';
}
function cssUsageGroupOf(rel) {
  const p = String(rel == null ? '/' : rel).replace(/\\/g, '/').replace(/^\.\.\//, '/');
  if (p === '/motion/index.html' || p === '/en/motion.html') return 'motion';
  // 英文风格页与中文风格页同属 styles 使用面：分到别的组会让 .scard/.sp 系规则被算成
  // 「两组都要用」而整条退回 shell，白涨 shell 体积
  if (p.startsWith('/styles/') || p.startsWith('/en/styles/')) return 'styles';
  if (p.startsWith('/t/') || p.startsWith('/en/t/')) return 'term';
  return 'catalog';
}
// 记录一段 HTML 里出现的 class 词（页面产物 + 渐进渲染片段都算，保证运行期注入的卡片不漏判）
function recordCssUsage(group, html) {
  const set = CSS_USAGE[group];
  if (!set) return;
  for (const m of String(html).matchAll(/class="([^"]*)"/g)) {
    for (const tok of m[1].split(/\s+/)) {
      if (!tok) continue;
      set.add(tok);
      CSS_USAGE_ALL.add(tok);
    }
  }
}
// 页面写盘唯一入口：同时把该页 class 词记进对应使用面组（分包判定的数据来源）
const CSS_PAGES = [];
function emitPage(rel, html) {
  const abs = '/' + rel.replace(/\\/g, '/');
  // 代码标识符不该被浏览器自动翻译翻掉：正文里的 <code>/<kbd> 一律补 translate="no"
  // （slug、localStorage、vibe-dictionary 这类东西一旦被翻译，改的就不是文章而是可复制的代码）。
  // 这里统一补一次，省得在几十处拼接点上各写一遍、还漏掉将来新加的。
  html = html.replace(/<(code|kbd)(?![^>]*\stranslate=)/g, '<$1 translate="no"');
  recordCssUsage(cssUsageGroupOf(abs), html);
  fs.writeFileSync(path.join(ROOT, rel), html);
  EMITTED_PAGES.push(path.join(ROOT, rel));
  CSS_PAGES.push({
    rel: abs,
    tokens: pageTokensOf(html),
    linked: [...html.matchAll(/assets\/(components\.[a-z]+\.css)/g)].map((m) => m[1]),
  });
}

/* 顶层块解析：注释作为前导 trivia 跟随下一个块；分组 at-rule（@media/@supports/…）继续递归。 */
function parseCssBlocks(src) {
  const out = [];
  let i = 0;
  let trivia = '';
  const skipComment = (p) => { const e = src.indexOf('*/', p + 2); return e < 0 ? src.length : e + 2; };
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { trivia += ch; i += 1; continue; }
    if (ch === '/' && src[i + 1] === '*') { const e = skipComment(i); trivia += src.slice(i, e); i = e; continue; }
    let j = i; let str = null;
    while (j < src.length) {
      const c = src[j];
      if (str) { if (c === '\\') { j += 2; continue; } if (c === str) str = null; j += 1; continue; }
      if (c === '"' || c === "'") { str = c; j += 1; continue; }
      if (c === '/' && src[j + 1] === '*') { j = skipComment(j); continue; }
      if (c === '{' || c === ';') break;
      j += 1;
    }
    if (j >= src.length) { trivia += src.slice(i); break; }
    if (src[j] === ';') { out.push({ kind: 'atstmt', trivia, text: src.slice(i, j + 1) }); trivia = ''; i = j + 1; continue; }
    const prelude = src.slice(i, j).trim();
    let k = j + 1; let depth = 1; let st = null;
    while (k < src.length && depth > 0) {
      const c = src[k];
      if (st) { if (c === '\\') { k += 2; continue; } if (c === st) st = null; k += 1; continue; }
      if (c === '"' || c === "'") { st = c; k += 1; continue; }
      if (c === '/' && src[k + 1] === '*') { k = skipComment(k); continue; }
      if (c === '{') depth += 1; else if (c === '}') depth -= 1;
      k += 1;
    }
    const body = src.slice(j + 1, k - 1);
    const node = { kind: prelude.startsWith('@') ? 'atrule' : 'rule', prelude, body, trivia };
    trivia = '';
    if (node.kind === 'atrule' && /^@(media|supports|layer|container|scope|document)\b/i.test(prelude)) node.children = parseCssBlocks(body);
    out.push(node);
    i = k;
  }
  return out;
}
const cssBlockText = (n) => n.trivia + n.prelude + '{' + n.body + '}';
const cssClassesOf = (sel) => (sel.match(/\.(-?[_a-zA-Z][\w-]*)/g) || []).map((x) => x.slice(1));
function cssSplitSelectors(prelude) {
  const out = []; let depth = 0; let cur = '';
  for (const ch of prelude) {
    if (ch === '(' || ch === '[') depth += 1;
    if (ch === ')' || ch === ']') depth -= 1;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
// 前缀族：动效演示 .md-*；风格预览 .sp / .sp--* / .sp__* / .scard*
const IN_MOTION = (c) => c.startsWith('md-');
const IN_STYLES = (c) => c === 'sp' || c.startsWith('sp--') || c.startsWith('sp__') || c.startsWith('scard');
const hasAll = (set, cls) => cls.every((c) => set.has(c));
const bemBase = (c) => c.split('--')[0].split('__')[0];

/* 返回该选择器命中的派生文件集合（多数规则只有一个）。
   前缀族优先；族内还要实测确认使用者都加载对应文件，否则退回 shell 保安全。 */
function cssBucketOfSelector(sel) {
  const cls = cssClassesOf(sel);
  // 选择器只要碰到动效/风格预览的类名就整条跟着走：`.stylebox .sp__hero h4` 与
  // `.sp--swiss .sp__hero h4` 是同一批元素上的同权重规则，拆到两个文件会打乱层叠先后
  if (cls.some(IN_MOTION)) {
    if (hasAll(CSS_USAGE.term, cls)) return 'motioncore';
    if (hasAll(CSS_USAGE.motion, cls)) return 'motion';
    return 'shell';
  }
  if (cls.some(IN_STYLES)) {
    if (cls.every((c) => CSS_USAGE.styles.has(c) || CSS_USAGE.term.has(c))) return 'styles';
    return 'shell';
  }
  // 非前缀族：只有当一个页面组用得到、其它组都用不到时才搬走
  const need = [];
  for (const g of CSS_USAGE_GROUPS) {
    if (!cls.length) { need.push(g); continue; }
    if (hasAll(CSS_USAGE[g], cls)) need.push(g);
    else if (cls.some((c) => !CSS_USAGE_ALL.has(c))) need.push(g);   // 词表里查不到的 class：保守算需要
  }
  return need.length === 1 ? need[0] : 'shell';
}
function cssBucketsOf(prelude) {
  return [...new Set(cssSplitSelectors(prelude).map(cssBucketOfSelector))];
}
function cssAnimNames(decls) {
  const names = new Set();
  for (const m of decls.matchAll(/(?:^|[;{\s])animation(?:-name)?\s*:\s*([^;}]+)/g)) {
    for (const part of m[1].split(',')) {
      const tok = part.trim().split(/\s+/).find((w) => /^[a-zA-Z_-][\w-]*$/.test(w)
        && !/^(none|infinite|linear|ease|ease-in|ease-out|ease-in-out|alternate|reverse|forwards|backwards|both|running|paused|normal)$/.test(w));
      if (tok) names.add(tok);
    }
  }
  return names;
}

/* 资源指纹（缓存失效）。GitHub Pages 缓存 HTML 约 10 分钟、静态资源更久，部署后读者最常拿到的
   是「新 HTML + 旧 JS」这种混搭——页面上冒出一堆说不清的 bug，刷新也不一定好。所以 CSS / JS 的
   每个引用后面挂 ?v=<内容哈希>：内容变了 URL 就变（缓存必然失效），内容没变 URL 就不变
   （不白白作废全站缓存，CI 的「产物与工作树完全一致」也不会因为指纹自己抖动而红）。
   指纹算的是本次构建**即将写出**的那份内容，不是磁盘上上一版；src/main.js 没有任何 import
   （零依赖单文件），所以一个指纹就覆盖了整个模块图。 */
const CSS_FILE_TO_KEY = Object.fromEntries(Object.entries(CSS_DERIVED).map(([k, f]) => [f, k]));
const ASSET_VERSIONS = new Map();
const fingerprint = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 10);
function assetVersion(rel) {
  if (!ASSET_VERSIONS.has(rel)) {
    const key = CSS_FILE_TO_KEY[rel.replace(/^assets\//, '')];
    // 指纹必须取「最终写到盘上那份内容」的哈希：派生分包落盘前会过一遍 minifyCss，
    // 这里若还拿未压缩的原文去算，pages 里 ?v= 会与文件内容对不上（property-tests 04 会红）。
    const text = key ? minifyOnce(cssBundles().out[CSS_DERIVED[key]]) : fs.readFileSync(path.join(ROOT, rel), 'utf8');
    ASSET_VERSIONS.set(rel, fingerprint(text));
  }
  return ASSET_VERSIONS.get(rel);
}
/* 页面里的引用先写成占位符：派生 CSS 的内容要等所有页面生成完才定得下来（分包靠页面 class 词表），
   而指纹必须是那份内容。所以页面照常先落盘，构建末尾由 stampAssetUrls() 统一回填。
   占位符只是构建中间态：回填后收到一个都不剩，剩下的直接报错，不会有一版半成品被发布。 */
const ASSET_PLACEHOLDER = '__vd_asset_ver__';
const ASSET_URL_RE = new RegExp('((?:assets/[\\w.-]+\\.css)|(?:src/main\\.js))\\?v=' + ASSET_PLACEHOLDER, 'g');
const EMITTED_PAGES = [];
/* 引用处只走这一个函数：prefix 是页面到站点根的相对前缀（'' / '../' / '/vibe-dictionary/'） */
const assetUrl = (prefix, rel) => prefix + rel + '?v=' + ASSET_PLACEHOLDER;
/* 回填指纹：每个文件按出现的资源名各自取自己的哈希，写完复查一遍没有残留 */
function stampAssetUrls() {
  let n = 0;
  for (const file of EMITTED_PAGES) {
    const src = fs.readFileSync(file, 'utf8');
    if (!src.includes(ASSET_PLACEHOLDER)) continue;
    const out = src.replace(ASSET_URL_RE, (m, rel) => rel + '?v=' + assetVersion(rel));
    if (out.includes(ASSET_PLACEHOLDER)) throw new Error('资源指纹回填不完整：' + file);
    fs.writeFileSync(file, out);
    n++;
  }
  return n;
}

/* 生成派生 CSS。保持源文件内的规则先后顺序；混合 @media 按族拆开并各自保留外层包裹。
   派生只在第一次要内容时算一遍（页面里的 ?v= 指纹要它），写盘留给构建末尾的 writeCssBundles()：
   覆盖守卫 2 要等所有页面都生成完、CSS_PAGES 齐了才有意义。 */
let CSS_BUNDLES = null;
function cssBundles() {
  if (!CSS_BUNDLES) CSS_BUNDLES = deriveCssBundles();
  return CSS_BUNDLES;
}

function deriveCssBundles() {
  const srcPath = path.join(ROOT, 'assets', 'components.css');
  const nodes = parseCssBlocks(fs.readFileSync(srcPath, 'utf8'));
  const keys = Object.keys(CSS_DERIVED);
  const parts = Object.fromEntries(keys.map((k) => [k, []]));
  const animRefs = Object.fromEntries(keys.map((k) => [k, new Set()]));
  const keyframes = [];
  const push = (fam, text) => { parts[fam].push(text); };
  const pushNode = (fam, text) => { parts[fam].push(text); };

  // 1) 先把每条规则定位到具体派生文件（选择器列表跨桶时整体留 shell，避免一条规则被复制到两处）
  const ORD = keys;                       // <link> 顺序即层叠优先级顺序
  const entries = [];                     // { node|child, parent, bucket, pos }
  const atstmts = [];
  const kfNodes = [];
  let pos = 0;
  for (const node of nodes) {
    if (node.kind === 'atstmt') { atstmts.push(node); continue; }
    if (node.kind === 'rule') {
      const fams = cssBucketsOf(node.prelude);
      entries.push({ node, parent: null, bucket: fams.length === 1 ? fams[0] : 'shell', pos: pos++ });
      continue;
    }
    if (!node.children) {
      const m = /^@(?:-(?:webkit|moz|o)-)?keyframes\s+([\w-]+)/i.exec(node.prelude);
      if (m) { kfNodes.push({ name: m[1], node }); continue; }
      atstmts.push(node);                 // @font-face / @property / @charset 等：全站共用
      continue;
    }
    for (const child of node.children) {
      if (child.kind === 'atstmt' || child.children) { entries.push({ node: child, parent: node, bucket: 'shell', pos: pos++ }); continue; }
      const fams = cssBucketsOf(child.prelude);
      entries.push({ node: child, parent: node, bucket: fams.length === 1 ? fams[0] : 'shell', pos: pos++ });
    }
  }

  // 2) 层叠守卫：同权重、共享 class 词、却被拆到「加载顺序与源顺序相反」的两个文件 → 两边都退回 shell。
  //    shell 每页都加载，退回不会让任何页面缺规则，也不会改变两者的先后。
  const specificity = (sel) => {
    const ids = (sel.match(/#[\w-]+/g) || []).length;
    const cls = (sel.match(/\.[\w-]+/g) || []).length + (sel.match(/\[[^\]]*\]/g) || []).length + (sel.match(/:(?!:)[a-zA-Z-]+/g) || []).length;
    let typ = (sel.match(/::[a-zA-Z-]+/g) || []).length;
    for (const part of sel.replace(/\s*[>+~]\s*/g, ' ').split(/\s+/)) {
      if (/^[a-zA-Z][\w-]*/.test(part)) typ += 1;
    }
    return ids * 10000 + cls * 100 + typ;
  };
  // 声明表（属性 → 是否 !important）：两条规则只有落在同一个属性上才会互相覆盖
  const declMap = (body) => {
    const map = new Map();
    for (const part of body.split(';')) {
      const i = part.indexOf(':');
      if (i < 0) continue;
      const prop = part.slice(0, i).trim();
      if (prop) map.set(prop, /!important/i.test(part.slice(i + 1)));
    }
    return map;
  };
  const overlaps = (ma, mb) => {
    for (const [prop, imp] of ma) if (mb.has(prop) && mb.get(prop) === imp) return true;
    return false;
  };
  const byToken = new Map();
  for (const e of entries) {
    e.decls = declMap(e.node.body);
    const sels = cssSplitSelectors(e.node.prelude);
    e.sels = sels;
    e.spec = sels.map(specificity);
    e.tokens = new Set();
    for (const sel of sels) for (const c of cssClassesOf(sel)) {
      e.tokens.add(c);
      const b = bemBase(c);          // 按 BEM 基名归组：.pdemo 与 .pdemo--quote 可能命中同一个元素
      if (!byToken.has(b)) byToken.set(b, []);
      byToken.get(b).push(e);
    }
  }
  const moved = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const list of byToken.values()) {
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          const A = list[i]; const B = list[j];
          if (A.bucket === B.bucket) continue;
          if (ORD.indexOf(A.bucket) === ORD.indexOf(B.bucket)) continue;
          if (!overlaps(A.decls, B.decls)) continue;
          const shared = A.sels.some((sa, x) => {
            const ba = new Set(cssClassesOf(sa).map(bemBase));
            return B.sels.some((sb, y) => A.spec[x] === B.spec[y] && cssClassesOf(sb).some((c) => ba.has(bemBase(c))));
          });
          if (!shared) continue;
          const [first, second] = A.pos < B.pos ? [A, B] : [B, A];
          if (ORD.indexOf(first.bucket) < ORD.indexOf(second.bucket)) continue;   // 顺序天然一致
          A.bucket = 'shell'; B.bucket = 'shell'; moved.add(A); moved.add(B); changed = true;
        }
      }
    }
  }

  // 3) 按源顺序把规则写回各自文件（分组 at-rule 内按族拆开、各自保留外层包裹）
  const groupBuckets = new Map();         // parent -> { family: [childText] }
  for (const e of entries) {
    if (e.parent) {
      if (!groupBuckets.has(e.parent)) groupBuckets.set(e.parent, new Map());
      const m = groupBuckets.get(e.parent);
      if (!m.has(e.bucket)) m.set(e.bucket, []);
      m.get(e.bucket).push(e.node.trivia + e.node.prelude + '{' + e.node.body + '}');
      for (const n of cssAnimNames(e.node.body)) animRefs[e.bucket].add(n);
    } else {
      push(e.bucket, cssBlockText(e.node));
      for (const n of cssAnimNames(e.node.body)) animRefs[e.bucket].add(n);
    }
  }
  for (const node of nodes) {
    if (!node.children) continue;
    const m = groupBuckets.get(node);
    if (!m) continue;
    for (const [fam, texts] of m) {
      push(fam, node.trivia + node.prelude + '{' + texts.join('\n') + '}');
    }
  }
  for (const node of atstmts) pushNode('shell', cssBlockText(node));

  // @keyframes 归属：只被一个派生文件引用就跟着走；被 shell 或两个以上文件引用则留在 shell（每页都载）
  const owner = {};
  for (const f of keys) {
    if (f === 'shell') continue;
    for (const n of animRefs[f]) if (!animRefs.shell.has(n)) owner[n] = owner[n] ? 'shell' : f;
  }
  for (const { name, node } of kfNodes) pushNode(owner[name] || 'shell', cssBlockText(node));

  const stat = {};
  const tokenFiles = new Map();
  // 只登记「真的要求这一份文件」的 token：`.md-card .md-foo`（md-foo 只有动效库页用）里的 .md-card
  // 不能算成「词条页也要 motion.css」；状态类（.is-on/.is-win）这类跨组词不登记，避免误报。
  const recordTokens = (prelude) => {
    for (const sel of cssSplitSelectors(prelude)) {
      const f = cssBucketOfSelector(sel);
      if (f === 'shell' || f === 'catalog' || f === 'term') continue;
      for (const c of cssClassesOf(sel)) {
        if (!(IN_MOTION(c) || IN_STYLES(c))) continue;
        if (f === 'motion' && CSS_USAGE.term.has(c)) continue;
        if (!tokenFiles.has(c)) tokenFiles.set(c, new Set());
        tokenFiles.get(c).add(f);
      }
    }
  };
  for (const node of nodes) {
    if (node.kind === 'rule') recordTokens(node.prelude);
    else if (node.children) for (const child of node.children) if (child.kind === 'rule' && !child.children) recordTokens(child.prelude);
  }
  const out = {};
  for (const f of keys) {
    const body = parts[f].join('\n');
    const extra = PAGE_CSS[f] ? '\n' + PAGE_CSS[f] : '';
    const header = '/* assets/' + CSS_DERIVED[f] + ' — 由 tools/build.mjs 从 assets/components.css 生成，勿手改。\n'
      + '   要改样式请改源文件 assets/components.css 再 npm run build；本文件不含时间戳，可逐字节复现。'
      + (extra ? '\n   末尾的「页面级补丁」段不是从 components.css 拆出来的，它写在 tools/build.mjs 的 PAGE_CSS 里。' : '') + ' */\n';
    out[CSS_DERIVED[f]] = header + body + extra + '\n';
    stat[f] = { raw: out[CSS_DERIVED[f]].length, rules: parts[f].length };
  }
  // 守卫 1：每个源块都必须落到派生文件（解析/拆分不丢规则）
  const covered = atstmts.length + entries.filter((e) => !e.parent).length + kfNodes.length
    + new Set(entries.filter((e) => e.parent).map((e) => e.parent)).size;
  if (covered !== nodes.length) {
    throw new Error('CSS 分包丢块：源 ' + nodes.length + ' 块，覆盖 ' + covered + ' 块');
  }
  return { out, stat, tokenFiles };
}

/* 写派生 CSS：内容来自 cssBundles()（页面里的 ?v= 用的就是这一份），外加守卫 2。 */
function writeCssBundles() {
  const { out, stat, tokenFiles } = cssBundles();
  const keys = Object.keys(CSS_DERIVED);
  // 守卫 2：用到动效/风格预览类名的页面，必须真的 <link> 到承载这些规则的派生文件
  const violations = [];
  for (const page of CSS_PAGES) {
    for (const tok of page.tokens) {
      for (const f of tokenFiles.get(tok) || []) {
        if (page.linked.includes(CSS_DERIVED[f])) continue;
        violations.push(page.rel + ' 用到 .' + tok + '，但没加载 ' + CSS_DERIVED[f]);
      }
    }
  }
  if (violations.length) {
    console.log('✗ CSS 覆盖自检失败 ' + violations.length + ' 条：');
    violations.slice(0, 15).forEach((v) => console.log('  ' + v));
    throw new Error('CSS 覆盖自检失败：派生文件与页面 <link> 不一致');
  }
  for (const f of keys) fs.writeFileSync(path.join(ROOT, 'assets', CSS_DERIVED[f]), minifyOnce(out[CSS_DERIVED[f]]));
  return stat;
}


/* 三处 head（layoutHead / termPage / homeShellHead）共用的 SEO 头：og / twitter 卡片 + hreflang。
   altPath = 另一种语言的对应页；中文页没有英文对应页时不输出 hreflang="en"，x-default 始终指中文页。
   og:url 恒等于 canonical，避免两处各写一份而写偏。 */
function seoHeadMeta(o) {
  const canonical = SITE + o.path;
  const isEn = o.locale === 'en';
  return '<meta property="og:type" content="' + (o.ogType || 'website') + '">\n'
    + '<meta property="og:title" content="' + esc(o.title) + '">\n'
    + '<meta property="og:description" content="' + esc(o.desc) + '">\n'
    + '<meta property="og:url" content="' + canonical + '">\n'
    + '<meta property="og:site_name" content="' + esc(isEn ? UI_STRINGS.en.brand : SITE_NAME) + '">\n'
    + '<meta property="og:locale" content="' + (isEn ? 'en_US' : 'zh_CN') + '">\n'
    + '<meta property="og:image" content="' + OG_IMAGE + '">\n'
    + '<meta name="twitter:card" content="summary_large_image">\n'
    + '<meta name="twitter:title" content="' + esc(o.title) + '">\n'
    + '<meta name="twitter:description" content="' + esc(o.desc) + '">\n'
    + '<meta name="twitter:image" content="' + OG_IMAGE + '">\n'
    + (isEn
      ? '<link rel="alternate" hreflang="en" href="' + canonical + '">\n'
        + '<link rel="alternate" hreflang="zh-CN" href="' + SITE + o.altPath + '">\n'
        + '<link rel="alternate" hreflang="x-default" href="' + SITE + o.altPath + '">\n'
      : '<link rel="alternate" hreflang="zh-CN" href="' + canonical + '">\n'
        + (o.altPath ? '<link rel="alternate" hreflang="en" href="' + SITE + o.altPath + '">\n' : '')
        + '<link rel="alternate" hreflang="x-default" href="' + canonical + '">\n');
}

function layout(opts) {
  const locale = opts.locale === 'en' ? 'en' : 'zh';
  const t = ui(locale);
  const langAttr = locale === 'en' ? 'en' : 'zh-CN';
  // 正文先成形，head 才能按本页真实出现的 class 决定要不要加载动效/风格预览两份派生 CSS
  const rest = layoutNav(opts, t, locale)
    + layoutTotop(t)
    + layoutMain(opts)
    + layoutFoot(opts, locale);
  return layoutHead(Object.assign({}, opts, { body: rest }), t, locale, langAttr) + rest;
}

/* data-page 决定 components.css 第 1 节那套皮肤令牌落到哪些页：目录页一律 home（中英同皮），
   词条/风格详情是 term，英文散文页沿用 en。目录页曾有一页落到 en 皮肤，分类栏因此画成第二套界面。 */
/* ── 冷启动早绑定：跨文档过渡里两件必须赶在 main.js 之前完成的事 ──
   main.js 是 type="module"：延迟执行，冷缓存时还要走一遍网络。实测（Edge 158 / 4G 节流 / 空缓存，
   首次点击）：落地页 pagereveal 在 669ms 触发，main.js 到 1186ms 才执行——晚了 517ms，于是
   同一屏被演了两遍（整页淡入 + 分节淡入压在跨文档过渡上）、共享元素也没了。第二次因为命中缓存
   只慢 35ms，两件都赶得上——这正是「只有每天第一次点击才闪、而且展开动画第一次用不上」的来历。
   所以把它们挪进 <head>：阻塞脚本必然先于 pagereveal、也先于任何点击跑完。
     · pagereveal 里判 e.viewTransition → 写 data-vt-entry（让开 CSS 那两层兜底淡入）
     · 落地把上一页点的那张卡认成 .detail-hero；出发给被点的卡写同一名字 + sessionStorage
   main.js 见到 __vdEarlyVT 就不再绑第二遍：同一个 morph 名字在同一文档里只能有一个主人，
   两边都写（一个查「第一个指向该词条的链接」、一个写「真被点的那个」）会让这次过渡直接作废。 */
const EARLY_VT_JS = String.raw`(function(){
  var K='vd:morph',named=null,RM=matchMedia('(prefers-reduced-motion: reduce)'),H=/(?:^|\/)t\/([a-z0-9-]+)\.html$/,
      slug=function(u){var m=String(u||'').match(H);return m?m[1]:''},
      name=function(el){if(!el)return;if(named&&named!==el)named.style.viewTransitionName='';named=el;el.style.viewTransitionName='morph'},// 同名在一个文档里只能有一个主人，旧的那个先摘掉
      take=function(){try{var v=sessionStorage.getItem(K)||'';sessionStorage.removeItem(K);return v}catch(e){return''}};
  window.__vdEarlyVT=1;
  // 落地：过渡真的接管这次导航时让开下面两层兜底淡入，并把上一页点的卡片认成这页的大标题
  window.addEventListener('pagereveal',function(e){
    if(!e.viewTransition)return;
    document.documentElement.dataset.vtEntry='';
    var want=take(),self=slug(location.pathname);
    if(!want||RM.matches)return;
    if(self){if(self===want)name(document.getElementById('detail-hero'));return}
    var a=document.querySelector('a[href$="t/'+want+'.html"]');
    if(a)name(a.closest('.card'));
  });
  // 出发：名字与口袋键要同步写下去，快照在 pageswap 之后才拍，晚一拍就来不及
  document.addEventListener('click',function(e){
    var a=e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||RM.matches?null:(e.target.closest?e.target.closest('a[href]'):null),card=a&&a.closest('.card'),s=card?slug(a.getAttribute('href')):'';
    if(!s)return;
    try{sessionStorage.setItem(K,s)}catch(x){return}
    name(card);
  });
})();`;

function layoutHead(opts, t, locale, langAttr) {
  const page = opts.page || (locale === 'en' ? 'en' : '');
  return '<!doctype html>\n<html lang="' + langAttr + '" data-mode="light"' + (page ? ' data-page="' + page + '"' : '')
    + (opts.extraAttrs || '') + '>\n<head>\n'
    + '<meta charset="utf-8">\n'
    + '<script>try{var a=localStorage.getItem("vd:accent"),h=localStorage.getItem("vd:accent-hue");var hsl2hex=function(H,S,L){var a2=(S/100)*Math.min(L/100,1-L/100),f=function(n){var k=(n+H/30)%12,c=L/100-a2*Math.max(-1,Math.min(k-3,Math.min(9-k,1)));return("0"+Math.round(255*c).toString(16)).slice(-2)};return "#"+f(0)+f(8)+f(4)};if(a==="custom"&&h!==null){document.documentElement.style.setProperty("--accent-custom",hsl2hex(Number(h),62,40));document.documentElement.setAttribute("data-accent","custom")}else if(a){document.documentElement.setAttribute("data-accent",a)}}catch(e){}</script>\n'
    + '<script>' + EARLY_VT_JS + '</script>\n'
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
    + bingVerifyTag()
    + '<title>' + esc(opts.title) + '</title>\n'
    + '<meta name="description" content="' + esc(opts.desc) + '">\n'
    + '<link rel="canonical" href="' + SITE + opts.path + '">\n'
    + seoHeadMeta({ path: opts.path, title: opts.title, desc: opts.desc, locale, altPath: opts.altPath, ogType: opts.ogType })
    // 订阅源按语言分开：中文页指向 /rss.xml，英文页指向 /en/rss.xml（只含英文词条）。
    // 早先英文页干脆不放自动发现，因为那时只有一份中文源；现在英文侧有了自己的源，
    // 指向中文源才是把读者送错地方。中文分支一字未改。
    + '<link rel="alternate" type="application/rss+xml" title="' + (locale === 'en' ? ui('en').brand : SITE_NAME) + '" href="' + (locale === 'en' ? SITE + '/en/rss.xml' : SITE + '/rss.xml') + '">\n'
    + '<link rel="icon" href="' + opts.base + 'assets/favicon.svg" type="image/svg+xml">\n'
    + '<link rel="icon" href="' + opts.base + 'assets/icon-192.png" sizes="192x192" type="image/png">\n'
    + '<link rel="apple-touch-icon" href="' + opts.base + 'assets/apple-touch-icon.png">\n'
    + '<link rel="manifest" href="' + opts.base + 'site.webmanifest">\n'
    + '<meta name="theme-color" content="#b34700">\n'
    + cssHead(opts)
    + (opts.ld ? '<script type="application/ld+json">' + JSON.stringify(opts.ld) + '</script>\n' : '')
    + '</head>\n<body>\n'
    + ICON_SPRITE;
}

/* 保守 CSS 压缩：只删注释与可删的空白，不重命名、不改值、不删规则。
   两条铁律（曾经踩过第一条，cssomdiff 逐条比 CSSOM 才抓出来）：
   ① 空格前后只要可能构成后代组合符就必须留——`html[data-page="home"] :is(...)` 里那个空格
      吃掉就换了一套选择器；所以「下一字符是 :」绝不能当可删空白的判据。
   ② 字符串、注释、url() 内部一律整段照抄，不在里面做任何替换。
   calc() 里的 + - 两侧空格也是必需的，`+` 与 `-` 因此不在任何一侧的删除集合里。 */
function minifyCss(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  const ident = (c) => !!c && /[a-zA-Z0-9_\-%#.@*:$()]/.test(c);
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end < 0 ? n : end + 2;
      if (ident(out[out.length - 1]) && ident(src[i])) out += ' ';
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === c) { j++; break; } j++; }
      out += src.slice(i, j); i = j; continue;
    }
    if ((c === 'u' || c === 'U') && /^url\(/i.test(src.slice(i, i + 4)) && !/[a-zA-Z0-9_-]/.test(src[i - 1] || '')) {
      let j = i + 4;
      while (j < n && src[j] !== ')') j++;
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f') {
      let j = i;
      while (j < n && /[ \t\n\r\f]/.test(src[j])) j++;
      const prev = out[out.length - 1];
      const next = src[j];
      const drop = !prev || !next || '{};:,>~'.includes(prev) || '{};,>'.includes(next);
      if (!drop) out += ' ';
      i = j; continue;
    }
    out += c; i++;
  }
  return out.replace(/;}/g, '}').trim();
}

/* 渲染阻塞 CSS：tokens.css 内联（省一个阻塞请求，其中只有 CSS 自定义属性），
   base.css 与 components 派生分包同样内联进 <head>。
   理由（Lighthouse mobile 档实测，4× CPU + 150ms RTT + 1.47Mbps）：外链 CSS 意味着
   「HTML 一个往返 + CSS 一个往返」，内联后首屏只剩一个往返；FCP/LCP 1164 → 308 ms。
   代价是 CSS 不再走 ?v= 缓存，收益与代价的完整实测见 CHANGELOG。
   data-src 保留原文件名：分包覆盖守卫（守卫 2）按文件名字面量核对，内联后若不留名字，
   那套自检会静默失效。 */
const INLINE_TOKENS = fs.readFileSync(path.join(ROOT, 'assets', 'tokens.css'), 'utf8');
/* 内联 CSS 的开关：目前是空的（不内联），机制留着是因为实测数据值得留档。
   实测（CDP 4× CPU + 150ms RTT + 1.47Mbps，同一浏览器交替 A/B，成对差 6 次全部同向）：
     首页首屏 LCP 820 → 304 ms（−516），首屏净字节 43,315 → 39,022 B（gzip 合并后更小）。
   但代价不在首屏，在下一页：CSS 失去跨页缓存，第二个页面要重新下 24,428 B，
     实测 /all.html 的 LCP 196 → 760~836 ms（+600），两页下来多传 19.2 KB（+17.8%）。
   在无网络降速的链路上，219KB 的内联版 HTML 反而慢 60 ms（解析成本），
   全站内联还会让工作树从 65MB 涨到 281MB。
   这是一笔「首页换下一页」的买卖，不是净赚——所以默认关闭。
   要重开只需把路径填回：new Set(['/', '/en/index.html'])。 */
const INLINE_CSS_PATHS = new Set();
/* 每次构建要内联 1000+ 页，同一段 CSS 会被压几十万次——按原文字符串记忆，压一次就够。 */
const cssMinCache = new Map();
function minifyOnce(text) {
  let v = cssMinCache.get(text);
  if (v === undefined) { v = minifyCss(text); cssMinCache.set(text, v); }
  return v;
}
function cssTextOf(file) {
  if (file === 'assets/base.css') return fs.readFileSync(path.join(ROOT, file), 'utf8');
  return cssBundles().out[file.slice('assets/'.length)];
}
/* 内联内容不能在这里算：派生分包要等全部页面产出、按真实 class 词判完之后才存在
   （见构建末尾 writeCssBundles 上方那段注释）。所以这里只落一个占位符，
   由 fillInlinedCss() 在 writeCssBundles() 之后一次填完。 */
const CSS_SLOT_RE = /\/\*@css:(assets\/[a-z.]+)@\*\//g;
function cssTag(prefix, file, inline) {
  if (!inline) return '<link rel="stylesheet" href="' + assetUrl(prefix, file) + '">\n';
  return '<style data-src="' + file + '">/*@css:' + file + '@*/</style>\n';
}
function fillInlinedCss() {
  let n = 0;
  for (const file of EMITTED_PAGES) {
    const src = fs.readFileSync(file, 'utf8');
    if (!src.includes('/*@css:')) continue;
    fs.writeFileSync(file, src.replace(CSS_SLOT_RE, (m, f) => minifyOnce(cssTextOf(f))));
    n++;
  }
  return n;
}
function pageTokensOf(html) {
  const set = new Set();
  for (const m of String(html || '').matchAll(/class="([^"]*)"/g)) {
    for (const tok of m[1].split(/\s+/)) if (tok) set.add(tok);
  }
  return [...set];
}
function cssFilesFor(group, html) {
  const tokens = Array.isArray(html) ? html : pageTokensOf(html);
  return [...(CSS_PAGE_FILES[group] || CSS_PAGE_FILES.catalog), ...pageExtraCss(group, tokens)];
}
function cssHead(opts) {
  const group = pageGroupOf(opts.path);
  const inline = INLINE_CSS_PATHS.has(opts.path);
  return '<style>' + minifyOnce(INLINE_TOKENS) + '</style>\n'
    + cssTag(opts.base, 'assets/base.css', inline)
    + cssFilesFor(group, opts.body).map((f) => cssTag(opts.base, 'assets/' + CSS_DERIVED[f], inline)).join('');
}

/* 顶栏主链接：全站唯一来源。首页、词条页、其余页面三条渲染路径都调它，避免改一处漏两处 */
function accentMenu(t, locale) {
  const dots = ACCENTS.map(([slug, name, hex]) => {
    const label = locale === 'en' ? (ACCENT_NAMES_EN[slug] || slug) : name;
    return '<button type="button" class="accent-dot" data-accent="' + slug + '" aria-label="' + t.accentPrefix + label + '" data-tip="' + label + '" aria-pressed="false" style="--dot:' + hex + '"></button>';
  }).join('');
  const custom = '<div class="accent-custom"><span class="accent-custom__preview" data-accent-preview aria-hidden="true"></span>'
    + '<span class="accent-hue" role="slider" tabindex="0" data-accent-hue aria-label="' + t.accentHue + '" aria-valuemin="0" aria-valuemax="360" aria-valuenow="24"><span class="accent-hue__thumb" data-accent-thumb></span></span>'
    + '<span class="accent-custom__label">' + t.accentCustom + '</span></div>';
  return '<details class="accent-menu" data-accent-menu><summary aria-label="' + t.accentMenu + '" data-tip="' + t.accentMenu + '"></summary>'
    + '<div class="accent-menu__panel" role="group" aria-label="' + t.accentGroup + '">' + dots + custom + '</div></details>';
}

/* 一级分类栏末尾的两个「跳转」：风格库 / 动效（原来在顶栏，顶栏因此从 6 项减到 4 项）。
   它们和 10 个分类是同一类东西——「换一片内容看」，所以按一级分类胶囊统一渲染：同一个
   .catalog-filter-chip、同一套高度/内边距/字号/圆角/hover，标签后同样跟条数。
   以前靠「位置排最末 + 1px 竖分隔线 + 胶囊内『→』」三重信号把它们挑出来，现在整套去掉：
   动作的差别由 href 落点说明（离开词条列表去另一个板块），视觉上就是并排的一排胶囊。
   顺序仍留在最末——分类先读完再看出口，这点不花钱且有用。 */
function catJumpChips(base, locale, active) {
  const en = locale === 'en';
  const t = ui(en ? 'en' : 'zh');
  const jump = (key, href, label, n) => '<a class="catalog-filter-chip" href="' + base + href + '"'
    + (active === key ? ' aria-current="page"' : '') + '>' + esc(label) + '<span>' + n + '</span></a>';
  const motionCount = MOTION_GROUPS.reduce((n, g) => n + g.items.length, 0);
  return jump('styles', en ? 'en/styles/index.html' : 'styles/index.html', en ? t.navStyles : '风格库', STYLE_COUNT)
    + jump('motion', en ? 'en/motion.html' : 'motion/index.html', en ? t.navMotion : '动效', motionCount);
}

/* 全站顶部一级分类栏的唯一来源。以前有两条渲染路径：all.html 用 button 就地筛，首页/分类页/英文页
   用 a 跳分类页；分组页（风格库/动效/收藏）还把整行换成另一组 button。于是同一条栏在不同页面
   有不同外观、不同落点、不同状态。现在所有目录页都调这里：13 枚一模一样的胶囊（全部 + 10 类
   + 风格库/动效 2 个跳转），顺序、计数、当前态、吸顶行为全部一致；点任何一枚都是换页，不再有的页面筛、有的页面跳。
   本页的分组筛选（如果确实需要）另起 .cat-chips--groups 一行，绝不占用这一行。
   active：'all' 亮全部词条页，分类 slug 亮该分类页，'styles' / 'motion' 亮末尾那两枚跳转，
   其余页面传 null（不假装站在某个分类里）。 */
function primaryCatChips(base, locale, active) {
  const en = locale === 'en';
  const t = ui(en ? 'en' : 'zh');
  const prefix = en ? 'en/' : '';
  const ordered = CAT_ORDER.map((slug) => (en ? EN_CATS : CAT_COUNTS).find((c) => c.slug === slug)).filter(Boolean);
  const countOf = (c) => (c.count == null ? c.list.length : c.count);
  const total = ordered.reduce((n, c) => n + countOf(c), 0);
  const chip = (href, label, n, on) => '<a class="catalog-filter-chip" href="' + href + '"'
    + (on ? ' aria-current="page"' : '') + '>' + esc(label) + '<span>' + n + '</span></a>';
  const allChip = chip(base + prefix + ALL_FILE, t.navAll, total, active === 'all');
  const catChips = ordered.map((c) => chip(base + prefix + c.slug + '/index.html', c.name || catName(c.slug, en ? 'en' : 'zh'), countOf(c), c.slug === active)).join('');
  return '<nav class="cat-chips cat-chips--top" aria-label="' + esc(en ? t.primaryNavAria : '一级分类导航') + '">'
    + allChip + catChips + catJumpChips(base, locale, active) + '</nav>';
}

/* 主导航：全站唯一来源。只有四类落点留在顶栏——词典本身（首页/全部词条）、收藏、更新日志、支持作者；
   英文侧多一张 About（英文站把「关于」写成了一条独立的散文页，中文侧它一直在页脚）。
   风格库与动效已从顶栏挪进一级分类栏（.cat-chips--top 末尾那两枚，与分类胶囊同样式）：它们和 10 个分类
   是同一类东西——「换一片内容看」，放在分类栏里比塞进顶栏更贴合读者找它们的地方；顶栏留给
   「我是谁 / 我存了什么 / 这站最近改了什么 / 怎么帮作者」这四件事。
   于是中文 4 项、英文 5 项。挪走后的可达性由页脚兜底（页脚「更多」栏本来就有这两个入口，
   check.mjs 有一条守卫盯着全站每一页的页脚都带它俩）。
   引导入口（/start.html）不进导航：首页 h1 下的那枚胶囊已经指向它，同一个屏上放两个入口
   只是重复（英文侧更糟，导航项与胶囊同名同链接，胶囊还光秃秃没有说明）。所以两种语言都只有
   首屏胶囊一条入口，导航里连 start.html 的影子都不留（check.mjs 有一条守卫钉死这件事）。 */
function navPrimaryInner(base, cur, termsLabel, catLabel, locale) {
  const item = (href, label, key) => '<a class="nav-primary-item' + (cur === key ? ' is-current' : '') + '" href="' + base + href + '"' + (cur === key ? ' aria-current="page"' : '') + '>' + label + '</a>';
  const homeLabel = termsLabel + (catLabel ? ' <em class="nav-cat">' + catLabel + '</em>' : '');
  if (locale === 'en') {
    const et = ui('en');
    return item('en/index.html', homeLabel, 'home')
      + item('en/favorites.html', et.navFav, 'fav')
      + item('en/changelog.html', et.navLog, 'log')
      + item('en/about.html', et.aboutNav, 'about')
      + item('en/support.html', et.supportNav, 'support');
  }
  return item('index.html', homeLabel, 'home')
    + item('favorites.html', '收藏', 'fav')
    + item('changelog.html', '更新日志', 'log')
    // 支持页排在最后：它是「读完、逛完，愿意再帮一把」才点的落点
    + item('support.html', '支持作者', 'support');
}

/* 语言菜单的两个落点：「另一种语言的本页对应页」，两个方向都优先用本页 build 期算好的 opts.altPath
   （词条页给 /en/t/<slug>.html 或 /t/<slug>.html，首页给 /en/index.html 或 '/'）。
   altPath 为空 = 另一种语言还没有这一页：中文→英文兜底回英文首页、英文→中文兜底回中文首页，
   渲染一条死链比落回首页更糟。没有 altPath 的中文页（分类/all/search/收藏）因此逐字节不变。
   相对化只在这里做一次：base 是「本页目录 → 站点根」的前缀（/t/ 页 ../、/en/t/ 页 ../../），
   altPath 是站点根相对路径，去掉开头的 / 再拼 base —— 中英两侧的出站前缀差由 base 自己吸收。 */
function langMenuHrefs(opts, locale) {
  const alt = String(opts.altPath || '');
  const other = alt.replace(/^\//, '');   // '/' 与 '' 都归到空串，下面各自兜底
  if (locale !== 'en') return { zh: opts.base + 'index.html', en: opts.base + (other || 'en/index.html') };
  const self = String(opts.path || '/en/index.html').replace(/^\//, '');
  return { zh: opts.base + (other || 'index.html'), en: opts.base + self };
}

/* 语言菜单的 HTML：三条渲染路径（layoutNav、中文词条页的顶栏、中文首页的顶栏）共用这一份，
   落点全部交给 langMenuHrefs。三处曾各写一遍 href，只有英文侧接了 altPath，
   于是英文页点「简体中文」回得了本页、中文词条页点 English 却一直掉回英文首页。 */
function langMenuHtml(opts, locale) {
  const en = locale === 'en';
  const lang = langMenuHrefs(opts, locale);
  return '<div class="nav-lang-menu">'
    + '<a href="' + lang.zh + '"' + (en ? '' : ' aria-current="true"') + '>简体中文</a>'
    + '<a href="' + lang.en + '" hreflang="en"' + (en ? ' aria-current="true"' : '') + '>English</a>'
    + '</div>';
}

/* 顶栏仓库胶囊：GitHub 图标 + 「开源」+ 星形 + 数字（星数 > 0 才出后两项）。
   三条导航渲染路径共用这一处。可见文字极少，所以可访问名用 aria-label 写全——这也正是窄屏
   只剩图标时唯一还留着的名字（CSS 只藏 .repo-pill__label，标签本身不动）。aria-label 以可见的
   「开源」开头，WCAG 2.5.3 的 label-in-name 才成立。data-tip 给视觉提示，与 aria-label 不重复造名字。 */
function repoPill(t, locale) {
  const en = locale === 'en';
  const name = t.repoPill + (en ? ': ' : '：') + t.footRepo
    + (REPO_STARS > 0 ? (en ? ', ' : '，') + t.repoStars + ' ' + REPO_STARS : '');
  return '<a class="repo-pill" href="' + REPO_URL + '" target="_blank" rel="noopener"'
    + ' aria-label="' + esc(name) + '" data-tip="' + esc(t.footRepo) + '">'
    + '<svg class="i-github" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><use href="#i-github"/></svg>'
    + '<span class="repo-pill__label" aria-hidden="true">' + t.repoPill + '</span>'
    + (REPO_STARS > 0
      ? '<span class="repo-pill__star" aria-hidden="true">★</span><span class="repo-pill__count" aria-hidden="true">' + REPO_STARS + '</span>'
      : '')
    + '</a>';
}

function layoutNav(opts, t, locale) {
  const en = locale === 'en';
  // 当前页高亮：由 path 推导，避免每个页面调用处都要传 nav。英文页先去 en/ 前缀再比，
  // 否则 /en/favorites.html 永远匹配不上「收藏」那一项
  const p = String(opts.path || '/');
  const rel = en ? p.replace(/^\/en(?=\/)/, '') : p;
  // 语言菜单与导航高亮都从本页 path 推：cur 是「导航第几项亮」，不是 opts.current（那是分类名）。
  // 英文站现在也有 about / support 两个落点，这两页要亮自己那一项，而不是一律亮首项；
  // F 档补了 en/motion.html 与 en/changelog.html，后者同样亮自己那一项。
  // 中文侧 changelog 也亮自己那一项。start 两页仍在表里、但导航已无对应项（引导入口只有首屏胶囊）：
  // 留着 'start' 才不会有任何一项被点亮——抹掉它就落到兜底的 home 上，把「术语词典」点亮，
  // 读者会以为自己站在词典首页。风格库/动效两族同理：它们已从顶栏挪进一级分类栏，留在表里就是
  // 「站在这一族页面上，顶栏不点亮任何一项」，而不是假装站在词典首页。
  const navKey = en
    ? { '/favorites.html': 'fav', '/motion.html': 'motion', '/changelog.html': 'log', '/about.html': 'about', '/start.html': 'start', '/support.html': 'support' }
    : { '/favorites.html': 'fav', '/changelog.html': 'log', '/start.html': 'start', '/support.html': 'support' };
  const cur = navKey[rel] || (rel.indexOf('/styles/') === 0 ? 'styles' : (rel.indexOf('/motion/') === 0 ? 'motion' : 'home'));
  const home = en ? 'en/index.html' : 'index.html';
  return '<a class="skip" href="#main">' + t.skip + '</a>\n'
    + '<header class="nav">'
    + '<div class="nav-left">'
    + '<a class="vh-logo" href="' + opts.base + home + '" aria-label="' + (en ? t.brand : SITE_NAME) + '">' + LOGO_MARK
    + '<span class="vh-logo-stage"><span class="vh-word vh-word-brand" translate="no">Vibe</span><span class="vh-word vh-word-tagline">' + t.brandTag + '</span></span></a>'
    + '<nav class="nav-primary" aria-label="' + t.navAria + '">'
    + navPrimaryInner(opts.base, cur, t.navTerms, opts.current ? catName(opts.current, locale) : '', locale)
    + '</nav></div>'
    + '<div class="nav-right">'
    + '<div class="nav-search navsearch"><div class="search-box"><span class="search-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg></span>'
    + '<input id="navSearch" type="search" placeholder="' + esc(t.searchPh) + '" autocomplete="off" aria-label="' + esc(t.searchAria) + '" aria-expanded="false" aria-controls="navSearchList" role="combobox"></div>'
    + '<ul id="navSearchList" class="suggest" role="listbox" hidden></ul></div>'
    + repoPill(t, locale)
    + '<div class="nav-language"><details class="nav-lang-dd"><summary class="nav-lang" aria-label="' + t.langSwitch + '">' + (en ? 'English' : '简体中文') + '<i aria-hidden="true">▾</i></summary>'
    + langMenuHtml(opts, locale) + '</details></div>'
    + accentMenu(t, locale)
    + '<button type="button" class="nav-circle" data-theme-toggle aria-pressed="false" aria-label="' + t.theme + '" data-tip="' + t.theme + '">' + ICONS.moon + ICONS.sun + '</button>'
    + '</div></header>\n';
}

function layoutTotop(t) {
  return '<button type="button" class="totop" data-to-top aria-label="' + t.toTop + '" hidden>' + ICONS.top + '</button>';
}

/* 主区：只有一条路径。`opts.side` 那条「左栏 + .shell 外壳」的分支从来没有被任何页面打开过
   （side: true 在全部产物里出现 0 次），连它的 CSS 一起删掉了——留着只会让人以为侧栏存在。 */
function layoutMain(opts) {
  return '<main id="main" data-base="' + opts.base + '"' + (opts.wide ? ' class="wide"' : '') + '>\n' + opts.body + '\n</main>' + (opts.extra || '') + '\n';
}

/* 页脚：三栏（品牌 / 分类 / 更多）+ 底行（最后更新 / GitHub）。
   全部数字来自构建数据，不写死：分类条数与词条总数取 terms、风格取 styles/*.json、
   动效取 MOTION_GROUPS、「最后更新」取全站词条 updated 的最大值（不是构建时间）。
   英文页同理只留落点：分类栏指向 10 个英文分类页，更多栏只列真有英文页的项
   （风格库 / 动效 / 更新日志 / RSS 只在中文站存在，英文页脚不渲染；起步路线 / 关于 / 支持
   已有英文散文页，按中文页脚的先后顺序补齐——中文侧「关于本站」「支持作者」本来就在「更多」栏，
   主导航保持「全部词条 + 收藏」的浏览型入口，不把说明页塞进主导航）。 */
function footHtml(base, locale) {
  if (locale === 'en') {
    const t = ui('en');
    const cats = EN_CATS.map((c) => '<li><a href="' + base + 'en/' + c.slug + '/index.html">' + esc(c.name) + '<span>' + c.list.length + '</span></a></li>').join('');
    const enMore = [
      [t.startNav, base + 'en/start.html', ''],
      [t.allByCat, base + 'en/all.html', ''],
      [t.searchTitle, base + 'en/search.html', ''],
      [t.navFav, base + 'en/favorites.html', ''],
      // 风格库跟中文页脚同一格位置（收藏之后）：英文站真的产出了 en/styles/ 才渲染这一行，
      // 否则留一个 404 的死链比少一个入口更糟
      ...(STYLE_COUNT ? [[t.navStyles, base + 'en/styles/index.html', String(STYLE_COUNT)]] : []),
      // 动效 / 更新日志 / RSS 与中文页脚同一格顺序：有了英文页才渲染，全部落在真实的英文产物上
      [t.navMotion, base + 'en/motion.html', String(MOTION_EN_COUNT)],
      [t.aboutNav, base + 'en/about.html', ''],
      [t.supportNav, base + 'en/support.html', ''],
      [t.navLog, base + 'en/changelog.html', ''],
      [t.rssFeed, base + 'en/rss.xml', ''],
      [t.sitemap, base + 'sitemap.xml', ''],
    ].map(([label, href, n]) => '<li><a href="' + href + '">' + esc(label) + (n ? '<span>' + n + '</span>' : '') + '</a></li>').join('');
    return '<footer class="foot">'
      + '<div class="foot__inner">'
      + '<div class="foot__col foot__col--brand">'
      + '<p class="foot__brand">' + t.brand + '</p>'
      + '<p class="foot__lede">' + EN_COUNT + ' AI and development terms, explained in plain English</p>'
      + '</div>'
      + '<nav class="foot__col" aria-label="' + t.footCats + '">'
      + '<p class="foot__title">' + t.footCats + '</p><ul class="foot__list foot__list--cats">' + cats + '</ul></nav>'
      + '<nav class="foot__col" aria-label="' + t.footMore + '">'
      + '<p class="foot__title">' + t.footMore + '</p><ul class="foot__list">' + enMore + '</ul></nav>'
      + '</div>'
      + '<div class="foot__bottom">'
      + '<p class="foot__updated">' + t.footUpdated + '<time datetime="' + LAST_UPDATED + '">' + LAST_UPDATED + '</time></p>'
      + '</div></footer>\n';
  }
  const cats = CAT_COUNTS.map((c) => '<li><a href="' + base + c.slug + '/index.html">' + esc(c.name) + '<span>' + c.count + '</span></a></li>').join('');
  const more = [
    ['从这里开始', base + 'start.html', ''],
    ['全部词条', base + 'index.html', ''],
    ['搜索', base + 'search.html', ''],
    ['收藏', base + 'favorites.html', ''],
    ['风格库', base + 'styles/index.html', String(STYLE_COUNT)],
    ['动效', base + 'motion/index.html', String(MOTION_GROUPS.reduce((n, g) => n + g.items.length, 0))],
    ['关于本站', base + 'about.html', ''],
    ['支持作者', base + 'support.html', ''],
    ['更新日志', base + 'changelog.html', ''],
    ['RSS 订阅', base + 'rss.xml', ''],
    ['站点地图', base + 'sitemap.xml', ''],
  ].map(([label, href, n]) => '<li><a href="' + href + '">' + esc(label) + (n ? '<span>' + n + '</span>' : '') + '</a></li>').join('');
  return '<footer class="foot">'
    + '<div class="foot__inner">'
    + '<div class="foot__col foot__col--brand">'
    + '<p class="foot__brand">' + SITE_NAME + '</p>'
    + '<p class="foot__lede">' + TOTAL_COUNT + ' 条 AI 与开发术语的中文说明书</p>'
    + '</div>'
    + '<nav class="foot__col" aria-label="' + UI_STRINGS.zh.footCats + '">'
    + '<p class="foot__title">' + UI_STRINGS.zh.footCats + '</p><ul class="foot__list foot__list--cats">' + cats + '</ul></nav>'
    + '<nav class="foot__col" aria-label="' + UI_STRINGS.zh.footMore + '">'
    + '<p class="foot__title">' + UI_STRINGS.zh.footMore + '</p><ul class="foot__list">' + more + '</ul></nav>'
    + '</div>'
    + '<div class="foot__bottom">'
    // 显示格式故意保持 ISO（YYYY-MM-DD）：对一部技术词典，2026-12-03 不会读错，
    // 换成「2026年12月3日」反而把可读性绑到语言区域上；机器可读的那一份交给 datetime 属性。
    + '<p class="foot__updated">' + UI_STRINGS.zh.footUpdated + '<time datetime="' + LAST_UPDATED + '">' + LAST_UPDATED + '</time></p>'
    + '</div></footer>\n';
}

function layoutFoot(opts, locale) {
  return footHtml(opts.base, locale)
    + '<script type="module" src="' + assetUrl(opts.base, 'src/main.js') + '"></script>\n'
    + '</body>\n</html>\n';
}

/* 迷你界面：纯 HTML + CSS 画，每个步骤一份状态。全部静态输出，断网可读、爬虫可抓。 */
function mockHead(m, inner) {
  return '<div class="mock mock--' + esc(m.kind) + '" aria-hidden="true">'
    + '<div class="mock__bar"><span class="mock__dot"></span><span class="mock__url">' + esc(m.title || 'example.com') + '</span></div>'
    + '<div class="mock__body">' + inner + '</div></div>';
}

function mockForm(m, i, hl) {
  const st = (m.states && m.states[i]) || {};
  const fields = (m.fields || []).map((f, k) => {
    const isInput = f.value === undefined || f.value === null || f.value === '';
    return '<label class="mock__field">'
      + '<span class="mock__label">' + esc(f.label) + '</span>'
      + (isInput
        ? '<input class="mock__input" type="text" value="' + esc(f.placeholder || '') + '" data-ui-field="' + k + '" aria-label="' + esc(f.label) + '">'
        : '<span class="mock__value">' + esc(f.value) + '</span>')
      + '</label>';
  }).join('');
  const cls = 'mock__btn' + (st.status ? ' mock__btn--' + st.status : '') + (hl.has('save-button') ? ' is-hl' : '');
  const label = st.button || m.button || '保存';
  return mockHead(m, '<div class="ui" data-ui>'
    + fields
    + '<div class="mock__actions"><button type="button" class="' + cls + '" data-ui-save>' + esc(label) + '</button>'
    + '<button type="button" class="mock__btn mock__btn--ghost" data-ui-reset hidden>重来一次</button></div>'
    + '<p class="mock__hint" data-ui-status>点一下按钮，看状态怎么变</p>'
    + '<ol class="ui__log" data-ui-log aria-live="polite"></ol>'
    + '</div>');
}

function mockSequence(m, i) {
  const actors = m.actors || [];
  const rows = (m.messages || []).map((msg, j) => {
    const on = j <= i;
    const now = j === i;
    const dir = msg.dir === 'back' ? '←' : '→';
    const from = actors[msg.dir === 'back' ? msg.to : msg.from];
    const to = actors[msg.dir === 'back' ? msg.from : msg.to];
    return '<li><button type="button" class="seq__row' + (on ? ' is-on' : '') + (now ? ' is-hl' : '') + '" data-seq-row>'
      + '<span class="seq__who">' + esc(from) + '</span>'
      + '<span class="seq__arrow" data-dir="' + (msg.dir === 'back' ? 'back' : 'fwd') + '">' + dir + '</span>'
      + '<span class="seq__who">' + esc(to) + '</span>'
      + '<span class="seq__label">' + esc(msg.label) + '</span></button></li>';
  }).join('');
  const head = '<div class="seq__actors">' + actors.map((a) => '<span>' + esc(a) + '</span>').join('') + '</div>';
  return mockHead(m, head + '<ol class="seq__rows">' + rows + '</ol>');
}

function mockCode(m, i) {
  const pane = (side) => {
    const p = m[side] || {};
    const lines = (p.code || '').split('\n').map((line, n) => {
      const hot = (p.highlight || []).includes(n + 1) && side === (m.stepSide && m.stepSide[i] || 'right');
      return '<span class="cmp__line' + (hot ? ' is-hl' : '') + '">' + esc(line || ' ') + '</span>';
    }).join('');
    return '<figure class="cmp__pane"><figcaption>' + esc(p.label || side) + '</figcaption><pre class="cmp__code">' + lines + '</pre></figure>';
  };
  return mockHead({ kind: 'code-compare', title: m.title }, '<div class="cmp">' + pane('left') + pane('right') + '</div>');
}

function mockTree(m, i) {
  const nodes = (m.nodes || []).map((n) => {
    const active = (n.step || 1) <= i + 1;
    const hot = (n.hot && n.hot === i + 1);
    return '<li class="tree__row tree__row--' + esc(n.state || 'same') + (active ? ' is-on' : '') + (hot ? ' is-hl' : '') + '"'
      + ' style="padding-left:' + ((n.depth || 0) * 18) + 'px">'
      + '<span class="tree__mark">' + (n.state === 'add' ? '+' : n.state === 'del' ? '−' : '·') + '</span>'
      + '<span class="tree__label">' + esc(n.label) + '</span>'
      + (n.note ? '<span class="tree__note">' + esc(n.note) + '</span>' : '') + '</li>';
  }).join('');
  return mockHead({ kind: 'tree-diff', title: m.title }, '<ul class="tree__list">' + nodes + '</ul>');
}

function mockTimeline(m, i) {
  const items = (m.points || []).map((p, j) => {
    const on = j <= i;
    const now = j === i;
    return '<li><button type="button" class="tl__row' + (on ? ' is-on' : '') + (now ? ' is-hl' : '') + '" data-tl-row>'
      + '<span class="tl__at">' + esc(p.at || '') + '</span>'
      + '<span class="tl__dot"></span>'
      + '<span class="tl__label">' + esc(p.label) + '</span></button></li>';
  }).join('');
  return mockHead({ kind: 'timeline', title: m.title }, '<ol class="tl">' + items + '</ol>');
}

function mockTable(m, i) {
  const head = '<thead><tr>' + (m.head || []).map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead>';
  const rows = (m.rows || []).map((r, j) => {
    const hot = (m.highlightRow === j) || ((m.stepRows || [])[i] === j);
    return '<tr' + (hot ? ' class="is-hl"' : '') + ' data-tb-row>' + r.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>';
  }).join('');
  return mockHead({ kind: 'table', title: m.title }, '<table class="mk-table">' + head + '<tbody>' + rows + '</tbody></table>');
}

/* 定制演示：多栏对比。一栏一个取值，差异靠视觉直接看出来。
   形态 body：text（文字段落）/ box（方块宽度）/ bar（条形长度）/ swatch（色块） */
function mockCompare(m, i) {
  const cur = (m.currentByStep || [])[i];
  const body = m.body || 'text';
  const cols = (m.columns || []).map((c, j) => {
    const st = c.style || {};
    const css = Object.keys(st).map((k) => k.replace(/[A-Z]/g, (x) => '-' + x.toLowerCase()) + ':' + st[k]).join(';');
    let inner = '';
    if (body === 'text') {
      inner = (m.text || []).map((p) => '<p>' + esc(p) + '</p>').join('');
      inner = '<div class="cmp2__canvas" style="' + css + '">' + inner + '</div>';
    } else if (body === 'box') {
      inner = '<div class="cmp2__track"><span class="cmp2__box" style="' + css + '"></span></div>';
    } else if (body === 'bar') {
      inner = '<div class="cmp2__track"><span class="cmp2__bar" style="' + css + '"></span></div>'
        + (c.value ? '<span class="cmp2__val">' + esc(c.value) + '</span>' : '');
    } else {
      inner = '<span class="cmp2__swatch" style="' + css + '"></span>';
    }
    return '<button type="button" class="cmp2__col' + (j === cur ? ' is-hl' : '') + '" data-cmp-focus>'
      + '<figcaption>' + esc(c.label) + '</figcaption>'
      + inner
      + (c.note ? '<p class="cmp2__note">' + esc(c.note) + '</p>' : '') + '</button>';
  }).join('');
  const tip = m.tips ? '<p class="cmp2__tip">' + esc(m.tips[i] || m.tips[0]) + '</p>' : '';
  return mockHead({ kind: 'compare', title: m.title }, '<div class="cmp2 cmp2--' + body + '">' + cols + '</div>' + tip);
}
/* 定制演示：样式权重。输的规则被划掉，赢的那条高亮，下方给出最终计算值。 */
function mockSpec(m, i) {
  const rows = (m.rules || []).map((r, j) => {
    const win = r.winner;
    const now = j === (m.currentByStep || [])[i];
    return '<li class="spec__row' + (win ? ' is-win' : ' is-lose') + (now ? ' is-hl' : '') + '">'
      + '<span class="spec__sel">' + esc(r.selector) + '</span>'
      + '<span class="spec__decl">' + esc(r.prop) + ': ' + esc(r.value) + '</span>'
      + '<span class="spec__mark">' + (win ? '生效' : '被覆盖') + '</span></li>';
  }).join('');
  const result = m.result ? '<p class="spec__result">最终计算值：<b>' + esc(m.result) + '</b></p>' : '';
  return mockHead({ kind: 'spec', title: m.title }, '<ul class="spec">' + rows + '</ul>' + result);
}

/* 定制演示：作用域存活。左框是外层函数，右框是返回后被保留的变量。 */
function mockScope(m, i) {
  const left = (m.left || []).map((v) => '<div class="scope__var">' + esc(v) + '</div>').join('');
  const right = (m.right || []).map((v) => '<div class="scope__var scope__var--live">' + esc(v) + '</div>').join('');
  const cur = (m.currentByStep || [])[i];
  const l = '<figure class="scope__pane' + (cur === 0 ? ' is-hl' : '') + '"><figcaption>' + esc(m.leftLabel || '外层函数执行时') + '</figcaption>' + left + '</figure>';
  const r = '<figure class="scope__pane' + (cur === 1 ? ' is-hl' : '') + '"><figcaption>' + esc(m.rightLabel || '外层返回之后') + '</figcaption>' + right + '</figure>';
  const note = m.notes ? '<p class="scope__note">' + esc(m.notes[i] || m.notes[0]) + '</p>' : '';
  return mockHead({ kind: 'scope', title: m.title }, '<div class="scope">' + l + '<div class="scope__arrow" aria-hidden="true">→</div>' + r + '</div>' + note);
}

/* 并排面板：把一条流程摊成几栏（前端 / API / 后端 / 数据库），当前步那一格高亮。
   数据格式：{ kind:'panels', columns:[{ title, note, items:[{text, step}] }] } */
function mockPanels(m, i) {
  const currentStep = i + 1;
  const columns = (m.columns || []).map((col) => {
    const items = (col.items || []).map((item) => {
      const done = item.step < currentStep;
      const now = item.step === currentStep;
      const className = 'panel__item' + (done ? ' is-done' : '') + (now ? ' is-now' : '');
      return '<li class="' + className + '">' + esc(item.text) + '</li>';
    }).join('');
    return '<button type="button" class="panel__col" data-panel-focus><h3 class="panel__title">' + esc(col.title) + '</h3>'
      + (col.note ? '<p class="panel__note">' + esc(col.note) + '</p>' : '')
      + '<ul class="panel__items">' + items + '</ul></button>';
  }).join('');
  return mockHead({ kind: 'panels', title: m.title }, '<div class="panels panels--' + (m.columns || []).length + '">' + columns + '</div>');
}

/* 应用型演示：浏览器窗口 + 真实控件（输入、按钮、表格、状态条）。 */
function mockBrowser(m, i) {
  const st = (m.states && m.states[i]) || {};
  const rows = (m.rows || []).map((r, k) => '<tr' + (k === (m.rowByStep || [])[i] ? ' class="is-hl"' : '') + '>'
    + r.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('');
  const table = rows
    ? '<table class="app__table"><thead><tr>' + (m.head || []).map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table>'
    : '';
  const field = m.field
    ? '<label class="app__field"><span>' + esc(m.field.label || '') + '</span>'
      + '<input class="mock__input" type="text" value="' + esc(m.field.value || '') + '" aria-label="' + esc(m.field.label || '') + '"></label>'
    : '';
  const actions = (m.actions || []).map((a, k) => '<button type="button" class="app__btn' + (a.primary ? ' app__btn--primary' : '') + '"'
    + (k === 0 ? ' data-app-action' : '') + '>' + esc(a.label) + '</button>').join('');
  return mockHead({ kind: 'browser', title: m.title },
    '<div class="app" data-app>'
    + '<div class="app__bar"><span class="app__dots"><i></i><i></i><i></i></span>'
    + '<span class="app__url">' + esc(m.url || 'app.example.com') + '</span></div>'
    + '<div class="app__body">'
    + (m.title2 ? '<h4 class="app__h">' + esc(m.title2) + '</h4>' : '')
    + (field || '') + table + (actions ? '<div class="app__actions">' + actions + '</div>' : '')
    + '<p class="app__status" data-app-status>' + esc(st.hint || m.hint || '点一下按钮试试') + '</p>'
    + '</div></div>');
}

/* 网络型演示：请求行 + 发送按钮 + 响应块，点发送后逐段出现。 */
function mockNetwork(m, i) {
  const headers = (m.requestHeaders || []).map((h) => '<li>' + esc(h) + '</li>').join('');
  return mockHead({ kind: 'network', title: m.title },
    '<div class="net" data-net>'
    + '<div class="net__row"><span class="net__method">' + esc(m.method || 'GET') + '</span>'
    + '<span class="net__path">' + esc(m.path || '/api') + '</span>'
    + '<button type="button" class="app__btn app__btn--primary" data-net-send>发送请求</button></div>'
    + (headers ? '<ul class="net__headers">' + headers + '</ul>' : '')
    + '<div class="net__resp" hidden><div class="net__status">' + esc(m.status || '200 OK') + '</div>'
    + '<pre class="net__body">' + esc(m.response || '{}') + '</pre>'
    + '<p class="net__note">' + esc(m.note || '') + '</p></div>'
    + '</div>');
}

/* 流水线型演示：阶段按钮 + 运行面板 + 逐行日志。 */
function mockPipeline(m, i) {
  const stages = (m.stages || []).map((s, k) => '<button type="button" class="pipe__stage' + (k === 0 ? ' is-on' : '') + '" data-pipe-stage="' + k + '">'
    + '<b>' + esc(s.label) + '</b><span>' + esc(s.detail || '') + '</span></button>').join('');
  const logs = (m.log || []).map((line) => '<li>' + esc(line) + '</li>').join('');
  return mockHead({ kind: 'pipeline', title: m.title },
    '<div class="pipe" data-pipe>'
    + '<div class="pipe__stages">' + stages + '</div>'
    + '<div class="pipe__panel"><div class="pipe__head"><span class="pipe__dot"></span>'
    + '<span class="pipe__name">' + esc(m.panelTitle || '流水线输出') + '</span>'
    + '<button type="button" class="app__btn app__btn--primary" data-pipe-run>运行</button></div>'
    + '<ol class="pipe__log" data-pipe-log>' + logs + '</ol>'
    + '<p class="pipe__result" data-pipe-result>' + esc(m.result || '') + '</p></div>'
    + '</div>');
}

/* 并排窗口型演示：2–3 个小应用窗口，点哪个聚焦哪个。用于「改前 / 改后」类对比。 */
function mockDuo(m, i) {
  const panes = (m.panes || []).map((pane, k) => {
    const rows = (pane.rows || []).map((r) => '<tr>' + r.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('');
    const table = rows ? '<table class="app__table">' + (pane.head ? '<thead><tr>' + pane.head.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead>' : '') + '<tbody>' + rows + '</tbody></table>' : '';
    const lines = (pane.lines || []).map((line) => '<li>' + esc(line) + '</li>').join('');
    const list = lines ? '<ul class="duo__lines">' + lines + '</ul>' : '';
    return '<button type="button" class="duo__pane' + (pane.tone ? ' duo__pane--' + pane.tone : '') + '" data-duo-focus>'
      + '<span class="duo__bar"><i></i><i></i><i></i><b>' + esc(pane.title || '') + '</b></span>'
      + '<span class="duo__body">' + table + list
      + (pane.note ? '<span class="duo__note">' + esc(pane.note) + '</span>' : '') + '</span></button>';
  }).join('');
  return mockHead({ kind: 'duo', title: m.title }, '<div class="duo" data-duo>' + panes + '</div>');
}

/* 多窗口协作型演示：3–4 个角色窗口并排，每个带状态胶囊。 */
function mockWorkspace(m, i) {
  const panes = (m.panes || []).map((pane) => {
    const lines = (pane.lines || []).map((line) => '<li>' + esc(line) + '</li>').join('');
    return '<button type="button" class="ws__pane" data-ws-focus>'
      + '<span class="ws__head"><b>' + esc(pane.title) + '</b>'
      + (pane.status ? '<em class="ws__pill">' + esc(pane.status) + '</em>' : '') + '</span>'
      + '<ul class="ws__lines">' + lines + '</ul></button>';
  }).join('');
  return mockHead({ kind: 'workspace', title: m.title }, '<div class="ws" data-ws>' + panes + '</div>');
}

function mockPanel(t, step, i) {
  const m = t.flow.mock;
  if (!m) return '';
  const hl = new Set(step.highlight || []);
  if (m.kind === 'duo') return mockDuo(m, i);
  if (m.kind === 'workspace') return mockWorkspace(m, i);
  if (m.kind === 'pipeline') return mockPipeline(m, i);
  if (m.kind === 'browser') return mockBrowser(m, i);
  if (m.kind === 'network') return mockNetwork(m, i);
  if (m.kind === 'panels') return mockPanels(m, i);
  if (m.kind === 'compare' || m.kind === 'spacing') return mockCompare(m, i);
  if (m.kind === 'spec') return mockSpec(m, i);
  if (m.kind === 'scope') return mockScope(m, i);
  if (m.kind === 'sequence') return mockSequence(m, i);
  if (m.kind === 'code-compare') return mockCode(m, i);
  if (m.kind === 'tree-diff') return mockTree(m, i);
  if (m.kind === 'timeline') return mockTimeline(m, i);
  if (m.kind === 'table') return mockTable(m, i);
  return mockForm(m, i, hl);
}
function quizBlock(t) {
  const opts = t.quiz.options.map((o, i) => {
    const letter = 'ABC'[i] || String(i + 1);
    return '<li><button type="button" class="quiz__opt" data-i="' + i + '">'
      + '<span class="quiz__letter">' + letter + '</span><span>' + esc(o) + '</span></button></li>';
  }).join('');
  return '<div class="quizcard"><span class="quizcard__label">选择题 · 选择一个你认为最合适的答案</span>'
    + '<p class="quiz__q">' + esc(t.quiz.question) + '</p>'
    + '<ol class="quiz__opts" data-answer="' + t.quiz.answer + '">' + opts + '</ol>'
    + '<p class="quiz__explain" hidden>正确选项：' + (t.quiz.answer + 1) + ' · ' + esc(t.quiz.explain) + '</p>'
    + '<button type="button" class="btn btn--ghost" data-quiz-reset hidden>重做</button></div>';
}

function promptBlock(t) {
  const one = (label, text, key) => '<div class="prompt"><div class="prompt__head"><b>' + label + '</b>'
    + '<button type="button" class="btn btn--sm" data-copy="' + key + '">复制</button></div>'
    + '<p class="prompt__text" data-copy-src="' + key + '">' + esc(text) + '</p></div>';
  return '<section class="block card-block" id="prompts"><h2>给 AI 的提示词</h2>'
    + one('口语版（先描述现象）', t.prompts.vague, 'vague')
    + one('精准版（做什么 / 边界 / 验收）', t.prompts.precise, 'precise') + '</section>';
}

/* 要点内联演示：把一个要点和一小块可视化证据并排放，避免只有文字。
   支持四种极简形态：chips（标签组）、buttons（按钮态）、bars（条形对比）、code（一行代码）。 */
/* 从要点正文里已经写出的事实推导一块内联演示：
   有数字对比就画条形，有一串并列项就摆标签，有代码片段就给一行等宽。
   只重排作者已经写下的事实，不新造数据。 */
function deriveDemo(point) {
  const body = String(point.body || '');

  const numbers = [...body.matchAll(/([0-9]+(?:\.[0-9]+)?)\s*(秒|ms|毫秒|KB|MB|GB|px|%|倍|条|个|行|次|天|小时|分钟|周)/g)];
  if (numbers.length >= 2) {
    const values = numbers.slice(0, 3).map((match) => ({ value: parseFloat(match[1]), unit: match[2] }));
    const max = Math.max(...values.map((item) => item.value));
    const items = values.map((item) => {
      const ratio = max === 0 ? 0 : Math.round((item.value / max) * 100);
      return { label: item.value + item.unit, width: Math.max(6, ratio) + '%', value: item.value + item.unit };
    });
    return { kind: 'bars', items };
  }

  const chunks = body
    .split(/[。；：，、]/)
    .map((part) => part.replace(/^[\s「」“”（）()]+|[\s「」“”（）()]+$/g, ''))
    .filter((part) => part.length >= 2 && part.length <= 12);
  if (chunks.length >= 2) {
    return { kind: 'chips', items: chunks.slice(0, 4) };
  }

  const inline = body.match(/`([^`]{2,40})`/);
  if (inline) return { kind: 'code', text: inline[1] };

  // 没有数字也没有并列项时，退化成「关键句强调条」：只把原文里的第一个分句提出来，不编内容
  const firstClause = body.split(/[。；，]/)[0].trim();
  if (firstClause.length >= 6) return { kind: 'quote', text: firstClause };

  return null;
}

function pointDemo(demo) {
  if (!demo) return '';
  demo = demo || {};
  if (demo.kind === 'chips') {
    const chips = (demo.items || []).map((item) => '<span class="chip">' + esc(item) + '</span>').join('');
    return '<div class="pdemo pdemo--chips">' + chips + '</div>';
  }
  if (demo.kind === 'buttons') {
    const buttons = (demo.items || []).map((item) => '<span class="pdemo__btn">' + esc(item) + '</span>').join('');
    return '<div class="pdemo pdemo--buttons">' + buttons + '</div>';
  }
  if (demo.kind === 'bars') {
    const bars = (demo.items || []).map((item) => {
      return '<span class="pdemo__bar"><b>' + esc(item.label) + '</b>'
        + '<span class="pdemo__track"><span style="width:' + esc(item.width) + '"></span></span>'
        + '<em>' + esc(item.value) + '</em></span>';
    }).join('');
    return '<div class="pdemo pdemo--bars">' + bars + '</div>';
  }
  if (demo.kind === 'quote') {
    return '<div class="pdemo pdemo--quote">' + esc(demo.text || '') + '</div>';
  }
  return '<div class="pdemo pdemo--code"><code>' + esc(demo.text || '') + '</code></div>';
}

function termPageMeta(t, all, base) {
  const index = all.findIndex((x) => x.slug === t.slug);
  const prev = all[index - 1];
  const next = all[index + 1];
  const catName = CATEGORY_NAMES[t.category] || t.category;
  const title = t.zh + '（' + t.en + '）是什么｜' + catName + ' · ' + SITE_NAME;
  const desc = t.definition.slice(0, 100);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: SITE + '/' },
          { '@type': 'ListItem', position: 2, name: catName, item: SITE + '/' + t.category + '/' },
          { '@type': 'ListItem', position: 3, name: t.zh + ' ' + t.en, item: SITE + '/t/' + t.slug + '.html' },
        ],
      },
      {
        '@type': 'DefinedTerm',
        name: t.zh,
        alternateName: t.en,
        description: t.definition,
        inDefinedTermSet: { '@type': 'DefinedTermSet', name: SITE_NAME, url: SITE + '/' + t.category + '/' },
        url: SITE + '/t/' + t.slug + '.html',
      },
    ],
  };
  const preLinks = (t.prerequisites || []).map((slug) => {
    const found = all.find((x) => x.slug === slug);
    return '<a class="c-ref c-link" href="' + base + 't/' + slug + '.html">' + esc(found ? found.zh : slug) + ' <b>' + esc(found ? found.en : '') + '</b></a>';
  }).join('');
  const aliasChips = (t.aliases || []).map((alias) => '<em>' + esc(alias) + '</em>').join('');
  // 叫法说明：以 aliasNotes 的键为准，而不是以 aliases 为准。
  // 理由是这里的说明有两种价值：同义的叫法（「变基」之于 rebase），
  // 以及「根本不是别名、但读者会问到它」的边界（「部分应用」之于柯里化、「关系数据库」之于 PostgreSQL）。
  // 后者恰恰是词典最该回答的，过滤掉就没了。
  const aliasNotesHtml = Object.keys(t.aliasNotes || {})
    .filter((name) => typeof t.aliasNotes[name] === 'string' && t.aliasNotes[name].trim())
    .map((name) => '<div class="alias-notes__row"><dt>' + esc(name) + '</dt><dd>' + esc(t.aliasNotes[name]) + '</dd></div>')
    .join('');
  // 模糊版要点列表：取既有三条要点中的前两条戒条（不新造内容）
  const avoidItems = (t.points || []).slice(0, 2).map((p) => '<li>' + esc(p.body) + '</li>').join('');
  return { prev, next, catName, title, desc, ld, preLinks, aliasChips, aliasNotesHtml, avoidItems };
}

function termPageFlow(t, base) {
  // 流程站点概览：N 站横排（≤4 站带箭头分隔，>4 站等宽网格），状态条按步数分段
  const stepCount = (t.flow && t.flow.steps) ? t.flow.steps.length : 0;
  const gridCols = stepCount <= 4
    ? Array.from({ length: stepCount * 2 - 1 }, (_, k) => (k % 2 === 0 ? 'minmax(0,1fr)' : 'auto')).join(' ')
    : 'repeat(' + stepCount + ', minmax(0,1fr))';
  const stepZone = (s, i) => {
    const segs = t.flow.steps.map((x, j) => '<i class="' + (j === i ? 'is-hot' : 'is-dim') + '"></i>').join('');
    const num = String(i + 1).padStart(2, '0');
    return '<div class="fj-zone fj-zone-' + (i + 1) + (i === 0 ? ' is-active' : '') + '" data-fj-zone="' + i + '">'
      + '<header class="fj-zone-head"><strong>' + esc(s.label) + '</strong><span>' + num + '</span></header>'
      + '<div class="fj-zone-body"><span class="fj-caption">' + esc(s.caption) + '</span>'
      + '<span class="fj-state" aria-hidden="true">' + segs + '</span></div></div>';
  };
  const zones = (t.flow.steps || []).map(stepZone);
  const scene = stepCount <= 4
    ? zones.join('<div class="fj-path"><span class="fj-path-arrow">→</span></div>')
    : zones.join('');
  const nowHead = (i) => {
    const s = t.flow.steps[i];
    return '<span class="fj-now-index">' + (i + 1) + ' / ' + stepCount + '</span>'
      + '<strong>' + esc(s.label) + '</strong>'
      + (s.target ? '<em>本页重点</em>' : '');
  };
  const nowDetail = (i) => {
    const s = t.flow.steps[i];
    return '<p class="fj-now-detail">' + esc(s.caption)
      + (s.target ? '<span class="fj-now-target"> · ' + esc(s.target) + '</span>' : '') + '</p>';
  };
  // R4 演示结构不改：复用 mockPanel 渲染每步完整演示，当前步之外 hidden
  const stepPanels = (t.flow.steps || []).map((s, i) => '<div class="fj-step"' + (i === 0 ? '' : ' hidden') + ' data-fj-step="' + i + '">'
    + mockPanel(t, s, i) + '</div>').join('');
  return { gridCols, scene, nowHead, nowDetail, stepPanels };
}

function termPageExtras(t, all, base) {
  const opts = t.quiz.options.map((o, i) => {
    return '<label class="flow-practice-option" data-quiz-opt="' + i + '">'
      + '<input type="radio" name="quiz-' + t.slug + '" value="' + i + '">'
      + '<span class="flow-practice-marker" aria-hidden="true">' + 'ABC'[i] + '</span>'
      + '<span class="flow-practice-label">' + esc(o) + '</span></label>';
  }).join('');
  const points = t.points.map((p, i) => {
    const demo = p.demo || deriveDemo(p);
    return '<div class="distinction-card"><div class="distinction-head"><b>' + String(i + 1).padStart(2, '0') + '</b><span>' + esc(p.title) + '</span></div>'
      + '<p>' + esc(p.body) + '</p>' + pointDemo(demo) + '</div>';
  }).join('');
  const sameCat = all.filter((x) => x.category === t.category && x.slug !== t.slug);
  const afterMe = sameCat.slice(sameCat.indexOf(t) + 1);
  const nextUp = (afterMe.length ? afterMe : sameCat).slice(0, 3);
  const related = relatedTerms(t, all, 3);
  const learnLink = (item, i) => cRefLink(item, i, base);
  const nextUpLinks = nextUp.map(learnLink).join('');
  const relatedLinks = related.map(learnLink).join('');
  const relatedStyles = (t.relatedStyles || []).map((slug) => STYLE_INDEX.get(slug)).filter(Boolean);
  const styleItems = relatedStyles.map((s) => {
    return '<li class="stylebox"><a href="' + base + 'styles/' + s.slug + '.html">'
      + '<span class="stylebox__head"><b>' + esc(s.zh) + '</b><i>' + esc(s.en) + '</i></span>'
      + stylePreview(s) + '</a></li>';
  }).join('');
  const furtherItems = (t.further || []).map((f) => {
    let host = '';
    try { host = new URL(f.url).hostname.replace('www.', ''); } catch (e) { host = ''; }
    return '<a class="reference-link" href="' + esc(f.url) + '" rel="noopener noreferrer" target="_blank">'
      + '<span class="reference-title">' + esc(f.label) + '</span>'
      + '<span class="reference-source">' + esc(host) + ' ↗</span></a>';
  }).join('');
  return { opts, points, nextUpLinks, relatedLinks, styleItems, furtherItems };
}

function termPageScriptsS(t, prev, next, base) {
  const stepsData = (t.flow.steps || []).map((s) => ({ label: s.label, caption: s.caption, target: s.target || '' }));
  return '<script>(function(){'
    + 'var KEY_FAV="vd:fav";'
    + 'var readSet=function(k){try{return new Set(JSON.parse(localStorage.getItem(k)||"[]"))}catch(e){return new Set()}};'
    + 'var writeSet=function(k,s){try{localStorage.setItem(k,JSON.stringify([...s].slice(0,200)))}catch(e){}};'
    // 提示条：第二个参数是可选的动作按钮 {label, run}，取消收藏时挂一颗「撤销」（停 6 秒）
    + 'function toast(msg,act){var el=document.createElement("div");el.className="toast"+(act?" has-action":"");el.textContent=msg;var tm;if(act){var b=document.createElement("button");b.type="button";b.className="toast__action";b.setAttribute("data-undo","");b.textContent=act.label;b.addEventListener("click",function(){clearTimeout(tm);el.classList.remove("is-on");setTimeout(function(){el.remove()},300);act.run()});el.appendChild(b)}document.body.appendChild(el);requestAnimationFrame(function(){el.classList.add("is-on")});tm=setTimeout(function(){el.classList.remove("is-on");setTimeout(function(){el.remove()},300)},act?6000:1500)}'
    + 'function copyText(text){if(navigator.clipboard&&navigator.clipboard.writeText){return navigator.clipboard.writeText(text).then(function(){return true}).catch(function(){return false})}return Promise.resolve(false)}'
    // 收藏（与全站 vd:fav 互通）
    + 'var favBtn=document.querySelector("[data-fav-term]");'
    + 'if(favBtn){var favs=readSet(KEY_FAV);var slug=favBtn.getAttribute("data-fav-term");'
    + 'var paint=function(){var on=favs.has(slug);favBtn.setAttribute("aria-pressed",String(on));favBtn.setAttribute("data-tip",on?"取消收藏":"收藏术语");favBtn.setAttribute("aria-label",on?"取消收藏":"收藏术语");};'
    + 'paint();favBtn.addEventListener("click",function(){'
    // 取消收藏分支：先落盘再挂「撤销」，撤销只是把 slug 加回同一个 vd:fav 并重画星标
    + 'if(favs.has(slug)){favs.delete(slug);writeSet(KEY_FAV,favs);paint();'
    + 'toast("已取消收藏",{label:"撤销",run:function(){favs.add(slug);writeSet(KEY_FAV,favs);paint();toast("已恢复收藏")}});return}'
    + 'favs.add(slug);writeSet(KEY_FAV,favs);paint();toast("已收藏")});}'
    // 复制为 Markdown
    + termScriptsPart1(t, prev, next, base)
    + termScriptsPart2(t, prev, next, base, stepsData)
    + termScriptsPart3(t, prev, next, base)
    + termScriptsPart4(t, prev, next, base)
    + termScriptsPart5(t, prev, next, base);
}

function termScriptsPart1(t, prev, next, base) {
  return 'var mdBtn=document.querySelector("[data-copy-md-term]");'
    + 'if(mdBtn){mdBtn.addEventListener("click",function(){var h=document.querySelector("h1");'
    + 'var def=' + JSON.stringify(t.definition) + ';var eg=' + JSON.stringify(t.example) + ';'
    + 'var vg=' + JSON.stringify((t.prompts && t.prompts.vague) || '') + ';var pc=' + JSON.stringify((t.prompts && t.prompts.precise) || '') + ';'
    + 'var pts=[],i;document.querySelectorAll("[data-md-src]").forEach(function(n){var txt=n.textContent.replace(/\\s+/g," ").trim();if(txt)pts.push(txt)});'
    + 'var out="## 定义\\n"+def+"\\n\\n## 例如\\n"+eg+"\\n\\n## 提示词\\n- 口语版："+vg+"\\n- 精准版："+pc+"\\n\\n## 要点\\n"+pts.map(function(x){return "- "+x}).join("\\n");'
    + 'copyText(out).then(function(ok){toast(ok?"已复制 Markdown":"复制失败，请手动选择")});});}'
    // 流程步进：站点高亮 + 当前步 mock 面板;
}

function termScriptsPart2(t, prev, next, base, stepsData) {
  return 'var zones=document.querySelectorAll("[data-fj-zone]");'
    + 'var fjPrev=document.querySelector("[data-fj-prev]");'
    + 'var fjNext=document.querySelector("[data-fj-next]");'
    + 'var fjNow=document.querySelector("[data-fj-now]");'
    + 'var stepsData=' + JSON.stringify(stepsData) + ';'
    + 'var at=0;'
    + 'function paintStep(){zones.forEach(function(z,i){z.classList.toggle("is-active",i===at)});'
    + 'document.querySelectorAll("[data-fj-step]").forEach(function(p){p.hidden=Number(p.getAttribute("data-fj-step"))!==at});'
    + 'if(fjPrev)fjPrev.disabled=at===0;if(fjNext)fjNext.disabled=at===stepsData.length-1;'
    + 'if(fjNow&&stepsData.length){var d=stepsData[at];'
    + 'var esc2=function(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")};'
        + 'fjNow.innerHTML=\'<div class="fj-now-head"><span class="fj-now-index">\'+(at+1)+\' / \'+stepsData.length+\'</span>\''
    + '+\'<strong>\'+esc2(d.label)+\'</strong>\''
    + '+(d.target?\'<em>本页重点</em>\':\'\')+\'</div><p class="fj-now-detail">\'+esc2(d.caption)'
    + '+(d.target?\'<span class="fj-now-target"> · \'+esc2(d.target)+\'</span>\':\'\')+\'</p>\';}}'
    + 'if(fjPrev&&fjNext){fjPrev.addEventListener("click",function(){if(at>0){at--;paintStep()}});'
    + 'fjNext.addEventListener("click",function(){if(at<stepsData.length-1){at++;paintStep()}});}'
    // 键盘：左右键切步骤。绑定在 .flow-journey（tabindex="0" 的那个节点）上——焦点落在它身上时
    // 事件根本不会经过 .fj-scene，只绑 .fj-scene 等于这条 aria-label 永远不兑现。
    + 'var scene=document.querySelector(".flow-journey")||document.querySelector(".fj-scene");'
    + 'if(scene){scene.addEventListener("keydown",function(e){'
    + 'if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;'
    + 'e.preventDefault();'
    + 'if(e.key==="ArrowLeft"&&at>0){at--;paintStep()}'
    + 'if(e.key==="ArrowRight"&&at<stepsData.length-1){at++;paintStep()}})}'
    + 'paintStep();';
}

function termScriptsPart3(t, prev, next, base) {
  // 选择题
  return 'var answer=' + (t.quiz && typeof t.quiz.answer === 'number' ? t.quiz.answer : -1) + ';'
    + 'var explainEl=document.querySelector("[data-quiz-explain]");'
    + 'var resetBtn=document.querySelector("[data-quiz-reset]");'
    + 'document.querySelectorAll("[data-quiz-opt]").forEach(function(label){label.addEventListener("click",function(){'
    + 'if(label.classList.contains("is-right")||label.classList.contains("is-wrong"))return;'
    + 'var i=Number(label.getAttribute("data-quiz-opt"));'
    + 'document.querySelectorAll("[data-quiz-opt]").forEach(function(l){l.classList.remove("is-right","is-wrong")});'
    + 'label.classList.add(i===answer?"is-right":"is-wrong");'
    // 答错时把正确项也标绿：选择器的引号要落在拼接结果里（"[data-quiz-opt="+answer+"]"），
    // 写成转义引号会把 +answer+ 变成字符串字面量，querySelector 永远匹配不到、正确项永不高亮。
    + 'if(i!==answer&&answer>=0){var rightEl=document.querySelector("[data-quiz-opt=\\""+answer+"\\"]");if(rightEl)rightEl.classList.add("is-right");}'
    + 'var input=label.querySelector("input");if(input)input.checked=true;'
    + 'if(explainEl){explainEl.hidden=false}'
    + 'if(resetBtn){resetBtn.hidden=false}'
    + '});});'
    + 'if(resetBtn){resetBtn.addEventListener("click",function(){document.querySelectorAll("[data-quiz-opt]").forEach(function(l){l.classList.remove("is-right","is-wrong");var input=l.querySelector("input");if(input)input.checked=false});if(explainEl)explainEl.hidden=true;resetBtn.hidden=true})}';
}

function termScriptsPart4(t, prev, next, base) {
  // 页内顶栏 is-stuck
  return 'var topbar=document.querySelector(".detail-topbar");'
    + 'var onScroll=function(){if(topbar)topbar.classList.toggle("is-stuck",window.scrollY>0)};'
    + 'window.addEventListener("scroll",onScroll,{passive:true});onScroll();';
}

function termScriptsPart5(t, prev, next, base) {
  // 键盘：←→ 切词条，Esc 回分类。焦点在流程演示里（.flow-journey 可聚焦，.fj-scene 是它的子节点）
  // 时一律让给步进——否则读者 Tab 到演示、按一下→，整页跳到下一条词条，看起来像「键盘坏了」。
  return 'var prevHref=' + JSON.stringify(prev ? base + 't/' + prev.slug + '.html' : null) + ';'
    + 'var nextHref=' + JSON.stringify(next ? base + 't/' + next.slug + '.html' : null) + ';'
    + 'var catHref=' + JSON.stringify(base + t.category + '/index.html') + ';'
    + 'function onKey(e){var tgt=e.target;if(tgt&&(tgt.tagName==="INPUT"||tgt.tagName==="TEXTAREA"))return;var inFlow=tgt&&tgt.closest&&tgt.closest(".flow-journey,.fj-scene");if(inFlow)return;if(e.key==="Escape"){window.location.href=catHref;return}if(e.key==="ArrowLeft"&&prevHref){window.location.href=prevHref}if(e.key==="ArrowRight"&&nextHref){window.location.href=nextHref}}'
    + 'document.addEventListener("keydown",onKey);'
    + '})();<\/script>';
;
}



/* 页内目录：与英文侧同一判据——只列这一页真的渲染出来的区块。
   prompts / flow / quiz / points 四块在每条词条页上都有；learn 与 references 由数据决定
   （termSecPart6 用的就是 d.nextUpLinks / d.furtherItems 这两个 flag，下面照抄同一对，
   目录与正文因此不可能对不上）。以前这里无条件铺 6 项，于是 further 为空的那条词条
   多出一个点了没反应的「延伸阅读」锚点。 */
const TOC_ITEMS = [['prompts', '提示词卡'], ['flow', '分步演示'], ['quiz', '选择题'], ['points', '三条要点'], ['learn', '接着学'], ['references', '延伸阅读']];
function tocNav(d) {
  const has = { prompts: true, flow: true, quiz: true, points: true, learn: !!d.nextUpLinks, references: !!d.furtherItems };
  return '<nav class="toc" aria-label="本页目录"><span class="toc__title">本页目录</span><ol class="toc__list">'
    + TOC_ITEMS.filter(([id]) => has[id]).map(([id, label]) => '<li><a href="#' + id + '">' + label + '</a></li>').join('')
    + '</ol></nav>';
}

function termPageSections(t, base, d) {
  const motionSec = t.motion && t.motion.id
    ? '<section class="motion-section" id="motion"><div class="section-title">现场动效</div>'
      + '<p class="flow-overview-p">' + esc(t.motion.label || '') + '</p>'
      + '<div class="md-demo md-demo--wide">' + motionDemo(t.motion.id) + '</div>'
      + '<p class="source-note"><a href="' + (t.motion.base || '../') + 'motion/index.html">看全部 26 个动效 →</a></p></section>'
    : '';
  const stylesSec = d.styleItems
    ? '<section class="styles-section"><div class="section-title">相关风格</div>'
      + '<style>' + STYLE_SHEET + '</style>'
      + '<ul class="styleboxes">' + d.styleItems + '</ul></section>'
    : '';
  const body =
    termSecPart1(t, base, d)
    + termSecPart2(t, base, d)
    + termSecPart3(t, base, d)
    + termSecPart4(t, base, d)
    + termSecPart5(t, base, d)
    + termSecPart6(t, base, d, motionSec, stylesSec);
  return body;
}

/* 相邻词条导航的两个槽位：永远是两个槽，有目标才是链接，首项/末项是 aria-disabled 的静态箭头。
   目标词名同时进 aria-label / title / 可见文字（窄屏只有箭头时，hover 与读屏仍然给得出词名）。 */
const FLOAT_NAV_WORDS = {
  zh: { prev: '上一个', next: '下一个', first: '已经是第一个', last: '已经是最后一个' },
  en: { prev: 'Previous', next: 'Next', first: 'This is the first term', last: 'This is the last term' },
};
function floatNavHtml(dir, target, href, base, label, arrow, locale) {
  const w = FLOAT_NAV_WORDS[locale === 'en' ? 'en' : 'zh'];
  const left = dir === 'left';
  const arrowHtml = '<span class="fn-arrow">' + arrow + '</span>';
  const textHtml = '<span class="fn-text">' + esc(label) + '</span>';
  const cls = 'float-nav ' + dir;
  if (!target) {
    return '<span class="' + cls + '" aria-disabled="true" aria-label="' + esc(left ? w.first : w.last) + '" data-tip="' + esc(left ? w.first : w.last) + '">' + arrowHtml + '</span>';
  }
  const name = (left ? w.prev : w.next) + (locale === 'en' ? ': ' : '：') + label;
  return '<a class="' + cls + '" href="' + base + href + '" aria-label="' + esc(name) + '" data-tip="' + esc(name) + '">'
    + (left ? arrowHtml + textHtml : textHtml + arrowHtml) + '</a>';
}

/* 专属演示：参考站给每条词条单独画了一张定式插图，tools/extract-demos.mjs 把它的最小 CSS
   与标记落到 data/demos/<slug>.{css,html}。没有落地的词条不出这一块，页面保持零变化——
   所以先移植 5 条时，其余 854 页的产物字节不变。字体/圆角/reset 由 .vd-demo 外壳提供，
   这里只贴逐词提取出来的那段 CSS。 */
const DEMOS = (() => {
  const dir = path.join(ROOT, 'data', 'demos');
  const map = new Map();
  if (!fs.existsSync(dir)) return map;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.css')) continue;
    const slug = f.slice(0, -4);
    const htmlFile = path.join(dir, slug + '.html');
    if (!fs.existsSync(htmlFile)) continue;
    map.set(slug, {
      css: fs.readFileSync(path.join(dir, f), 'utf8').trim(),
      html: fs.readFileSync(htmlFile, 'utf8').trim(),
    });
  }
  return map;
})();

function termDemoSection(t) {
  const demo = DEMOS.get(t.slug);
  if (!demo) return '';
  return '<section class="vd-demo-section" aria-labelledby="vd-demo-title">'
    + '<h2 class="section-title" id="vd-demo-title">专属演示</h2>'
    + '<div class="vd-demo dh-demo" aria-hidden="true" inert>' + demo.html + '</div>'
    + '<style>' + demo.css + '</style></section>';
}

function termSecPart1(t, base, d) {
  return '<div class="detail">'
    + '<div class="detail-topbar">'
    + detailCrumbHtml(base, base + t.category + '/index.html', '返回' + d.catName,
      '<a class="breadcrumb-link" href="' + base + t.category + '/index.html">' + d.catName + '</a>', t.zh)
    + '<div class="detail-topbar-actions">'
    + '<button type="button" class="favorite-button" data-fav-term="' + t.slug + '" aria-pressed="false" aria-label="收藏术语" data-tip="收藏术语">'
    + '<svg class="i-star" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><use href="#i-star"/></svg></button>'
    + '<button type="button" class="detail-copy-markdown" data-copy-md-term>'
    + '<span class="detail-copy-icon"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></span>'
    + '<span>复制为 Markdown</span></button>'
    + '</div></div>'
    + '<nav class="detail-entry-navigation" aria-label="相邻词条">'
    + floatNavHtml('left', d.prev, d.prev ? 't/' + d.prev.slug + '.html' : '', base, d.prev ? d.prev.zh : '', '←', 'zh')
    + floatNavHtml('right', d.next, d.next ? 't/' + d.next.slug + '.html' : '', base, d.next ? d.next.zh : '', '→', 'zh')
    + '</nav>'
    + '<div class="detail-body detail-entry-' + t.slug + '">'
    + tocNav(d);
}

function termSecPart2(t, base, d) {
  return '<section class="detail-hero" id="detail-hero">'
    + '<div class="dh-head"><h1>' + esc(t.zh) + '<span>' + esc(t.en) + '</span></h1>'
    + '<button type="button" class="pronunciation-button" data-speak="' + esc(t.zh) + '" aria-label="朗读" data-tip="朗读">' + ICONS.volume + '</button></div>'
    + '<div class="dh-quote"><span class="dh-quote-label">你可能会说</span>'
    + '<p class="dh-quote-text">' + esc(t.question) + '</p></div>'
    + '<div class="dh-tagline"><strong class="dh-summary-lead">' + esc(t.definition) + '</strong>'
    + '<span class="dh-summary-separator" aria-hidden="true">·</span>'
    + '<span>' + esc(t.example) + '</span>'
    + (d.preLinks ? '<div class="prerequisite-row" aria-label="先知道"><span class="prerequisite-label">先知道</span><div class="prerequisite-links">' + d.preLinks + '</div></div>' : '')
    + '</div>'
    + (d.aliasChips ? '<div class="alias-row" aria-label="也常被叫作"><span>也常被叫作</span>' + d.aliasChips + '</div>' : '')
    + (d.aliasNotesHtml ? '<dl class="alias-notes" aria-label="叫法与区别">' + d.aliasNotesHtml + '</dl>' : '')
    + '</section>'
    + termDemoSection(t);
}

function termSecPart3(t, base, d) {
  return '<section class="agent-prompt-card has-contrast" id="prompts" aria-labelledby="agent-prompt-card-title-term">'
    + '<div class="agent-prompt-card-head">'
    + '<div class="agent-prompt-card-titles"><h2 class="agent-prompt-card-title" id="agent-prompt-card-title-term">你可以这样告诉 AI Agent</h2>'
    + '</div>'
    + '<div class="agent-prompt-card-actions">'
    + '<button type="button" class="agent-prompt-copy-btn" data-copy="precise">'
    + '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>'
    + '<span>一键复制 Prompt</span></button></div></div>'
    + '<div class="agent-prompt-card-grid is-split">'
    + '<div class="agent-prompt-pane is-avoid">'
    + '<div class="agent-prompt-pane-head"><span class="agent-prompt-badge is-avoid"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg><span>模糊口语误区</span></span></div>'
    + '<p class="agent-prompt-vague-quote" data-md-src>「 ' + esc((t.prompts && t.prompts.vague) || '') + ' 」</p>'
    + '<ul class="agent-prompt-avoid-list">' + d.avoidItems + '</ul></div>'
    + '<div class="agent-prompt-pane is-good">'
    + '<div class="agent-prompt-pane-head"><span class="agent-prompt-badge is-good"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>精准结构化约束 Prompt</span></span></div>'
    + '<blockquote class="agent-prompt-quote"><p data-copy-src="precise" data-md-src>' + esc((t.prompts && t.prompts.precise) || '') + '</p></blockquote>'
    + '</div></div></section>';
}

function termSecPart4(t, base, d) {
  return '<div class="flow-details" id="flow">'
    + '<section class="flow-overview"><h2 id="flow-lesson-title">' + esc((t.flow && t.flow.title) || '') + '</h2></section>'
    + '<div class="flow-journey" tabindex="0" aria-label="流程演示，可用左右方向键切换步骤">'
    + '<div class="fj-scene" style="grid-template-columns:' + d.gridCols + '">' + d.scene + '</div>'
    + '<div class="fj-control">'
    + '<button type="button" class="fj-nav" data-fj-prev disabled>上一步</button>'
    + '<div class="fj-now" data-fj-now><div class="fj-now-head">' + d.nowHead(0) + '</div>' + d.nowDetail(0) + '</div>'
    + '<button type="button" class="fj-nav" data-fj-next>下一步</button>'
    + '</div>'
    + '<div class="fj-steps">' + d.stepPanels + '</div>'
    + '</div>'
    + (t.summary ? '<aside class="flow-boundary"><strong>使用边界</strong>' + esc(t.summary) + '</aside>' : '');
}

function termSecPart5(t, base, d) {
  return '<section class="flow-practice" id="quiz" aria-labelledby="flow-practice-title">'
    + '<div class="flow-practice-heading"><span class="flow-practice-kicker">选择题</span>'
    + '<span class="flow-practice-hint">选择一个你认为最合适的答案</span></div>'
    + '<h2 id="flow-practice-title">' + esc(t.quiz.question) + '</h2>'
    + '<div class="flow-practice-options">' + d.opts + '</div>'
    + '<p class="flow-practice-explain" data-quiz-explain hidden><b>正确选项：' + 'ABC'[t.quiz.answer] + '</b> · ' + esc(t.quiz.explain) + '</p>'
    + '<button type="button" class="quiz-reset-btn" data-quiz-reset hidden>重做</button>'
    + '</section></div>';
}

/* 词条纠错入口：指向「标题与正文都已填好」的 GitHub Issue 新建页。
   中文必须整个编码，否则浏览器会在第一个未编码汉字处把 URL 截断；
   正文里带上词条名、slug 与线上地址，读者只需要回答「哪里不对」「期望怎么说」两问。 */
function termIssueHref(t) {
  const title = '[词条纠错] ' + t.zh + '（' + t.slug + '）';
  const body = [
    '### 哪一处不对',
    '（写到第几条要点、演示的第几步，或者哪句话就行）',
    '',
    '### 你期望它怎么说',
    '',
    '---',
    '- 词条：' + t.zh + '（' + t.en + '）',
    '- slug：' + t.slug,
    '- 页面：' + SITE + '/t/' + t.slug + '.html',
  ].join('\n');
  return REPO_URL + '/issues/new?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
}

function termIssueHtml(t) {
  return '<p class="term-issue">这一条哪里不对？'
    + '<a class="term-issue__link" href="' + esc(termIssueHref(t)) + '" target="_blank" rel="noopener">点开就是填好的 Issue 新建页，改两行字就能提交 ↗</a></p>';
}

function termSecPart6(t, base, d, motionSec, stylesSec) {
  return '<section class="points-section" id="points"><h2 class="section-title">三条要点</h2>'
    + '<div class="distinction-grid">' + d.points + '</div></section>'
    + motionSec
    + (d.nextUpLinks ? '<section class="learning-section" id="learn"><h2 class="section-title">接下来学什么</h2><div class="learning-links">' + d.nextUpLinks + '</div>'
      + (d.relatedLinks ? '<div class="related-links" aria-label="相关词条">' + d.relatedLinks + '</div>' : '') + '</section>' : '')
    + stylesSec
    + (d.furtherItems ? '<section class="references-section" id="references"><h2 class="section-title">延伸阅读 · 权威出处</h2>'
      + '<div class="reference-list">' + d.furtherItems + '</div>'
      + '<p class="source-note">以上为该词条的事实核对来源，正文解释由本站编辑撰写并逐条核对；示例数值为说明用的示意值，非引自上述资料。</p>'
      + '</section>' : '')
    + termIssueHtml(t)
    + '</div></div>';;
}



/* 中文词条页的英文对应页：EN_SLUGS 里有才给出 /en/t/<slug>.html，
   没有就给空串 —— 语言菜单据此兜底回英文首页，不会渲染一条指向不存在页面的链接。
   路径规则只此一处，hreflang 与语言菜单都问它。 */
function enAltOfTerm(slug) { return EN_SLUGS.has(slug) ? '/en/t/' + slug + '.html' : ''; }

function termPage(t, all, base) {
  const d = Object.assign(termPageMeta(t, all, base), termPageFlow(t, base), termPageExtras(t, all, base));
  const scripts = termPageScriptsS(t, d.prev, d.next, base);
  const body = termPageSections(t, base, d);
  const rest = termPagePart1(t, all, base) + termPagePart2(t, all, base, body, scripts);
  return layoutHead({ title: d.title, desc: d.desc, path: '/t/' + t.slug + '.html', base, page: 'term', ogType: 'article', ld: d.ld, altPath: enAltOfTerm(t.slug), body: rest }, ui('zh'), 'zh', 'zh-CN') + rest;
}

function termPagePart1(t, all, base) {
  return '<a class="skip" href="#main">跳到正文</a>\n'
    + '<header class="nav">'
    + '<div class="nav-left">'
    + '<a class="vh-logo" href="' + base + 'index.html" aria-label="' + SITE_NAME + '">' + LOGO_MARK
    + '<span class="vh-logo-stage"><span class="vh-word vh-word-brand" translate="no">Vibe</span><span class="vh-word vh-word-tagline">术语词典</span></span></a>'
    + '<nav class="nav-primary" aria-label="站点导航">'
    + navPrimaryInner(base, 'home', ui('zh').navTerms)   // 首项文案只取 UI_STRINGS，勿写死：此处曾写死「全部词条」，与其余页面的「术语词典」并存
    + '</nav></div>'
    + '<div class="nav-right">'
    + '<div class="nav-search"><div class="search-box"><span class="search-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg></span>'
    + '<input id="navSearch" type="search" placeholder="搜索术语，试试「缓存」「闭包」…" autocomplete="off" aria-label="搜索术语" aria-expanded="false" aria-controls="navSearchList" role="combobox"></div>'
    + '<ul id="navSearchList" class="suggest" role="listbox" hidden></ul></div>'
    + repoPill(ui('zh'), 'zh')
    + '<div class="nav-language"><details class="nav-lang-dd"><summary class="nav-lang" aria-label="语言切换">简体中文<i aria-hidden="true">▾</i></summary>'
    + langMenuHtml({ base, path: '/t/' + t.slug + '.html', altPath: enAltOfTerm(t.slug) }, 'zh') + '</details></div>'
    + accentMenu(ui('zh'), 'zh')
    + '<button type="button" class="nav-circle" data-theme-toggle aria-pressed="false" aria-label="切换暗色模式" data-tip="切换暗色模式">' + ICONS.moon + ICONS.sun + '</button>'
    + '</div></header>';
}

function termPagePart2(t, all, base, body, scripts) {
  return '<button type="button" class="totop" data-to-top aria-label="回到顶部" hidden>' + ICONS.top + '</button>'
    + '<main id="main" data-base="' + base + '">\n' + body + '\n</main>\n'
    + footHtml(base)
    + '<script type="module" src="' + assetUrl(base, 'src/main.js') + '"></script>\n'
    + scripts
    + '\n</body>\n</html>\n';
;
}


/* 首页卡片演示区（card-demo 233px 容器内）：按 flow.mock.kind 渲染该词条的真实演示紧凑版。
   纯展示（aria-hidden、无 data-* 交互），几何由 assets/components.css 的 .cd 系列控制；
   同 kind 用真实 JSON 文本渲染，不同数据内容不同。未覆盖的 kind 回退 thumbFor。 */
function cardDemo(t, locale) {
  const m = t.flow && t.flow.mock;
  if (!m) return thumbFor(t, locale);
  if (m.kind === 'duo' || m.kind === 'workspace' || m.kind === 'network' || m.kind === 'pipeline' || m.kind === 'browser') return cardDemoRich(t, m);
  return thumbFor(t, locale);
}

function cardDemoRich(t, m) {
  const k = m.kind;
  if (k === 'duo') {
    const panes = (m.panes || []).map((p) => '<span class="cd-pane' + (p.tone ? ' cd-pane--' + p.tone : '') + '">'
      + '<span class="cd-bar"><i></i><i></i><i></i><b>' + esc(p.title || '') + '</b></span>'
      + '<span class="cd-lines">' + (p.lines || []).slice(0, 3).map((l) => '<i>' + esc(l) + '</i>').join('') + '</span>'
      + (p.note ? '<em>' + esc(p.note) + '</em>' : '') + '</span>').join('');
    return '<span class="cd cd--duo" aria-hidden="true">' + panes + '</span>';
  }
  if (k === 'workspace') {
    const panes = (m.panes || []).map((p) => '<span class="cd-pane">'
      + '<span class="cd-bar"><b>' + esc(p.title || '') + '</b>'
      + (p.status ? '<em>' + esc(p.status) + '</em>' : '') + '</span>'
      + '<span class="cd-lines">' + (p.lines || []).slice(0, 2).map((l) => '<i>' + esc(l) + '</i>').join('') + '</span></span>').join('');
    return '<span class="cd cd--ws" aria-hidden="true">' + panes + '</span>';
  }
  if (k === 'network') {
    const heads = (m.requestHeaders || []).slice(0, 2).map((h) => '<span class="cd-line">' + esc(h) + '</span>').join('');
    return '<span class="cd cd--net" aria-hidden="true">'
      + '<span class="cd-row"><b>' + esc(m.method || 'GET') + '</b><code>' + esc(m.path || '/api') + '</code></span>'
      + heads
      + '<span class="cd-status">' + esc(m.status || '200 OK') + '</span></span>';
  }
  if (k === 'pipeline') {
    const stages = (m.stages || []).map((s, i) => '<span class="cd-step' + (i === 0 ? ' is-on' : '') + '"><b>' + esc(s.label) + '</b></span>').join('');
    const logs = (m.log || []).slice(0, 2).map((l) => '<span class="cd-line">' + esc(l) + '</span>').join('');
    return '<span class="cd cd--pipe" aria-hidden="true"><span class="cd-steps">' + stages + '</span>' + logs + '</span>';
  }
  if (k === 'browser') {
    const field = m.field ? '<span class="cd-field"><i>' + esc(m.field.label || '') + '</i><b>' + esc(m.field.value || '') + '</b></span>' : '';
    const actions = (m.actions || []).slice(0, 2).map((a) => '<span class="cd-btn' + (a.primary ? ' is-primary' : '') + '">' + esc(a.label) + '</span>').join('');
    return '<span class="cd cd--app" aria-hidden="true">'
      + '<span class="cd-bar"><i></i><i></i><i></i><code>' + esc(m.url || 'app.example.com') + '</code></span>'
      + field
      + '<span class="cd-actions">' + actions + '</span></span>';
  }
  return thumbFor(t, locale);
}

/* 卡片缩略图：按演示类型画一张固定高度的小构图，避免把整块演示裁切成半截。
   每种类型只画最能代表它的形状，尺寸固定，不随内容变化。 */
function thumbFor(t, locale) {
  const mock = t.flow && t.flow.mock;
  if (!mock) return '';
  if (mock.kind === 'compare') return thumbCompare(mock);
  if (mock.kind === 'panels') return thumbPanels(mock);
  if (mock.kind === 'spec' || mock.kind === 'scope') return thumbSpecScope(mock, locale);
  if (mock.kind === 'sequence' || mock.kind === 'code-compare' || mock.kind === 'tree-diff' || mock.kind === 'timeline') return thumbSeqTree(mock);
  return thumbTableForm(mock);
}

function thumbCompare(mock) {
  const columns = (mock.columns || []).slice(0, 3).map((c, i) => {
    const width = (c.style && c.style.width) || (30 + i * 25) + '%';
    const isSwatch = mock.body === 'swatch';
    const block = isSwatch
      ? '<span class="thumb__swatch" style="background:' + ((c.style && c.style.background) || 'var(--line-strong)') + '"></span>'
      : '<span class="thumb__bar" style="width:' + width + '"></span>';
    return '<span class="thumb__col"><span class="thumb__label">' + esc(c.label) + '</span>' + block + '</span>';
  }).join('');
  return '<span class="thumb thumb--compare">' + columns + '</span>';
}

function thumbPanels(mock) {
  const columns = (mock.columns || []).slice(0, 4).map((c) => {
    return '<span class="thumb__panel"><span class="thumb__panel-title">' + esc(c.title.split(' · ')[0]) + '</span>'
      + '<span class="thumb__line"></span><span class="thumb__line thumb__line--short"></span></span>';
  }).join('');
  return '<span class="thumb thumb--panels">' + columns + '</span>';
}

function thumbSpecScope(mock, locale) {
  if (mock.kind === 'spec') {
    const rows = (mock.rules || []).slice(0, 3).map((r) => {
      return '<span class="thumb__row' + (r.winner ? ' is-win' : '') + '">'
        + '<span class="thumb__sel">' + esc(r.selector) + '</span>'
        + '<span class="thumb__val">' + esc(r.value) + '</span></span>';
    }).join('');
    return '<span class="thumb thumb--spec">' + rows + '</span>';
  }
  return '<span class="thumb thumb--scope"><span class="thumb__box">n = 0</span>'
    + '<span class="thumb__arrow">→</span><span class="thumb__box is-live">' + (locale === 'en' ? 'n still alive' : 'n 仍存活') + '</span></span>';
}

function thumbSeqTree(mock) {
  if (mock.kind === 'sequence') {
    const rows = (mock.messages || []).slice(0, 3).map((m, i) => {
      const arrow = m.dir === 'back' ? '←' : '→';
      return '<span class="thumb__msg"><span class="thumb__arrow">' + arrow + '</span>'
        + '<span class="thumb__line' + (i === 0 ? ' is-now' : '') + '"></span></span>';
    }).join('');
    return '<span class="thumb thumb--seq">' + rows + '</span>';
  }
  if (mock.kind === 'code-compare') {
    return '<span class="thumb thumb--code"><span class="thumb__pane">'
      + '<span class="thumb__line"></span><span class="thumb__line is-now"></span><span class="thumb__line thumb__line--short"></span>'
      + '</span><span class="thumb__pane">'
      + '<span class="thumb__line"></span><span class="thumb__line"></span><span class="thumb__line thumb__line--short"></span>'
      + '</span></span>';
  }
  if (mock.kind === 'tree-diff') {
    const rows = (mock.nodes || []).slice(0, 4).map((n) => {
      const mark = n.state === 'add' ? '+' : n.state === 'del' ? '−' : '·';
      return '<span class="thumb__row' + (n.state === 'add' ? ' is-win' : '') + '" style="padding-left:' + ((n.depth || 0) * 8) + 'px">'
        + '<span class="thumb__sel">' + mark + ' ' + esc((n.label || '').slice(0, 14)) + '</span></span>';
    }).join('');
    return '<span class="thumb thumb--tree">' + rows + '</span>';
  }
  const dots = (mock.points || []).slice(0, 4).map((p, i) => {
    return '<span class="thumb__dot' + (i === 1 ? ' is-now' : '') + '"></span>';
  }).join('');
  return '<span class="thumb thumb--tl"><span class="thumb__rail"></span>' + dots + '</span>';
}

function thumbTableForm(mock) {
  if (mock.kind === 'table') {
    const rows = (mock.rows || []).slice(0, 3).map((r, i) => {
      return '<span class="thumb__row' + (i === 1 ? ' is-win' : '') + '">'
        + r.slice(0, 3).map((cell) => '<span class="thumb__cell">' + esc(String(cell).slice(0, 8)) + '</span>').join('')
        + '</span>';
    }).join('');
    return '<span class="thumb thumb--table">' + rows + '</span>';
  }
  // 默认（form）：一个迷你窗口 + 一个按钮
  return '<span class="thumb thumb--form"><span class="thumb__win">'
    + '<span class="thumb__line"></span><span class="thumb__btn"></span></span></span>';
}

/* 一张卡片：中文名 + 英文名 + 你可能会说 + 第一步演示的缩略图 */
function cardItem(t, base, catLabel) {
  const thumb = thumbFor(t);
  const initial = /^[A-Za-z]$/.test(String(t.en || '').charAt(0)) ? String(t.en).charAt(0).toUpperCase() : '#';
  return '<li class="card" data-letter="' + initial + '" data-tier="' + esc(t.tier) + '">'
    + '<button type="button" class="card__fav" data-fav-card="' + t.slug + '" aria-pressed="false" aria-label="收藏 ' + esc(t.zh) + '">'
    + '<svg class="i-star" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><use href="#i-star"/></svg>'
    + '</button>'
    + '<a class="card__link" href="' + base + 't/' + t.slug + '.html">'
    + '<span class="card__head"><span class="card__zh">' + esc(t.zh) + '</span>'
    + '<span class="card__en">' + esc(t.en) + '</span></span>'
    + '<p class="card__say">“' + esc(t.question) + '”</p>'
    + (thumb ? '<span class="card__thumb thumbbg--' + ((t.flow.mock && t.flow.mock.kind) || 'form') + '">' + thumb + '</span>' : '')
    + '<span class="card__en">' + esc(catLabel) + '</span></a></li>';
}
/* 顶部的一排分类胶囊，带条数；当前分类高亮 */
function catStrip(base, current) {
  const links = CAT_COUNTS.map((c) => {
    const active = c.slug === current ? ' aria-current="page"' : '';
    return '<a href="' + base + c.slug + '/index.html"' + active + '>'
      + esc(c.name) + '<span>' + c.count + '</span></a>';
  });
  return '<nav class="catstrip" aria-label="分类导航">' + links.join('') + '</nav>';
}

/* 左侧粘性分类导航：列出全部分类，当前项高亮 */
function catSide(current, base) {
  const links = CAT_COUNTS.map((c) => {
    const active = c.slug === current ? ' aria-current="page"' : '';
    return '<a href="' + base + c.slug + '/index.html"' + active + '>' + esc(c.name) + '</a>';
  });
  return links.join('');
}

/* ── 动效示范页：50 个可真实交互的微动效，按语义分 6 组 ──
   组名是 2 字短标签（指针 / 反馈 / 浮层 / 切换 / 加载 / 过渡），侧栏、胶囊、
   section 标题共用同一个词，不再有「手感 · 内容」的两段式，也就不需要截短。
   每组卡片数按 4 列网格排布：前 5 组各 8 张＝两整行；末组 10 张带 fill，
   从第 2 行起两张一组各跨 2 列，同样铺满不留空洞。 */
const MOTION_GROUPS = [
  { key: 'pointer', title: '指针', items: [
    { id: 'hover', name: '悬停', note: '鼠标移上去，元素抬起 2px 并加深边框，表示它可点。' },
    { id: 'magnetic', name: '磁吸按钮', note: '指针靠近时按钮朝光标方向偏移几个像素，离开后弹回。' },
    { id: 'tilt', name: '跟随鼠标转动', note: '指针在卡片内移动时按位置计算倾斜角度，产生立体感。' },
    { id: 'hover-lift', name: '悬停浮起', note: '卡片悬停时上浮并加深阴影，示意可点击。' },
    { id: 'cursor', name: '自定义光标', note: '全站已启用：系统光标隐藏，由圆形元素跟随；悬停链接变圆环，输入框变竖线。' },
    { id: 'pointer-bg', name: '指针响应背景', note: '一层径向渐变跟着指针移动，形成局部提亮。' },
    { id: 'trail', name: '光标拖尾', note: '移动时留下几个逐渐缩小、淡出的圆点，形成拖影。' },
    { id: 'spotlight', name: '光标聚光灯', note: '遮罩层中间挖一个洞跟着指针走，只照亮局部。' },
  ]},
  { key: 'feedback', title: '反馈', items: [
    { id: 'ripple', name: '点击涟漪', note: '点击位置扩散出一个圆，告诉用户「点到这里了」。' },
    { id: 'ripple2', name: '按钮波纹', note: '点击按钮时从指针位置荡开一圈波纹，松开后淡出。' },
    { id: 'success', name: '成功反馈', note: '按钮变成对勾并短暂变绿，再恢复，避免重复提交。' },
    { id: 'pulse', name: '脉冲按钮', note: '主按钮外圈周期性扩散，提示这是当前焦点动作。' },
    { id: 'focus-glow', name: '输入框焦点光晕', note: '聚焦时外圈亮起柔和光晕，键盘与鼠标焦点一致。' },
    { id: 'focus-ring', name: '焦点环', note: 'Tab 聚焦时出现双层焦点环，键盘导航永远有路标。' },
    { id: 'error', name: '错误反馈', note: '输入框抖动一下并变红，同时给出具体原因。' },
    { id: 'shake', name: '抖动输入', note: '校验失败时输入框左右抖动，错误原因同步显示。' },
  ]},
  { key: 'overlay', title: '浮层', items: [
    { id: 'dropdown', name: '下拉菜单', note: '点一下展开，点外面或按 Esc 收起；展开时淡入并轻微下移。' },
    { id: 'tooltip', name: '提示气泡', note: '悬停或键盘聚焦时在元素上方弹出气泡，说明它是什么。' },
    { id: 'reveal', name: '悬停显现', note: '操作按钮平时隐藏，悬停时淡入，减少视觉噪音。' },
    { id: 'card-tilt', name: '倾斜卡片', note: '卡片固定带一点透视倾斜，鼠标移入时回正，强调「可以点」。' },
    { id: 'modal', name: '弹窗', note: '居中浮层加半透明遮罩，Esc 关闭，焦点进入弹窗。' },
    { id: 'toast', name: '轻提示', note: '底部弹出一条短提示，两秒后自动消失，不打断操作。' },
    { id: 'toast-stack', name: '轻提示堆叠', note: '连续触发时提示从上往下依次排队，旧的不被顶掉。' },
    { id: 'bounce-badge', name: '弹跳徽标', note: '新消息到达时徽标弹跳一下，只跳一次不扰人。' },
  ]},
  { key: 'switch', title: '切换', items: [
    { id: 'tabs', name: '标签切换', note: '点标签换内容，面板淡入，当前标签高亮。' },
    { id: 'tab-slider', name: '标签滑块指示', note: '切换标签时指示滑块平滑移动到新位置。' },
    { id: 'shared', name: '共享元素转场', note: '同一个元素在两个位置之间移动时，用 view-transition 保持连续。' },
    { id: 'morph', name: '图标形变', note: '汉堡图标的三条线旋转并合并成叉号，一个元素完成形变。' },
    { id: 'accordion', name: '折叠展开', note: '点标题展开内容，内容淡入，箭头同步旋转。' },
    { id: 'accordion2', name: '折叠面板', note: '原生 details 的展开收起，键盘与读屏天然可用。' },
    { id: 'flip', name: '卡片翻转', note: '悬停时卡片绕 Y 轴翻到背面，展示更多信息。' },
    { id: 'toggle-switch', name: '开关拨动', note: '点击开关，滑块与轨道颜色一起过渡，状态即点即生效。' },
  ]},
  { key: 'loading', title: '加载', items: [
    { id: 'ring', name: '进度环', note: '圆形进度用描边环绕一圈，百分比实时可读。' },
    { id: 'count-up', name: '数字滚动', note: '数字从零滚到目标值，缓动越接近越慢。' },
    { id: 'dots', name: '加载三点', note: '三个圆点依次弹跳，最常见的等待动画。' },
    { id: 'spring-bar', name: '弹簧进度', note: '进度条到达目标时轻微过冲回弹，像真有弹性。' },
    { id: 'skeleton', name: '骨架屏', note: '先铺灰色占位块并做流光，内容到达后替换，减少空白焦虑。' },
    { id: 'breath', name: '骨架呼吸', note: '占位块以呼吸节奏明暗交替，表达仍在加载。' },
    { id: 'typewriter', name: '打字机', note: '文字一个字符一个字符出现，光标闪烁等待。' },
    { id: 'counter', name: '数字滚动', note: '数字从 0 递增到目标值，变化过程可见，比直接跳到结果更有反馈。' },
  ]},
  { key: 'transition', title: '过渡', fill: true, items: [
    { id: 'carousel', name: '轮播', note: '左右按钮、方向键或按住拖动切换幻灯片，位移只用 transform，不触发重排。' },
    { id: 'drawer', name: '抽屉', note: '从右侧滑出面板，背景变暗，Esc 或点遮罩关闭。' },
    { id: 'drawer-swipe', name: '侧滑抽屉', note: '点按钮抽屉从右侧滑入；按住面板向右拖可关，Esc 与遮罩也能关。' },
    { id: 'layout', name: '布局过渡', note: '同一批卡片在列表与网格之间切换，卡片高度跟着过渡。' },
    { id: 'parallax', name: '视差卡片', note: '滚动时卡片背景与前景以不同速度移动，产生深度。' },
    { id: 'loupe', name: '图片放大镜', note: '指针移到图上，局部放大跟随移动，细节一目了然。' },
    { id: 'page', name: '页面转场', note: '同站跳转时旧页淡出、新页带着 9px 位移淡入，全站已启用。' },
    { id: 'sticky-shrink', name: '粘性头部收缩', note: '向下滚动时顶部栏变矮、字号变小，给内容让出空间。' },
    { id: 'swipe-delete', name: '列表删除滑出', note: '向左滑动列表项露出删除按钮，点删除滑出消失。' },
    { id: 'longpress', name: '长按删除', note: '按住按钮 600 毫秒进入确认态，松开执行删除。' },
  ]},
];

/* 演示控件内部的文案表：键是中文原文，值是英文对应句。渲染器只有一份（motionDemo），
   中文侧取原文、英文侧查这里——绝不复制第二套 markup（同一套 CSS 动画与交互逻辑只有一份，
   复制渲染器就等于复制样式表）。段落按「一个文本节点 = 一条键」切，句子中间的数字不拆键。
   漏翻的键在 build 期直接抛错，别让中文悄悄漏进英文页：en/motion.html 的汉字数就是这条的验收标准。 */
const MOTION_DEMO_EN = {
  '移上来试试': 'Try hovering',
  '选择分类': 'Pick a category',
  '前端基础': 'Frontend basics',
  '浏览器与网络': 'Browsers & networks',
  '数据与存储': 'Data & storage',
  '磁吸按钮': 'Magnet button',
  '把指针移进来': 'Move the pointer in',
  '已全站启用，无需额外操作。悬停链接变圆环、输入框变竖线。': 'Live site-wide, nothing else to do. Hovered links become a ring, inputs become a caret.',
  '指针移动，背景跟着亮': 'Move the pointer, the backdrop lights up',
  '在这里画圈': 'Draw a circle here',
  '方案 A': 'Option A',
  '倾斜一点更有分量': 'A slight tilt gives it weight',
  '商品标题': 'Product title',
  '收藏': 'Save',
  '加入': 'Add',
  '悬停我': 'Hover me',
  '这是一条提示气泡': 'This is a tooltip',
  '移进来照亮': 'Move in to light it up',
  '卡片': 'Card',
  '移过去': 'Move over',
  '基础': 'Basics',
  '进阶': 'Advanced',
  '实战': 'In practice',
  '第一条内容：先把结构写清楚。': 'First panel: nail the structure first.',
  '第二条内容：再把交互接上。': 'Second panel: wire up the interaction.',
  '第三条内容：最后才谈性能。': 'Third panel: talk performance last.',
  '背面 · 更多信息': 'Back · more detail',
  '参数与备注写在这面': 'Parameters and notes live here',
  '切换菜单': 'Toggle menu',
  '点我一下': 'Click me',
  '提交': 'Submit',
  '条词条已收录': 'terms collected',
  '弹一条提示': 'Show a toast',
  '打开抽屉': 'Open drawer',
  '切换布局': 'Switch layout',
  '运费与配送': 'Shipping & delivery',
  '满 99 免运费，工作日 48 小时内发出。': 'Free shipping over 99, dispatched within 48 hours on weekdays.',
  '打开弹窗': 'Open modal',
  '手机号': 'Phone number',
  '校验': 'Validate',
  '全站已启用：点击任意词条，注意新页淡入时的 9px 位移。': 'Live site-wide: open any term and watch the 9px fade-in on the new page.',
  '点我荡开波纹': 'Click me for a ripple',
  '输入框焦点光晕': 'Focus glow on inputs',
  '点击聚焦，外圈亮起': 'Click to focus, the ring lights up',
  '正面 · 悬停翻转': 'Front · hover to flip',
  '移上来看看背面': 'Hover to see the back',
  '点我叠一条提示': 'Stack a toast',
  '向下滚动我会变矮': 'Scroll down and I shrink',
  '滚动查看': 'Scroll to see',
  '日': 'Day',
  '周': 'Week',
  '月': 'Month',
  '开关即点即生效': 'Switches apply instantly',
  '数字滚到 8421': 'Counts up to 8421',
  '脉冲按钮': 'Pulse button',
  'Tab 到我，看焦点环': 'Tab to me, see the focus ring',
  '打字机一个字符一个字符地出现。': 'The typewriter reveals one character at a time.',
  '为什么是折叠面板？': 'Why an accordion?',
  '收纳次要内容，需要时展开，页面保持干净。': 'Tuck secondary content away, expand it when needed, keep the page clean.',
  '到达目标时轻微回弹': 'A slight overshoot on arrival',
  '视差卡片': 'Parallax card',
  '滚动页面试试': 'Scroll the page',
  '放大镜': 'Loupe',
  '放大镜示例图': 'Loupe sample image',
  '向左滑我': 'Swipe me left',
  '删除': 'Delete',
  '再滑一条': 'Swipe another',
  '按住 600ms 确认删除': 'Press and hold 600ms to delete',
  '手机号格式不正确，需要 11 位数字': 'That phone number is invalid; it needs 11 digits',
  '再来一条消息': 'One more message',
  '悬停浮起': 'Hover to lift',
  '侧滑抽屉': 'Slide-in drawer',
  '从右侧滑入，Esc 或点遮罩关闭。': 'Slides in from the right; Esc or the mask closes it.',
  '关闭': 'Close',
};

/* 取文案的函数工厂：中文侧是恒等函数（换 locale 不改中文一个字节），英文侧查表，
   查不到就抛错——宁可 build 失败，也不让中文混进英文页。 */
function motionDemoText(locale) {
  if (locale !== 'en') return (s) => s;
  return (s) => {
    const hit = MOTION_DEMO_EN[s];
    if (hit === undefined) throw new Error('motionDemo 缺英文文案：' + s);
    return hit;
  };
}

function motionDemo(id, locale) {
  const x = motionDemoText(locale);
  switch (id) {
    case 'hover': return '<button type="button" class="md-btn md-hover">' + x('移上来试试') + '</button>';
    case 'dropdown': return '<div class="md-dd"><button type="button" class="md-btn" data-dd-toggle aria-expanded="false">' + x('选择分类') + '</button><ul class="md-dd__list" data-dd-list hidden><li>' + x('前端基础') + '</li><li>' + x('浏览器与网络') + '</li><li>' + x('数据与存储') + '</li></ul></div>';
    case 'magnetic': return '<button type="button" class="md-btn md-magnet" data-magnet>' + x('磁吸按钮') + '</button>';
    case 'tilt': return '<div class="md-tiltbox" data-tilt><span>' + x('把指针移进来') + '</span></div>';
    case 'cursor': return '<p class="md-note">' + x('已全站启用，无需额外操作。悬停链接变圆环、输入框变竖线。') + '</p>';
    case 'pointer-bg': return '<div class="md-pointerbg" data-pointerbg><span>' + x('指针移动，背景跟着亮') + '</span></div>';
    case 'trail': return '<div class="md-trail" data-trail><span>' + x('在这里画圈') + '</span></div>';
    case 'card-tilt': return '<div class="md-card3d"><b>' + x('方案 A') + '</b><span>' + x('倾斜一点更有分量') + '</span></div>';
    case 'reveal': return '<div class="md-reveal"><b>' + x('商品标题') + '</b><span class="md-reveal__actions"><button type="button" class="md-btn md-btn--sm">' + x('收藏') + '</button><button type="button" class="md-btn md-btn--sm">' + x('加入') + '</button></span></div>';
    case 'tooltip': return '<span class="md-tipwrap"><button type="button" class="md-btn" aria-describedby="md-tip">' + x('悬停我') + '</button><span class="md-tip" id="md-tip" role="tooltip">' + x('这是一条提示气泡') + '</span></span>';
    case 'spotlight': return '<div class="md-spot" data-spot><span>' + x('移进来照亮') + '</span></div>';
    case 'shared': return '<div class="md-shared"><div class="md-shared__col"><span class="md-shared__chip" data-shared>' + x('卡片') + '</span></div><div class="md-shared__col"><button type="button" class="md-btn md-btn--sm" data-shared-move>' + x('移过去') + '</button></div></div>';
    case 'carousel': return '<div class="md-carousel"><div class="md-carousel__track" data-carousel-track><div class="md-slide">1</div><div class="md-slide">2</div><div class="md-slide">3</div></div><div class="md-carousel__bar"><button type="button" class="md-btn md-btn--sm" data-carousel-prev>←</button><button type="button" class="md-btn md-btn--sm" data-carousel-next>→</button></div></div>';
    case 'tabs': return '<div class="md-tabs"><div class="md-tabs__bar" role="tablist"><button type="button" class="md-tabs__btn is-on" data-tab="0" role="tab" aria-selected="true" data-tab-text="' + esc(x('第一条内容：先把结构写清楚。')) + '">' + x('基础') + '</button><button type="button" class="md-tabs__btn" data-tab="1" role="tab" aria-selected="false" data-tab-text="' + esc(x('第二条内容：再把交互接上。')) + '">' + x('进阶') + '</button><button type="button" class="md-tabs__btn" data-tab="2" role="tab" aria-selected="false" data-tab-text="' + esc(x('第三条内容：最后才谈性能。')) + '">' + x('实战') + '</button></div><p class="md-tabs__panel" data-tab-panel>' + x('第一条内容：先把结构写清楚。') + '</p></div>';
    case 'morph': return '<button type="button" class="md-burger" data-morph aria-label="' + x('切换菜单') + '"><i></i><i></i><i></i></button>';
    case 'ripple': return '<button type="button" class="md-btn md-ripple" data-ripple>' + x('点我一下') + '</button>';
    case 'success': return '<button type="button" class="md-btn md-success" data-success>' + x('提交') + '</button>';
    case 'counter': return '<div class="md-counter"><b data-counter>0</b><span>' + x('条词条已收录') + '</span></div>';
    case 'toast': return '<button type="button" class="md-btn" data-md-toast>' + x('弹一条提示') + '</button>';
    case 'drawer': return '<button type="button" class="md-btn" data-drawer-open>' + x('打开抽屉') + '</button>';
    case 'layout': return '<div class="md-layout" data-layout><span></span><span></span><span></span></div><button type="button" class="md-btn md-btn--sm" data-layout-toggle>' + x('切换布局') + '</button>';
    case 'accordion': return '<div class="md-acc" data-acc><button type="button" class="md-acc__head" aria-expanded="false">' + x('运费与配送') + '<i></i></button><div class="md-acc__body" hidden><p>' + x('满 99 免运费，工作日 48 小时内发出。') + '</p></div></div>';
    case 'skeleton': return '<div class="md-skel" data-skel><span></span><span></span><span></span></div>';
    case 'modal': return '<button type="button" class="md-btn" data-modal-open>' + x('打开弹窗') + '</button>';
    case 'error': return '<div class="md-err"><input class="md-input" data-err-input value="abc" aria-label="' + x('手机号') + '"><span class="md-err__msg" data-err-msg></span></div><button type="button" class="md-btn md-btn--sm" data-err-check>' + x('校验') + '</button>';
    case 'page': return '<p class="md-note">' + x('全站已启用：点击任意词条，注意新页淡入时的 9px 位移。') + '</p>';
    case 'ripple2': return '<button type="button" class="md-btn md-ripple" data-ripple>' + x('点我荡开波纹') + '</button>';
    case 'focus-glow': return '<label class="md-field">' + x('输入框焦点光晕') + '<input type="text" placeholder="' + x('点击聚焦，外圈亮起') + '" data-focus-glow></label>';
    case 'flip': return '<div class="md-flip" data-flip><div class="md-flip__in"><span class="md-flip__face"><b>' + x('正面 · 悬停翻转') + '</b><span>' + x('移上来看看背面') + '</span></span><span class="md-flip__face md-flip__face--back"><b>' + x('背面 · 更多信息') + '</b><span>' + x('参数与备注写在这面') + '</span></span></div></div>';
    case 'toast-stack': return '<div class="md-toaststack"><button type="button" class="md-btn" data-toast-trigger>' + x('点我叠一条提示') + '</button></div>';
    case 'sticky-shrink': return '<div class="md-stickyscene"><div class="md-stickyhead" data-sticky-head>' + x('向下滚动我会变矮') + '</div><div class="md-stickybody"><span>' + x('滚动查看') + '</span><span>' + x('滚动查看') + '</span><span>' + x('滚动查看') + '</span><span>' + x('滚动查看') + '</span></div></div>';
    case 'breath': return '<div class="md-breath" aria-hidden="true"><span></span><span></span><span></span></div>';
    case 'tab-slider': return '<div class="md-tabslide" data-tab-slide><button type="button" class="is-on" data-tabslide-btn>' + x('日') + '</button><button type="button" data-tabslide-btn>' + x('周') + '</button><button type="button" data-tabslide-btn>' + x('月') + '</button><i data-tabslide-bar></i></div>';
    case 'toggle-switch': return '<label class="md-switch"><input type="checkbox" data-toggle-switch><i></i><span>' + x('开关即点即生效') + '</span></label>';
    case 'ring': return '<div class="md-ring" data-ring style="--p:66"><b>66%</b></div>';
    case 'count-up': return '<div class="md-countup"><b data-count-up="8421">0</b><span>' + x('数字滚到 8421') + '</span></div>';
    case 'dots': return '<div class="md-dots" aria-hidden="true"><i></i><i></i><i></i></div>';
    case 'pulse': return '<button type="button" class="md-btn md-pulse">' + x('脉冲按钮') + '</button>';
    case 'focus-ring': return '<button type="button" class="md-btn md-focusring">' + x('Tab 到我，看焦点环') + '</button>';
    case 'typewriter': return '<p class="md-typewriter" data-typewriter data-text="' + x('打字机一个字符一个字符地出现。') + '"></p>';
    case 'accordion2': return '<details class="md-acc"><summary>' + x('为什么是折叠面板？') + '</summary><p>' + x('收纳次要内容，需要时展开，页面保持干净。') + '</p></details>';
    case 'spring-bar': return '<div class="md-springbar"><i data-spring-bar></i><span>' + x('到达目标时轻微回弹') + '</span></div>';
    case 'parallax': return '<div class="md-parallax" data-parallax><b>' + x('视差卡片') + '</b><span>' + x('滚动页面试试') + '</span></div>';
    case 'loupe': return '<div class="md-loupe" data-loupe><img src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22320%22 height=%22180%22%3E%3Crect width=%22320%22 height=%22180%22 fill=%22%23ffb37d%22/%3E%3Ccircle cx=%22160%22 cy=%2290%22 r=%2260%22 fill=%22%23ff6600%22/%3E%3Ctext x=%22160%22 y=%2298%22 text-anchor=%22middle%22 font-size=%2222%22 fill=%22%232a251d%22%3E' + x('放大镜') + '%3C/text%3E%3C/svg%3E" alt="' + x('放大镜示例图') + '" width="320" height="180"><i></i></div>';
    case 'swipe-delete': return '<ul class="md-swipe"><li data-swipe-item><span>' + x('向左滑我') + '</span><button type="button" data-swipe-del>' + x('删除') + '</button></li><li data-swipe-item><span>' + x('再滑一条') + '</span><button type="button" data-swipe-del>' + x('删除') + '</button></li></ul>';
    case 'longpress': return '<button type="button" class="md-btn md-longpress" data-longpress>' + x('按住 600ms 确认删除') + '</button>';
    case 'shake': return '<label class="md-field md-field--shake"><input type="text" value="1380013800" data-shake-input><span data-shake-msg>' + x('手机号格式不正确，需要 11 位数字') + '</span></label>';
    case 'bounce-badge': return '<div class="md-badgebox"><span class="md-badge" data-bounce-badge>3</span><button type="button" class="md-btn md-btn--sm" data-badge-bump>' + x('再来一条消息') + '</button></div>';
    case 'hover-lift': return '<div class="md-lift">' + x('悬停浮起') + '</div>';
    case 'drawer-swipe': return '<div class="md-drawer2"><button type="button" class="md-btn" data-drawer2-open>' + x('打开抽屉') + '</button><div class="md-drawer2__mask" data-drawer2-mask hidden></div><aside class="md-drawer2__panel" data-drawer2-panel hidden><b>' + x('侧滑抽屉') + '</b><p>' + x('从右侧滑入，Esc 或点遮罩关闭。') + '</p><button type="button" class="md-btn md-btn--sm" data-drawer2-close>' + x('关闭') + '</button></aside></div>';
    default: return '';
  }
}

function motionBlock(t) {
  if (!t.motion || !t.motion.id) return '';
  return '<section class="block card-block" id="motion"><h2>现场动效</h2>'
    + '<p class="block__note">' + esc(t.motion.label || '') + '</p>'
    + '<div class="md-demo md-demo--wide">' + motionDemo(t.motion.id) + '</div>'
    + '<p class="block__note"><a href="' + (t.motion.base || '../') + 'motion/index.html">看全部 26 个动效 →</a></p></section>';
}

/* 动效页的放大面板：全页只有一个，50 张卡共用（id 与卡片上的 aria-controls 对齐）。
   里面刻意不放第二份演示 DOM——src/main.js 把那张卡里活的 .md-demo 整个搬进来，关掉再搬回原位，
   所以演示的状态和事件监听都还在。克隆一份会得到一屏没有监听的死按钮：磁吸、拖尾、轮播
   这些演示都是初始化时直接绑在节点上的，克隆体拿不到。
   默认态交给 CSS（.md-fxmodal 没有 .is-open 时不可见），所以没有 JS 也不会露出一个空遮罩。 */
function fxPanel(locale) {
  const en = locale === 'en';
  return '<div class="md-fxmodal" data-fxmodal>'
    + '<div class="md-fxmodal__scrim" data-fxmodal-close></div>'
    + '<div class="md-fxmodal__panel" id="fx-panel" role="dialog" aria-modal="true" aria-label="' + (en ? 'Enlarged demo' : '放大演示') + '">'
    + '<div class="md-fxmodal__head"><h2 class="md-fxmodal__title"></h2><em class="md-fxmodal__num"></em>'
    + '<button type="button" class="md-btn md-btn--sm" data-fxmodal-close>' + (en ? 'Close' : '关闭') + '</button></div>'
    + '<p class="md-fxmodal__note"></p>'
    + '<div class="md-fxmodal__stage"></div>'
    + '</div></div>';
}

function motionPage(groups, base) {
  const flat = MOTION_GROUPS.flatMap((x) => x.items);
  const totalCount = flat.length;
  // 侧栏与顶部胶囊共用同一份分组（动效的分组维度就是 MOTION_GROUPS，计数取 items.length）
  const dims = MOTION_GROUPS.map((g) => ({ key: g.key, id: 'fxg-' + g.key, title: g.title, count: g.items.length }));
  const groupHtml = MOTION_GROUPS.map((g) => {
    // 名字与序号包成一个真按钮：整张卡的键盘入口（Tab 到位、Enter/Space 打开），
    // 收藏星必须留在按钮外面——按钮里再套按钮是非法结构，读屏也分不开两个动作。
    const cards = g.items.map((it) => '<li class="md-card" id="fx-' + esc(it.id) + '">'
      + '<div class="md-card__head"><button type="button" class="md-card__open" data-fx-open="' + esc(it.id) + '" aria-expanded="false" aria-controls="fx-panel">'
      + '<b>' + esc(it.name) + '</b><em>' + String(flat.findIndex((x) => x.id === it.id) + 1) + ' / ' + totalCount + '</em></button>'
      + favButton('fx:' + it.id, '收藏动效 ' + it.name) + '</div>'
      + '<p class="md-card__note">' + esc(it.note) + '</p>'
      + '<div class="md-demo">' + motionDemo(it.id) + '</div></li>').join('');
    // 分组标题与首页/收藏页的 .cat-title 同款；不加 .card-block 边框，卡片宽度才与词条页、风格库一致
    // id 用 fxg-<key>：卡片自己的锚点是 fx-<item id>（favorites-data.json 指向它），两者不能撞
    return '<section class="block" id="fxg-' + esc(g.key) + '" data-cat-section="' + esc(g.key) + '">'
      + '<h2 class="cat-title">' + esc(g.title) + '<span>' + g.items.length + ' 个</span></h2>'
      + '<ul class="mdgrid' + (g.fill ? ' mdgrid--fill' : '') + '">' + cards + '</ul></section>';
  }).join('');
  const body = catalogWrap(base,
    crumbHtml(base, [{ label: '动效' }])
    + '<header class="page-head"><h1>' + MOTION_GROUPS.length + ' 组交互示例 · ' + totalCount + ' 个动效细节</h1><p>每个都能真的操作：鼠标移上去、点一下、拖一下，看它怎么反应</p></header>'
    + groupHtml, {
    locale: 'zh',
    active: 'motion',
    side: groupSubNav(dims, '目录', '动效分组'),
    sideLabel: '动效分组',
  })
    + '<div class="md-drawer" data-drawer hidden><div class="md-drawer__panel"><h2>筛选</h2><p>从右侧滑出的面板，常用于筛选或详情。</p><button type="button" class="md-btn md-btn--sm" data-drawer-close>关闭</button></div></div>'
    + '<div class="md-modal" data-modal hidden><div class="md-modal__box" role="dialog" aria-modal="true" aria-label="确认"><h2>确认删除？</h2><p>这个动作不可撤销。</p><button type="button" class="md-btn md-btn--sm" data-modal-close>取消</button></div></div>'
    + '<div class="md-toaster" data-toaster aria-live="polite"></div>'
    + fxPanel('zh');
  return layout({ title: '动效演示 · ' + totalCount + ' 个 · ' + SITE_NAME, desc: totalCount + ' 个可直接操作的网页微动效：悬停、磁吸、拖尾、轮播、抽屉、骨架屏等。', path: '/motion/index.html', base, body, wide: false, page: 'home', extraAttrs: ' data-longpage' });
}

/* ── 英文动效页（en/motion.html）────────────────────────────────────────
   内容源是 data/motion-en.json：从 MOTION_GROUPS 逐条抽字面量翻译来的，6 组 50 条。
   key / id 是锚点（fxg-<key>、fx-<id>）与 CSS 选择器，与中文侧逐条同源，不能改。
   动效演示本体（motionDemo）是共用的：CSS 动画与交互逻辑只有一份，英文页只换卡片的
   name / note 与外层文案，绝不复制第二套样式——分包靠 pageGroupOf / cssUsageGroupOf
   把 /en/motion.html 判进 motion 组，与中文页共用 motioncore + motion 两个分包。 */
const MOTION_EN_FILE = path.join(ROOT, 'data', 'motion-en.json');
const MOTION_EN = JSON.parse(fs.readFileSync(MOTION_EN_FILE, 'utf8')).groups;
const MOTION_EN_COUNT = MOTION_EN.reduce((n, g) => n + g.items.length, 0);

function enMotionPage(base) {
  const t = ui('en');
  const flat = MOTION_EN.flatMap((g) => g.items);
  const totalCount = flat.length;
  // 侧栏与顶部胶囊共用同一份分组（计数取 items.length），与中文页同一套 groupSubNav / groupChips
  const dims = MOTION_EN.map((g) => ({ key: g.key, id: 'fxg-' + g.key, title: g.title, count: g.items.length }));
  const groupHtml = MOTION_EN.map((g) => {
    // 与中文页同一套结构：名字+序号是真按钮（keyboard 入口），收藏星在按钮外
    const cards = g.items.map((it) => '<li class="md-card" id="fx-' + esc(it.id) + '">'
      + '<div class="md-card__head"><button type="button" class="md-card__open" data-fx-open="' + esc(it.id) + '" aria-expanded="false" aria-controls="fx-panel">'
      + '<b>' + esc(it.name) + '</b><em>' + String(flat.findIndex((x) => x.id === it.id) + 1) + ' / ' + totalCount + '</em></button>'
      + favButton('fx:' + it.id, t.favMotion + ' ' + it.name) + '</div>'
      + '<p class="md-card__note">' + esc(it.note) + '</p>'
      + '<div class="md-demo">' + motionDemo(it.id, 'en') + '</div></li>').join('');
    return '<section class="block" id="fxg-' + esc(g.key) + '" data-cat-section="' + esc(g.key) + '">'
      + '<h2 class="cat-title">' + esc(g.title) + '<span>' + g.items.length + ' ' + esc(t.motionItems) + '</span></h2>'
      + '<ul class="mdgrid' + (g.fill ? ' mdgrid--fill' : '') + '">' + cards + '</ul></section>';
  }).join('');
  const h1 = fillNumbers(t.motionH1, { groups: MOTION_EN.length, items: totalCount });
  const body = catalogWrap(base,
    crumbHtml(base, [{ label: t.navMotion }], { locale: 'en' })
    + '<header class="page-head"><h1>' + esc(h1) + '</h1><p>' + esc(t.motionLede) + '</p></header>'
    + groupHtml, {
    locale: 'en',
    active: 'motion',
    side: groupSubNav(dims, t.motionGroups, t.motionGroups),
    sideLabel: t.motionGroups,
  })
    // 抽屉 / 弹窗 / 提示条三块是演示的外壳：卡片里的 data-drawer-open 等按钮要落到这里，
    // 与中文页同一份标记，缺一个就有演示点了没反应。文字取 UI_STRINGS.en（标注文案也算文案：
    // aria-label 由读屏读出来），中文页那句仍写在 motionPage 里，一个字都没动。
    + '<div class="md-drawer" data-drawer hidden><div class="md-drawer__panel"><h2>' + esc(t.drawerTitle) + '</h2><p>' + esc(t.drawerText) + '</p><button type="button" class="md-btn md-btn--sm" data-drawer-close>' + esc(t.drawerClose) + '</button></div></div>'
    + '<div class="md-modal" data-modal hidden><div class="md-modal__box" role="dialog" aria-modal="true" aria-label="' + esc(t.modalLabel) + '"><h2>' + esc(t.modalTitle) + '</h2><p>' + esc(t.modalText) + '</p><button type="button" class="md-btn md-btn--sm" data-modal-close>' + esc(t.modalCancel) + '</button></div></div>'
    + '<div class="md-toaster" data-toaster aria-live="polite"></div>'
    + fxPanel('en');
  return layout({ title: t.navMotion + ' · ' + totalCount + ' ' + t.motionItems + ' · ' + t.brand, desc: h1 + '. ' + t.motionLede,
    path: '/en/motion.html', altPath: '/motion/index.html', base, body, locale: 'en', wide: false, page: 'home', extraAttrs: ' data-longpage' });
}

/* ── 英文版：只为已有 terms-en/<slug>.json 的词条生成页面 ── */
const EN_DIR = path.join(ROOT, 'terms-en');

function readEnTerms() {
  if (!fs.existsSync(EN_DIR)) return new Map();
  const map = new Map();
  for (const f of fs.readdirSync(EN_DIR).filter((x) => x.endsWith('.json'))) {
    const item = JSON.parse(fs.readFileSync(path.join(EN_DIR, f), 'utf8'));
    map.set(item.slug, item);
  }
  return map;
}

/* 英文页的页间顺序：分类顺序（CAT_ORDER）→ 分类内原顺序，与中文侧同一个维度。
   中文侧 prev/next 用 terms 的全局顺序，英文侧照抄会出现「相邻那条没有英文页」的空档，
   所以按英文页实际集合重排一遍。 */
let EN_TERM_ORDER = null;
function enTermOrder() {
  if (EN_TERM_ORDER) return EN_TERM_ORDER;
  const left = new Map(EN_CATS.map((c) => [c.slug, c.list]));
  const flat = [];
  CAT_ORDER.forEach((slug) => { flat.push(...(left.get(slug) || [])); left.delete(slug); });
  left.forEach((list) => flat.push(...list));   // 兜底：不在 CAT_ORDER 里的分类排到最后
  EN_TERM_ORDER = flat;
  return flat;
}

/* 英文名查表：页间导航与相关词条只显示英文名——中文名在英文页上就是汉字残留。
   名字取自 terms/<slug>.json 的 en 字段（terms-en 只有正文，没有名字）。 */
let EN_LABEL = new Map();

/* 页内目录：只列这一页真的渲染出来的区块（main.js 的 initToc 要求每个锚点都有落点，
   缺一个就整块不生效）。短标签是给 76px 侧轨与 375 下的横条用的。
   与中文侧 TOC_ITEMS 同一组、同一顺序（提示词 → 分步 → 选择题 → 要点 → 接着学 → 延伸阅读）：
   切语言之后槽位不动，肌肉记忆才成立；以前这里是 pre/flow/points/prompts/quiz/related/references
   七项、首个槽讲前置知识，中文侧首个槽讲提示词卡，同一页切语言要重新找位置。
   前置知识不再占一个槽：它与中文侧一样只作为正文里的一块（#pre 仍在，只是不进目录），
   标题区（what）也不进目录——它就在页面顶部，点了不移动。
   references 只在有 further 的页面上出现。 */
const EN_TOC_ITEMS = [['prompts', 'Prompts'], ['flow', 'Steps'],
  ['quiz', 'Quiz'], ['points', 'Points'], ['learn', 'Learn next'], ['references', 'Sources']];

/* 英文页纠错入口：与中文侧同一个 GitHub Issue 新建页，模板文字换成英文。
   链接一律指向存在的页面，所以 slug 走的是英文页自己的地址。 */
function enTermIssueHref(zh) {
  const title = '[Term fix] ' + zh.en + ' (' + zh.slug + ')';
  const body = [
    '### What is wrong',
    '(the number of the point, the step, or the sentence is enough)',
    '',
    '### How should it read',
    '',
    '---',
    '- Term: ' + zh.en,
    '- slug: ' + zh.slug,
    '- Page: ' + SITE + '/en/t/' + zh.slug + '.html',
  ].join('\n');
  return REPO_URL + '/issues/new?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
}

/* 「接着学」的两组链接：与中文侧同形同日径——.learning-links 3 条「进阶」+ .related-links 3 条
   「相关/前置」，合计 6 条，与中文词条页的 6 条关系一一对齐（中文侧是 termPageExtras 的
   nextUp 3 条 + relatedTerms 3 条）。
   进阶 = 同分类里排在本条之后的 3 条，与中文侧同一公式，只是顺序取英文页自己的 enTermOrder；
   相关 = canonical（上位概念）+ relatedTerms 的同分类/先知道加权 + prerequisites，与中文侧同一套取数。
   每一步都过 EN_SLUGS —— 没有英文页的 slug 一个都不渲染，英文站不留死链；名字只取英文名。
   relatedStyles 存的是风格 slug，不是词条，过不了这一关。两组之间去重：进阶里已经出现的 slug
   不再进相关，读者数下来就是 6 条不同的关系；真遇上分类里英文字条不够（进阶不足 3 条）时，
   相关按缺口补到 6 条总数，两边关系数仍一致。 */
function enLearnGroups(zh) {
  const ok = (slug) => typeof slug === 'string' && !!slug && slug !== zh.slug && EN_SLUGS.has(slug) && EN_LABEL.has(slug);
  const order = enTermOrder();
  const catList = order.filter((x) => x.category === zh.category);
  const meAt = catList.findIndex((x) => x.slug === zh.slug);
  const afterMe = catList.slice(meAt + 1).filter((x) => ok(x.slug));
  const nextUp = (afterMe.length ? afterMe : catList.filter((x) => ok(x.slug))).slice(0, 3).map((x) => x.slug);
  const related = [];
  const add = (slug) => {
    if (!ok(slug) || nextUp.indexOf(slug) >= 0 || related.indexOf(slug) >= 0) return;
    related.push(slug);
  };
  add(zh.canonical);
  relatedTerms(zh, order, 8).forEach((x) => add(x.slug));
  (zh.prerequisites || []).forEach(add);
  catList.forEach((x) => add(x.slug));   // 兜底：同分类里还没被选中的，补满这一组
  return { nextUp, related: related.slice(0, 6 - nextUp.length) };
}

function enTermPage(zh, en, base) {
  const t = ui('en');
  const catEn = catName(zh.category, 'en');
  const catHref = base + 'en/' + zh.category + '/index.html';
  // 页间导航：按英文页顺序取相邻两条，只显示英文名
  const order = enTermOrder();
  const at = order.findIndex((x) => x.slug === zh.slug);
  const prev = at > 0 ? order[at - 1] : null;
  const next = at >= 0 && at < order.length - 1 ? order[at + 1] : null;
  const enName = (slug) => EN_LABEL.get(slug) || slug;
  // 前置知识：与中文侧同一个 .prerequisite-row 契约，只是链接走 en/t/。
  // 没有英文页的 slug 一个都不渲染（英文站不留死链），名字取英文名而不是 slug。
  const pre = (zh.prerequisites || []).filter((slug) => EN_SLUGS.has(slug)).map((slug) =>
    '<a class="c-ref c-link" href="' + base + 'en/t/' + slug + '.html">' + esc(enName(slug)) + '</a>').join(' ');
  const points = (en.points || []).map((p, i) => '<div class="point"><h3 class="point__title"><span class="point__no">'
    + (i + 1) + '</span>' + esc(p.title) + '</h3><p>' + esc(p.body) + '</p></div>').join('');
  const steps = (en.flow && en.flow.steps || []).map((s, i) => '<li class="enstep"><span class="enstep__no">' + (i + 1) + '</span>'
    + '<span class="enstep__main"><b>' + esc(s.label) + '</b><p>' + esc(s.caption) + '</p></span></li>').join('');
  // 自测：与中文侧同机制——正确项不带任何预置标记（class 与「answer」徽章都不出现在初始 DOM），
  // 选项是可点的按钮，点完才由 src/main.js 的 initEnQuiz() 标对错、露出解析与重做按钮。
  const quiz = en.quiz ? '<section class="sec" id="quiz" data-enquiz data-answer="' + en.quiz.answer + '"><h2 class="block__title">' + t.quiz + '</h2>'
    + '<p class="lead">' + esc(en.quiz.question) + '</p>'
    + '<ol class="enquiz">' + en.quiz.options.map((o, i) => '<li><button type="button" class="enquiz__opt" data-quiz-opt="' + i + '" aria-pressed="false">'
      + '<span class="enquiz__letter" aria-hidden="true">' + 'ABC'[i] + '</span><span class="enquiz__label">' + esc(o) + '</span></button></li>').join('') + '</ol>'
    + '<p class="enquiz__explain" data-quiz-explain hidden><b>' + t.quizCorrect + ': ' + 'ABC'[en.quiz.answer] + '</b> · ' + esc(en.quiz.explain) + '</p>'
    + '<button type="button" class="enquiz__reset" data-quiz-reset hidden>' + t.quizReset + '</button></section>' : '';
  // 接着学：两组链接，锚点与标题跟中文侧对齐（id=learn、t.nextup），类名也与中文侧同一套
  // （.learning-links 进阶 / .related-links 相关），中英目录同一槽位指同一块内容。
  // 英文侧不渲染 <small>：中文卡片那行小字是英文名，英文页主名已经是英文名，再写一遍是同一句话。
  const learn = enLearnGroups(zh);
  const learnLink = (slug, i) => '<a class="c-ref c-link" href="' + base + 'en/t/' + slug + '.html">'
    + '<span>' + (i + 1) + '</span><strong>' + esc(enName(slug)) + '</strong><b>→</b></a>';
  const learnHtml = (learn.nextUp.length || learn.related.length)
    ? '<section class="learning-section" id="learn"><h2 class="section-title">' + t.nextup + '</h2>'
      + (learn.nextUp.length ? '<div class="learning-links">' + learn.nextUp.map(learnLink).join('') + '</div>' : '')
      + (learn.related.length ? '<div class="related-links" aria-label="' + t.related + '">' + learn.related.map(learnLink).join('') + '</div>' : '')
      + '</section>'
    : '';
  // 延伸阅读：数据源是 terms-en/<slug>.json 的 further[]（形状与中文侧一致：[{label, url}]），
  // 类名与中文侧同一套（references-section / reference-list / reference-link），标题走 UI_STRINGS.en.further。
  // 缺字段或空数组时整块不出——空壳标题比没有区块更糟（读者点进去什么都没有）。
  const furtherItems = (Array.isArray(en.further) ? en.further : []).map((f) => {
    let host = '';
    try { host = new URL(f.url).hostname.replace('www.', ''); } catch (e) { host = ''; }
    return '<a class="reference-link" href="' + esc(f.url) + '" rel="noopener noreferrer" target="_blank">'
      + '<span class="reference-title">' + esc(f.label) + '</span>'
      + '<span class="reference-source">' + esc(host) + ' ↗</span></a>';
  }).join('');
  const referencesHtml = furtherItems
    ? '<section class="references-section" id="references"><h2 class="section-title">' + esc(t.further) + '</h2>'
      + '<div class="reference-list">' + furtherItems + '</div></section>'
    : '';
  // 目录项只保留这一页真的出现的区块，顺序与正文一致
  const hasSec = { what: true, pre: !!pre, flow: !!steps, points: !!points, prompts: true, quiz: !!quiz, learn: !!(learn.nextUp.length || learn.related.length), references: !!furtherItems };
  const toc = '<nav class="toc" aria-label="' + esc(t.toc) + '"><span class="toc__title">' + esc(t.toc) + '</span><ol class="toc__list">'
    + EN_TOC_ITEMS.filter(([id]) => hasSec[id])
      .map(([id, label]) => '<li><a href="#' + id + '">' + label + '</a></li>').join('')
    + '</ol></nav>';
  // 页内顶栏：面包屑 + 收藏 + 复制 Markdown，与中文侧同一条（收藏存同一个 vd:fav 键，slug 中英相同）
  const topbar = '<div class="detail-topbar">'
    + '<nav class="detail-breadcrumb" aria-label="Breadcrumb">'
    + '<a class="detail-back-button" href="' + catHref + '" aria-label="Back to ' + esc(catEn) + '">'
    + '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></a>'
    + '<a class="breadcrumb-link" href="' + base + 'en/index.html">' + t.home + '</a>'
    + '<span class="breadcrumb-separator">›</span>'
    + '<a class="breadcrumb-link" href="' + catHref + '">' + esc(catEn) + '</a>'
    + '<span class="breadcrumb-separator">›</span>'
    + '<span class="breadcrumb-current">' + esc(zh.en) + '</span></nav>'
    + '<div class="detail-topbar-actions">'
    + '<button type="button" class="favorite-button" data-fav-card="' + esc(zh.slug) + '" aria-pressed="false" aria-label="' + esc(t.favAdd) + '" data-tip="' + esc(t.favAdd) + '">'
    + '<svg class="i-star" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><use href="#i-star"/></svg></button>'
    + '<button type="button" class="detail-copy-markdown" data-copy-md-term aria-label="' + esc(t.copyMd) + '" data-tip="' + esc(t.copyMd) + '">'
    + '<span class="detail-copy-icon"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></span>'
    + '<span class="detail-copy-label">' + esc(t.copyMd) + '</span></button></div></div>';
  const nav = '<nav class="detail-entry-navigation" aria-label="Adjacent terms">'
    + floatNavHtml('left', prev, prev ? 'en/t/' + prev.slug + '.html' : '', base, prev ? enName(prev.slug) : '', '←', 'en')
    + floatNavHtml('right', next, next ? 'en/t/' + next.slug + '.html' : '', base, next ? enName(next.slug) : '', '→', 'en')
    + '</nav>';
  const body = '<div class="detail">' + topbar + nav
    + '<div class="detail-body detail-entry-' + zh.slug + '">'
    + toc
    + '<header class="page-head"><h1>' + esc(zh.en) + ' <em>' + esc(zh.zh) + '</em></h1><p class="block__note">' + esc(catEn) + '</p></header>'
    + '<section class="block card-block" id="what"><h2 class="block__title">' + t.what + '</h2>'
    + '<p class="lead">' + esc(en.definition) + '</p><p class="block__note">' + esc(en.example) + '</p></section>'
    + (pre ? '<section class="sec" id="pre"><h2 class="block__title">' + t.pre + '</h2><p>' + pre + '</p></section>' : '')
    // 正文块顺序与中文侧逐块对齐：提示词 → 分步 → 选择题 → 要点 → 接着学 → 延伸阅读。
    // 前置知识（#pre）与中文侧同样只作为正文的一块、不进目录，所以它排在首个目录槽之前。
    + '<section class="block card-block" id="prompts"><h2 class="block__title">' + t.prompts + '</h2>'
    + '<div class="prompt2"><div class="prompt2__col"><b>Vague</b><p>' + esc(en.prompts.vague) + '</p></div>'
    + '<div class="prompt2__col prompt2__col--good"><b>Precise</b><p>' + esc(en.prompts.precise) + '</p></div></div></section>'
    + (steps ? '<section class="sec" id="flow"><h2 class="block__title">' + t.flow + '</h2><ol class="ensteps">' + steps + '</ol></section>' : '')
    + quiz
    + (points ? '<section class="sec" id="points"><h2 class="block__title">' + t.points + '</h2>' + points + '</section>' : '')
    + learnHtml
    + referencesHtml
    // 纠错入口：与中文侧同一个 GitHub Issue 新建页，只是模板文字换成英文
    + '<p class="term-issue">' + esc(t.issue) + ' <a class="term-issue__link" href="' + esc(enTermIssueHref(zh)) + '" target="_blank" rel="noopener">' + esc(t.issueLink) + '</a></p>'
    + '<p class="block__note"><a href="' + base + 't/' + zh.slug + '.html">' + t.zhPage + '</a></p>'
    + '</div></div>';
  const ld = { '@context': 'https://schema.org', '@type': 'DefinedTerm', name: zh.en, alternateName: zh.zh, description: en.definition, url: SITE + '/en/t/' + zh.slug + '.html' };
  return layout({ title: zh.en + ' — ' + UI_STRINGS.en.brand, desc: en.definition.slice(0, 150), path: '/en/t/' + zh.slug + '.html', altPath: '/t/' + zh.slug + '.html', base, body, ld, locale: 'en', wide: false, ogType: 'article' });
}

/* 英文卡片：与中文首页 catalogCard() 同一套结构与 class（卡片标题、引言、演示区、收藏星标），
   这样 assets/components.css 里 html[data-page="home"] 那一整套卡片规则原样复用，不新增一条样式。
   与中文卡片的三处差别都是「英文站的数据形态」决定的：
   · 标题英文名占主位、中文名降为 span 副标签（中文卡片是反过来的）；
   · 引言取英文词条的 question；
   · 只出 data-cat（subcats.json 只有中文名，英文站没有二级分类），main.js 的 initCatMore()
     对没有 data-sub 的卡片按 c:<cat> 分桶，所以分批补齐照常落到本节网格里。
   base 是「本页目录 → en/」的前缀（与哨兵的 data-base 同一个值），卡片链接因此写成 base + 't/<slug>'：
   片段里 base 传 '' 就得到 t/<slug>，运行时由 initCatMore 按 data-base 补成 ../t/…（与中文侧同一套改写）。 */
function enCard(zh, en, base) {
  const t = ui('en');
  return '<article class="card" data-letter="' + esc(String(zh.en || '').charAt(0).toUpperCase()) + '"'
    + ' data-cat="' + esc(zh.category || '') + '" data-tier="' + esc(zh.tier || '') + '" data-updated="' + esc(String(zh.updated || '')) + '">'
    + '<div class="card-head">'
    + '<a class="card-title-group card-title-link" href="' + base + 't/' + zh.slug + '.html"><h3>' + esc(zh.en) + '<span>' + esc(zh.zh) + '</span></h3></a>'
    + '<button type="button" class="favorite-button" data-fav-card="' + zh.slug + '" aria-pressed="false" aria-label="' + esc(t.favAdd) + '">'
    + '<svg class="i-star" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><use href="#i-star"/></svg></button>'
    + '</div>'
    + '<div class="card-tagline card-quote">“' + esc(en.question) + '”</div>'
    // 缩略图数据源：cardDemo() 只读 t.flow.mock。英文词条现在自带英文 mock，优先用它；
    // 早期没有回填的（或 mock 结构将来缺字段）退回中文词条，保证不出空插图。
    + '<div class="card-demo">' + cardDemo(en.flow && en.flow.mock ? en : zh, 'en') + '</div></article>';
}

/* 英文哨兵 data-base：main.js 的 initCatMore 拿它做两件事——
   fetch(base + 'data/cards-<cat>.json') 与把片段里的 href="t/…" 补成 base + 't/…'。
   英文片段落在 en/data/ 下（中文 data/ 里是中文卡片），所以它记的是「本页目录 → en/」的前缀，
   不是「本页目录 → 站点根」：en/index.html 与 en/all.html 就住在 en/ 里，传 ''；
   en/<分类>/index.html 在下一层，传 EN_SUB_CARD_BASE。片段因此只有一份，
   href 写成 t/<slug>.html，由 base 补成 en/t/ 或 ../t/，与中文侧同一套契约。 */
const EN_CARD_BASE = '';
const EN_SUB_CARD_BASE = '../';

/* 英文的分类节：与中文 homePageSections() 同构（.cat-section + .cat-title + .grid + 哨兵），
   首屏每节 HOME_CARDS 张，其余交给 main.js 的 initCatMore() 按 CAT_BATCH 滚动补齐。
   只给住在 en/ 里的两页用（en/index.html 与 en/all.html）：卡片前缀与哨兵 data-base 都是 EN_CARD_BASE。 */
function enCardSection(cat, enMap) {
  const t = ui('en');
  const shown = cat.list.slice(0, HOME_CARDS);
  const cards = shown.map((zh) => enCard(zh, enMap.get(zh.slug), EN_CARD_BASE)).join('');
  const sentinel = shown.length < cat.list.length ? catSentinel(cat.slug, EN_CARD_BASE, cat.list.length) : '';
  return '<section class="cat-section" id="cat-' + esc(cat.slug) + '" data-cat-section="' + esc(cat.slug) + '">'
    + '<div class="cat-title">' + esc(cat.name) + '<span>' + catSectionCount(cat.list.length, shown.length, t.count, t.showing) + '</span>'
    // 出口：本节只铺首屏 HOME_CARDS 张，其余在同一分类页里。EN_CARD_BASE 是「本页目录 → en/」的前缀
    // （en/index.html 与 en/all.html 都住在 en/ 里），所以分类页在它们眼里就是同级的 <slug>/index.html
    + '<a class="cat-more" href="' + EN_CARD_BASE + esc(cat.slug) + '/index.html">' + esc(t.viewAll) + '</a></div>'
    + '<div class="grid">' + cards + '</div>' + sentinel + '</section>';
}

/* 英文首页侧栏的「浏览 / 更多」两栏：只列英文站真的有的落点。
   风格库与 RSS 仍不列（侧栏是英文站内的短入口表，风格库在页脚、RSS 是订阅源）；
   动效与更新日志有了 en/motion.html、en/changelog.html 就补进来，写法与页脚同一套。 */
function enHomeSide(base) {
  const t = ui('en');
  return '<div class="home-side">'
    + '<p class="home-side__title">' + esc(t.savedBrowse) + '</p>'
    + '<ul class="home-side__list">'
    + '<li><a href="' + base + 'en/all.html">' + esc(t.all) + '<span>' + EN_COUNT + '</span></a></li>'
    + EN_CATS.map((c) => '<li><a href="' + base + 'en/' + c.slug + '/index.html">' + esc(c.name) + '<span>' + c.list.length + '</span></a></li>').join('')
    + '</ul>'
    + '<p class="home-side__title">' + esc(t.footMore) + '</p>'
    + '<ul class="home-side__list">'
    + '<li><a href="' + base + 'en/about.html">' + esc(t.aboutNav) + '</a></li>'
    + '<li><a href="' + base + 'en/start.html">' + esc(t.startNav) + '</a></li>'
    // 与页脚同一格顺序：动效（带条数）在更新日志之前
    + '<li><a href="' + base + 'en/motion.html">' + esc(t.navMotion) + '<span>' + MOTION_EN_COUNT + '</span></a></li>'
    + '<li><a href="' + base + 'en/changelog.html">' + esc(t.navLog) + '</a></li>'
    + '</ul></div>';
}

/* 英文首页：结构与中文首页同构（.catalog-layout 左栏筛选 + 顶部胶囊 + 按分类分节 + 滚动分批）。
   data-page 取 home：中文首页那整套版式（.catalog-layout / .grid / .card / .cd 演示）
   整块写在 html[data-page="home"] 作用域里，取同一个值即与中文页同一份 CSS，不新增任何样式
   （en/favorites.html 已是这个做法）。筛选与分批全部由 src/main.js 的 initCatalogFilter /
   initCatMore 接管，两者都不认语言，只认 data-* 契约。 */
function enIndex(terms, enMap, base) {
  const t = ui('en');
  const mine = terms.filter((x) => enMap.has(x.slug));
  const body = '<div class="catalog-page catalog-directory-page">'
    + '<div class="catalog-layout catalog-directory-layout">'
    + '<aside class="catalog-sidebar" aria-label="' + esc(t.sideLabel) + '">'
    + filterPanel(mine, { locale: 'en' }) + enHomeSide(base)
    + '</aside>'
    + '<div class="grid-wrap">'
    + primaryCatChips(base, 'en', null)
    + '<header class="catalog-heading"><h1>' + esc(UI_STRINGS.en.brand) + '</h1></header>'
    + '<p class="catalog-lede">' + EN_COUNT + ' terms in English, each with a one-line summary</p>'
    // 首屏引导胶囊：中文首页 h1 与导语之下就有一枚（.home-start → start.html），英文侧此前直接跳到
    // 「Frontend 206 terms」，同一个入口在两种语言里各只有一半。导航里的那一项已删（同一屏两个入口
    // 是冗余），这枚胶囊就是唯一入口，所以补一句副标题（startHint，照中文那句译）：只有 Start here
    // 三个字，读者看不出点进去是三条路线。链接落 en/start.html。
    + '<p class="home-start"><a class="home-start__link" href="' + base + 'en/start.html"><b>' + esc(t.startNav) + '</b>: ' + esc(t.startHint) + '</a></p>'
    + EN_CATS.map((c) => enCardSection(c, enMap)).join('')
    + '</div></div></div>';
  return layout({ title: UI_STRINGS.en.brand, desc: 'Technical terms explained in plain English, each with a one-line summary.', path: '/en/index.html', altPath: '/', base, body, locale: 'en', page: 'home' });
}

/* ── 英文站 B 档：中文站有、英文站缺的「机械可生成」页面（all / 10 个分类 / 搜索 / 收藏 / 404）──
   外壳仍是面包屑 + .page-head；all 与 10 个分类页的正文改成与英文首页同一套卡片网格
   （enCard / enCardSection + en/data/cards-<cat>.json 分批），搜索页的结果行由 main.js 在
   前端渲染，仍是 .tlist（它不在这一批里）。
   分类名走 CATEGORY_NAMES_EN，链接一律带 en/ 前缀（base 是站点根相对，/en/<分类>/ 的 base 是 ../../）。 */

/* 英文目录页不再有自己的一份胶囊模板：一级分类栏全站只有 primaryCatChips 一个来源。
   en/ 前缀、英文分类名与计数都由它按 locale 决定，调用处只传本页的 active。 */

function enPageHead(eyebrow, h1, lede) {
  return '<header class="page-head"><p class="page-head__eyebrow">' + esc(eyebrow) + '</p><h1>' + esc(h1) + '</h1>'
    + '<p class="page-head__lede">' + esc(lede) + '</p></header>';
}

/* 英文全站词条页：中文 all.html 的对应页，结构与它同构——每个一级分类一个 .cat-section
   （.cat-title 带条数 + .grid + 哨兵），首屏每节 HOME_CARDS 张，其余滚动补齐。
   两边现在是同一条加载模型：每节各挂自己的哨兵（data-cat=<slug>），片段取 data/cards-<slug>.json
   与 en/data/cards-<slug>.json，滚到哪一节补哪一节。
   data-page 取 home：中文目录页那整套版式（.catalog-layout / .grid / .card）写在
   html[data-page="home"] 作用域里，取同一个值即与其共用一份 CSS，不新增样式。 */
function enAllPage(base) {
  const t = ui('en');
  const total = EN_CATS.reduce((n, c) => n + c.list.length, 0);
  // 与中文 all 页对齐：左侧栏 = 筛选面板 + 快捷导航（原来这里写死 no-side，英文 all 页一直没有侧栏）
  const body = '<div class="catalog-page catalog-directory-page">'
    + '<div class="catalog-layout catalog-directory-layout">'
    + '<aside class="catalog-sidebar" aria-label="Filter and shortcuts">' + filterPanel(EN_CATS.reduce((a, c) => a.concat(c.list), []), { locale: 'en' }) + enHomeSide(base) + '</aside>'
    + '<div class="grid-wrap">'
    + primaryCatChips(base, 'en', 'all')
    + crumbHtml(base, [{ label: t.allByCat }], { locale: 'en' })
    + enPageHead(t.navAll, t.allByCat, total + ' ' + t.allGrouped)
    + EN_CATS.map((c) => enCardSection(c, EN_MAP)).join('')
    + '</div></div></div>';
  return layout({ title: t.allByCat + ' — ' + t.brand, desc: 'All ' + total + ' English terms, grouped by category.', path: '/en/all.html', altPath: '/' + ALL_FILE, base, body, locale: 'en', page: 'home', extraAttrs: ' data-longpage' });
}

/* 英文分类页：中文分类页的对应页。二级分类名只有中文，英文站不渲染中文标题，所以不分节：
   一个 data-cat-section 的 .grid 装首屏 HOME_CARDS 张，其余由哨兵从 en/data/cards-<cat>.json
   补齐（initCatMore 按卡片自身的 data-cat 找本节网格，section 与哨兵都是它的契约）。
   哨兵的 data-base 是 EN_SUB_CARD_BASE（退一层到 en/），不是本页的 base（退两层到站点根）。 */
function enCategoryPage(cat, group, base) {
  const t = ui('en');
  const name = catName(cat, 'en');
  const ld = { '@context': 'https://schema.org', '@type': 'DefinedTermSet', name: enIndexTitle(name, 'terms') + ' — ' + t.brand, url: SITE + '/en/' + cat + '/',
    hasDefinedTerm: group.map((x) => ({ '@type': 'DefinedTerm', name: x.en, url: SITE + '/en/t/' + x.slug + '.html' })) };
  const shown = group.slice(0, HOME_CARDS);
  const sentinel = shown.length < group.length ? catSentinel(cat, EN_SUB_CARD_BASE, group.length) : '';
  // 与中文分类页对齐：左栏 = 筛选面板 + 快捷导航。英文分类页原来写死 no-side，一直没有侧栏。
  const sideParts = filterPanel(group, { locale: 'en' }) + enHomeSide(base);
  const body = '<div class="catalog-page catalog-directory-page">'
    + '<div class="catalog-layout catalog-directory-layout">'
    + '<aside class="catalog-sidebar" aria-label="Filter and shortcuts">' + sideParts + '</aside>'
    + '<div class="grid-wrap">'
    + primaryCatChips(base, 'en', cat)
    + crumbHtml(base, [{ label: name }], { locale: 'en' })
    + enPageHead(t.contentType, name, group.length + ' ' + t.termsInEnglish)
    + '<section class="cat-section" id="cat-' + esc(cat) + '" data-cat-section="' + esc(cat) + '">'
    + '<div class="grid">' + shown.map((x) => enCard(x, EN_MAP.get(x.slug), EN_SUB_CARD_BASE)).join('') + '</div>'
    + sentinel + '</section>'
    + '<p class="block__note"><a href="' + base + cat + '/index.html">' + esc(t.zhPage) + '</a></p>'
    + '</div></div></div>';
  return layout({ title: enIndexTitle(name, 'terms') + ' — ' + t.brand, desc: name + ' terms in English: ' + group.length + ' entries, each with a one-line summary.', path: '/en/' + cat + '/', altPath: '/' + cat + '/', base, body, ld, locale: 'en', current: cat, page: 'home' });
}

/* 英文搜索页：索引仍是共用的 index.json（一份索引一个真源），渲染侧按 html lang 分叉：
   英文页把英文名放主标签位、链接走 en/t/，结果行与 /en/index.html 同款 .trow，
   所以承载结果的容器是 ul.tlist，不是中文搜索页的 .grid 卡片网格。 */
function enSearchPage(base) {
  const t = ui('en');
  const hot = ['cache', 'closure', 'RAG', 'prompt', 'responsive design', 'debounce']
    .map((k) => '<a href="' + base + 'en/search.html?q=' + encodeURIComponent(k) + '">' + esc(k) + '</a>').join('');
  // 与中文搜索页同一副版心：一级分类栏在内容列最上方，面包屑/标题/搜索框依次在其下。
  // 以前这一页没有 .catalog-layout，又落成 data-page="en"，窄屏胶囊因此画成了第二种界面。
  const body = '<div class="catalog-page catalog-directory-page">'
    + '<div class="catalog-layout catalog-directory-layout no-side">'
    + '<div class="grid-wrap">'
    + primaryCatChips(base, 'en', null)
    + crumbHtml(base, [{ label: t.searchTitle }], { locale: 'en' })
    + enPageHead(t.searchTitle, t.searchTitle, EN_COUNT + ' ' + t.termsInEnglish + '. ' + t.searchLocal)
    + '<label class="srch"><span class="srch__label">' + esc(t.searchLabel) + '</span>'
    + '<input type="search" id="searchInput" class="srch__input" placeholder="' + esc(t.searchPhShort) + '" autocomplete="off"></label>'
    + '<p class="search-suggest"><span>' + esc(t.searchHot) + '</span>' + hot + '</p>'
    + '<p class="block__note" id="searchHint">' + esc(t.searchIdle) + '</p>'
    + '<ul class="tlist" id="searchResults"></ul>'
    // 零命中的兜底容器：与中文页同一份骨架、同一个契约（main.js 填 [data-search-sug]、有结果时保持 hidden）
    + '<div data-search-empty hidden>'
    + '<p>' + esc(t.searchNoMatch) + ' “<q></q>”</p>'
    + '<ul data-search-sug></ul>'
    + '<a href="' + base + 'en/all.html">' + esc(t.searchBrowseAll) + ' ' + EN_COUNT + ' ' + esc(t.count) + '</a></div>'
    + '</div></div></div>';
  return layout({ title: enIndexTitle(t.searchTitle, 'all terms') + ' — ' + t.brand, desc: 'Search ' + EN_COUNT + ' technical terms by English name or alias. Search runs entirely in your browser.', path: '/en/search.html', altPath: '/search.html', base, body, locale: 'en', page: 'home', extraAttrs: ' data-search-page' });
}

/* 英文收藏页：结构照中文收藏页——左侧栏按分类、顶部胶囊筛分类、正文按分类分格。
   二级分类名只有中文（subcats.json），英文页不渲染中文标题，所以分组维度只到一级分类：
   每类一个兜底格 data-fav-grid="<cat>/-"，main.js 的 cellFor 找不到二级格就落这里。
   侧栏/胶囊的计数、空分组隐藏、空态与「一行都没有时整列收起」全部由 main.js 的
   syncFavSections + initGroupFilter 接管，与中文页同一套。
   data-page 取 home：中文收藏页的分组版式（.catalog-layout / .grid / .cat-title / .subsec）
   整套写在 html[data-page="home"] 作用域里，取同一个值即与中文页同一份 CSS，不新增任何样式。 */
function enFavoritesPage(base) {
  const t = ui('en');
  const cats = EN_CATS.map((c) => ({ slug: c.slug, name: c.name, list: c.list }));
  const ordered = CAT_ORDER.map((slug) => cats.find((c) => c.slug === slug)).filter(Boolean)
    .concat(cats.filter((c) => CAT_ORDER.indexOf(c.slug) < 0));
  const side = groupSubNav(ordered.map((c) => ({ key: c.slug, id: 'fav-cat-' + c.slug, title: c.name, count: 0 })), t.savedNav, t.savedNav, { hidden: true });
  // 本页分组筛选另起一行，一级分类栏仍由 primaryCatChips 独占第一行
  const chip = (key, name) => '<button type="button" class="catalog-filter-chip" data-filter-group="' + esc(key) + '" aria-pressed="' + (key === 'all' ? 'true' : 'false') + '">'
    + esc(name) + '<span data-group-count="' + esc(key) + '">0</span></button>';
  const chips = '<nav class="cat-chips cat-chips--groups" aria-label="' + esc(t.savedNav) + '">'
    + '<span class="cat-chips__label" aria-hidden="true">' + esc(t.groupFilterLabel) + '</span>'
    + chip('all', t.navAll) + ordered.map((c) => chip(c.slug, c.name)).join('') + '</nav>';
  // 每个分类的格子构建期就渲染好，前端只往格子里放卡片（侧栏锚点、标题、.grid 都不必运行时现造）
  const sections = ordered.map((c) => '<section class="cat-section" id="fav-cat-' + esc(c.slug) + '" data-cat-section="' + esc(c.slug) + '" hidden>'
    + '<div class="cat-title">' + esc(c.name) + '<span data-group-count="' + esc(c.slug) + '">0</span></div>'
    + '<div class="grid" data-fav-grid="' + esc(c.slug) + '/-"></div></section>').join('');
  const body = '<div class="catalog-page catalog-directory-page">'
    + '<div class="catalog-layout catalog-directory-layout">'
    + '<aside class="catalog-sidebar" aria-label="' + esc(t.savedNav) + '">' + side + '</aside>'
    + '<div class="grid-wrap">' + primaryCatChips(base, 'en', null) + chips
    + crumbHtml(base, [{ label: t.savedTitle }], { locale: 'en' })
    + enPageHead(t.savedTitle, t.savedTitle, t.savedLede)
    + '<div class="grid"><div class="fav-empty" id="favEmpty" hidden>'
    + '<p class="fav-empty__title">' + esc(t.savedEmptyTitle) + '</p>'
    + '<p class="fav-empty__text">' + esc(t.savedEmptyText) + '</p>'
    // 空态第二句：分组结构这一批补上了，这句才真的是在描述这一页
    + '<p class="fav-empty__hint">' + esc(t.savedEmptyHint) + '</p>'
    + '<p class="fav-empty__actions"><a class="fav-browse-btn is-primary" href="' + base + 'en/index.html">' + esc(t.savedBrowse) + '</a></p>'
    + '</div></div>'
    // 词条段：段标题带总数，0 条时整段收起（syncFavSections 认 #favSecTerm 与 data-fav-count）
    + '<section class="fav-sec" id="favSecTerm" hidden><div class="cat-title">' + esc(t.savedTerms)
    + ' <span data-fav-count="term">0</span></div><div id="favGrid">' + sections + '</div></section>'
    + '</div></div></div>';
  return layout({ title: t.savedTitle + ' — ' + t.brand, desc: 'Terms saved in this browser. Everything stays on this device.', path: '/en/favorites.html', altPath: '/favorites.html', base, body, locale: 'en', page: 'home' });
}

/* ── 设计风格库：每张卡片内嵌一个该风格的迷你页面 ── */
const STYLE_DIR = path.join(ROOT, 'styles');
// styles/ 根下的非风格数据文件：风格 →「相关术语」映射。它不是风格，风格读取、sitemap 与
// tools/check.mjs 的风格计数三处都必须跳过它，否则 52 个风格会被读成 53 个。
const STYLE_RELATED_FILE = 'related-terms.json';
let STYLE_INDEX = new Map();
let STYLE_SHEET = '';

function readStyles() {
  if (!fs.existsSync(STYLE_DIR)) return [];
  return fs.readdirSync(STYLE_DIR)
    .filter((f) => f.endsWith('.json') && f !== STYLE_RELATED_FILE)
    .map((f) => JSON.parse(fs.readFileSync(path.join(STYLE_DIR, f), 'utf8')))
    .sort((x, y) => (String(x.slug) < String(y.slug) ? -1 : String(x.slug) > String(y.slug) ? 1 : 0));
}

function styleVars(s) {
  const t = s.tokens || {};
  const map = { bg: '--sb', panel: '--sp2', text: '--st', muted: '--sm', accent: '--sa', border: '--sl', radius: '--sr', shadow: '--ss', font: '--sf' };
  return Object.keys(map).filter((k) => t[k]).map((k) => map[k] + ':' + t[k]).join(';');
}

function styleSheet(styles) {
  return styles.map((s) => '.sp--' + s.slug + '{' + styleVars(s) + '}').join('\n');
}

function stylePreview(s) {
  const p = s.preview || {};
  const nav = (p.nav || []).map((n) => '<span>' + esc(n) + '</span>').join('');
  const cards = (p.cards || []).map((c) => '<span class="sp__card"><p aria-hidden="true">' + esc(c.title) + '</p><i>' + esc(c.line) + '</i></span>').join('');
  // .spwrap 是尺寸容器：卡片里 .sp 的字号由可用高度（cqh）反推，预览整体等比缩到卡片剩余高度内
  return '<div class="spwrap"><div class="sp sp--' + s.slug + '" aria-hidden="true">'
    + '<div class="sp__nav">' + nav + '<em class="sp__pill"></em></div>'
    + '<div class="sp__hero"><h4>' + esc(p.h1 || '') + '</h4><p>' + esc(p.sub || '') + '</p>'
    + '<span class="sp__btn">' + esc(p.cta || '') + '</span></div>'
    + '<div class="sp__row">' + cards + '</div></div></div>';
}

/* 风格详情页「动手调」的三个滑块：一份表同时给中英两侧用（英文风格页取自这张表的 en，
   不再往 UI_STRINGS 里加六个只有一处读的键）。范围按术语本身的量级定：圆角 0–24（站点圆角
   令牌 8/12/18 与风格的 0–26 都落在里面）；字重 300–800（正文到最黑的一档）；对比度 0–100。 */
const TUNE_KNOBS = [
  { key: 'radius', zh: '圆角', en: 'Radius', min: 0, max: 24, step: 1, unit: 'px' },
  { key: 'weight', zh: '字重', en: 'Weight', min: 300, max: 800, step: 50, unit: '' },
  { key: 'contrast', zh: '对比度', en: 'Contrast', min: 0, max: 100, step: 5, unit: '%' },
];

/* 圆角初始值取该风格自己的 tokens.radius（滑块上限 24，organic 的 26px 会停在 24）：
   这个数就是预览里 --sr 的来源，所以滑块停在哪、卡片就圆到哪，不需要另存一份默认值。 */
function tuneRadiusOf(s) {
  const n = parseInt(String((s.tokens || {}).radius || ''), 10);
  return Math.min(TUNE_KNOBS[0].max, Math.max(TUNE_KNOBS[0].min, Number.isFinite(n) ? n : 0));
}

/* 风格详情页的调参面板：原生 range（键盘方向键/Home/End 本来就是它的能力，不另写键盘逻辑），
   值在运行期由 main.js 写进本元素上的 --tune-*，预览区靠 .tune[data-tuned] 那几条规则读它们。
   预览只有一份，就装在这个面板里：滑块在它下面，读起来是「这张就是能调的样张」，也不会出现两张
   一模一样的预览、只有下面那张会动。没拖过时一条覆盖都不生效——预览就是数据层给的原始样子，
   页面其它地方也就无从被带动。字重与对比度的初始值 700 / 100 是预览自身的默认，
   main.js 会按计算样式再校准一次（swiss 的标题本来就是 800）。 */
function styleTuner(s, locale) {
  const en = locale === 'en';
  const def = { radius: tuneRadiusOf(s), weight: 700, contrast: 100 };
  const rows = TUNE_KNOBS.map((k) => '<div class="tune__row">'
    + '<span class="tune__lab">' + esc(en ? k.en : k.zh) + '</span>'
    + '<input class="tune__range" type="range" min="' + k.min + '" max="' + k.max + '" step="' + k.step + '" value="' + def[k.key] + '"'
    + ' data-tune-knob="' + k.key + '" aria-label="' + esc(en ? k.en : k.zh) + '">'
    // 数值由原生 range 自己播报，读数只服务眼睛：标 aria-hidden 免得读屏重复念两遍
    + '<span class="tune__val" data-tune-out="' + k.key + '" aria-hidden="true">' + def[k.key] + k.unit + '</span>'
    + '</div>').join('');
  return '<div class="tune" data-tune>'
    + '<p class="tune__title">' + (en ? 'Try it' : '动手调')
    + '<span>' + (en ? 'Drag a slider — only this sample reacts.' : '拖动滑块，只有这张预览会变') + '</span></p>'
    + '<div class="tune__stage">' + stylePreview(s) + '</div>'
    + '<div class="tune__ctrls">' + rows
    + '<button type="button" class="tune__reset" data-tune-reset disabled>' + (en ? 'Reset to this style' : '恢复默认') + '</button>'
    + '</div></div>';
}

/* 风格卡：中英同一套结构与 class。en 侧标题只留英文名（中文名落在英文页就是汉字残留，
   与 enCard 同一条约定），摘要取 summaryEn，标签取 tagEn；收藏键仍是 style:<slug>，两边共用一份收藏。 */
function styleCard(s, base, locale) {
  const en = locale === 'en';
  // data-cat：风格库分组的 key，滚动补齐时靠它把片段放回各自的分组网格（与词条卡的 data-cat 同一套用法）
  return '<li class="scard" data-cat="' + esc(styleGroupKey(s)) + '"><a href="' + base + locPrefix(locale) + 'styles/' + s.slug + '.html">'
    + '<span class="scard__head"><h2>' + esc(en ? s.en : s.zh) + '</h2>'
    + (en ? '' : '<i>' + esc(s.en) + '</i>')
    + '<em class="scard__tag">' + esc(en ? s.tagEn : (s.tag || '设计风格')) + '</em></span>'
    + '<span class="scard__desc">' + esc(en ? s.summaryEn : s.summary) + '</span>'
    + stylePreview(s)
    + '</a>'
    + favButton('style:' + s.slug, (en ? ui('en').favStyle + ' ' + s.en : '收藏风格 ' + s.zh))
    + '</li>';
}

// 卡片收藏按钮（与首页 .card 同款 30×30）：风格库存 style:<slug>，动效存 fx:<id>
/* 图标精灵：星标等重复出现的小图标只定义一次，页面里用 <use> 引用，首页可省下约 95KB */
/* 站标：与 assets/favicon.svg 同一枚图形（丝带 V + 镂空缺口），页头与标签页图标保持同源 */
const LOGO_MARK = '<span class="vh-logo-mark" aria-hidden="true"><svg viewBox="0 0 64 64" focusable="false"><defs><linearGradient id="lg" x1="10" y1="8" x2="54" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ff7a1a"/><stop offset="1" stop-color="#a83f00"/></linearGradient></defs><path fill="url(#lg)" fill-rule="evenodd" d="M6 8h15.5L32 34.5 42.5 8H58L37.4 56.4c-1.5 3.2-2.9 4.6-5.4 4.6s-3.9-1.4-5.4-4.6L6 8zm26 30.4a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4z"/></svg></span>';

/* 主题色预设：与 assets/components.css 第 1 节的 data-accent 预设块一一对应 */
const ACCENTS = [
  ['orange', '品牌橙', '#b34700'], ['blue', '海蓝', '#1f5fbf'], ['green', '松绿', '#2f7a45'],
  ['purple', '鸢尾紫', '#6b3fa0'], ['teal', '孔雀青', '#17707d'], ['rose', '胭脂红', '#a3285c'],
  ['indigo', '靛蓝', '#3f4fa8'], ['amber', '琥珀', '#a86a00'], ['olive', '橄榄', '#6b7a2f'],
  ['slate', '石板', '#4a5568'], ['plum', '梅子', '#8a2f6b'], ['forest', '墨绿', '#245c46'],
];

/* 图标精灵：星标等重复出现的小图标只定义一次，页面里用 <use> 引用，首页可省下约 95KB。
   i-github 与 i-star 同一套画法：24 视框 + 只描边不填充（描边宽度统一由 .i-star/.i-github 的 CSS 给） */
const ICON_SPRITE = '<svg class="i-sprite" width="0" height="0" aria-hidden="true" focusable="false">'
  + '<symbol id="i-star" viewBox="0 0 24 24"><path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.7l5.4-.8L12 4Z"/></symbol>'
  + '<symbol id="i-github" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/></symbol>'
  + '</svg>\n';

function favButton(key, label) {
  return '<button type="button" class="favorite-button" data-fav-card="' + esc(key) + '" aria-pressed="false" aria-label="' + esc(label) + '">'
    + '<svg class="i-star" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><use href="#i-star"/></svg></button>';
}

/* 分组页（风格库 / 动效 / 英文动效）共用的版心：一行全站统一的一级分类栏 + 可选的第二行本页分组筛选。
   opts.side 给侧栏目录；opts.groupChips 给第二行筛选；opts.locale / opts.active 只喂给一级分类栏。
   一级分类栏不再被本页的分组胶囊整段换掉——「换分类页」和「筛本页分组」是两件事，不再混在同一行。
   2026-12：风格库与动效连第二行也不再画了。这两页的分组目录本来就挂在左栏 .catalog-subnav 上
   （小字号行 + 计数 + 滚动高亮，视觉上是另一个层级），再铺一排同款胶囊只是把同一份分组说两遍，
   还和一级分类栏长得一模一样，读者看到的是「两套筛选叠在一起」。opts.groupChips 现在只服务收藏页
   （那里的「收藏分类」是本机数据的筛选器，左栏是收藏目录，两者不是同一份内容）。 */
function catalogWrap(base, innerHtml, opts) {
  const o = opts || {};
  const locale = o.locale === 'en' ? 'en' : 'zh';
  const side = o.side || '';
  return '<div class="catalog-layout catalog-directory-layout' + (side ? '' : ' no-side') + '">'
    + (side ? '<aside class="catalog-sidebar" aria-label="' + esc(o.sideLabel || '目录') + '">' + side + '</aside>' : '')
    + '<div class="grid-wrap">' + primaryCatChips(base, locale, o.active || null) + (o.groupChips || '') + innerHtml + '</div></div>';
}

/* 三页（风格库 / 动效 / 收藏）共用的一套「分组 → 侧栏目录 + 顶部胶囊」，全部复用分类页已有的类名。
   groups：{ key, title, count, id }（收藏页还带 depth、count 由前端按本机收藏数填）。 */

/* 侧栏目录：.catalog-subnav__title + .catalog-subnav，锚到各分组 section（#id）。
   计数用 data-group-count="<key>"，收藏页据此在运行时改写数值与隐藏空分组。 */
function groupSubNav(groups, title, label, opts) {
  // opts.hidden：行默认收起。收藏页的计数是本机数据，水合前一行都没有内容，
  // 直接铺出来就是几十个「某某 0」，由 main.js 数完再放行（见 foldEmptySubnavRows）
  const hidden = opts && opts.hidden ? ' hidden' : '';
  const links = groups.map((g) => '<a href="#' + esc(g.id) + '"' + (g.depth === 2 ? ' data-depth="2"' : '') + hidden + '>'
    + esc(g.title) + '<span data-group-count="' + esc(g.key) + '">' + (g.count == null ? 0 : g.count) + '</span></a>');
  return '<p class="catalog-subnav__title">' + esc(title) + '</p><nav class="catalog-subnav" aria-label="' + esc(label) + '">' + links.join('') + '</nav>';
}

/* 本页分组筛选：单独一行 .cat-chips--groups，绝不再冒充 .cat-chips--top 那一条一级分类导航。
   <button data-filter-group> 由 main.js 的 initGroupFilter 接管；前面一枚标题把两行的作用分开。 */
function groupChips(groups, total, label, locale) {
  const en = locale === 'en';
  const t = ui(en ? 'en' : 'zh');
  const chip = (key, name, n, on) => '<button type="button" class="catalog-filter-chip" data-filter-group="' + esc(key) + '" aria-pressed="' + (on ? 'true' : 'false') + '">'
    + esc(name) + '<span data-group-count="' + esc(key) + '">' + n + '</span></button>';
  return '<nav class="cat-chips cat-chips--groups" aria-label="' + esc(label) + '">'
    + '<span class="cat-chips__label" aria-hidden="true">' + esc(t.groupFilterLabel) + '</span>'
    + chip('all', t.navAll, total, true)
    + groups.map((g) => chip(g.key, g.title, g.count == null ? 0 : g.count, false)).join('') + '</nav>';
}

/* ── 风格库的分组维度：52 份风格 JSON 里没有分类字段（tag 全是「设计风格」），
   所以从每份的 tokens 里取一个本来就存在的数：底色亮度（浅色系 / 深色系）。
   这是读者挑视觉方向时最先定的一件事，且这个数能回到 styles/<slug>.json 里复核，不新增任何数据。
   圆角不参与分组：按圆角切出来的 6 组每组首屏只摆得出 4 张，剩下 29 张要滚到页面最底才补齐，
   与「固定就看到 4 个」是同一个毛病。两组、全量服务端渲染才是这页该有的样子。 ── */
const STYLE_GROUPS = [
  { key: 'light', title: '浅色系' },
  { key: 'dark', title: '深色系' },
];
/* tokens.bg 是渐变时取里面第一个颜色（y2k 就是 linear-gradient），据此算感知亮度 */
function styleBgDark(s) {
  const m = /#[0-9a-f]{3,6}/i.exec(String((s.tokens || {}).bg || ''));
  if (!m) return false;
  let h = m[0].slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const ch = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
  const lum = 0.2126 * ch(0) + 0.7152 * ch(2) + 0.0722 * ch(4);
  return lum < 0.35;
}
function styleGroupKey(s) {
  return styleBgDark(s) ? 'dark' : 'light';
}
/* 空分组不渲染（一个分组都没有的风格不该在侧栏留一行空标题）。
   分组名不参与判定，只是这一组的标题：en 侧取 UI_STRINGS.en，中英两边的成员与计数完全同源。 */
function styleGroupsOf(styles, locale) {
  const en = locale === 'en';
  const t = ui(en ? 'en' : 'zh');
  // 组名只在 en 侧换：键取 STYLE_GROUPS 的 key，查不到就退回中文名（新增分组也不会渲染成空白标题）
  const titleEn = { light: t.groupLight, dark: t.groupDark };
  const buckets = new Map(STYLE_GROUPS.map((g) => [g.key, []]));
  for (const s of styles) {
    const list = buckets.get(styleGroupKey(s));
    if (list) list.push(s);
  }
  return STYLE_GROUPS.filter((g) => buckets.get(g.key).length).map((g) => ({
    key: g.key, id: 'st-' + g.key, title: en ? (titleEn[g.key] || g.title) : g.title, count: buckets.get(g.key).length, list: buckets.get(g.key),
  }));
}

/* 52 张卡片全部服务端渲染：这一页的分组只剩两组，卡片是要按分组看齐的正文，
   留一个滚动哨兵只会让第二组的前几张也躲在页面最底下，所以这一页不再有渐进补齐。
   locale='en' 只换文案面：卡片取 *En 字段、分组名取 UI_STRINGS.en，分组判定仍走同一个
   styleGroupKey，所以中英两侧的成员与 39 / 13 这个数完全一致。 */
function stylesIndex(styles, groups, base, locale) {
  const en = locale === 'en';
  const t = ui(en ? 'en' : 'zh');
  const unit = en ? t.stylesCountUnit : '种';
  const dims = styleGroupsOf(styles, locale);
  const sections = dims.map((g) => '<section class="block" id="' + esc(g.id) + '" data-cat-section="' + esc(g.key) + '">'
      + '<h2 class="cat-title">' + esc(g.title) + '<span>' + g.list.length + ' ' + unit + '</span></h2>'
      + '<ul class="grid">' + g.list.map((s) => styleCard(s, base, locale)).join('') + '</ul></section>').join('');
  const inner = crumbHtml(base, [{ label: en ? t.navStyles : '风格库' }], { locale })
    + (en
      ? '<header class="page-head"><h1>' + esc(t.navStyles) + ' <em>' + styles.length + ' ' + esc(unit) + '</em></h1>'
        + '<p>' + esc(styles.length + ' ' + t.stylesCountUnit + '. ' + t.stylesLede) + '</p></header>'
      : '<header class="page-head"><h1>风格库 <em>' + styles.length + ' 种</em></h1><p>' + styles.length + ' 种成体系的视觉方向，每种带一个真实排版的示例</p>'
        + '<p class="block__note">这里收录的是「整体视觉方向」（极简、玻璃拟态、新粗野…）。单条设计术语（对比度、留白、圆角）在 <a href="' + base + 'design/index.html">设计风格分类</a> 下。</p></header>')
    + '<style>' + styleSheet(styles) + '</style>'
    + sections;
  const body = catalogWrap(base, inner, {
    locale: en ? 'en' : 'zh',
    active: 'styles',
    side: groupSubNav(dims, en ? t.toc : '目录', en ? t.styleGroups : '风格分组'),
    sideLabel: en ? t.styleGroups : '风格分组',
  });
  if (en) {
    return layout({ title: t.navStyles + ' — ' + t.brand, desc: styles.length + ' ' + t.stylesCountUnit + '. ' + t.stylesLede, path: '/en/styles/index.html', altPath: '/styles/index.html', base, body, locale: 'en', wide: false, page: 'home' });
  }
  return layout({ title: '风格库 · ' + SITE_NAME, desc: 'Common 视觉风格库：最小主义、Bento、玻璃拟态等，每种附示例与使用场景。', path: '/styles/index.html', base, body, wide: false, page: 'home', current: '' });
}

function reverseTerms(slug, terms) {
  return terms.filter((t) => (t.relatedStyles || []).includes(slug));
}

/* 风格 →「相关术语」映射（styles/related-terms.json，结构 {风格 slug: [术语 slug…]}）。
   与风格 JSON 同目录便于人工复核；readStyles / sitemap / tools/check.mjs 都按 STYLE_RELATED_FILE 跳过它。 */
const RELATED_FILE = path.join(STYLE_DIR, STYLE_RELATED_FILE);
let STYLE_RELATED = {};
function readStyleRelated() {
  try { return JSON.parse(fs.readFileSync(RELATED_FILE, 'utf8')); } catch (e) { return {}; }
}

/* 一条「接着学 / 相关术语」链接，与词条页 .related-links 里的 .c-ref.c-link 同构。
   en 侧主标题取英文词条名、副行取英文分类名，落点换成 en/t/<slug>.html——中文名与中文词条页
   落在英文页就是汉字残留（与 styleCard 同一条约定）。 */
function cRefLink(item, i, base, locale) {
  const en = locale === 'en';
  return '<a class="c-ref c-link" href="' + base + locPrefix(locale) + 't/' + item.slug + '.html">'
    + '<span>' + (i + 1) + '</span><strong>' + esc(en ? item.en : item.zh) + '</strong>'
    + '<small>' + esc(en ? catName(item.category, 'en') : item.en) + '</small><b>→</b></a>';
}

/* 风格详情页：中英同构——同一套 class、同一段内联 --sr 变量表、同一个区块顺序，只换文案面。
   locale='en' 时正文取 *En 字段、外壳取 UI_STRINGS.en、页内链接全部落在 en/ 下；中文侧不传 locale，
   逐字节仍是改动前的产物。refs 在 JSON 里只有中文标签（没有 refsEn），英文页的标签取链接域名：
   不新写文案，也不把中文标题漏到英文页。 */
function stylePage(s, styles, base, terms, locale) {
  const en = locale === 'en';
  const t = ui(en ? 'en' : 'zh');
  const stylesHref = base + locPrefix(locale) + 'styles/index.html';
  const L = en
    ? { what: t.what, principles: t.designPrinciples, use: t.whenToUse, avoid: t.whenNotToUse, related: t.related,
        further: t.further, nav: t.navStyles, tag: s.tagEn, back: t.stylesBack, adjacent: t.stylesAdjacent, fav: t.favStyle + ' ' + s.en }
    : { what: '它是什么', principles: '设计原则', use: '什么时候用', avoid: '什么时候不该用', related: '相关术语',
        further: '延伸阅读', nav: '风格库', tag: s.tag || '设计风格', back: '返回风格库', adjacent: '相邻风格', fav: '收藏风格 ' + s.zh };
  const demo = (kind) => {
    if (kind === 'space') return '<div class="pdemo pdemo--space"><span></span><span></span><span></span></div>';
    if (kind === 'color') return '<div class="pdemo pdemo--color"><span></span><span></span><span></span></div>';
    if (kind === 'scale') return '<div class="pdemo pdemo--scale"><span style="width:8px"></span><span style="width:16px"></span><span style="width:32px"></span></div>';
    if (kind === 'type') return '<div class="pdemo pdemo--type"><b>' + (en ? t.demoTitle : '标题') + '</b><i>' + (en ? t.demoBody : '正文') + '</i><em>' + (en ? t.demoCaption : '辅助') + '</em></div>';
    if (kind === 'shadow') return '<div class="pdemo pdemo--shadow"><span></span></div>';
    return '';
  };
  const principles = ((en ? s.principlesEn : s.principles) || []).map((p, i) => '<div class="princ"><h3><span class="princ__no">' + (i + 1) + '</span>' + esc(p.title) + '</h3>'
    + '<p>' + esc(p.note) + '</p>' + demo(p.demo) + '</div>').join('');
  const uses = ((en ? s.whenToUseEn : s.whenToUse) || []).map((u) => '<li class="use"><b>' + esc(u.title) + '</b><p>' + esc(u.desc) + '</p></li>').join('');
  const linked = terms ? reverseTerms(s.slug, terms) : [];
  // 「相关术语」：反向命中（relatedStyles）优先，其余来自 styles/related-terms.json 的关键词/回退结果；
  // 英文页只留真有英文词条页的条目，不把读者送到中文页
  const known = (x) => !!x && (!en || EN_SLUGS.has(x.slug));
  const relatedItems = (STYLE_RELATED[s.slug] || []).map((slug) => terms.find((x) => x.slug === slug)).filter(known);
  const relatedList = relatedItems.length ? relatedItems.map((x, i) => cRefLink(x, i, base, locale)).join('') : linked.filter(known).map((x, i) => cRefLink(x, i, base, locale)).join('');
  const at = styles.findIndex((x) => x.slug === s.slug);
  const prev = at > 0 ? styles[at - 1] : null;
  const next = at >= 0 && at < styles.length - 1 ? styles[at + 1] : null;
  const avoids = ((en ? s.avoidEn : s.avoid) || []).map((a) => '<li class="avoid"><b>' + esc(a.title) + '</b><p>' + esc(a.desc) + '</p></li>').join('');
  const refLabel = (r) => { try { return new URL(r.url).hostname.replace(/^www\./, ''); } catch (e) { return String(r.url); } };
  const refs = (s.refs || []).map((r) => '<li><a href="' + r.url + '" rel="noopener">' + esc(en ? refLabel(r) : r.label) + ' ↗</a></li>').join('');
  const ld = en
    ? { '@context': 'https://schema.org', '@type': 'DefinedTerm', name: s.en, description: s.summaryEn, url: SITE + '/en/styles/' + s.slug + '.html' }
    : { '@context': 'https://schema.org', '@type': 'DefinedTerm', name: s.zh + '（' + s.en + '）', description: s.summary, url: SITE + '/styles/' + s.slug + '.html' };
  // 套词条页外壳：.detail > 页内顶栏（面包屑）+ .detail-hero（h1 风格名 + 英文名 + 一句说明）+ 正文
  const body = '<div class="detail">'
    + '<div class="detail-topbar">'
    + detailCrumbHtml(base, stylesHref, L.back, '<a class="breadcrumb-link" href="' + stylesHref + '">' + L.nav + '</a>', en ? s.en : s.zh, locale)
    + '<div class="detail-topbar-actions">' + favButton('style:' + s.slug, L.fav) + '</div>'
    + '</div>'
    + '<nav class="detail-entry-navigation" aria-label="' + L.adjacent + '">'
    + (prev ? '<a class="float-nav left" href="' + base + locPrefix(locale) + 'styles/' + prev.slug + '.html"><span class="fn-arrow">←</span><span class="fn-text">' + esc(en ? prev.en : prev.zh) + '</span></a>' : '')
    + (next ? '<a class="float-nav right" href="' + base + locPrefix(locale) + 'styles/' + next.slug + '.html"><span class="fn-text">' + esc(en ? next.en : next.zh) + '</span><span class="fn-arrow">→</span></a>' : '')
    + '</nav>'
    + '<div class="detail-body">'
    + '<section class="detail-hero" id="detail-hero">'
    + '<div class="dh-head"><h1>' + esc(en ? s.en : s.zh) + (en ? '' : '<span>' + esc(s.en) + '</span>') + '</h1></div>'
    + '<div class="dh-tagline"><strong class="dh-summary-lead">' + esc(en ? s.summaryEn : s.summary) + '</strong>'
    + '<span class="dh-summary-separator" aria-hidden="true">·</span>'
    + '<span>' + esc(L.tag) + '</span></div>'
    + '</section>'
    + '<style>' + styleSheet(styles) + '</style>'
    + '<section class="block card-block"><h2>' + L.what + '</h2><p class="block__note">' + esc(en ? s.summaryEn : s.summary) + '</p>' + styleTuner(s, locale) + '</section>'
    + '<section class="block card-block"><h2>' + L.principles + '</h2>' + principles + '</section>'
    + (uses ? '<section class="block card-block"><h2>' + L.use + '</h2><ul class="uselist">' + uses + '</ul></section>' : '')
    + (avoids ? '<section class="block card-block" id="avoid"><h2>' + L.avoid + '</h2><ul class="avoidlist">' + avoids + '</ul></section>' : '')
    + (relatedList ? '<section class="block card-block" id="related-terms"><h2>' + L.related + '</h2><div class="related-links" aria-label="' + L.related + '">' + relatedList + '</div></section>' : '')
    + (refs ? '<section class="block card-block"><h2>' + L.further + '</h2><ul class="reflist">' + refs + '</ul></section>' : '')
    + '</div></div>';
  if (en) {
    return layout({ title: enIndexTitle(s.en, 'style') + ' — ' + t.brand, desc: s.summaryEn.slice(0, 150), path: '/en/styles/' + s.slug + '.html', altPath: '/styles/' + s.slug + '.html', base, body, ld, locale: 'en', wide: false, page: 'term', ogType: 'article' });
  }
  return layout({ title: s.zh + '（' + s.en + '）—— 是什么、怎么用 · ' + SITE_NAME, desc: s.summary.slice(0, 90), path: '/styles/' + s.slug + '.html', base, body, ld, wide: false, page: 'term', ogType: 'article' });
}


/* 目录页分类顺序：分类页/all/首页与 data/cards-all.json 共用同一份，offset 切片才与服务端渲染顺序一致。
   locale 只影响分类名（en 走 CATEGORY_NAMES_EN），不传时与原行为逐字节一致。 */
function dirCats(terms, locale) {
  return [...groupByCategory(terms).entries()].map(([slug, g]) => ({ slug, name: catName(slug, locale), list: g }));
}

function categoryPage(cat, terms, group, base, locale) {
  if (locale === 'en') return enCategoryPage(cat, group, base);
  const name = CATEGORY_NAMES[cat] || cat;
  const cats = dirCats(terms);
  const ld = { '@context': 'https://schema.org', '@type': 'DefinedTermSet', name: name + ' · ' + SITE_NAME, url: SITE + '/' + cat + '/', hasDefinedTerm: group.map((t) => ({ '@type': 'DefinedTerm', name: t.zh, url: SITE + '/t/' + t.slug + '.html' })) };
  const heading = '<header class="catalog-heading"><h1>' + name + ' VibeCoding 术语</h1></header>';
  const { html, shown } = subSections(cat, group, base);
  const sentinel = shown < group.length ? catSentinel(cat, base, group.length) : '';
  const body = catalogShell(cats, base, heading, html + sentinel, { active: cat, subnav: subNav(cat), crumb: [{ label: name }] });
  return layout({ title: name + ' · ' + SITE_NAME, desc: name + ' 分类下的全部技术术语，共 ' + group.length + ' 条。', path: '/' + cat + '/', base, body, ld, wide: false, current: cat, page: 'home' });
}

/* 分类页正文：每个二级分类一个 section，h2 带条数。
   首个二级先给 SUB_CARDS 张（入门词连成一屏），其余各 SUB_CARDS_REST 张，剩下的进 data/cards-<cat>.json。 */
const SUB_CARDS = 6;
const SUB_CARDS_REST = 4;
function subSections(cat, group, base) {
  const buckets = new Map((SUBCATS[cat] || []).map((s) => [s.slug, []]));
  for (const t of group) if (buckets.has(t.sub)) buckets.get(t.sub).push(t);
  const parts = [];
  let shown = 0;
  let first = true;
  for (const s of SUBCATS[cat] || []) {
    const list = buckets.get(s.slug);
    if (!list.length) continue;
    const cap = Math.min(list.length, first ? SUB_CARDS : SUB_CARDS_REST);
    first = false;
    shown += cap;
    parts.push('<section class="subsec" id="sub-' + esc(s.slug) + '" data-sub-section="' + esc(s.slug) + '">'
      + '<h2 class="subsec__title">' + esc(s.name) + '<span>' + list.length + ' 个条目</span></h2>'
      + '<div class="grid" data-stagger>' + list.slice(0, cap).map((t) => catalogCard(t, base)).join('') + '</div></section>');
  }
  return { html: parts.join(''), shown };
}

/* 左侧目录：只列当前一级下的二级分类，锚到对应 section；第一项默认当前，滚动时由 main.js 接管 */
function subNav(cat) {
  const links = (SUBCATS[cat] || []).map((s, i) => '<a href="#sub-' + esc(s.slug) + '"' + (i === 0 ? ' aria-current="true"' : '') + '>' + esc(s.name) + '</a>');
  return '<p class="catalog-subnav__title">目录</p><nav class="catalog-subnav" aria-label="二级分类">' + links.join('') + '</nav>';
}

// 兜底页文件名（导航与全站入口已移除其链接，页面本身保留）
const ALL_FILE = 'all' + '.' + 'html';
// ⑳ EN 覆盖标注：英文词条数（terms-en 目录），动态用于 nav 语言菜单与 en 页说明
const EN_COUNT = fs.existsSync(path.join('terms-en')) ? fs.readdirSync(path.join('terms-en')).filter((f) => f.endsWith('.json')).length : 0;

function allPage(terms, base, locale) {
  if (locale === 'en') return enAllPage(base);
  const cats = dirCats(terms);
  const perCat = allSectionLimit(cats);
  const heading = '<header class="catalog-heading"><h1>全部词条 <span class="cat-count-note">' + terms.length + ' 个条目</span></h1></header>';
  // 与首页同一条模型：每个分类各挂自己的哨兵（data-cat=<slug>，片段取 data/cards-<slug>.json），
  // 滚到哪个分类就补哪个分类。全页只挂末尾一个 data-cat="all" 哨兵时，滚到中段只有首屏那 120 张，
  // 要到页面底部才开始补——读者在中段看到「每类 12 张」就会以为全部词条就这些。
  const sections = cats.map((c) => catalogSection(c, base, undefined, perCat)).join('');
  const body = catalogShell(cats, base, heading, sections, { active: 'all', filterPanel: true, subnav: homeSide(terms, base), sideLabel: '筛选与快捷入口', crumb: [{ label: '全部词条' }] });
  return layout({ title: '全部词条 · ' + SITE_NAME, desc: '按分类排列的全部技术术语，共 ' + terms.length + ' 条。', path: '/' + ALL_FILE, base, body, wide: false, current: '', page: 'home', extraAttrs: ' data-longpage' });
}

/* 首版筛选：卡片数据属性。汉字数与 tools/check.mjs 同口径——递归统计除这些键外所有字符串里的汉字 */
const HANZI_SKIP_KEYS = new Set(['slug', 'en', 'category', 'canonical', 'updated', 'tier']);
function countHanzi(value) {
  if (typeof value === 'string') return (value.match(/[\u4e00-\u9fa5]/g) || []).length;
  if (Array.isArray(value)) return value.reduce((sum, v) => sum + countHanzi(v), 0);
  if (value && typeof value === 'object') {
    return Object.keys(value).filter((k) => !HANZI_SKIP_KEYS.has(k)).reduce((sum, k) => sum + countHanzi(value[k]), 0);
  }
  return 0;
}
const HANZI_CACHE = new Map();
function hanziOf(t) {
  if (!HANZI_CACHE.has(t.slug)) HANZI_CACHE.set(t.slug, countHanzi(t));
  return HANZI_CACHE.get(t.slug);
}
function cardDataAttrs(t) {
  return ' data-cat="' + esc(t.category || '') + '"'
    + ' data-sub="' + esc(t.sub || '') + '"'
    + ' data-tier="' + esc(t.tier || '') + '"'
    + ' data-hanzi="' + hanziOf(t) + '"'
    + ' data-prereq="' + (t.prerequisites || []).length + '"'
    + ' data-updated="' + esc(String(t.updated || '')) + '"';
}

/* 首版筛选面板：只在 index.html / all.html（中文）与 en/index.html（英文）的侧栏顶部渲染，
   links 模式的页面不渲染。英文分支只放英文站真有的两个维度（难度、首字母），排序组不渲染：
   中文那三个排序标签（入门优先/最近更新/字母序）在英文站没有对应文案，硬翻就是新写正文。
   中文分支的字面量与本次改动前逐字节相同（中文产物不许受影响）。 */
function filterPanel(terms, opts) {
  const inline = !!(opts && opts.inline);
  const en = !!(opts && opts.locale === 'en');
  const t = ui(en ? 'en' : 'zh');
  const L = en
    ? { summary: t.filterTitle, tier: t.filterTier, tierAll: t.navAll, tierA: t.tierA, tierB: t.tierB, tierC: t.tierC,
        letter: t.filterLetter, all: t.navAll, clear: t.filterClear, hits: terms.length + ' ' + t.count }
    : { summary: '筛选', tier: '难度', tierAll: '全部', tierA: 'A 精讲', tierB: 'B 标准', tierC: 'C 对照',
        letter: '首字母', all: '全部', clear: '清空筛选', hits: '命中 ' + terms.length + ' 条' };
  const letters = [...new Set(terms.map((x) => String(x.en || '').charAt(0).toUpperCase()).filter((c) => /^[A-Z]$/.test(c)))].sort();
  const option = (name, value, label, checked) => '<label class="filter-option"><input type="radio" name="' + name + '" value="' + value + '"'
    + (checked ? ' checked' : '') + '><span>' + label + '</span></label>';
  return '<details class="filter-panel' + (inline ? ' filter-panel--inline' : '') + '" data-filter-panel>'
    + '<summary class="filter-panel__summary">' + L.summary + '</summary>'
    + '<div class="filter-panel__body">'
    + '<fieldset class="filter-group"><legend>' + L.tier + '</legend><div class="filter-options">'
    + option('tier', 'all', L.tierAll, true) + option('tier', 'a', L.tierA) + option('tier', 'b', L.tierB) + option('tier', 'c', L.tierC)
    + '</div></fieldset>'
    + '<fieldset class="filter-group"><legend>' + L.letter + '</legend>'
    + '<details class="filter-menu" data-filter-letter-menu><summary class="filter-menu__btn" aria-label="' + L.letter + '">' + L.letter + '<span data-filter-letter-label>' + L.all + '</span></summary>'
    + '<div class="filter-menu__panel" role="listbox" aria-label="' + L.letter + '">'
    + '<button type="button" class="filter-menu__opt" role="option" data-filter-letter="all" aria-selected="true">' + L.all + '</button>'
    + letters.map((L2) => '<button type="button" class="filter-menu__opt" role="option" data-filter-letter="' + L2 + '" aria-selected="false">' + L2 + '</button>').join('')
    + '</div></details>'
    + '</fieldset>'
    + (en ? '' : '<fieldset class="filter-group"><legend>排序</legend><div class="filter-options">'
      + option('sort', 'intro', '入门优先', true) + option('sort', 'updated', '最近更新') + option('sort', 'alpha', '字母序')
      + '</div></fieldset>')
    + '<p class="filter-hits" data-filter-hits>' + L.hits + '</p>'
    + '<button type="button" class="filter-clear" data-filter-clear>' + L.clear + '</button>'
    + '</div></details>';
}

/* 卡片渐进渲染预算：服务端只渲染前若干张，其余写进 data/cards-<cat>.json 由前端按需补齐。
   12 → 6（2026-12 性能）：4x CPU 降速实测，首页 DCL 2487→2194ms、TBT 1499→1042ms、
   最长任务 999→583ms，HTML 167→106KB、DOM 3888→2299 个节点；改为 6 张后首页 3 列布局
   （1024–1699px）正好两整行，4 列（≥1700px）末行剩两个空位——网格末行不满是常规形态，
   换来的是加载期少一半首屏标记。「滚到底能看全」不变：哨兵、滚到底自动排空、
   「加载剩余全部」按钮、打印前置补齐四条路都还在（src/main.js initCatMore）。 */
const HOME_CARDS = 6;    // 首页每个分类
/* 首节例外：6 张在 4 列（≥1700px）末行留两个空位，那两格会在首次绘制之后被滚动补齐
   填进来——首屏唯一会「自己变一下」的地方就是它。首节补到 12 张：1/2/3/4 列都正好整除，
   首屏第一次绘制就完整，之后的补齐永远落在折线以下。代价 6 张卡（gzip 约 +2KB）。 */
const HOME_FIRST_CARDS = 12;
const ALL_CARDS = 60;    // all.html 全页总量：每类 6 张（同上）；分类页按二级分组见 SUB_CARDS

/* all.html 的 40 张按分类均分：每个分类 section 都非空，筛选时不会整段消失（apply() 会隐藏空 section） */
function allSectionLimit(cats) {
  return Math.max(1, Math.floor(ALL_CARDS / Math.max(1, cats.length)));
}

/* 滚动补齐哨兵：不可见、不可聚焦，进入视口后由 main.js 从 data/cards-<cat>.json 补齐下一批。
   补齐进度写进紧跟其后的 .cat-status（role="status"），读屏听得见，页面上不多一个控件。 */
function catSentinel(slug, base, total) {
  return '<div class="cat-sentinel" aria-hidden="true"'
    + ' data-cat="' + esc(slug) + '" data-base="' + esc(base) + '" data-total="' + total + '"></div>'
    + '<p class="cat-status" role="status" aria-live="polite"></p>';
}

/* 目录页通用：finder chips + sidebar + grid-wrap（首页/分类页/all 共用；favorites/search 用 links 模式） */
function catalogCard(t, base) {
  const demo = cardDemo(t);
  return '<article class="card" data-letter="' + esc(String(t.en || '').charAt(0).toUpperCase()) + '"' + cardDataAttrs(t) + '>'
    + '<div class="card-head">'
    + '<a class="card-title-group card-title-link" href="' + base + 't/' + t.slug + '.html"><h3>' + esc(t.zh) + '<span>' + esc(t.en) + '</span></h3></a>'
    + '<button type="button" class="favorite-button" data-fav-card="' + t.slug + '" aria-pressed="false" aria-label="收藏 ' + esc(t.zh) + '">'
    + '<svg class="i-star" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><use href="#i-star"/></svg></button>'
    + '</div>'
    + '<div class="card-tagline card-quote">「' + esc(t.question) + '」</div>'
    + '<div class="card-demo">' + demo + '</div></article>';
}
/* limit 为 undefined 时不截断（favorites/search 等非目录页保持原样）。
   截断过的分段各挂自己的哨兵：滚到哪一段就补哪一段（首页与 all.html 同一条模型）。 */
function catalogSection(cat, base, active, limit) {
  const cap = limit ? Math.min(limit, cat.list.length) : cat.list.length;
  const cards = cat.list.slice(0, cap).map((t) => catalogCard(t, base)).join('');
  const sentinel = cap < cat.list.length ? catSentinel(cat.slug, base, cat.list.length) : '';
  return '<section class="cat-section" id="cat-' + esc(cat.slug) + '" data-cat-section="' + esc(cat.slug) + '"' + (active && cat.slug !== active ? ' hidden' : '') + '>'
    + '<div class="cat-title">' + esc(cat.name) + '<span>' + cat.list.length + ' 个条目</span></div>'
    + '<div class="grid">' + cards + '</div>' + sentinel + '</section>';
}
/* 页内顶栏面包屑（词条页 / 风格详情页共用）：返回按钮 + 根「术语词典」+ 中间层链接 + 末层文字。
   与 crumbHtml 的区别只在 nav 类名（detail-breadcrumb 走页内顶栏样式），子元素类名同一套。
   locale='en' 时根改 Home → en/index.html（与 crumbHtml 同一条约定），不传时逐字节仍是中文版。 */
function detailCrumbHtml(base, backHref, backAria, midHtml, currentLabel, locale) {
  const en = locale === 'en';
  return '<nav class="detail-breadcrumb" aria-label="' + (en ? 'Breadcrumb' : '面包屑') + '">'
    + '<a class="detail-back-button" href="' + backHref + '" aria-label="' + backAria + '">'
    + '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></a>'
    + '<a class="breadcrumb-link" href="' + base + locPrefix(locale) + 'index.html">' + (en ? ui('en').home : '术语词典') + '</a>'
    + '<span class="breadcrumb-separator">›</span>'
    + midHtml
    + '<span class="breadcrumb-separator">›</span>'
    + '<span class="breadcrumb-current">' + esc(currentLabel) + '</span></nav>';
}

/* 全站统一面包屑：根固定为「术语词典」→ index.html，其后是当前层级。
   英文页根改为 Home → en/index.html（与 en/t/ 词条页同一条约定），中文页一字不动。 */
function crumbHtml(base, items, opts) {
  const locale = (opts && opts.locale) === 'en' ? 'en' : 'zh';
  const back = opts && opts.back;
  const root = '<a class="breadcrumb-link" href="' + base + locPrefix(locale) + 'index.html">' + (back ? '← ' : '') + (locale === 'en' ? ui('en').home : '术语词典') + '</a>';
  const rest = items.map((it) => it.href
    ? '<a class="breadcrumb-link" href="' + it.href + '">' + esc(it.label) + '</a>'
    : '<span class="breadcrumb-current">' + esc(it.label) + '</span>').join('<span class="breadcrumb-separator">›</span>');
  return '<nav class="crumb" aria-label="' + (locale === 'en' ? 'Breadcrumb' : '面包屑') + '">' + root + (rest ? '<span class="breadcrumb-separator">›</span>' + rest : '') + '</nav>';
}

/* 中文目录页（首页之外的 all / 分类 / 搜索 / 收藏）共用版心。
   顶部第一行永远是全站统一的一级分类链接；本页分组筛选另占第二行（opts.groupChips）。
   opts.subnav 给分类页/收藏页的侧栏目录，opts.filterPanel 给 all.html 的筛选面板；两者都不给就是 no-side。 */
function catalogShell(groups, base, headingHtml, sectionsHtml, opts) {
  const o = opts || {};
  const active = ('active' in o) ? o.active : null;
  const chipsRow = primaryCatChips(base, 'zh', active);
  const groupRow = o.groupChips || '';
  const nav = o.subnav || '';
  const panel = o.filterPanel ? filterPanel(groups.reduce((all, c) => all.concat(c.list), [])) : '';
  // 筛选面板与侧栏导航是两件事：index 页一直是「面板 + 导航」两份并存，
  // 这里原来写成 nav || panel 二选一，all 页只传了 filterPanel 就把导航整个丢了。
  const aside = (panel || '') + (nav || '');
  const sidebar = aside ? '<aside class="catalog-sidebar" aria-label="' + esc(o.sideLabel || (panel ? '筛选' : '二级分类')) + '">' + aside + '</aside>' : '';
  const crumb = crumbHtml(base, o.crumb || []);
  return '<div class="catalog-page catalog-directory-page">'
    + '<div class="catalog-layout catalog-directory-layout' + (aside ? '' : ' no-side') + '">'
    + sidebar
    + '<div class="grid-wrap">' + chipsRow + groupRow + crumb + headingHtml + sectionsHtml + '</div></div></div>';
}
function homePage(terms, groups, base) {
  const catNames = homePageChips(groups);
  const card = (t) => homePageCard(t, base);
  const sections = homePageSections(catNames, base, card);
  const ld = homePageLd(terms);
  // 侧栏分类点击与筛选/排序统一由 src/main.js initCatalogFilter 接管（原内联脚本已移除）
  return homeShellHead(terms, groups, ld)
    + homeShellMain(base, sections, terms)
    + homeShellFoot('');
}

/* 首页分节只取分类顺序；顶部胶囊交给全站唯一的 primaryCatChips，不再在这里拼第二份。 */
function homePageChips(groups) {
  return CAT_ORDER.map((slug) => ({ slug, name: CATEGORY_NAMES[slug] || slug, list: groups.get(slug) || [] })).filter((c) => c.list.length);
}

/* 首页卡片与服务端/JSON 片段同一函数，避免两份模板漂移 */
function homePageCard(t, base) { return catalogCard(t, base); }

/* 分类节标题里那串数字：只报总条数。「· 已显示 N」是给无限滚动看的构建细节，
   读者不需要读第二遍，十个分类各挂一次尤其吵。 */
function catSectionCount(total, shown, unit, showingWord) {
  return total + ' ' + unit;
}

function homePageSections(catNames, base, card) {
  return catNames.map((c, i) => {
    const shown = c.list.slice(0, i === 0 ? HOME_FIRST_CARDS : HOME_CARDS);
    const cards = shown.map(card).join('');
    const sentinel = shown.length < c.list.length ? catSentinel(c.slug, base, c.list.length) : '';
    return '<section class="cat-section" id="cat-' + esc(c.slug) + '" data-cat-section="' + esc(c.slug) + '">'
      + '<div class="cat-title">' + esc(c.name) + '<span>' + catSectionCount(c.list.length, shown.length, '个条目') + '</span>'
      + '<a class="cat-more" href="' + base + esc(c.slug) + '/index.html">查看全部 →</a></div>'
      + '<div class="grid">' + cards + '</div>' + sentinel + '</section>';
  }).join('');
}

function homePageLd(terms) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', name: SITE_NAME, url: SITE + '/', description: '把 AI 口中的术语，翻译成你今天就能用的东西。',
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: SITE + '/search.html?q={search_term_string}' },
          'query-input': 'required name=search_term_string',
        } },
      { '@type': 'DefinedTermSet', name: SITE_NAME, url: SITE + '/', hasDefinedTerm: terms.slice(0, 40).map((t) => ({ '@type': 'DefinedTerm', name: t.zh, url: SITE + '/t/' + t.slug + '.html' })) },
    ],
  };
}

function homeShellHead(terms, groups, ld) {
  const title = 'Vibe 术语词典｜用大白话讲清前端、后端、AI 术语';
  const desc = 'Vibe 术语词典，把 AI 口中的术语翻译成你今天就能用的东西。' + terms.length + ' 条词条 · ' + groups.size + ' 个分类。';
  // hreflang 与语言菜单问同一份 altPath：有英文站才指向 /en/index.html
  const altPath = EN_COUNT ? '/en/index.html' : '';
  return layoutHead({ title, desc, path: '/', base: '', page: 'home', ogType: 'website', ld, altPath }, ui('zh'), 'zh', 'zh-CN')
    + '<a class="skip" href="#main">跳到正文</a>\n'
    + '<header class="nav">'
    + '<div class="nav-left">'
    + '<a class="vh-logo" href="index.html" aria-label="' + SITE_NAME + '">' + LOGO_MARK
    + '<span class="vh-logo-stage"><span class="vh-word vh-word-brand" translate="no">Vibe</span><span class="vh-word vh-word-tagline">术语词典</span></span></a>'
    + '<nav class="nav-primary" aria-label="站点导航">'
    + navPrimaryInner('', 'home', ui('zh').navTerms)   // 同上：首页与词条页曾各写一份「全部词条」
    + '</nav></div>'
    + '<div class="nav-right">'
    + '<div class="nav-search"><div class="search-box"><span class="search-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg></span>'
    + '<input id="navSearch" type="search" placeholder="搜索术语，试试「缓存」「闭包」…" autocomplete="off" aria-label="搜索术语" aria-expanded="false" aria-controls="navSearchList" role="combobox"></div>'
    + '<ul id="navSearchList" class="suggest" role="listbox" hidden></ul></div>'
    + repoPill(ui('zh'), 'zh')
    + '<div class="nav-language"><details class="nav-lang-dd"><summary class="nav-lang" aria-label="语言切换">简体中文<i aria-hidden="true">▾</i></summary>'
    + langMenuHtml({ base: '', path: '/', altPath }, 'zh') + '</details></div>'
    + accentMenu(ui('zh'), 'zh')
    + '<button type="button" class="nav-circle" data-theme-toggle aria-pressed="false" aria-label="切换暗色模式" data-tip="切换暗色模式">' + ICONS.moon + ICONS.sun + '</button>'
    + '</div></header>'
    + '<button type="button" class="totop" data-to-top aria-label="回到顶部" hidden>' + ICONS.top + '</button>';
}

function homeShellMain(base, sections, terms) {
  return '<main id="main" data-base="' + base + '">'
    + '<div class="catalog-page catalog-directory-page">'
    + '<div class="catalog-layout catalog-directory-layout">'
    + '<aside class="catalog-sidebar" aria-label="筛选与快捷入口">' + filterPanel(terms) + homeSide(terms, base) + '</aside>'
    + '<div class="grid-wrap">'
    + primaryCatChips(base, 'zh', null)
    + '<header class="catalog-heading"><h1>术语词典</h1></header>'
    + '<p class="catalog-lede">' + terms.length + ' 条 AI 与开发术语，每条都有人话解释、可以直接抄给 AI 的提示词、一个能点开看的示例和一道选择题。数据只存在你本机。</p>'
    + '<p class="home-start"><a class="home-start__link" href="' + base + 'start.html"><b>从这里开始</b>：第一次来不用挑词，按三条路线走一遍</a></p>'
    + sections
    + '</div></div></div>'
    + '</main>\n';
}

/* 首页侧栏：快捷入口 + 最新更新（按 updated 取前 5 条），把左栏用起来 */
function homeSide(terms, base) {
  const latest = terms.slice().sort((a, b) => (a.updated < b.updated ? 1 : a.updated > b.updated ? -1 : (a.slug < b.slug ? -1 : 1))).slice(0, 5);
  const latestItems = latest.map((t) => '<li><a href="' + base + 't/' + t.slug + '.html">' + esc(t.zh) + '</a></li>').join('');
  return '<div class="home-side">'
    + '<p class="home-side__title">浏览</p>'
    + '<ul class="home-side__list">'
    + '<li><a href="' + base + 'styles/index.html">风格库<span>' + STYLE_COUNT + '</span></a></li>'
    + '<li><a href="' + base + 'motion/index.html">动效<span>' + MOTION_GROUPS.reduce((n, g) => n + g.items.length, 0) + '</span></a></li>'
    + '<li><a href="' + base + 'all.html">全部词条<span>' + terms.length + '</span></a></li>'
    + '</ul>'
    + '<p class="home-side__title">最新更新</p>'
    + '<ul class="home-side__list home-side__list--latest">' + latestItems + '</ul>'
    + '<p class="home-side__title">更多</p>'
    + '<ul class="home-side__list">'
    + '<li><a href="' + base + 'changelog.html">更新日志</a></li>'
    + '<li><a href="' + base + 'about.html">关于本站</a></li>'
    + '<li><a href="' + base + 'rss.xml">RSS 订阅</a></li>'
    + '</ul></div>';
}

function homeShellFoot(scripts) {
  // 首页页脚与内页共用 footHtml（base 为空），只换构建期追加的脚本位
  return footHtml('')
    + '<script type="module" src="' + assetUrl('', 'src/main.js') + '"></script>\n'
    + scripts
    + '\n</body>\n</html>\n';
}

function searchPage(terms, base, locale) {
  if (locale === 'en') return enSearchPage(base);
  const cats = [...groupByCategory(terms).entries()].map(([slug, g]) => ({ slug, name: CATEGORY_NAMES[slug] || slug, list: g }));
  const hot = ['缓存', '闭包', 'RAG', '提示词', '响应式设计', '防抖'].map((k) =>
    '<a href="search.html?q=' + encodeURIComponent(k) + '">' + esc(k) + '</a>').join('');
  const heading = '<header class="page-head"><p class="page-head__eyebrow">搜索</p><h1>搜索词条</h1>'
    + '<p class="page-head__lede">共 ' + terms.length + ' 条词条，输入中文名、英文名或别名即可，全部在本地完成，不会把关键词发到任何服务器。</p></header>'
    + '<label class="srch"><span class="srch__label">输入关键词</span>'
    + '<input type="search" id="searchInput" class="srch__input" placeholder="例如：缓存、状态、CORS" autocomplete="off"></label>'
    + '<p class="search-suggest"><span>常用</span>' + hot + '</p>'
    + '<p class="block__note" id="searchHint">输入后显示结果</p>';
  // 结果容器不用 .grid：结果卡在 search.html 里是紧凑行，不是首页那种 4 列卡片网格（配色见 PAGE_CSS.catalog）
  // 零命中的兜底容器：空壳由本模板渲染，[data-search-sug] 与 hidden 的切换由 src/main.js 接管，
  // 构建期不写任何填充逻辑（另一侧英文页同一份骨架）
  const empty = '<div data-search-empty hidden>'
    + '<p>没有匹配「<q></q>」的词条</p>'
    + '<ul data-search-sug></ul>'
    + '<a href="all.html">浏览全部 ' + terms.length + ' 条</a></div>';
  const body = catalogShell(cats, base, heading, '<div class="srch-list" id="searchResults"></div>' + empty,
    { crumb: [{ label: '搜索' }] });
  return layout({ title: '搜索 · ' + SITE_NAME, desc: '在 ' + terms.length + ' 条技术术语中搜索中文名、英文名或别名。本站搜索完全在浏览器本地完成。', path: '/search.html', base, body, wide: false, page: 'home', extraAttrs: ' data-search-page' });
}

/* 关于本站：讲清这个站是什么、内容标准、作者与制作方式，供搜索引擎与访客理解站点主题 */
function aboutPage(terms, groups, base) {
  const total = terms.length;
  const updatedMax = terms.reduce((m, t) => (t.updated > m ? t.updated : m), '');
  const toc = [
    ['why', '这个站要解决什么'], ['standard', '一条词条的标准'], ['who', '谁写的'],
    ['how', '怎么做的'], ['use', '怎么用'], ['feedback', '反馈与许可'],
  ].map(([id, label]) => '<a href="#' + id + '">' + label + '</a>').join('');
  const sec = (id, n, title, p1, p2) => '<section class="about__sec" id="' + id + '">'
    + '<h2><span>' + n + '</span>' + title + '</h2><p>' + p1 + '</p>' + (p2 ? '<p>' + p2 + '</p>' : '') + '</section>';

  const body = '<article class="about">'
    + crumbHtml(base, [{ label: '关于' }])
    + '<header class="about__head">'
    + '<p class="about__eyebrow">关于本站</p>'
    + '<h1>一个能查、能抄、能读完的术语站</h1>'
    + '<p class="about__lede">把 AI 与开发术语翻成中文，每条都给解释、例子、能直接粘给 AI 的提示词和一道自测。</p>'
    + '<p class="about__meta">' + total + ' 条词条 · 52 种风格 · 50 个动效细节 · 最后更新 <time datetime="' + esc(updatedMax) + '">' + esc(updatedMax) + '</time></p>'
    + '</header>'
    + '<nav class="about__toc" aria-label="本页目录">' + toc + '</nav>'
    + sec('why', '01', '这个站要解决什么',
      'AI 说「这里加个兜底」「这是乐观更新」，很多人不敢直接照着改。上网搜，拿到的是英文文档和只讲概念的文章，看完还是不知道手上该怎么写。',
      '所以每条词条都按同一个顺序回答，这个词指什么，它在页面上长什么样，你要跟 AI 说什么它才做得对。正文用中文，例子和演示都放在本地，断网也能读。')
    + sec('standard', '02', '一条词条的标准',
      '正文汉字数不少于 600（不计 slug 这类机器字段），结构固定，依次是一句口语提问、一句话定义、一个具体例子、两档可复制的提示词、3 到 6 步演示、三条要点各配一个内联演示、一道三选一自测，最后是官方外链。',
      '两档提示词左边是新手容易说错的口语版，右边按做什么、边界、验收三段写，可以直接粘给 Cursor 或 Claude Code。演示全部是定制的 HTML 和 CSS，没有一个是截图或视频，所以能读、能抓、能打印。')
    + sec('who', '03', '谁写的',
      '正文由作者撰写与校对。其中一部分初稿由 AI 起草，正在逐条人工校对，校对过的词条会更新最后更新日期，并通过 IndexNow 重新提交给搜索引擎。',
      '站点不记名、不登录、不上传任何数据。收藏和最近读过的记录只存在你自己这台设备的浏览器里。')
    + sec('how', '04', '怎么做的',
      '没有后端和数据库。每条词条是一个 JSON 文件，构建脚本把它渲染成静态 HTML 页面，所以整站可以直接放在 GitHub Pages 上。样式与交互用原生 CSS 和 JavaScript 写成，没有第三方依赖，也不需要安装任何包。',
      '仓库里有五条自检命令，分别负责构建、内容合规（字段、字数、死链、sitemap）、浏览器无障碍与全局规则、视口回归、交互实测。构建产物与源文件一起提交，CI 会检查两者是否一致。')
    + sec('use', '05', '怎么用',
      '搜索在浏览器本地完成，不联网、不上报。首页侧栏可以按分类、难度、首字母筛选，并按入门优先、最近更新或字母序排序，筛选条件会写进网址，可以直接分享给别人。',
      '词条页左侧有本页目录，右上角可以把整条词条复制成 Markdown。全站支持暗色模式，动效遵循系统的减少动效设置。想订阅更新可以加 <a href="' + base + 'rss.xml">RSS</a>，完整页面清单在 <a href="' + base + 'sitemap.xml">站点地图</a>。')
    + sec('feedback', '06', '反馈与许可',
      '发现错误、想加词条，都可以到 <a href="https://github.com/YunDaiShu/vibe-dictionary/issues">GitHub Issues</a> 提，改动规范见仓库里的 CONTRIBUTING.md。',
      '代码用 MIT 许可，词条与风格数据用 CC BY 4.0，转载或改编需要署名并链回本站。这个站不接广告，要花的也只是一条条写词条的时间，成本与「不做什么」都写在 <a href="' + base + 'support.html">支持作者</a>。')
    + '</article>';
  return layout({ title: '关于本站 · ' + SITE_NAME, desc: 'Vibe 术语词典是什么，' + total + ' 条词条的标准、作者与制作方式，以及反馈和许可说明。', path: '/about.html', altPath: '/en/about.html', base, body, wide: false, page: 'home' });
}

/* 收藏页展示数据（favorites-data.json）：风格卡要的 slug/中文名/英文名/分类标签/详情 URL，
   动效卡要的 id/名称/分组名/说明/序号 N/50/锚点 URL，全部由 build 生成，前端不硬编码。
   subs：词条 slug → 二级分类 slug。收藏页的侧栏要按「分类 + 二级分类」给已收藏条数，
   而 index.json（每页都载）只带一级分类，所以这份只在收藏页加载的映射放这里。 */
function favoritesData(styles, terms) {
  const flat = MOTION_GROUPS.flatMap((g) => g.items.map((it) => ({ g, it })));
  return {
    styles: styles.map((s) => ({
      slug: s.slug,
      zh: s.zh,
      en: s.en,
      tag: s.tag || '设计风格',
      summary: s.summary || '',
      sp: stylePreview(s),
      url: 'styles/' + s.slug + '.html',
    })),
    fx: flat.map((x, i) => ({
      id: x.it.id,
      name: x.it.name,
      group: x.g.title,
      note: x.it.note,
      n: i + 1,
      total: flat.length,
      url: 'motion/index.html#fx-' + x.it.id,
    })),
    subs: Object.fromEntries(terms.filter((t) => t.sub).map((t) => [t.slug, t.sub])),
  };
}

/* 收藏页：与分类页同构——左侧栏按「分类 + 二级分类」分组（计数 = 本机已收藏条数，由 main.js 运行时填），
   顶部胶囊筛分类，正文是卡片网格。所有分类/二级分类的网格都在构建期渲染好，前端只往格子里放卡片，
   这样侧栏锚点、section 标题、.grid 容器都不必在运行时现造。 */
function favoritesPage(terms, base, locale) {
  if (locale === 'en') return enFavoritesPage(base);
  const cats = [...groupByCategory(terms).entries()].map(([slug, g]) => ({ slug, name: CATEGORY_NAMES[slug] || slug, list: g }));
  // 侧栏：10 个分类，每个下面挂它的二级分类（data-depth=2 缩进一级），计数先写 0，运行时改写
  const sideGroups = [];
  for (const c of cats) {
    sideGroups.push({ key: c.slug, id: 'fav-cat-' + c.slug, title: c.name, count: 0 });
    for (const s of SUBCATS[c.slug] || []) {
      sideGroups.push({ key: c.slug + '/' + s.slug, id: 'fav-sub-' + c.slug + '-' + s.slug, title: s.name, count: 0, depth: 2 });
    }
  }
  const sections = cats.map((c) => '<section class="cat-section" id="fav-cat-' + esc(c.slug) + '" data-cat-section="' + esc(c.slug) + '" hidden>'
    + '<div class="cat-title">' + esc(c.name) + '<span data-group-count="' + esc(c.slug) + '">0</span></div>'
    + (SUBCATS[c.slug] || []).map((s) => '<section class="subsec" id="fav-sub-' + esc(c.slug) + '-' + esc(s.slug) + '" hidden>'
      + '<h2 class="subsec__title">' + esc(s.name) + '<span data-group-count="' + esc(c.slug) + '/' + esc(s.slug) + '">0</span></h2>'
      + '<div class="grid" data-fav-grid="' + esc(c.slug) + '/' + esc(s.slug) + '"></div></section>').join('')
    // 兜底格：词条的 sub 不在 subcats.json 里（或为空）时卡片落这里，不会丢
    + '<div class="grid" data-fav-grid="' + esc(c.slug) + '/-"></div></section>').join('');
  const heading = '<header class="page-head"><p class="page-head__eyebrow">收藏</p><h1>我的收藏</h1>'
    + '<p class="page-head__lede">收藏与已读记录只存在这台设备的浏览器里，不上传、不同步。换设备或清缓存就没了。</p></header>'
    // 空态放在卡片网格里，占满整行（.grid > .fav-empty 跨列），不再是旧列表布局下的一条
    + '<div class="grid"><div class="fav-empty" id="favEmpty" hidden>'
    + '<p class="fav-empty__title">还没有收藏</p>'
    + '<p class="fav-empty__text">在任意卡片或词条页点右上角的星标就能收藏，风格与动效也支持收藏。</p>'
    // 空态第二句：收藏为 0 时看不出这页已经支持分类分组与筛选，这句把能力说出来
    + '<p class="fav-empty__hint">' + esc(ui('zh').savedEmptyHint) + '</p>'
    + '<p class="fav-empty__actions">'
    + '<a class="fav-browse-btn is-primary" href="' + base + 'index.html">浏览术语</a>'
    + '<a class="fav-browse-btn" href="' + base + 'styles/index.html">风格库</a>'
    + '<a class="fav-browse-btn" href="' + base + 'motion/index.html">动效</a>'
    + '</p></div></div>'
    + '<section class="fav-sec" id="favSecTerm" hidden><div class="cat-title">词条 <span data-fav-count="term">0</span></div><div id="favGrid">' + sections + '</div></section>'
    + '<section class="fav-sec" id="favSecStyle" hidden><div class="cat-title">风格 <span data-fav-count="style">0</span></div><ul class="sgrid" id="favStyleGrid"></ul></section>'
    + '<section class="fav-sec" id="favSecFx" hidden><div class="cat-title">动效 <span data-fav-count="fx">0</span></div><ul class="mdgrid" id="favFxGrid"></ul></section>'
    + '<div class="cat-title" id="readTitle">最近读过<span>最多显示 20 条</span></div>'
    + '<ul class="read-list" id="readList"></ul>';
  const body = catalogShell(cats, base, heading, '', {
    active: null,
    crumb: [{ label: '收藏' }],
    groupChips: groupChips(cats.map((c) => ({ key: c.slug, title: c.name, count: 0 })), 0, '收藏分类', 'zh'),
    sideLabel: '按分类查看收藏',
    subnav: groupSubNav(sideGroups, '收藏目录', '按分类查看收藏', { hidden: true }),
  });
  return layout({ title: '我的收藏 · ' + SITE_NAME, desc: '查看本机收藏的词条、风格与动效，以及最近读过的技术术语，数据仅保存在浏览器本地。', path: '/favorites.html', base, body, wide: false, page: 'home' });
}

/* 更新日志：一条 = 一次迭代（date / title / notes），结构对齐参考站的两栏布局。
   notes 每项是 [文案, type, slug?]，type ∈ new 新增 / improve 改进 / fix 修复。
   词条部分按 terms 的 updated 聚合成「收录新词汇」，挂在同一天的迭代下折叠展示；
   每条词条只有最后更新日一条记录、没有多次改动史，所以词条行统一算 improve（即「功能更新」）。 */
const LOG_MILESTONES = [
  {
    date: '2026-11-28',
    title: '新增关于本站页与更新日志，卡片统一为 4:3 比例',
    notes: [
      ['新增关于本站页与这份更新日志', 'new'],
      ['加入站点图标（SVG + 192/512 位图）与 webmanifest', 'new'],
      ['顶部导航按路径高亮当前页', 'new'],
      ['全站卡片统一为 4:3 比例，词条、风格、动效三处尺寸一致', 'improve'],
      ['收藏页改为词条、风格、动效三段分组', 'improve'],
      ['卡片改为渐进渲染、星标换成 SVG 精灵，首页 HTML gzip 111.6→21.5KB', 'improve'],
      ['首页与词条页的硬编码导航补上「更新日志」入口', 'fix'],
      ['三类卡片的收藏星标合并成一条规则，清掉 170 条死规则', 'fix'],
    ],
  },
  {
    date: '2026-11-27',
    title: '新增 139 条 AI 与设计方向术语，词条页加入页内目录',
    notes: [
      ['新增 139 条 AI 与设计方向术语，全站达到 632 条', 'new'],
      ['首页加筛选与排序，条件写进网址', 'new'],
      ['词条页加入页内目录，风格页补上收藏、相关术语与前后导航', 'improve'],
      ['多轮改写词条改用专属模板（流程演示 + 练习选择题卡）', 'improve', 'multi-turn-rewrite'],
    ],
  },
  {
    date: '2026-11-26',
    title: '补齐 292 条早期词条正文，边界样式统一到三档圆角',
    notes: [
      ['补齐 292 条早期词条的正文，全部不少于 600 汉字', 'improve'],
      ['骨架屏、边界样式统一到三档圆角', 'improve'],
    ],
  },
];

/* 三种改动怎么显示：icon 是要点前的小图标，filter 是筛选胶囊的 key
   （参考站三个胶囊 → 我们的映射：功能更新 = improve + fix，新增词汇 = new） */
const LOG_KINDS = {
  new: { filter: 'new', icon: ICONS.sparkle, kind: 'new' },
  improve: { filter: 'feature', icon: ICONS.check, kind: 'improve' },
  fix: { filter: 'feature', icon: ICONS.wrench, kind: 'fix' },
};
const LOG_FILTERS = [['all', '全部'], ['feature', '功能更新'], ['new', '新增词汇']];
const LOG_CHIP_MAX = 12; // 每个折叠最多平铺 12 个词条胶囊，多出来的收进「展开全部 N 个词条」

function changelogPage(terms, base) {
  const nameOf = new Map(terms.map((t) => [t.slug, t.zh]));
  const byDate = new Map();
  for (const t of terms) {
    if (!byDate.has(t.updated)) byDate.set(t.updated, []);
    byDate.get(t.updated).push(t);
  }
  const milestoneOf = new Map(LOG_MILESTONES.map((m) => [m.date, m]));

  /* 时间轴的一条 = 一天：手写里程碑 + 当天更新的词条（自动聚合），按日期倒序 */
  const dates = [...new Set([...LOG_MILESTONES.map((m) => m.date), ...byDate.keys()])].sort((a, b) => (a < b ? 1 : -1));
  const entries = dates.map((date) => {
    const m = milestoneOf.get(date);
    const list = (byDate.get(date) || []).slice().sort((a, b) => (a.slug < b.slug ? -1 : 1));
    const notes = m ? m.notes : [['修订 ' + list.length + ' 条词条的正文、示例与关联词条', 'improve']];
    return { date, title: m ? m.title : '词条内容修订：' + list.length + ' 条', notes, kinds: [...new Set(notes.map(([, type]) => LOG_KINDS[type].filter))], list };
  });

  /* 按月分组：只渲染真的有条目的月份，月内按日期倒序 */
  const months = [];
  for (const e of entries) {
    const key = e.date.slice(0, 7);
    const last = months[months.length - 1];
    if (last && last.key === key) last.entries.push(e);
    else months.push({ key, entries: [e] });
  }
  const monthLabel = (m, i) => (i === 0 ? m.key.slice(0, 4) + ' 年 ' + Number(m.key.slice(5, 7)) + ' 月' : Number(m.key.slice(5, 7)) + ' 月');

  const dateLabel = (d) => {
    const p = d.split('-');
    return p[0] + ' 年 ' + Number(p[1]) + ' 月 ' + Number(p[2]) + ' 日';
  };
  const chipOf = (t) => '<li><a class="log__chip" href="' + base + 't/' + t.slug + '.html"><b>' + esc(t.zh) + '</b><i>'
    + esc(t.en) + '</i><em>' + esc(CATEGORY_NAMES[t.category] || t.category) + '</em></a></li>';
  const entryHtml = (e) => {
    const shown = e.list.slice(0, LOG_CHIP_MAX);
    const rest = e.list.slice(LOG_CHIP_MAX);
    const notes = e.notes.map(([text, type, slug]) => '<li><span class="log__ico log__ico--' + type + '" aria-hidden="true">' + LOG_KINDS[type].icon
      + '</span><span>' + esc(text)
      + (slug ? ' <a class="log__rel" href="' + base + 't/' + slug + '.html">' + esc(nameOf.get(slug) || slug) + '</a>' : '')
      + '</span></li>').join('');
    const fold = e.list.length ? '<details class="log__fold"><summary>收录新词汇 (' + e.list.length + ')</summary>'
      + '<ul class="log__chips">' + shown.map(chipOf).join('') + '</ul>'
      + (rest.length ? '<details class="log__more"><summary>展开全部 ' + e.list.length + ' 个词条</summary><p class="log__more-body">'
        + rest.map((t) => esc(t.zh)).join('、') + '　<a href="' + base + 'all.html">查看全部 ' + terms.length + ' 条词条</a></p></details>' : '')
      + '</details>' : '';
    return '<li class="log__entry" data-log-entry data-log-kinds="' + e.kinds.join(' ') + '">'
      + '<p class="log__date"><time datetime="' + esc(e.date) + '">' + esc(dateLabel(e.date)) + '</time></p>'
      + '<h3 class="log__title">' + esc(e.title) + '</h3>'
      + '<ul class="log__notes">' + notes + '</ul>' + fold + '</li>';
  };
  const monthHtml = (m, i) => '<section class="log__month" id="log-' + m.key + '" data-log-month="' + m.key + '">'
    + '<h2 class="log__vh">' + esc(monthLabel(m, i)) + '</h2>'
    + '<ol class="log__entries">' + m.entries.map(entryHtml).join('') + '</ol></section>';

  /* 左栏：时间定位（月份列表 + 统计卡）。数字全部来自数据，没有的月份不编 */
  const improveCount = LOG_MILESTONES.reduce((n, m) => n + m.notes.filter(([, type]) => LOG_KINDS[type].filter === 'feature').length, 0);
  const rail = '<aside class="log__rail" aria-labelledby="logRail">'
    + '<p class="log__rail-title" id="logRail">' + ICONS.clock + '时间定位</p>'
    + '<ul class="log__months">' + months.map((m, i) => '<li><a class="log__month-link" href="#log-' + m.key + '" data-log-jump="log-' + m.key + '"'
      + (i === 0 ? ' aria-current="true"' : '') + '><span>' + esc(monthLabel(m, i)) + '</span><b>' + m.entries.length + '</b></a></li>').join('') + '</ul>'
    + '<div class="log__stats">'
    + '<div class="log__stat"><b>' + LOG_MILESTONES.length + '</b><span>次重要迭代</span></div>'
    + '<div class="log__stat"><b>' + terms.length + '</b><span>个收录词汇</span></div>'
    + '<div class="log__stat"><b>' + improveCount + '</b><span>项功能改进</span></div>'
    + '</div></aside>';

  /* 右栏：面包屑 → H1 → lede + 筛选胶囊（右对齐）→ 时间轴 */
  const filters = LOG_FILTERS.map(([key, label]) => '<button type="button" class="log__pill" data-log-filter="' + key
    + '" aria-pressed="' + (key === 'all') + '">' + label + '</button>').join('');
  const body = '<article class="log"><div class="log__grid">' + rail + '<div class="log__main">'
    + crumbHtml(base, [{ label: '更新日志' }])
    + '<h1 class="log__h1">更新日志</h1>'
    + '<div class="log__intro"><p class="log__lede">看看新增了哪些词条、改动过哪些讲解与功能。</p>'
    + '<div class="log__filters" role="group" aria-label="按类型筛选">' + filters + '</div></div>'
    + '<div class="log__timeline" data-log-timeline>' + months.map(monthHtml).join('') + '</div>'
    + '</div></div></article>';
  return layout({ title: '更新日志 · ' + SITE_NAME, desc: 'Vibe 术语词典的更新记录，按月份与日期倒序列出每一次迭代：新增了什么、改进了什么，以及当天收录的词条。', path: '/changelog.html', base, body, wide: false, page: 'home' });
}

/* ── 英文更新日志（en/changelog.html）─────────────────────────────────
   中文那一页按 terms[].updated 把「一天一条」聚出来（再叠上 LOG_MILESTONES 手写里程碑）；
   英文侧没有逐词条的英文修订日，所以内容源只有一个：data/log-milestones-en.json 的
   3 条里程碑 / 14 条要点（date / title / notes[{text, kind}]，与 LOG_MILESTONES 逐层对齐）。
   要点里的 slug 是可选的：数据里没有就只出文案，不硬编词条名；有就按 slug 取 terms[].en。
   DOM 契约（data-log-entry / data-log-kinds / data-log-month / data-log-filter / data-log-jump）
   与中文页同一套，main.js 的 initLogFilter 原样接管，不新增一行脚本、不新增一克样式。 */
const LOG_EN_FILE = path.join(ROOT, 'data', 'log-milestones-en.json');
const MONTH_NAMES_EN = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function enLogPage(base) {
  const t = ui('en');
  const milestones = JSON.parse(fs.readFileSync(LOG_EN_FILE, 'utf8')).milestones;
  // 一天一条，日期倒序（数据本身已倒序，这里只做兜底排序，与中文页同一个方向）
  const entries = milestones.map((m) => ({
    date: m.date,
    title: m.title,
    notes: m.notes,
    kinds: [...new Set(m.notes.map((n) => LOG_KINDS[n.kind].filter))],
  })).sort((a, b) => (a.date < b.date ? 1 : -1));
  /* 按月分组：只渲染真的有条目的月份，月内按日期倒序 */
  const months = [];
  for (const e of entries) {
    const key = e.date.slice(0, 7);
    const last = months[months.length - 1];
    if (last && last.key === key) last.entries.push(e);
    else months.push({ key, entries: [e] });
  }
  const monthName = (key) => MONTH_NAMES_EN[Number(key.slice(5, 7)) - 1] + ' ' + key.slice(0, 4);
  const monthLabel = (m, i) => (i === 0 ? monthName(m.key) : MONTH_NAMES_EN[Number(m.key.slice(5, 7)) - 1]);
  const dateLabel = (d) => {
    const p = d.split('-');
    return MONTH_NAMES_EN[Number(p[1]) - 1] + ' ' + Number(p[2]) + ', ' + p[0];
  };
  const entryHtml = (e) => '<li class="log__entry" data-log-entry data-log-kinds="' + e.kinds.join(' ') + '">'
    + '<p class="log__date"><time datetime="' + esc(e.date) + '">' + esc(dateLabel(e.date)) + '</time></p>'
    + '<h3 class="log__title">' + esc(e.title) + '</h3>'
    + '<ul class="log__notes">' + e.notes.map((n) => '<li><span class="log__ico log__ico--' + n.kind + '" aria-hidden="true">' + LOG_KINDS[n.kind].icon
      + '</span><span>' + esc(n.text)
      + (n.slug ? ' <a class="log__rel" href="' + base + 'en/t/' + n.slug + '.html">' + esc(EN_LABEL.get(n.slug) || n.slug) + '</a>' : '')
      + '</span></li>').join('') + '</ul></li>';
  const monthHtml = (m, i) => '<section class="log__month" id="log-' + m.key + '" data-log-month="' + m.key + '">'
    + '<h2 class="log__vh">' + esc(monthLabel(m, i)) + '</h2>'
    + '<ol class="log__entries">' + m.entries.map(entryHtml).join('') + '</ol></section>';

  /* 左栏：时间定位（月份列表 + 统计卡）。数字全部来自数据，没有的月份不编 */
  const improveCount = milestones.reduce((n, m) => n + m.notes.filter((x) => LOG_KINDS[x.kind].filter === 'feature').length, 0);
  const rail = '<aside class="log__rail" aria-labelledby="logRail">'
    + '<p class="log__rail-title" id="logRail">' + ICONS.clock + esc(t.logRailTitle) + '</p>'
    + '<ul class="log__months">' + months.map((m, i) => '<li><a class="log__month-link" href="#log-' + m.key + '" data-log-jump="log-' + m.key + '"'
      + (i === 0 ? ' aria-current="true"' : '') + '><span>' + esc(monthLabel(m, i)) + '</span><b>' + m.entries.length + '</b></a></li>').join('') + '</ul>'
    + '<div class="log__stats">'
    + '<div class="log__stat"><b>' + milestones.length + '</b><span>' + esc(t.logStatIterations) + '</span></div>'
    + '<div class="log__stat"><b>' + EN_COUNT + '</b><span>' + esc(t.logStatTerms) + '</span></div>'
    + '<div class="log__stat"><b>' + improveCount + '</b><span>' + esc(t.logStatImproves) + '</span></div>'
    + '</div></aside>';

  /* 右栏：面包屑 → H1 → lede + 筛选胶囊（右对齐）→ 时间轴 */
  const filters = [['all', t.navAll], ['feature', t.logFeature], ['new', t.logNew]]
    .map(([key, label]) => '<button type="button" class="log__pill" data-log-filter="' + key
      + '" aria-pressed="' + (key === 'all') + '">' + esc(label) + '</button>').join('');
  const body = '<article class="log"><div class="log__grid">' + rail + '<div class="log__main">'
    + crumbHtml(base, [{ label: t.navLog }], { locale: 'en' })
    + '<h1 class="log__h1">' + esc(t.navLog) + '</h1>'
    + '<div class="log__intro"><p class="log__lede">' + esc(t.logLede) + '</p>'
    + '<div class="log__filters" role="group" aria-label="' + esc(t.logFilterAria) + '">' + filters + '</div></div>'
    + '<div class="log__timeline" data-log-timeline>' + months.map(monthHtml).join('') + '</div>'
    + '</div></div></article>';
  return layout({ title: t.navLog + ' · ' + t.brand, desc: t.logLede, path: '/en/changelog.html', altPath: '/changelog.html', base, body, locale: 'en', wide: false, page: 'home' });
}

/* ── 起步路线页（/start.html） ──────────────────────────────────────────
   内容全部来自 data/start.json：这份文件是手写的内容源，不是构建产物（data/ 下其余
   cards-*.json 才是构建写出的）。路线改动只改 JSON，build.mjs 只负责校验与渲染，
   这样加词条时不用动代码，文案也不会散在渲染函数里。 */
const START_DATA_FILE = path.join(ROOT, 'data', 'start.json');

/* 文案里的 {count} 之类占位符在构建期换成实数，避免把 720 这种会变的数字写进数据文件 */
function fillNumbers(text, numbers) {
  return String(text).replace(/\{(\w+)\}/g, (whole, key) => (key in numbers ? String(numbers[key]) : whole));
}

/* 读路线数据，并确认每个 slug 都真的有词条：写错时构建直接失败，不留死链到产物里 */
function readStartData(terms) {
  const data = JSON.parse(fs.readFileSync(START_DATA_FILE, 'utf8'));
  const known = new Set(terms.map((t) => t.slug));
  for (const route of data.routes) {
    for (const step of route.steps) {
      if (!known.has(step.slug)) {
        throw new Error('data/start.json：路线「' + route.title + '」引用了不存在的 slug：' + step.slug);
      }
    }
  }
  return data;
}

/* 一个步骤 = 词条链接 + 紧跟其后的一句「为什么在这一步」 */
function startStepHtml(step, nameOf, base) {
  return '<li class="start-step">'
    + '<a class="start-step__link" href="' + base + 't/' + step.slug + '.html">' + esc(nameOf.get(step.slug) || step.slug) + '</a>'
    + '<span class="start-step__why">' + esc(step.why) + '</span></li>';
}

function startRouteHtml(route, index, nameOf, base) {
  const numbers = { count: route.steps.length };
  const steps = route.steps.map((step) => startStepHtml(step, nameOf, base)).join('');
  const titleId = 'start-' + route.id;
  return '<section class="start-route" id="' + esc(route.id) + '" aria-labelledby="' + titleId + '">'
    + '<div class="start-route__head">'
    + '<p class="start-route__index">路线 ' + (index + 1) + '</p>'
    + '<h2 class="start-route__title" id="' + titleId + '">' + esc(route.title) + '</h2>'
    + '<p class="start-route__time">' + esc(fillNumbers(route.time, numbers)) + '</p>'
    + '</div>'
    + '<p class="start-route__lede">' + esc(route.lede) + '</p>'
    + '<ol class="start-steps">' + steps + '</ol></section>';
}

/* 起步词缺口：词条还没补时只出名字（不做死链），补上了就自动变成可点。
   这一页上线时那 15 个词一条都没有，补齐后不必改页面文案，它自己就不会再说假话。 */
function startGapHtml(gaps, nameOf, numbers, base) {
  const words = gaps.words.map((word) => {
    if (word.slug && nameOf.has(word.slug)) {
      return '<li class="start-gap__word is-covered"><a href="' + base + 't/' + word.slug + '.html">' + esc(word.label) + '</a></li>';
    }
    return '<li class="start-gap__word">' + esc(word.label) + '</li>';
  }).join('');
  return '<section class="start-gap" aria-labelledby="start-gap-title">'
    + '<h2 class="start-gap__title" id="start-gap-title">' + esc(fillNumbers(gaps.title, numbers)) + '</h2>'
    + '<p class="start-gap__lede">' + esc(fillNumbers(gaps.lede, numbers)) + '</p>'
    + '<ul class="start-gap__list">' + words + '</ul>'
    + '<p class="start-gap__note">' + esc(fillNumbers(gaps.note, numbers)) + '</p></section>';
}

function startPage(data, terms, base) {
  const nameOf = new Map(terms.map((t) => [t.slug, t.zh]));
  const stepCount = data.routes.reduce((sum, route) => sum + route.steps.length, 0);
  const numbers = { count: terms.length, stepCount };
  const routes = data.routes.map((route, i) => startRouteHtml(route, i, nameOf, base)).join('');
  const body = '<article class="start">'
    + crumbHtml(base, [{ label: data.crumbLabel }])
    + '<header class="start__head">'
    + '<p class="start__eyebrow">' + esc(data.eyebrow) + '</p>'
    + '<h1 class="start__h1">' + esc(data.h1) + '</h1>'
    + '<p class="start__lede">' + esc(fillNumbers(data.lede, numbers)) + '</p>'
    + '<p class="start__meta">' + esc(fillNumbers(data.metaNote, numbers)) + '</p>'
    + '</header>'
    + routes
    + startGapHtml(data.gaps, nameOf, numbers, base)
    + '</article>';
  // page 取 home：顶栏、页脚、暗色变量都按 data-page="home" 出样式，换成新值会整块失样式
  return layout({ title: data.pageTitle + ' · ' + SITE_NAME, desc: data.pageDesc, path: '/start.html', altPath: '/en/start.html', base, body, wide: false, page: 'home' });
}

/* ───────────────────── 支持作者页（/support.html） ─────────────────────
   这一页要讲清五件事：为什么做、谁在维护、成本是什么、钱会花在哪、不做什么。
   钱的事只写能核实的：GitHub Pages 免费、没有后端，所以不存在服务器账单，成本是时间；
   不写任何金额、笔数、进度百分比与支持者人数——这些现在都是零，写上去就是编的。

   收款入口分两层，互不依赖：
   - 打赏二维码（DONATE_CODES）：微信 / 支付宝各一张，是真的收款码，和 SUPPORT_LINKS 无关；
   - SUPPORT_LINKS：两条码之外的收款链接（爱发电、Ko-fi 这类）。留空（当前状态）时一个 href
     都不生成，也不会出现「点了没反应」的假按钮；拿到真实地址后加一项 { label, url }，
     这一节就在二维码上方把这些链接渲染成按钮列表，两种入口可以并存。 */
const SUPPORT_LINKS = [
  // 例：{ label: '爱发电', url: 'https://afdian.com/a/your-id' },
  // 没有真实地址就让它空着，构建不会生成任何假按钮。
];

/* 打赏二维码：两张都是真图，原分辨率直接进 <img>，显示尺寸交给 CSS。
   不压缩、不缩放源文件——码面上每条边框都要能被相机分辨，识别率优先。
   width/height 写的是图片真实像素：图片懒加载前后先把位置占住，避免布局跳动。 */
const DONATE_CODES = [
  // label 是中文页的码名与 alt；labelEn 是英文支持页的码名与 alt（同一张图，两种语言的图注）
  { src: 'assets/donate-wechat.png', alt: '微信赞赏收款二维码', label: '微信赞赏', labelEn: 'WeChat Pay tip code', width: 904, height: 904 },
  { src: 'assets/donate-alipay.png', alt: '支付宝打赏收款二维码', label: '支付宝打赏', labelEn: 'Alipay tip code', width: 753, height: 753 },
];

// 页面上的 GitHub 地址：账号是仓库 remote 与 Issues 链接里已经公开的事实，不再引别的身份信息
const SUPPORT_ACCOUNT_URL = 'https://github.com/YunDaiShu';
const SUPPORT_ISSUES_URL = REPO_URL + '/issues';

/* 文案与结构分开：改句子只动这一块，改版式只动下面的 render 函数。
   带 {count} 的地方在构建期换成真实词条数（与 /start.html 同一套 fillNumbers，不写死 720 这类会变的数字）。
   身份信息里的「（待填）」是占位，每项上一行的 TODO 就是以后一行替换的位置。 */
const SUPPORT_COPY = {
  crumb: '支持作者',
  eyebrow: '支持作者',
  pageDesc: '支持作者：这个站没有服务器账单，成本是一条条写词条与校对的时间。页面写明为什么做、谁在维护、钱会花在哪、不做什么，以及另外几种帮忙方式。',
  h1: '这个站的成本是时间，不是服务器',
  lede: '它没有后端、没有数据库，托管在免费的 GitHub Pages 上，所以不存在「服务器快到期了」这件事。要花的是写词条和校对的工夫。这一页开头就放收款入口和另外几种帮忙方式，给愿意再帮一把的人；后面依次写为什么做、谁在维护、成本是什么、钱会花在哪、不做什么。',
  meta: '不接广告 · 不卖词条位置 · 不做付费墙 · 内容仍按 CC BY 4.0 发布',
  // 节序：打赏在最前（01），其余五节顺延。顺序改在数据里，渲染函数只按 pay→why→who→cost→spend→wont 依次出。
  pay: {
    id: 'pay',
    num: '01',
    title: '收款入口',
    intro: '两张都是能直接扫的收款码，指向同一个人，扫哪个都行。',
    qrLabel: '打赏二维码',
    /* 彩蛋：一行小字，紧跟在二维码下面。不写金额、笔数、进度与支持者人数——
       这些现在都是零，写上去就是编的（原设计注释的禁令照旧）。 */
    motto: '打赏非必需，你的使用是我坚持更新的最大动力',
    // SUPPORT_LINKS 为空时出现在二维码下方：说明除这两张码之外没有别的渠道，不放假按钮
    linksNote: '除这两个码之外的渠道暂时不开；页面上不放点了没反应的按钮。',
    helpTitle: '其他帮忙方式',
    help: [
      {
        title: '提 Issue',
        before: '哪条写错了、哪个外链失效了，可以到 ',
        link: { label: 'GitHub Issues', url: SUPPORT_ISSUES_URL },
        after: ' 说一句，写清词条名就行。',
      },
      { title: '纠一条错', before: '错别字、别扭的句子、跑不起来的例子都算。改对一条，比转发十条有用。' },
      { title: '转发给需要的人', before: '把具体某一条词条发给正为它犯难的人，比发首页有用。' },
    ],
  },
  why: {
    id: 'why',
    num: '02',
    title: '为什么会有这个站',
    paragraphs: [
      'AI 说「这里加个兜底」「这是乐观更新」，很多人不敢直接照着改。上网搜，拿到的是英文文档和只讲概念的文章，看完还是不知道手上该怎么写。',
      '所以每条词条都按同一个顺序回答：这个词指什么，它在页面上长什么样，你要跟 AI 说什么它才做得对。正文是中文，例子和演示都是本地 HTML，断网也能读。',
      '这类内容没有一步能靠批量生成糊过去：例子要真跑得起来，演示要为这个概念单独设计，外链要核对还在不在。攒得越久越有用，这就是值得支持的那一面。',
    ],
  },
  who: {
    id: 'who',
    num: '03',
    title: '谁在维护',
    paragraph: '一个人维护。GitHub 上是 YunDaiShu 这一个账号：仓库、Issues 和每一次提交都挂在它下面，可以直接点开核对。',
    identity: [
      { label: 'GitHub', value: 'github.com/YunDaiShu', url: SUPPORT_ACCOUNT_URL },
      // TODO 真名：核实后替换成 { label: '真名', value: '…' }，没核实过就留「（待填）」
      { label: '真名', value: '真名（待填）' },
      // TODO 邮件地址：核实后替换成 { label: '邮件地址', value: '…' }，没有公开邮箱就留「（待填）」
      { label: '邮件地址', value: '邮件地址（待填）' },
      // TODO 头像：要放头像时替换这一行（value 改指 assets/ 下的图片路径），没有就留「（待填）」
      { label: '头像', value: '头像（待填）' },
    ],
    note: '这几行身份信息只写能公开核实的东西，没核实过的就留「（待填）」，不编。想联系，直接在 Issues 里说，比发私信更容易被看到，也方便别人一起跟进。',
  },
  cost: {
    id: 'cost',
    num: '04',
    title: '成本结构',
    paragraphs: [
      '托管在 GitHub Pages，免费。没有后端、没有数据库、没有第三方依赖，也没有统计脚本。所以这个站没有服务器账单，不会有续费提醒，也不会因为没人付钱就关掉。',
      '真实的成本是时间。一条词条要写完这些：正文不少于 600 汉字；一个具体到能照着做的例子；两档提示词，左边是新手容易说错的口语版，右边按做什么、边界、验收三段写；一套为这个概念单独设计的 HTML 演示；3 到 6 步的流程；三条要点各配一个内联演示；一道三选一自测和一段解析；再加几个官方一手外链。',
      '现在有 {count} 条。其中一部分初稿由 AI 起草，正在逐条人工校对。一次校对通常是：读一遍，把说错的地方改对，把例子换成能跑起来的，再点一遍外链看还在不在。这类活儿没有捷径，只能一条一条来。',
    ],
  },
  spend: {
    id: 'spend',
    num: '05',
    title: '钱会花在哪',
    paragraphs: [
      '如果以后开始收到支持，只用在两件事上：一是校对时间，把 AI 起草的初稿逐条过人工，包括重写例子和核对官方外链；二是补齐后续词条。',
      '这一节现在没有金额、笔数、进度条，因为这些都还是零，写上去就是编的。等真有支持进来，这里会换成能对上账的记录。',
    ],
    more: { label: '缺口列在「从这里开始」那三条路线里', href: 'start.html' },
  },
  wont: {
    id: 'wont',
    num: '06',
    title: '不做什么',
    items: [
      '不接广告。捐赠和广告是两件不同的事：广告是拿版面换钱，看页面的人要付注意力；捐赠是读者自愿给的，页面不该因此改版。这个站现在没有广告位，以后也不会因为有支持就加。',
      '不卖词条位置，不卖排序，也不接受用钱换收录。',
      '不做付费墙，不把任何一条现有词条改成收费内容。',
      '许可不变：词条与风格数据仍按 CC BY 4.0 发布，代码仍按 MIT。有没有人支持，都不影响你在许可范围内转载、改编和商用。',
    ],
  },
};

/* 填 SUPPORT_LINKS 时最容易写错的是漏了 url、或写成相对地址：构建期直接报错，不带病上线 */
function assertSupportLinks() {
  for (const item of SUPPORT_LINKS) {
    const hasUrl = item && typeof item.url === 'string' && /^https?:\/\//.test(item.url);
    if (!item || !item.label || !hasUrl) {
      throw new Error('SUPPORT_LINKS 每项都要写成 { label, url }，url 必须以 http:// 或 https:// 开头：' + JSON.stringify(item));
    }
  }
}

/* 一节的骨架：01 编号 + 标题 + 内容。aria-labelledby 让读屏软件能按小节跳读。
   小节 id 与标题 id 必须不同（标题加 -title 后缀），同一个 id 挂两次是结构错误。 */
function supportSecHtml(sec, inner) {
  const secId = 'support-' + sec.id;
  const titleId = secId + '-title';
  return '<section class="support__sec" id="' + secId + '" aria-labelledby="' + titleId + '">'
    + '<h2 class="support__h2" id="' + titleId + '"><span>' + sec.num + '</span>' + esc(sec.title) + '</h2>'
    + inner + '</section>';
}

function supportParagraphsHtml(list, numbers) {
  return list.map((text) => '<p>' + esc(fillNumbers(text, numbers)) + '</p>').join('');
}

/* 身份信息：一行一项，有 url 的渲染成外链；值里还带「待填」的加虚线下划线与一行说明区分开 */
function supportIdentityHtml(rows) {
  const items = rows.map((row) => {
    const value = row.url
      ? '<a href="' + esc(row.url) + '" target="_blank" rel="noopener">' + esc(row.value) + '</a>'
      : esc(row.value);
    const stillPlaceholder = row.value.indexOf('待填') >= 0 ? ' is-todo' : '';
    return '<div class="support-ident__row">'
      + '<dt class="support-ident__label">' + esc(row.label) + '</dt>'
      + '<dd class="support-ident__value' + stillPlaceholder + '">' + value + '</dd></div>';
  }).join('');
  return '<dl class="support-ident">' + items + '</dl>';
}

function supportWontHtml(items) {
  const list = items.map((text) => '<li class="support-wont__item">' + esc(text) + '</li>').join('');
  return '<ul class="support-wont">' + list + '</ul>';
}

/* 打赏二维码：每张码一个 <figure>，<figcaption> 是码的名字；外面一个容器统一排布，
   role="group" + aria-label 让读屏软件知道这几张图是一组（打赏用的收款码）。 */
function supportQrHtml(copy, base) {
  const items = DONATE_CODES.map((code) => '<figure class="support-qr__item">'
    + '<img class="support-qr__img" src="' + base + esc(code.src) + '" alt="' + esc(code.alt) + '"'
    + ' width="' + code.width + '" height="' + code.height + '" loading="lazy" decoding="async">'
    + '<figcaption class="support-qr__cap">' + esc(code.label) + '</figcaption></figure>').join('');
  return '<div class="support-qr" role="group" aria-label="' + esc(copy.qrLabel) + '">' + items + '</div>';
}

/* 收款区块：二维码永远在（那是本页真实可扫的入口）；SUPPORT_LINKS 为空时一个 <a> 都不生成，
   只在码下面留一句「别的渠道暂时不开」，填了才在码上方多出一排按钮。 */
function supportPayBlockHtml(copy, base) {
  const links = SUPPORT_LINKS.map((item) =>
    '<li class="support-pay__item"><a class="support-pay__link" href="' + esc(item.url) + '" target="_blank" rel="noopener">' + esc(item.label) + '</a></li>').join('');
  const plain = SUPPORT_LINKS.length === 0
    ? '<p class="support-pay__plain">' + esc(copy.linksNote) + '</p>'
    : '';
  return '<div class="support-pay">'
    + '<p class="support-pay__note">' + esc(copy.intro) + '</p>'
    + (links ? '<ul class="support-pay__list">' + links + '</ul>' : '')
    + supportQrHtml(copy, base)
    + '<p class="support-pay__motto">' + esc(copy.motto) + '</p></div>'
    + plain;
}

function supportHelpHtml(copy) {
  const items = copy.help.map((item) => {
    const link = item.link
      ? '<a href="' + esc(item.link.url) + '" target="_blank" rel="noopener">' + esc(item.link.label) + '</a>'
      : '';
    return '<li class="support-help__item">'
      + '<b class="support-help__title">' + esc(item.title) + '</b>'
      + esc(item.before) + link + esc(item.after || '') + '</li>';
  }).join('');
  return '<h3 class="support__h3">' + esc(copy.helpTitle) + '</h3>'
    + '<ul class="support-help">' + items + '</ul>';
}

function supportPage(terms, base) {
  assertSupportLinks();
  const numbers = { count: terms.length };
  const c = SUPPORT_COPY;
  const body = '<article class="support">'
    + crumbHtml(base, [{ label: c.crumb }])
    + '<header class="support__head">'
    + '<p class="support__eyebrow">' + esc(c.eyebrow) + '</p>'
    + '<h1 class="support__h1">' + esc(c.h1) + '</h1>'
    + '<p class="support__lede">' + esc(fillNumbers(c.lede, numbers)) + '</p>'
    + '<p class="support__meta">' + esc(c.meta) + '</p>'
    + '</header>'
    // 打赏放在第一节：愿意帮一把的人第一屏就能扫到码，不必先读完五节说明
    + supportSecHtml(c.pay, supportPayBlockHtml(c.pay, base) + supportHelpHtml(c.pay))
    + supportSecHtml(c.why, supportParagraphsHtml(c.why.paragraphs, numbers))
    + supportSecHtml(c.who,
      '<p>' + esc(c.who.paragraph) + '</p>'
      + supportIdentityHtml(c.who.identity)
      + '<p>' + esc(c.who.note) + '</p>')
    + supportSecHtml(c.cost, supportParagraphsHtml(c.cost.paragraphs, numbers))
    + supportSecHtml(c.spend,
      supportParagraphsHtml(c.spend.paragraphs, numbers)
      + '<p class="support__more"><a href="' + base + esc(c.spend.more.href) + '">' + esc(c.spend.more.label) + '</a></p>')
    + supportSecHtml(c.wont, supportWontHtml(c.wont.items))
    + '</article>';
  // page 取 home：与 /start.html、/about.html 一致，顶栏、页脚、暗色变量都按 data-page="home" 出样式
  return layout({ title: '支持作者 · ' + SITE_NAME, desc: c.pageDesc, path: '/support.html', altPath: '/en/support.html', base, body, wide: false, page: 'home' });
}

/* ─────────────── 英文站散文页（/en/about、/en/support、/en/start） ───────────────
   这三页不是中文页的逐句翻译：中文侧的章节编号、四字对偶、以及「（待填）」占位一律不搬。
   版式与中文页共用同一套 CSS（.about / .support / .start 都在 catalog 分包里），
   外壳走 layout(locale:'en')，所以这里只出内容与结构，不新增任何 CSS。
   所有计数都由构建期数据填：EN_COUNT / EN_CATS / LAST_UPDATED，正文里不写死会漂的数字。 */

/* 英文关于页：为什么做、给谁看、内容怎么组织、一条词条的标准、许可、怎么纠错。 */
function enAboutPage(base) {
  const toc = [
    ['why', 'What this is for'], ['who', 'Who it is for'], ['how', 'How entries are organised'],
    ['standard', 'What an entry holds'], ['licence', 'Licence'], ['errors', 'When something is wrong'],
  ].map(([id, label]) => '<a href="#' + id + '">' + esc(label) + '</a>').join('');
  const sec = (id, n, title, inner) => '<section class="about__sec" id="' + id + '">'
    + '<h2><span>' + n + '</span>' + esc(title) + '</h2>' + inner + '</section>';
  const p = (inner) => '<p>' + inner + '</p>';
  const body = '<article class="about">'
    + crumbHtml(base, [{ label: 'About' }], { locale: 'en' })
    + '<header class="about__head">'
    + '<p class="about__eyebrow">About</p>'
    + '<h1>A dictionary you can read straight through</h1>'
    + '<p class="about__lede">Every term gets a definition, an example you can picture, the words to hand an AI so it builds the thing correctly, and a question to check yourself with.</p>'
    + '<p class="about__meta">' + esc(EN_COUNT) + ' terms · ' + esc(EN_CATS.length) + ' categories · last updated ' + esc(LAST_UPDATED) + '</p>'
    + '</header>'
    + '<nav class="about__toc" aria-label="On this page">' + toc + '</nav>'
    + sec('why', '01', 'What this is for',
      p('An AI writes “add a fallback here”, the code works, and you cannot say what the fallback does. Or someone says “that is an optimistic update” and you nod and move on. The word is the piece you are missing, and looking it up tends to return documentation written for people who already know it.'))
    + sec('who', '02', 'Who it is for',
      p('People who build with an AI assistant but were not trained as engineers: designers shipping their own pages, product people editing copy inside a repository, juniors on a first codebase, anyone who has been handed a project and told to keep it running.')
      + p('It assumes you can open a file and read it. It does not assume a degree, and no entry opens with the history of the field.'))
    + sec('how', '03', 'How entries are organised',
      p(esc(EN_COUNT) + ' terms in ' + esc(EN_CATS.length) + ' categories, all of them listed with a one-line summary on the <a href="' + base + 'en/index.html">front page</a>. The <a href="' + base + 'en/all.html">grouped list</a> puts every category on one page, and <a href="' + base + 'en/search.html">search</a> runs inside your browser: the words you type are never sent anywhere.')
      + p('Every term page has the same shape: what the term is, an example, two prompts, the steps, three key points, a quiz, and links to primary sources. Nothing is folded behind a tab you have to hunt for, and there is no video to sit through. It is all HTML, which is why it can be read aloud, printed, and indexed.'))
    + sec('standard', '04', 'What an entry holds',
      p('A sentence carries one fact. A claim that needs three clauses to be true is three sentences, and one of them usually earns its place less than the other two.')
      + p('No count is typed into a page by hand. Numbers are filled in from the data while the site is built, so a sentence that says how many terms exist is still true the day the next batch lands. A number typed into prose is a number that goes wrong a month later.')
      + p('Examples have to run, and the links go to primary sources. When a link dies it gets replaced rather than left to rot, because a dead citation is worse than no citation.'))
    + sec('licence', '05', 'Licence',
      p('The code is MIT. The writing and the term data are CC BY 4.0, which allows the things people actually want to do with a dictionary: quote an entry in a slide, translate it, put it in a course, ship it inside something you sell. Keep the attribution and link back.')
      + p('Both licence files sit in the repository root: <a href="' + REPO_URL + '/blob/main/LICENSE">LICENSE</a> and <a href="' + REPO_URL + '/blob/main/LICENSE-CONTENT">LICENSE-CONTENT</a>.'))
    + sec('errors', '06', 'When something is wrong',
      p('Open an issue on <a href="' + REPO_URL + '/issues">GitHub</a> and name the entry. A sentence that is wrong, an example that does not run, a link that moved, a definition that is true in general and useless in practice: all of them count.')
      + p('If you would rather send a change than a report, the rules for editing a term file are in <a href="' + REPO_URL + '/blob/main/CONTRIBUTING.md">CONTRIBUTING.md</a>.'))
    + '</article>';
  return layout({ title: 'About — ' + UI_STRINGS.en.brand,
    desc: 'What this dictionary is for, who it is written for, what an entry has to contain, and the licence it is published under.',
    path: '/en/about.html', altPath: '/about.html', base, body, locale: 'en', wide: true });
}

/* 英文支持页：成本是时间不是服务器、钱会花在哪、不做什么、收款入口、几种帮忙方式。
   钱的段落只写能核实的事：GitHub Pages 免费、没有后端与统计脚本、没有别的收款渠道。
   不写金额、笔数、进度百分比、支持者人数——这些现在都是零，写上去就是编的。 */
function enSupportPage(base) {
  const sec = (id, n, title, inner) => '<section class="support__sec" id="support-' + id + '" aria-labelledby="support-' + id + '-title">'
    + '<h2 class="support__h2" id="support-' + id + '-title"><span>' + n + '</span>' + esc(title) + '</h2>' + inner + '</section>';
  const paras = (list) => list.map((text) => '<p>' + text + '</p>').join('');
  const wont = [
    'No ads. Advertising trades layout for money, and the reader pays for it with attention: the page has to be rearranged around the boxes it earns.',
    'No paid placement, no paid ranking, and no paying to get a term added.',
    'No paywall. No entry that is free to read today becomes paid content.',
    'No change to the licence. The writing stays CC BY 4.0 and the code stays MIT whether or not anyone sends anything.',
  ].map((text) => '<li class="support-wont__item">' + esc(text) + '</li>').join('');
  const codes = DONATE_CODES.map((code) => '<figure class="support-qr__item">'
    + '<img class="support-qr__img" src="' + base + esc(code.src) + '" alt="' + esc(code.labelEn) + '"'
    + ' width="' + code.width + '" height="' + code.height + '" loading="lazy" decoding="async">'
    + '<figcaption class="support-qr__cap">' + esc(code.labelEn) + '</figcaption></figure>').join('');
  const help = [
    { title: 'Report an error', before: 'A wrong sentence, an example that does not run, a link that moved. Open an issue on ',
      link: { label: 'GitHub', url: SUPPORT_ISSUES_URL }, after: ' and name the entry.' },
    { title: 'Fix one line', before: 'A corrected sentence helps the next reader more than ten shares do, and it is the only kind of help that makes someone else\'s five minutes shorter.' },
    { title: 'Send one entry, not the front page', before: 'If a person is stuck on exactly this word, the entry is useful to them and the front page is not.' },
    { title: 'Say which entry reads badly', before: 'A definition that is technically correct and still confusing is a defect. Naming it is enough.' },
  ].map((item) => '<li class="support-help__item">'
    + '<b class="support-help__title">' + esc(item.title) + '</b>'
    + esc(item.before)
    + (item.link ? '<a href="' + esc(item.link.url) + '" target="_blank" rel="noopener">' + esc(item.link.label) + '</a>' : '')
    + esc(item.after || '') + '</li>').join('');
  const body = '<article class="support">'
    + crumbHtml(base, [{ label: 'Support' }], { locale: 'en' })
    + '<header class="support__head">'
    + '<p class="support__eyebrow">Support</p>'
    + '<h1>This site costs time, not servers</h1>'
    + '<p class="support__lede">GitHub Pages serves these pages for free. There is no backend, no database and no build service to pay for, so nothing expires and no bill decides whether the site stays up. What it does take is the hours that go into writing and checking one entry at a time.</p>'
    + '<p class="support__meta">No ads · no paid placement · no paywall · content stays under CC BY 4.0</p>'
    + '</header>'
    + sec('cost', '01', 'What it costs to run',
      paras([
        'The running cost is zero. Static files on GitHub Pages, no server, no database, no third-party script and no analytics tag: if the site were abandoned tomorrow, every page would still load.',
        'One person maintains it. The repository, the issues and every commit sit under a single account, <a href="' + SUPPORT_ACCOUNT_URL + '" target="_blank" rel="noopener">github.com/YunDaiShu</a>, so all of this can be checked against the history rather than taken on trust.',
      ]))
    + sec('time', '02', 'Where the time goes',
      paras([
        'One entry is a definition, an example that actually runs, two prompts (the vague one people type, the precise one that works), three to six steps, three key points, a quiz with an explanation, and a few primary sources that still exist. That is most of a day when the term is familiar and longer when it is not.',
        'Some first drafts were written with an AI and are being checked by hand, one entry at a time: read it, fix what is wrong, swap the example for one that runs, click the links. There is no way to batch that, and no tool that would make it worth doing badly.',
      ]))
    + sec('spend', '03', 'Where money would go',
      paras([
        'If support ever arrives, it buys two things: hand-checking time for the entries that are still rough, and new entries for the gaps. That is the whole list.',
        'Nothing has arrived, so this section has no totals, no progress bar and no number of backers. Every one of those would be invented, and an invented number outlives the fact it was invented from. When there is something to report it will be a record you can check, not a percentage.',
      ])
      + '<p class="support__more"><a href="' + base + 'en/start.html">The gaps are the entries the three routes still point at</a></p>')
    + sec('wont', '04', 'What this site will not do', '<ul class="support-wont">' + wont + '</ul>')
    + sec('pay', '05', 'If you want to send something',
      '<div class="support-pay">'
      + '<p class="support-pay__note">' + esc('Two codes, both issued by the payment apps themselves. Either one reaches the same person; scanning both is the same as scanning one.') + '</p>'
      + '<div class="support-qr" role="group" aria-label="Tip codes">' + codes + '</div>'
      + '<p class="support-pay__motto">' + esc('Reading the site is the support. Anything above that is optional.') + '</p></div>'
      + '<p class="support-pay__plain">' + esc('There is no other channel: no subscription, no sponsor tier, no button on this page that does nothing.') + '</p>')
    + sec('help', '06', 'Ways to help that cost nothing',
      '<h3 class="support__h3">Four of them, in order of how much they help</h3>'
      + '<ul class="support-help">' + help + '</ul>')
    + '</article>';
  return layout({ title: 'Support — ' + UI_STRINGS.en.brand,
    desc: 'What this site costs to run, where support would go, what it will never do for money, and four ways to help that cost nothing.',
    path: '/en/support.html', altPath: '/support.html', base, body, locale: 'en', wide: true });
}

/* 英文起步路线：内容按中文 data/start.json 的意图重写（不是翻译），但 slug 全部核对过。
   渲染前确认每个 step 都有英文词条页，缺一条就构建失败——宁可构建不过，也不要在英文站留死链。 */
const EN_START = {
  eyebrow: 'Start here',
  h1: 'If you do not know which entry to open first',
  lede: 'There is no obvious first entry in a list this long. Each route below chains the smallest set of terms, in order, and the line under each link says what that term solves at that step, so you can decide before you click.',
  routes: [
    {
      id: 'route-page',
      title: 'Ten minutes: where a web page comes from',
      time: 'About 10 minutes',
      lede: 'Start with the tags the browser receives and follow them until pixels are on the screen. After this, opening developer tools on any page tells you which layer to look in.',
      steps: [
        { slug: 'html', why: 'The first thing the browser gets is this run of tags. Recognise what each block of content is and every later question has somewhere to land.' },
        { slug: 'dom', why: 'Those tags are parsed into a tree. The layer you open and edit in developer tools is that tree.' },
        { slug: 'css', why: 'What the same tags look like is decided by CSS, so “why is this box so big” is a style question, not a markup question.' },
        { slug: 'semantic-html', why: 'Tags like header, nav and main describe the role of a block. Screen readers and search engines use them to tell what a region is for.' },
        { slug: 'component', why: 'A real page is a few components assembled. Finding the component and editing it beats searching class names across the whole page.' },
        { slug: 'render-blocking', why: 'A page that loads slowly is usually waiting on CSS or JS before the first paint, so knowing this layer tells you which request to drop.' },
        { slug: 'paint', why: 'Pixels come after layout. Colour, images and shadows all land here, which is why changing layout always repaints.' },
        { slug: 'the-fold', why: 'The first screen without scrolling is the front of the page, and that is where “is this done” gets judged first.' },
      ],
    },
    {
      id: 'route-prompt',
      title: 'Half an hour: ask an AI for something it can build',
      time: 'About 30 minutes',
      lede: 'The same request, said clearly or said vaguely, comes back as two different qualities of work. This route is about saying it: the task, then what must not be touched, then how you will know it is finished.',
      steps: [
        { slug: 'vibe-coding', why: 'Set the expectation first: the AI writes most of the code, and your job becomes describing the task and checking the result. No tool fixes those two skills for you.' },
        { slug: 'prompt', why: 'A prompt that works carries the task, the boundaries and the acceptance check. Leave one out and the AI guesses, and a guess costs you a second round.' },
        { slug: 'instruction-following', why: 'Specific constraints get followed and general caution does not: “be careful” is ignored, “only line 12 of a.css” is obeyed.' },
        { slug: 'context-window', why: 'What you paste has a ceiling. Fill it and the earliest material drops out, so the skill is choosing the few paragraphs that matter.' },
        { slug: 'context-engineering', why: 'Instructions, examples, tools and history are one composition, designed for the task, not a pile of pasted passages.' },
        { slug: 'prompt-layering', why: 'Role, rules, references and task as separate blocks: change one without rewriting the prompt, and reuse the rest next time.' },
        { slug: 'project-rules', why: 'The boundaries you use every day go into a rules file, so every new session starts with them instead of you pasting them again.' },
        { slug: 'output-schema', why: 'A fixed shape for the answer lets you check it item by item instead of reading a paragraph and hoping.' },
        { slug: 'acceptance-criteria', why: 'Write down what done looks like before the work starts, then tick it off. This is the step that removes rework.' },
        { slug: 'guardrails', why: 'Name the files and dependencies that are off limits in advance. It is cheaper than rolling a change back.' },
      ],
    },
    {
      id: 'route-ship',
      title: 'Half a day: land one change in your own project',
      time: 'About half a day',
      lede: 'The first two routes are about reading and asking. This one puts a change into the code: run it locally, read the error, undo what went wrong, and check it yourself before committing.',
      steps: [
        { slug: 'dev-server', why: 'A change is only visible once it runs. Get the server up first, so every edit can be checked with a refresh.' },
        { slug: 'stack-trace', why: 'The first line names the kind of error and the frames under it point at the place. Start from the innermost frame that belongs to your code.' },
        { slug: 'source-map', why: 'When the error points into a minified file, the map turns that position back into the line you wrote. Without it the trace says nothing useful.' },
        { slug: 'lint', why: 'A static pass catches most typos and inconsistencies before the code runs, which saves the try-and-refresh loop.' },
        { slug: 'git-stash', why: 'Half a change and an interruption: put the work aside instead of committing something unfinished.' },
        { slug: 'commit-granularity', why: 'One commit, one change. Then a rollback can take back one thing, and a reviewer can read it in one sitting.' },
        { slug: 'commit-message', why: 'Say what changed and why. The person who needs that context in a week is you.' },
        { slug: 'revert-commit', why: 'To undo a commit that is already shared, add the opposite commit. The history stays and nobody has to re-clone.' },
        { slug: 'rollback', why: 'When a release turns out wrong, put the live version back first and look for the cause afterwards. Do not debug in production.' },
        { slug: 'smoke-test', why: 'Click the few paths that matter by hand before shipping. The point is not coverage, it is not shipping an obvious mistake.' },
      ],
    },
  ],
  exits: {
    title: 'Or choose your own way in',
    lede: 'The routes are a default, not a syllabus. Every entry stands alone, so these three lists are the other ways to start.',
    steps: [
      { href: 'en/all.html', label: 'All terms by category', why: 'Every English entry, grouped under its category, on one page.' },
      { href: 'en/search.html', label: 'Search', why: 'Type a name or an alias. The search runs in your browser and the words never leave the device.' },
      { href: 'en/index.html', label: 'The whole list', why: 'The complete set with a one-line summary each, in one scroll.' },
    ],
  },
};

function enStartPage(terms, base) {
  const byslug = new Map(terms.map((t) => [t.slug, t]));
  const label = (slug) => esc((byslug.get(slug) || {}).en || slug);
  const stepCount = EN_START.routes.reduce((n, r) => n + r.steps.length, 0);
  const step = (href, name, why) => '<li class="start-step">'
    + '<a class="start-step__link" href="' + base + href + '">' + name + '</a>'
    + '<span class="start-step__why">' + esc(why) + '</span></li>';
  const routes = EN_START.routes.map((route, i) => {
    const titleId = 'start-' + route.id;
    const steps = route.steps.map((s) => {
      if (!EN_SLUGS.has(s.slug) || !byslug.has(s.slug)) {
        throw new Error('EN_START：路线「' + route.title + '」引用了没有英文词条的 slug：' + s.slug);
      }
      return step('en/t/' + s.slug + '.html', label(s.slug), s.why);
    }).join('');
    return '<section class="start-route" id="' + esc(route.id) + '" aria-labelledby="' + titleId + '">'
      + '<div class="start-route__head">'
      + '<p class="start-route__index">Route ' + (i + 1) + '</p>'
      + '<h2 class="start-route__title" id="' + titleId + '">' + esc(route.title) + '</h2>'
      + '<p class="start-route__time">' + esc(route.time) + ' · ' + route.steps.length + ' terms</p>'
      + '</div>'
      + '<p class="start-route__lede">' + esc(route.lede) + '</p>'
      + '<ol class="start-steps">' + steps + '</ol></section>';
  }).join('');
  const exits = EN_START.exits.steps.map((s) => step(s.href, esc(s.label), s.why)).join('');
  const body = '<article class="start">'
    + crumbHtml(base, [{ label: 'Start here' }], { locale: 'en' })
    + '<header class="start__head">'
    + '<p class="start__eyebrow">' + esc(EN_START.eyebrow) + '</p>'
    + '<h1 class="start__h1">' + esc(EN_START.h1) + '</h1>'
    + '<p class="start__lede">' + esc(EN_START.lede) + '</p>'
    + '<p class="start__meta">' + EN_START.routes.length + ' routes · ' + stepCount + ' terms · each route stands on its own</p>'
    + '</header>'
    + routes
    + '<section class="start-gap" aria-labelledby="start-gap-title">'
    + '<h2 class="start-gap__title" id="start-gap-title">' + esc(EN_START.exits.title) + '</h2>'
    + '<p class="start-gap__lede">' + esc(EN_START.exits.lede) + '</p>'
    + '<ul class="start-steps">' + exits + '</ul></section>'
    + '</article>';
  return layout({ title: 'Start here — ' + UI_STRINGS.en.brand,
    desc: 'Three routes through ' + EN_COUNT + ' English terms: where a web page comes from, how to ask an AI for something it can build, and how to land one change in your own project.',
    path: '/en/start.html', altPath: '/start.html', base, body, locale: 'en', wide: true });
}

/* ───────────────────── 404 页（/404.html） ─────────────────────
   GitHub Pages 对任何不存在的地址都返回这一页，所以它也会在 /foo/bar/baz 这类深层路径下渲染。
   因此 base 传的是站点子路径 SITE_PATH（/vibe-dictionary/），不是 ''：页内每个
   href/样式/脚本都必须从站点根算起，相对路径在深层 URL 下会解析到错误位置。
   这一页不进 sitemap（tools/check.mjs 的固定页常量 8 不动），也不加面包屑：
   没有可表达的位置，面包屑在这里只能是假层级。 */
const NOT_FOUND_COPY = {
  zh: {
  eyebrow: '404',
  h1: '这个地址没有内容',
  lede: '链接可能抄漏了一段，也可能这个页面从来没有存在过。',
  legacy: '如果你是从旧链接过来的，词条地址可能改过：现在每条词条都在 t/<slug>.html 下面。',
  desc: '这个地址没有内容。可以改用站内搜索、起步路线，或者直接看全部词条。',
  // 三条出路：先用搜索找具体某个词，再按路线从头读，最后是完整目录
  exits: [
    { label: '站内搜索', href: 'search.html', why: '输入术语的中文名或英文名，搜索在本机浏览器里跑完，不联网。' },
    { label: '起步路线', href: 'start.html', why: '三条按顺序排好的路线，从最基础的词开始，每条都写了大概要花多久。' },
    { label: '全部词条', href: 'index.html', why: '按分类铺开的完整目录，编号、中文名和一句话定义都在同一页里。' },
  ],
  },
  // 英文 404：出路只给英文站真有落点的页（起步路线页只存在于中文站，不渲染）
  en: {
    eyebrow: '404',
    h1: 'This page does not exist',
    lede: 'The link may be missing a segment, or this page never existed.',
    legacy: 'If you followed an old link, term addresses may have changed: every term now lives under en/t/<slug>.html.',
    desc: 'This page does not exist. Try the site search, browse all terms, or go back to the dictionary home.',
    exits: [
      { label: 'Search the dictionary', href: 'en/search.html', why: 'Type a term name or alias; the search runs entirely in your browser.' },
      { label: 'All terms by category', href: 'en/all.html', why: 'Every English term, grouped by category, on one page.' },
      { label: 'Dictionary home', href: 'en/index.html', why: 'The English home page lists all terms with a one-line summary each.' },
    ],
  },
};

function notFoundExitHtml(exit, base) {
  return '<li class="start-step">'
    + '<a class="start-step__link" href="' + base + exit.href + '">' + esc(exit.label) + '</a>'
    + '<span class="start-step__why">' + esc(exit.why) + '</span></li>';
}

function notFoundPage(base, locale) {
  const en = locale === 'en';
  const c = NOT_FOUND_COPY[en ? 'en' : 'zh'];
  const body = '<article class="start">'
    + '<header class="start__head">'
    + '<p class="start__eyebrow">' + esc(c.eyebrow) + '</p>'
    + '<h1 class="start__h1">' + esc(c.h1) + '</h1>'
    + '<p class="start__lede">' + esc(c.lede) + '</p>'
    + '<p class="start__lede">' + esc(c.legacy) + '</p>'
    + '</header>'
    + '<ul class="start-steps">' + c.exits.map((exit) => notFoundExitHtml(exit, base)).join('') + '</ul>'
    + '</article>';
  // page 取 home：与 /start.html、/support.html 同一条外壳，顶栏、页脚、暗色变量才不会缺样式。
  // 英文 404 走英文站的基础外壳（与 en/ 其余页同一条），data-page 由 layoutHead 按 locale 给成 en，
  // 不会切到中文首页（data-page="home"）那套页面差异样式。
  return layout({ title: c.h1 + ' · ' + (en ? ui('en').brand : SITE_NAME), desc: c.desc, path: en ? '/en/404.html' : '/404.html', altPath: en ? '/404.html' : undefined, base, body, wide: false, page: en ? '' : 'home', locale: en ? 'en' : 'zh' });
}

/* RSS：取最近更新的 50 条词条，供阅读器订阅 */
function feed(terms) {
  const recent = [...terms].sort((x, y) => String(y.updated).localeCompare(String(x.updated))).slice(0, 50);
  const items = recent.map((t) => {
    const link = SITE + '/t/' + t.slug + '.html';
    const date = new Date(t.updated + 'T00:00:00+08:00').toUTCString();
    return '    <item>\n'
      + '      <title>' + esc(t.zh + '（' + t.en + '）') + '</title>\n'
      + '      <link>' + link + '</link>\n'
      + '      <guid>' + link + '</guid>\n'
      + '      <pubDate>' + date + '</pubDate>\n'
      + '      <description>' + esc(t.definition) + '</description>\n'
      + '    </item>';
  }).join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<rss version="2.0"><channel>\n'
    + '  <title>' + SITE_NAME + '</title>\n'
    + '  <link>' + SITE + '/</link>\n'
    + '  <description>把 AI 口中的术语，翻译成今天就能用的东西。</description>\n'
    + '  <language>zh-CN</language>\n'
    + items + '\n'
    + '</channel></rss>\n';
}

/* 英文 RSS（en/rss.xml）：与中文 rss.xml 同一条规则——最近更新的 50 条、按 updated 倒序、
   一条词条一个 <item>。差别只在字形：标题取 terms[].en（英文页上不出现中文词条名），
   链接指向 en/t/<slug>.html，描述取 terms-en/<slug>.json 的 summary（英文正文只在那一侧）。
   官方语言标注写 en；频道描述与英文首页 og:description 同一句话，由 UI_STRINGS.en 给。 */
function feedEn(terms) {
  const t = ui('en');
  const recent = terms.filter((x) => EN_MAP.has(x.slug))
    .sort((x, y) => String(y.updated).localeCompare(String(x.updated))).slice(0, 50);
  const items = recent.map((x) => {
    const link = SITE + '/en/t/' + x.slug + '.html';
    const date = new Date(x.updated + 'T00:00:00+08:00').toUTCString();
    const doc = EN_MAP.get(x.slug) || {};
    return '    <item>\n'
      + '      <title>' + esc(x.en) + '</title>\n'
      + '      <link>' + link + '</link>\n'
      + '      <guid>' + link + '</guid>\n'
      + '      <pubDate>' + date + '</pubDate>\n'
      + '      <description>' + esc(doc.summary || x.en) + '</description>\n'
      + '    </item>';
  }).join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<rss version="2.0"><channel>\n'
    + '  <title>' + esc(t.brand) + '</title>\n'
    + '  <link>' + SITE + '/en/index.html</link>\n'
    + '  <description>' + esc(t.feedDesc) + '</description>\n'
    + '  <language>en</language>\n'
    + items + '\n'
    + '</channel></rss>\n';
}

function sitemap(terms, groups) {
  // 兜底页不进 sitemap（导航与全站入口已移除其链接）
  // all.html 与 en/all.html 对称：两侧都是「全部词条」胶囊的落点、都没有 noindex，所以都在清单里。
  const urls = [SITE + '/', SITE + '/' + ALL_FILE, SITE + '/start.html', SITE + '/search.html', SITE + '/favorites.html', SITE + '/about.html', SITE + '/support.html', SITE + '/changelog.html'];
  for (const cat of groups.keys()) urls.push(SITE + '/' + cat + '/');
  if (fs.existsSync(path.join(ROOT, 'terms-en'))) {
    const enSlugs = fs.readdirSync(path.join(ROOT, 'terms-en')).filter((f) => f.endsWith('.json'));
    if (enSlugs.length) {
      urls.push(SITE + '/en/index.html');
      for (const f of enSlugs) urls.push(SITE + '/en/t/' + f.replace('.json', '.html'));
      // B 档补齐的英文页：全站词条页 + 搜索 + 收藏 + 10 个分类页。
      // en/404.html 不进 sitemap（与中文 404 同一条约定：搜索引擎不需要索引一个"这里什么都没有"的页面）。
      urls.push(SITE + '/en/all.html', SITE + '/en/search.html', SITE + '/en/favorites.html');
      // C 档散文页：起步路线 / 关于 / 支持（与中文 /start、/about、/support 一一对应）。
      urls.push(SITE + '/en/start.html', SITE + '/en/about.html', SITE + '/en/support.html');
      // F 档：英文动效页与英文更新日志页（与中文 /motion/、/changelog.html 一一对应）。
      // RSS 不进 sitemap——与中文 /rss.xml 同一条约定：订阅源不是页面。
      urls.push(SITE + '/en/motion.html', SITE + '/en/changelog.html');
      for (const cat of groups.keys()) urls.push(SITE + '/en/' + cat + '/');
    }
  }
  urls.push(SITE + '/motion/index.html');
  if (fs.existsSync(path.join(ROOT, 'styles'))) {
    urls.push(SITE + '/styles/index.html');
    for (const f of fs.readdirSync(path.join(ROOT, 'styles'))) {
      if (f.endsWith('.json') && f !== STYLE_RELATED_FILE) urls.push(SITE + '/styles/' + f.replace('.json', '.html'));
    }
    // 英文风格库与中文一一对应（52 详情 + 1 索引）：只在英文站真的产出时才进 sitemap
    if (EN_COUNT) {
      urls.push(SITE + '/en/styles/index.html');
      for (const f of fs.readdirSync(path.join(ROOT, 'styles'))) {
        if (f.endsWith('.json') && f !== STYLE_RELATED_FILE) urls.push(SITE + '/en/styles/' + f.replace('.json', '.html'));
      }
    }
  }
  for (const t of terms) urls.push(SITE + '/t/' + t.slug + '.html');
  // lastmod 只来自数据：词条页取该词条 JSON 的 updated，其余 URL 取全站 updated 的最大值。
  // 不用当天日期 / 文件 mtime，产物才能与提交逐字节一致。
  const termUpdated = new Map(terms.map((t) => ['/t/' + t.slug + '.html', t.updated]));
  const body = urls.map((u) => {
    const lastmod = termUpdated.get(u.slice(SITE.length)) || LAST_UPDATED;
    return '<url><loc>' + u + '</loc><lastmod>' + lastmod + '</lastmod></url>';
  }).join('');
  SITEMAP_COUNT = urls.length;
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + body + '</urlset>';
}

export /* 渐进渲染片段：每类一份全量卡片 HTML 数组（与页内服务端渲染同一 catalogCard，base 以 '' 为基准）。
   前端按网格已有张数切片、按 data-base 改写卡片链接后追加。全站每个哨兵都写死 data-cat，
   只按分类取片段，所以不存在跨分类的「全量片段」这一份。JSON 由 JSON.stringify 产出，无时间戳。 */
const CARD_DATA_DIR = 'data';
function cardFragmentFile(slug) { return path.join(ROOT, CARD_DATA_DIR, 'cards-' + slug + '.json'); }
function writeCardFragments(terms) {
  fs.mkdirSync(path.join(ROOT, CARD_DATA_DIR), { recursive: true });
  const cats = dirCats(terms);
  for (const c of cats) {
    const frag = JSON.stringify(c.list.map((t) => catalogCard(t, '')));
    recordCssUsage('catalog', frag);
    fs.writeFileSync(cardFragmentFile(c.slug), frag);
  }
}

/* 英文的渐进渲染片段：与中文片段逐字同一份契约（每类一份数组、元素是卡片 HTML、按网格已有张数切片），
   但放在 en/data/ 下——中文 data/cards-<cat>.json 里是中文卡片、链接指向中文词条页，英文页拿它
   补出来的就是中文内容。片段只写一份，en/index.html、en/all.html 与 en/<分类>/index.html 共用：
   卡片 href 写成 t/<slug>.html，由哨兵的 data-base 在运行时补成 en/t/ 或 ../t/（见 EN_CARD_BASE）。 */
function enCardFragmentFile(slug) { return path.join(ROOT, 'en', CARD_DATA_DIR, 'cards-' + slug + '.json'); }
function writeEnCardFragments(enMap) {
  fs.mkdirSync(path.join(ROOT, 'en', CARD_DATA_DIR), { recursive: true });
  for (const c of EN_CATS) {
    const frag = JSON.stringify(c.list.map((zh) => enCard(zh, enMap.get(zh.slug), '')));
    recordCssUsage('catalog', frag);
    fs.writeFileSync(enCardFragmentFile(c.slug), frag);
  }
}

function build() {
  const terms = readTerms();
  const styleList = readStyles();
  // 英文词条先读：词条页的 hreflang="en" 需要知道哪些 slug 有英文对应页
  const enMap = readEnTerms();
  EN_SLUGS = new Set(enMap.keys());
  STYLE_RELATED = readStyleRelated();
  STYLE_INDEX = new Map(styleList.map((s) => [s.slug, s]));
  STYLE_SHEET = styleSheet(styleList);
  const groups = groupByCategory(terms);
  TOTAL_COUNT = terms.length;
  CAT_COUNTS = [...groups.entries()].map(([slug, g]) => ({ slug, name: CATEGORY_NAMES[slug] || slug, count: g.length }));
  STYLE_COUNT = styleList.length;
  // 页脚「最后更新」= 所有词条 updated 的最大值（词条内是 YYYY-MM-DD，可直接字符串比较）
  LAST_UPDATED = terms.reduce((max, t) => (t.updated && t.updated > max ? t.updated : max), '');
  fs.mkdirSync(path.join(ROOT, 't'), { recursive: true });
  for (const [cat, g] of groups) {
    fs.mkdirSync(path.join(ROOT, cat), { recursive: true });
    emitPage(path.join(cat, 'index.html'), categoryPage(cat, terms, g, '../'));
  }
  for (const t of terms) {
    emitPage(path.join('t', t.slug + '.html'), termPage(t, terms, '../'));
  }
  fs.mkdirSync(path.join(ROOT, 'motion'), { recursive: true });
  emitPage(path.join('motion', 'index.html'), motionPage(groups, '../'));
  if (enMap.size) {
    EN_MAP = enMap;
    EN_CATS = dirCats(terms.filter((x) => enMap.has(x.slug)), 'en');
    // 英文名查表：related / prev / next 只显示英文名，中文名落在英文页就是汉字残留
    EN_LABEL = new Map(terms.map((x) => [x.slug, x.en]));
    EN_NAME_SET = new Set(terms.filter((x) => enMap.has(x.slug)).map((x) => String(x.en).toLowerCase()));
    fs.mkdirSync(path.join(ROOT, 'en', 't'), { recursive: true });
    for (const zh of terms) {
      const en = enMap.get(zh.slug);
      if (en) emitPage(path.join('en', 't', zh.slug + '.html'), enTermPage(zh, en, '../../'));
    }
    emitPage(path.join('en', 'index.html'), enIndex(terms, enMap, '../'));
    // B 档：中文站有、英文站缺的机械可生成页。en/ 下都是 /en/<页面>，base 一律站点根相对：
    // 一层深（en/all.html、en/search.html…）是 ../，两层深（en/<分类>/index.html）是 ../../
    emitPage(path.join('en', 'all.html'), allPage(terms, '../', 'en'));
    emitPage(path.join('en', 'search.html'), searchPage(terms, '../', 'en'));
    emitPage(path.join('en', 'favorites.html'), favoritesPage(terms, '../', 'en'));
    for (const c of EN_CATS) {
      fs.mkdirSync(path.join(ROOT, 'en', c.slug), { recursive: true });
      emitPage(path.join('en', c.slug, 'index.html'), categoryPage(c.slug, terms, c.list, '../../', 'en'));
    }
    // 英文首页的滚动静态片段（卡片 HTML 数组）：中文 data/cards-<cat>.json 的英文对应物
    writeEnCardFragments(enMap);
    // C 档散文页：中文站有关于 / 支持 / 起步路线，英文站一个都没有。这三页是写给读者看的文章，
    // 用英文重写（不是逐句翻译），外壳仍走 layout(locale:'en')，与上面 B 档页面同一层深度。
    emitPage(path.join('en', 'start.html'), enStartPage(terms, '../'));
    emitPage(path.join('en', 'about.html'), enAboutPage('../'));
    emitPage(path.join('en', 'support.html'), enSupportPage('../'));
    // 英文 404：与中文 404 同一条约定——GitHub Pages 会在任意深度兜底，链接必须从站点子路径算起
    emitPage(path.join('en', '404.html'), notFoundPage(SITE_PATH, 'en'));
    // F 档：英文动效页与英文更新日志页。base 与上面 B/C 档同层深度（退一层到站点根），
    // 内容源是 data/ 下那两份英文数据，动效演示与更新日志的 DOM 契约都复用中文侧同一套。
    emitPage(path.join('en', 'motion.html'), enMotionPage('../'));
    emitPage(path.join('en', 'changelog.html'), enLogPage('../'));
    // 英文 RSS：跟着中文那份的命名与位置（站点根 rss.xml → en/rss.xml），内容取英文词条
    fs.writeFileSync(path.join(ROOT, 'en', 'rss.xml'), feedEn(terms));
  }
  if (styleList.length) {
    fs.mkdirSync(path.join(ROOT, 'styles'), { recursive: true });
    for (const s of styleList) emitPage(path.join('styles', s.slug + '.html'), stylePage(s, styleList, '../', terms));
    emitPage(path.join('styles', 'index.html'), stylesIndex(styleList, groups, '../'));
    // 英文风格库：每个风格一个详情页 + 一张索引，与中文页同构（同一套外壳、同一个分组判定、同一段内联变量表）。
    // en/styles/ 与 en/t/ 同层深度，base 都是「退两层到站点根」，出站链接再补 en/ 前缀（与英文导航同一条约定）。
    if (EN_SLUGS.size) {
      fs.mkdirSync(path.join(ROOT, 'en', 'styles'), { recursive: true });
      for (const s of styleList) emitPage(path.join('en', 'styles', s.slug + '.html'), stylePage(s, styleList, '../../', terms, 'en'));
      emitPage(path.join('en', 'styles', 'index.html'), stylesIndex(styleList, groups, '../../', 'en'));
    }
  }
  emitPage(ALL_FILE, allPage(terms, ''));
  emitPage('search.html', searchPage(terms, ''));
  emitPage('start.html', startPage(readStartData(terms), terms, ''));
  emitPage('favorites.html', favoritesPage(terms, ''));
  emitPage('about.html', aboutPage(terms, groups, ''));
  emitPage('support.html', supportPage(terms, ''));
  emitPage('changelog.html', changelogPage(terms, ''));
  // 404 页的 base 是站点子路径（不是 ''）：这页在任意深度的 URL 上返回，链接必须从站点根算起
  emitPage('404.html', notFoundPage(SITE_PATH));
  emitPage('index.html', homePage(terms, groups, ''));
  writeCardFragments(terms);
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap(terms, groups));
  fs.writeFileSync(path.join(ROOT, 'rss.xml'), feed(terms));
  // IndexNow 验证文件：文件名与内容都等于 INDEXNOW_KEY，内容不含换行
  fs.writeFileSync(path.join(ROOT, INDEXNOW_KEY + '.txt'), INDEXNOW_KEY);
  const idx = terms.map((t) => ({ s: t.slug, z: t.zh, e: t.en, c: t.category, a: t.aliases || [], d: t.definition.slice(0, 40) }));
  fs.writeFileSync(path.join(ROOT, 'index.json'), JSON.stringify(idx));
  // 英文搜索索引：英文站自己一份，中文 index.json 原地不动（它是首屏要加载的那份，加字段就是白白胖一圈）。
  // d 取 terms-en 的 definition —— 与中文 d 同源同义（中文 d 也是 terms/*.json 的 definition 前 40 字），
  // 那才是卡片上那一行「一句话定义」；terms-en 的 summary 是两三行的段落（均值 176 字符 vs definition 113）。
  if (enMap.size) {
    const enIdx = terms.filter((t) => enMap.has(t.slug))
      .map((t) => ({ s: t.slug, e: t.en, z: t.zh, c: t.category, a: t.aliases || [], d: enMap.get(t.slug).definition || '' }));
    fs.writeFileSync(path.join(ROOT, 'en', 'index.json'), JSON.stringify(enIdx));
  }
  const favData = JSON.stringify(favoritesData(styleList, terms));
  recordCssUsage('catalog', favData);
  fs.writeFileSync(path.join(ROOT, 'favorites-data.json'), favData);
  const cats = [...groups.entries()].map(([cat, g]) => ({ slug: cat, name: CATEGORY_NAMES[cat] || cat, count: g.length }));
  fs.writeFileSync(path.join(ROOT, 'categories.json'), JSON.stringify(cats, null, 2));
  // 派生 CSS 必须在全部页面产出之后生成：分包判定用的是本次产物里真实出现的 class 词
  const cssStat = writeCssBundles();
  // 内联占位符必须在派生 CSS 写完之后填：内容就是刚判完的分包
  const inlined = fillInlinedCss();
  // 资源指纹回填必须在派生 CSS 写完之后：CSS 的 ?v= 就是刚写下去那份内容的哈希
  const stamped = stampAssetUrls();
  console.log('CSS 分包：' + Object.keys(CSS_DERIVED).map((k) => k + ' ' + (cssStat[k].raw / 1024).toFixed(1) + 'KB').join(' · ') + (inlined ? ' · 内联 ' + inlined + ' 页' : ''));
  console.log('资源指纹：' + [...new Set(['src/main.js', 'assets/base.css', ...Object.values(CSS_DERIVED).map((f) => 'assets/' + f)])]
    .map((rel) => rel.replace('assets/', '') + '@' + assetVersion(rel)).join(' · ') + ' · 回填 ' + stamped + ' 页');
  console.log('构建完成：' + terms.length + ' 条词条 · ' + groups.size + ' 个分类 · sitemap ' + SITEMAP_COUNT + ' 条');
}

if (process.argv[1] && process.argv[1].endsWith('build.mjs')) build();