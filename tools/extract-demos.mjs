/* tools/extract-demos.mjs — 参考站「逐词专属演示」的 CSS 提取器。

   输入：参考站 site/styles/ 下的全部 CSS（按参考站真实加载顺序排列）+ list-entries.ts 里的 demo HTML
   输出：data/demos/<word>.css —— 每条词条一份最小 CSS（只含它的 demo 用得到的规则、
        这些规则引用到的 CSS 变量、以及被引用的 @keyframes）
         data/demos/manifest.json —— 每条词条的 CSS 字节数，供报告与构建期统计读取

   判据（为什么不会漏规则）：参考站 CSS 里 12314 条规则中，只有 106 个逗号选择器分支
   不带 class / id / 属性选择器（全是 `*`、`b`、`code` 这类全局基底）。所以「选择器里出现该
   demo 用到的 class」对 demo 样式本身是完备判据；剩下的全局基底由站点侧那一条
   `.vd-demo * { margin:0;padding:0;box-sizing:border-box }` 等价承担。变量的传递闭包和
   @keyframes 的名字引用是提取后再跑一遍补全的，不依赖选择器命中。 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const REF = process.env.VD_REF || 'E:/AAA DeepWork/vh-src/vibe-hub-main';
const REF_STYLES = path.join(REF, 'site/styles');
const ENTRIES_FILE = path.join(REF, 'site/catalog/generated/list-entries.ts');
const OUT_DIR = process.env.VD_DEMO_OUT || path.join(ROOT, 'data/demos');

/* 参考站真实层叠顺序：theme-tokens → app/globals.css 的 01..16 → shell → core pack →
   frontend pack → 宏分类 pack。顺序即特异性之后的胜负依据，不能乱。 */
const ORDER = [
  'theme-tokens.css',
  ...[
    '01-shell-chrome', '02-live-demo-controls', '03-mini-diagram-primitives',
    '04-catalog-grid-and-detail-page', '05-catalog-additions-and-responsive',
    '06-demo-buttons-and-basic-inputs', '07-demo-advanced-inputs', '08-demo-data-display',
    '09-demo-feedback', '10-demo-navigation', '11-search-mobile-and-polish',
    '12-css-only-interactions', '13-topbar-theme-and-skill-nav',
    '14-wordmark-sidebar-and-catalog', '15-not-found-design-and-agent-prompt',
    '16-scaled-preview-mobile-and-cursor',
  ].map((n) => 'global/' + n + '.css'),
  '../site/features/shell/oil-book-promo.css',
  '../site/features/shell/oss-chrome.css',
  'tabler-icons-subset.css',
  // core pack
  'domains/ui/foundations.css', 'domains/ui/inputs-basic.css', 'domains/ui/inputs-advanced.css',
  'domains/ui/display-advanced.css', 'domains/ui/feedback.css', 'domains/ui/navigation.css',
  'concept-visuals.css', 'system-concepts.css', 'flow-details.css', 'lesson-extras.css',
  'practice.css', '../readability.css', 'favorites.css', 'oil-ui-pro-recommendation.css',
  'term-comparison.css', 'changelog.css',
  // frontend pack
  'domains/web/css-box-layout.css', 'domains/web/site-sections.css', 'domains/web/site-foundations.css',
  'domains/web/frontend-expansion.css', 'domains/web/visual-language.css',
  'domains/web/material-expansion-cards.css', 'domains/web/mini-program.css',
  'domains/web/interaction-states.css', 'domains/web/motion.css', 'domains/web/web-motion-cards.css',
  'domains/web/css-behaviors.css', 'domains/web/pointer-selection.css',
  'domains/web/page-layouts.css', 'domains/web/layout-expansion-cards.css',
  'domains/web/masonry-layout.css', 'domains/web/split-screen-layout.css',
  'domains/web/positioning.css', 'domains/web/network.css',
  'domains/platform/app-foundations.css', 'domains/platform/tooling-foundations.css',
  // 宏分类 pack（public/styles/packs 里的 6 个，顺序同 STYLE_PACK_FILES）
  'domains/platform/testing-delivery.css', 'domains/platform/backend-expansion.css',
  'domains/technology/foundations.css', 'domains/technology/expansion.css',
  'domains/ai/foundations.css', 'domains/ai/agent-skill.css',
  'domains/git/core-operations.css', 'domains/git/collaboration.css', 'domains/git/diagram-kit.css',
  'domains/design/modern-styles.css', 'domains/design/classic-styles.css',
  'domains/design/expressive-styles.css', 'domains/design/mainstream-styles.css',
  'domains/design/style-bauhaus.css', 'domains/design/style-art-deco.css',
  'domains/design/style-design-expansion.css',
  'skill-page.css', 'learning-lab.css',
];

// ---------- CSS 解析 ----------

const stripComments = (css) => {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? css.length : end + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length) {
        if (css[j] === '\\') { j += 2; continue; }
        if (css[j] === c) { j += 1; break; }
        j += 1;
      }
      out += css.slice(i, j);
      i = j;
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
};

/* 解析成扁平规则表：style 规则带 atWrappers（外层 @media/@supports/@container 原文），
   @keyframes 单独按名字收，其余 at-rule（@font-face 等）忽略。 */
function parseCss(source) {
  const css = stripComments(source);
  const rules = [];
  const keyframes = new Map();

  const blockEnd = (from, end) => {
    let depth = 1;
    let i = from;
    while (i < end && depth > 0) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}') depth -= 1;
      i += 1;
    }
    return depth === 0 ? { close: i, bodyEnd: i - 1 } : null;
  };

  const walk = (start, end, wrappers) => {
    let cursor = start;
    while (cursor < end) {
      while (cursor < end && /\s/.test(css[cursor] ?? '')) cursor += 1;
      if (cursor >= end) break;
      // 不带花括号的 at 语句（@import / @charset / @namespace）以分号收尾。不先跳过去，
      // 它的 prelude 会和后面那条规则的选择器连成一片（`@import "x"; .trans-demo`），
      // 于是整条规则被当成 at-rule 丢掉——参考站 52 条 @import 因此各吃掉一条规则。
      if (/^@(import|charset|namespace)\b/i.test(css.slice(cursor, cursor + 12))) {
        const semi = css.indexOf(';', cursor);
        if (semi >= 0 && semi < end) { cursor = semi + 1; continue; }
      }
      const open = css.indexOf('{', cursor);
      if (open < 0 || open >= end) break;
      const prelude = css.slice(cursor, open).trim();
      const found = blockEnd(open + 1, end);
      if (!found) break;
      const body = css.slice(open + 1, found.bodyEnd);
      if (/^@(media|supports|container|layer)\b/i.test(prelude)) {
        walk(open + 1, found.bodyEnd, [...wrappers, prelude]);
      } else if (/^@keyframes\b/i.test(prelude)) {
        const name = prelude.replace(/^@(?:-\w+-)?keyframes\s+/i, '').trim();
        if (!keyframes.has(name)) keyframes.set(name, body);
      } else if (!prelude.startsWith('@')) {
        rules.push({ prelude, body, wrappers });
      }
      cursor = found.close;
    }
  };

  walk(0, css.length, []);
  return { rules, keyframes };
}

// ---------- 词条 ----------

function readEntries() {
  const src = fs.readFileSync(ENTRIES_FILE, 'utf8');
  const key = 'export const LIST_ENTRIES = ';
  const start = src.indexOf(key) + key.length;
  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; continue; }
    if (c === '[') depth += 1;
    else if (c === ']') { depth -= 1; if (depth === 0) { end = i + 1; break; } }
  }
  return JSON.parse(src.slice(start, end));
}

const demoClasses = (html) => {
  const set = new Set();
  for (const m of html.matchAll(/\bclass\s*=\s*"([^"]*)"/g)) {
    for (const c of m[1].split(/\s+/)) if (c) set.add(c);
  }
  return set;
};

/* 按**顶层**逗号切选择器列表：`:is(.a, .b)`、`:not()`、`[x="a,b"]` 里的逗号不是列表分隔符。
   直接 String.split(',') 会把 `.compact-preview :is(.dom-demo, …, .http-demo, …)` 拆成
   `.http-demo` 这种丢掉祖先条件的裸选择器——这条 demo 就会莫名其妙被塞进别人的规则。 */
function splitSelectorList(prelude) {
  const out = [];
  let buf = '';
  let depth = 0;
  let quote = '';
  for (let i = 0; i < prelude.length; i++) {
    const c = prelude[i];
    if (quote) {
      buf += c;
      if (c === '\\') { buf += prelude[++i] ?? ''; continue; }
      if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") { quote = c; buf += c; continue; }
    if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    if (c === ',' && depth === 0) { out.push(buf); buf = ''; continue; }
    buf += c;
  }
  if (buf.trim()) out.push(buf);
  return out;
}

/* 参考站把 detail demo 放在 `<section class="detail-hero">` 里，有一批 demo 的规则写成
   `.detail-hero .xxx{…}`——它们只对 detail 页那一个祖先成立。我们的宿主外壳是
   `.vd-demo.dh-demo`，没有 detail-hero；直接给外壳补这个类名会顺带撞上本站自己的
   `html[data-page="term"] .detail-hero{padding/margin}` 规则。所以这里把开头的 .detail-hero
   换成 .vd-demo：特异性同为 (0,1,0)，规则照旧命中，又不会牵动站点样式。 */
const hoistHero = (part) => part.trim().replace(/^\.detail-hero(?![\w-])/, '.vd-demo');

const CLASS_TOKEN = /\.(-?[A-Za-z_][\w-]*)/g;
const ATTR_TOKEN = /\[\s*class\s*[*^$~|]?=\s*["']([^"']+)["']\s*\]/g;
const VAR_REF = /var\(\s*(--[\w-]+)/g;
const ANIM_REF = /(?:^|[\s;{])(?:animation|animation-name)\s*:\s*([^;}]+)/g;

/* 一个逗号分支是否属于这条 demo：分支里出现该 demo 用到的任一 class，
   或者分支里的 [class*=..] 属性值能匹配到该 demo 的 class 上的子串。 */
function belongs(part, classes) {
  for (const m of part.matchAll(CLASS_TOKEN)) if (classes.has(m[1])) return true;
  for (const m of part.matchAll(ATTR_TOKEN)) {
    const needle = m[1];
    for (const c of classes) if (c.includes(needle)) return true;
  }
  return false;
}

const minify = (text) => text.replace(/\s+/g, ' ').replace(/\s*([{};:,>])\s*/g, '$1').trim();

// ---------- 主流程 ----------

const files = ORDER.map((rel) => path.resolve(REF_STYLES, rel)).filter((f) => fs.existsSync(f));
const seenFiles = new Set(files);
for (const rel of ORDER) {
  // 顺序表里没列到的 CSS（新增模块）追加到末尾，保证不漏源文件
  void rel;
}
(function appendLeftovers(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) appendLeftovers(p);
    else if (p.endsWith('.css') && !seenFiles.has(p)) { seenFiles.add(p); files.push(p); }
  }
})(REF_STYLES);

const allRules = [];
const allKeyframes = new Map();
const tokenMap = new Map(); // --name → value（只收 :root / [data-theme] 的默认档）
const TOKEN_SELECTOR = /^(:root|html|\[data-theme[^\]]*\])$/;

for (const file of files) {
  const { rules, keyframes } = parseCss(fs.readFileSync(file, 'utf8'));
  for (const rule of rules) {
    const parts = splitSelectorList(rule.prelude);
    const isToken = parts.every((p) => TOKEN_SELECTOR.test(p.trim()));
    if (isToken) {
      const light = parts.every((p) => !/\[data-/.test(p));
      if (light) {
        for (const m of rule.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) {
          if (!tokenMap.has(m[1])) tokenMap.set(m[1], m[2].trim());
        }
      }
      // :root 的变量不按选择器命中，统一从 tokenMap 里按引用补
      continue;
    }
    allRules.push({ ...rule, file });
  }
  for (const [name, body] of keyframes) if (!allKeyframes.has(name)) allKeyframes.set(name, body);
}

console.log(`[extract-demos] 源 CSS ${files.length} 个文件 / ${allRules.length} 条规则 / ` +
  `${allKeyframes.size} 个 @keyframes / ${tokenMap.size} 个 :root 变量`);

const entries = readEntries();
fs.mkdirSync(OUT_DIR, { recursive: true });

const manifest = {};
const stats = { total: 0, missing: [] };
const only = process.argv.slice(2);

for (const entry of entries) {
  if (only.length && !only.includes(entry.id)) continue;
  const html = entry.demo || '';
  if (!html.trim()) { stats.missing.push(entry.id); continue; }
  const classes = demoClasses(html);
  const kept = [];
  const usedVars = new Set();
  const usedAnim = new Set();
  // demo 标记里内联的 var(--x) 也算引用：11 条 demo 完全靠 style="" 画（没有 class），
  // 它们不需要任何选择器规则，但依赖 :root 变量，这一类只能从这里补。
  for (const m of html.matchAll(VAR_REF)) usedVars.add(m[1]);

  // 1) 选择器命中的规则（只保留命中的逗号分支）
  const collectDecl = (body) => {
    for (const m of body.matchAll(VAR_REF)) usedVars.add(m[1]);
    for (const m of body.matchAll(ANIM_REF)) for (const tok of m[1].split(/[\s,]+/)) usedAnim.add(tok.trim());
  };
  if (classes.size) {
    for (const rule of allRules) {
      const hit = splitSelectorList(rule.prelude).filter((p) => belongs(p, classes));
      if (!hit.length) continue;
      kept.push({ prelude: hit.map(hoistHero).join(','), body: rule.body, wrappers: rule.wrappers });
      collectDecl(rule.body);
    }
  }

  // 2) @keyframes：动画名出现在被收的声明里就整块收进来
  const animBlocks = [];
  for (const name of usedAnim) {
    const body = allKeyframes.get(name);
    if (!body) continue;
    animBlocks.push({ name, body });
    collectDecl(body);
  }

  // 3) 变量传递闭包：只留被真实引用到的 :root 变量
  const vars = [];
  const visited = new Set();
  const queue = [...usedVars];
  while (queue.length) {
    const name = queue.shift();
    if (visited.has(name)) continue;
    visited.add(name);
    const value = tokenMap.get(name);
    if (value === undefined) continue; // 站内运行期注入或带 fallback，无需补
    vars.push([name, value]);
    for (const m of value.matchAll(VAR_REF)) if (!visited.has(m[1])) queue.push(m[1]);
  }

  // 4) 输出：变量作用域收在 .vd-demo 上，绝不外泄到站点令牌
  const out = [];
  if (vars.length) out.push('.vd-demo{' + vars.map(([n, v]) => `${n}:${v}`).join(';') + '}');
  for (const rule of kept) {
    const decl = rule.body.replace(/\s+/g, ' ').trim();
    if (!decl) continue;
    let text = rule.prelude + '{' + decl + '}';
    for (let i = rule.wrappers.length - 1; i >= 0; i--) text = rule.wrappers[i] + '{' + text + '}';
    out.push(text);
  }
  for (const k of animBlocks) out.push('@keyframes ' + k.name + '{' + k.body.replace(/\s+/g, ' ').trim() + '}');

  if (!out.length) { stats.missing.push(entry.id + '(no styles)'); continue; }
  const css = out.join('\n') + '\n';
  fs.writeFileSync(path.join(OUT_DIR, entry.id + '.css'), css, 'utf8');
  // 插图不是控件：a/button/input 一律 tabindex="-1"（容器另有 inert 兜底）。
  // title 一律摘掉：站点禁原生灰框（check.mjs「原生 title 守卫」），而插图里的 title
  // 只是给鼠标悬停看的说明文字，inert 容器里它本来也用不上；提取结果没有 attr(title) 依赖。
  fs.writeFileSync(
    path.join(OUT_DIR, entry.id + '.html'),
    html.trim()
      .replace(/\s+title\s*=\s*"[^"]*"/gi, '')
      .replace(/<(a|button|input|select|textarea)\b(?![^>]*\btabindex=)/gi, '<$1 tabindex="-1"') + '\n',
    'utf8',
  );
  const bytes = Buffer.byteLength(css);
  manifest[entry.id] = { bytes, gzip: 0, rules: kept.length, vars: vars.length, keyframes: animBlocks.length };
  stats.total += bytes;
}

// gzip 实测（同步走 zlib，构建脚本同样可用）
const { gzipSync } = await import('node:zlib');
for (const [id, row] of Object.entries(manifest)) {
  const gz = gzipSync(fs.readFileSync(path.join(OUT_DIR, id + '.css')), { level: 9 }).length;
  manifest[id].gzip = gz;
}

const rows = Object.entries(manifest);
rows.sort((a, b) => b[1].bytes - a[1].bytes);
const sum = (k) => rows.reduce((n, [, r]) => n + r[k], 0);
fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 0) + '\n', 'utf8');

console.log(`[extract-demos] 写出 ${rows.length} 条：raw ${sum('bytes')} B，gzip ${sum('gzip')} B`);
if (stats.missing.length) console.log('[extract-demos] 未提取：' + stats.missing.join(', '));
for (const [id, r] of rows.slice(0, 8)) {
  console.log(`  ${id.padEnd(22)} raw ${String(r.bytes).padStart(6)} B  gzip ${String(r.gzip).padStart(5)} B  rules ${r.rules}  vars ${r.vars}`);
}
void minify;
