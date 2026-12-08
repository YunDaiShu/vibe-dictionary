/* tools/property-tests.mjs — 把这一轮修过的每个 bug 写成一条「曾经会失败、现在必须通过」的属性测试。
   零依赖，node 直接跑：node tools/property-tests.mjs

   两种属性：
   · 静态属性：扫源文件与产物（与视口、时序无关，几毫秒跑完）
   · 行为属性：headless 浏览器真点真量（命中数、间距、对比度、键盘、滚动）

   每条都做过反向验证：把 bug 放回去，测试必须失败。做法是 PROP_OVERLAY 指一个目录，
   里面放同名「坏版本」文件，读盘与 HTTP 服务都优先用它——反向验证因此不碰仓库一个字节。
     例：PROP_OVERLAY=%TEMP%\prop-tests\bad-01 node tools/property-tests.mjs --only 01

   只读仓库、只读浏览器；不写产物、不落截图。 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { launchBrowser } from './browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
/* 反向验证用：坏版本文件放这里，读盘与 HTTP 服务都优先取它 */
const OVERLAY = (process.env.PROP_OVERLAY || '').trim();
const OVERLAY_DIR = OVERLAY ? path.resolve(OVERLAY) : '';
const fileOf = (rel) => {
  if (OVERLAY_DIR) {
    const alt = path.join(OVERLAY_DIR, rel);
    if (fs.existsSync(alt)) return alt;
  }
  return path.join(ROOT, rel);
};
const readOf = (rel) => fs.readFileSync(fileOf(rel), 'utf8');
const stripCssComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/* JS 注释里会写「这里原来写成 nav || panel」，只查代码不查注释 */
const stripJsComments = (js) => js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const sha10 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 10);

const fail = (msg) => { throw new Error(msg); };
const need = (cond, msg) => { if (!cond) fail(msg); };
const digits = (t) => Number(String(t).replace(/[^\d]/g, ''));
/* 「已加载 72 / 912」里的第一个数字就是已加载数，别把分母也数进去 */
const firstNum = (t) => { const m = String(t).match(/\d+/); return m ? Number(m[0]) : NaN; };

/* ── 词条数据：多处断言的真值来源，读一次。overlay 里的同名 / 追加文件优先 ── */
function loadTerms() {
  const byName = new Map();
  for (const dir of [path.join(ROOT, 'terms'), OVERLAY_DIR && path.join(OVERLAY_DIR, 'terms')]) {
    if (!dir || !fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.json')) continue;
      byName.set(f, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    }
  }
  return [...byName.values()];
}
const TERMS = loadTerms();
const termBySlug = new Map(TERMS.map((t) => [t.slug, t]));
const CAT_SLUGS = JSON.parse(readOf('categories.json')).map((c) => c.slug || c);

/* ── 产物页面清单：静态扫描用，跳过 .git 与 node_modules ── */
function allHtml() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) out.push(path.relative(ROOT, p).replace(/\\/g, '/'));
    }
  };
  walk(ROOT);
  return out;
}
const HTML = allHtml();

/* ════════════════════════════ 静态属性 ════════════════════════════ */

/* 04 资源无内容指纹 → 部署后「新 HTML + 旧 JS」。
   性质：每个 CSS/JS 引用都必须带 ?v=<sha256 前 10 位>，且该值必须等于它此刻的内容哈希——
   内容变则 URL 变（缓存必然失效），内容不变则 URL 不变（不白白作废全站缓存）。 */
function t04() {
  const ASSET_RE = /(?:^|["'(])((?:[\w.-]*\/)*assets\/[\w.-]+\.css|(?:[\w.-]*\/)*src\/main\.js)(\?v=([0-9a-f]*))?/g;
  const hashCache = new Map();
  const hashOf = (rel) => {
    const bare = rel.replace(/^(?:\.\.\/)+/, '').replace(/^\/vibe-dictionary\//, '');
    if (!hashCache.has(bare)) {
      need(fs.existsSync(path.join(ROOT, bare)), '引用了不存在的资源：' + bare);
      hashCache.set(bare, sha10(fs.readFileSync(path.join(ROOT, bare), 'utf8')));
    }
    return hashCache.get(bare);
  };
  const bad = [];
  let refs = 0;
  for (const rel of HTML) {
    const html = readOf(rel);
    for (const m of html.matchAll(ASSET_RE)) {
      refs++;
      if (!m[3]) { bad.push(rel + '：' + m[1] + ' 没有 ?v= 指纹'); continue; }
      const want = hashOf(m[1]);
      if (m[3] !== want) bad.push(rel + '：' + m[1] + ' 指纹 ' + m[3] + ' ≠ 内容 ' + want);
    }
    if (html.includes('__vd_asset_ver__')) bad.push(rel + '：残留指纹占位符');
  }
  need(refs > 0, '一个资源引用都没扫到，断言空转');
  need(bad.length === 0, bad.length + ' 处指纹失效：' + bad.slice(0, 4).join('；'));
  return refs + ' 个引用 · ' + hashCache.size + ' 个资源 · 全部等于自身内容 sha256 前 10 位';
}

/* 08 all.html 侧栏导航整个丢失（catalogShell 写成 nav || panel 二选一）。
   性质：① 源码里不许把筛选面板与侧栏导航二选一；② all.html 的 <aside> 链接数不得少于分节数。 */
function t08() {
  const src = stripJsComments(readOf('tools/build.mjs'));
  need(!/nav\s*\|\|\s*panel|panel\s*\|\|\s*nav/.test(src), 'build.mjs 又把筛选面板与侧栏导航写成二选一（nav || panel）');
  const html = readOf('all.html');
  need(!/catalog-directory-layout[^"]*no-side/.test(html), 'all.html 写死了 no-side');
  const ai = html.indexOf('<aside');
  need(ai >= 0, 'all.html 没有 <aside>');
  const aside = html.slice(ai, html.indexOf('</aside>', ai));
  const links = (aside.match(/<a /g) || []).length;
  const sections = (html.match(/data-(?:sub|cat)-section=/g) || []).length;
  need(links >= Math.max(1, sections), 'all.html 侧栏 ' + links + ' 个链接 < 分节 ' + sections + ' 个（又丢了一块）');
  return 'all.html 侧栏 ' + links + ' 个链接 ≥ 分节 ' + sections + ' · 源码无 nav||panel';
}

/* 09 英文 all 页与 10 个英文分类页写死 no-side，从没有侧栏。
   性质：每个英文目录页都必须有侧栏，且侧栏链接数不少于分节数。 */
function t09() {
  const pages = ['en/all.html', ...CAT_SLUGS.map((c) => 'en/' + c + '/index.html')].filter((rel) => fs.existsSync(path.join(ROOT, rel)));
  need(pages.length >= 11, '英文目录页不足 11 个（实为 ' + pages.length + '）');
  const bad = [];
  for (const rel of pages) {
    const html = readOf(rel);
    if (/catalog-directory-layout[^"]*no-side/.test(html)) { bad.push(rel + ' 写了 no-side'); continue; }
    const ai = html.indexOf('<aside');
    if (ai < 0) { bad.push(rel + ' 没有 aside'); continue; }
    const aside = html.slice(ai, html.indexOf('</aside>', ai));
    const links = (aside.match(/<a /g) || []).length;
    const sections = (html.match(/data-(?:sub|cat)-section=/g) || []).length;
    if (links < Math.max(1, sections)) bad.push(rel + ' 侧栏 ' + links + ' 链接 < 分节 ' + sections);
  }
  need(bad.length === 0, bad.length + ' 个英文页丢侧栏：' + bad.slice(0, 4).join('；'));
  return pages.length + ' 个英文目录页 · 都有侧栏且链接数 ≥ 分节数';
}

/* 16 deployment 与 deploy 重复词条。
   性质：两条词条不许用同一个中文正式名——读者会看到两个同名入口，谁都不权威。 */
function t16() {
  const owner = new Map();
  const dup = [];
  for (const t of TERMS) {
    const name = String(t.zh || '');
    if (!name) continue;
    if (owner.has(name)) dup.push(name + '（' + owner.get(name) + ' / ' + t.slug + '）');
    else owner.set(name, t.slug);
  }
  need(dup.length === 0, dup.length + ' 处同名词条：' + dup.slice(0, 4).join('；'));
  need(!fs.existsSync(fileOf('terms/deployment.json')), 'terms/deployment.json 又回来了（与 deploy 重复）');
  need(fs.existsSync(fileOf('terms/deploy.json')), 'terms/deploy.json 不见了');
  return TERMS.length + ' 条 · 中文正式名零重复 · deploy 唯一';
}

/* 17 「正式名 vs 别名」撞车：一条的正式名同时是另一条的别名，搜这个词会看到两个看似同名的入口。
   性质（棘轮）：撞车集合必须落在冻结的允许清单里——只许减少，不许新增。 */
const NAME_ALIAS_ALLOW = new Set([
  '关键帧@animation!=keyframe', '批量操作@batch-write!=bulk-actions', 'vite@bundler!=vite',
  '容量评估@capacity-planning!=capacity-review', 'designsystem@component-library!=design-system',
  'props@component-prop!=props', '上线@deploy!=go-live', '错误边界@exception-boundary!=error-boundary',
  '开关@feature-flag!=switch', '上传@file-upload!=upload', '焦点环@focus!=focus-ring',
  '字体栈@font-fallback!=font-stack', 'validation@form-validation!=data-validation',
  '迭代器@generator!=iterator', '版本控制@git!=version-control', 'ai幻觉@hallucination!=ai-hallucination',
  '徽标@logo!=badge', '间距@margin!=space', '留白@margin!=whitespace', '评测集@model-eval!=eval-set',
  '游标分页@pagination-api!=cursor-pagination', 'statemanagement@state!=state-management',
  'https@tls-cert!=https', '事件埋点@tracking-design!=event-tracking', '文件上传@upload!=file-upload',
]);
function t17() {
  const norm = (x) => String(x || '').toLowerCase().replace(/\s|·/g, '');
  const owner = new Map();
  for (const t of TERMS) {
    if (t.zh) owner.set(norm(t.zh), t.slug);
    if (t.en) owner.set(norm(t.en), t.slug);
  }
  const aliasOwn = new Map();
  for (const t of TERMS) for (const a of t.aliases || []) {
    const k = norm(a);
    if (!aliasOwn.has(k)) aliasOwn.set(k, []);
    aliasOwn.get(k).push(t.slug);
  }
  const hits = [];
  for (const [k, who] of aliasOwn) {
    const o = owner.get(k);
    if (o && !who.includes(o)) hits.push(k + '@' + who.join(',') + '!=' + o);
  }
  const fresh = hits.filter((h) => !NAME_ALIAS_ALLOW.has(h));
  need(fresh.length === 0, fresh.length + ' 处新增撞车（超出冻结清单）：' + fresh.slice(0, 4).join('；'));
  return hits.length + ' 处 · 全部在冻结清单内（清单 ' + NAME_ALIAS_ALLOW.size + ' 条）';
}

/* ════════════════════════════ 浏览器与服务器 ════════════════════════════ */

const PORT = 5567;
const CDP = 9967;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

function startServer() {
  const srv = http.createServer((q, r) => {
    let rel = decodeURIComponent((q.url || '/').split('?')[0]).replace(/^\/+/, '');
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const f = fileOf(rel);
    const inside = f.startsWith(ROOT) || (OVERLAY_DIR && f.startsWith(OVERLAY_DIR));
    if (!inside || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('nf'); return; }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(fs.readFileSync(f));
  });
  return new Promise((res) => srv.listen(PORT, '127.0.0.1', () => res(srv)));
}

async function startBrowser() {
  const prof = path.join(os.tmpdir(), 'prop-tests-' + process.pid);
  const child = launchBrowser(['--headless=new', '--remote-debugging-port=' + CDP, '--user-data-dir=' + prof, '--no-first-run', 'about:blank']);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let wsUrl = null;
  for (let i = 0; i < 100; i++) {
    try { const j = await (await fetch('http://127.0.0.1:' + CDP + '/json/version')).json(); if (j.webSocketDebuggerUrl) { wsUrl = j.webSocketDebuggerUrl; break; } } catch (e) { /* 还没起来 */ }
    await sleep(250);
  }
  if (!wsUrl) fail('连不上 headless 浏览器的 CDP 端口');
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  let id = 0;
  const pend = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  });
  const send = (method, params = {}, sid) => new Promise((res, rej) => {
    const mid = ++id;
    pend.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params, ...(sid ? { sessionId: sid } : {}) }));
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Page.enable');
  await S('Runtime.enable');
  const ev = async (expr) => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) fail('页面求值抛异常：' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || '').split('\n')[0].slice(0, 140) + ' — ' + expr.slice(0, 70));
    return r.result && r.result.value;
  };
  const goto = async (url, ms = 1000) => {
    await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + url });
    await sleep(ms);
  };
  const viewport = (w, h) => S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  /* 等页面进入某个状态，最多 timeout 毫秒：比死 sleep 稳，也比死 sleep 快 */
  const waitFor = async (expr, ok, timeout = 12000, step = 120) => {
    for (let t = 0; t <= timeout; t += step) {
      const v = await ev(expr);
      if (ok(v)) return v;
      await sleep(step);
    }
    return null;
  };
  return { ws, child, prof, ev, goto, viewport, waitFor, sleep };
}

/* 命中数那处文案：判据是「不再是加载中」，全站共用一条 */
const HITS_TEXT = 'document.querySelector("[data-filter-hits]").textContent.trim()';
const isSettledHits = (t) => typeof t === 'string' && t.length > 0 && !/加载|Loading/.test(t);

/* ════════════════════════════ 行为属性 ════════════════════════════ */
const BEHAVIOR = {};

/* 01 筛选只在已渲染卡片里找 → 命中数错（默认报 60 而站上 912；「A 精讲」报 14 而真实 78）。
   性质：任何一次筛选后报出来的命中数，都必须等于 terms/ 里满足该条件的真实条数。 */
BEHAVIOR['01'] = async (B) => {
  const total = TERMS.length;
  const tierA = TERMS.filter((t) => t.tier === 'a').length;
  await B.viewport(1440, 900);
  await B.goto('/', 900);
  const init = await B.waitFor(HITS_TEXT, isSettledHits, 5000);
  need(init !== null, '默认态命中数一直没有稳定值');
  need(digits(init) === total, '默认态命中 ' + digits(init) + ' 条 ≠ terms 真实 ' + total + ' 条（又在数已渲染的卡片）');
  await B.ev('(function(){var i=document.querySelector(\'input[name="tier"][value="a"]\');i.checked=true;i.dispatchEvent(new Event("change",{bubbles:true}));return 1})()');
  const hit = await B.waitFor(HITS_TEXT, isSettledHits, 20000);
  need(hit !== null, '点「A 精讲」后命中数一直停在「正在加载更多…」');
  need(digits(hit) === tierA, 'A 精讲 命中 ' + digits(hit) + ' 条 ≠ terms 真实 ' + tierA + ' 条');
  const shown = await B.ev('document.querySelectorAll(".grid > .card:not([hidden])").length');
  need(shown === tierA, '屏上可见卡片 ' + shown + ' 张 ≠ 命中数 ' + tierA);
  const dom = await B.ev('document.querySelectorAll(".grid > .card").length');
  need(dom === total, '筛完 DOM 里只有 ' + dom + ' 张卡（应已补齐到 ' + total + '）');
  await B.goto('/?tier=a&from=deep', 250);
  const deep = await B.waitFor(HITS_TEXT, isSettledHits, 20000);
  need(deep !== null, '深链 ?tier=a 的命中数一直没稳定');
  need(digits(deep) === tierA, '深链 ?tier=a 命中 ' + digits(deep) + ' ≠ ' + tierA);
  return '默认 ' + total + ' · A 精讲 ' + tierA + ' · 深链 ' + tierA + ' · 筛后 DOM ' + dom;
};

/* 02 自测题答错时正确项不高亮（内联脚本的引号吞掉字符串拼接，选择器永远匹配不到）。
   性质：答错时被点的错项必须标错、正确项必须标对。 */
BEHAVIOR['02'] = async (B) => {
  const q = termBySlug.get('cache');
  need(q && q.quiz && typeof q.quiz.answer === 'number', 'terms/cache.json 没有 quiz.answer，断言失去真值来源');
  const answer = q.quiz.answer;
  await B.viewport(1440, 900);
  await B.goto('/t/cache.html', 1100);
  const n = await B.ev('document.querySelectorAll("[data-quiz-opt]").length');
  need(n >= 2, '自测题选项数 ' + n + '，无法验证');
  await B.ev('(function(){var o=document.querySelectorAll("[data-quiz-opt]");for(var i=0;i<o.length;i++){if(Number(o[i].getAttribute("data-quiz-opt"))!=='
    + answer + '){o[i].click();return 1}}return 0})()');
  await B.sleep(250);
  const rows = JSON.parse(await B.ev('JSON.stringify([...document.querySelectorAll("[data-quiz-opt]")].map(function(x){return [Number(x.getAttribute("data-quiz-opt")),x.className]}))'));
  const right = rows.find((r) => r[0] === answer);
  const wrong = rows.find((r) => r[0] !== answer);
  need(right && /is-right/.test(right[1]), '答错后正确项（第 ' + (answer + 1) + ' 个）没有 is-right：' + (right && right[1]));
  need(wrong && /is-wrong/.test(wrong[1]), '答错后所点的错项没有 is-wrong：' + (wrong && wrong[1]));
  return '答错第 ' + (wrong[0] + 1) + ' 项 → 正确项 ' + (answer + 1) + ' 标 is-right，错项标 is-wrong';
};

/* 03 词条页流程演示按 ←/→ 跳到下一条词条（keydown 绑在 .fj-scene，可聚焦的是父级 .flow-journey）。
   性质：焦点在流程演示里按 →/←，步骤变、URL 不许变。 */
BEHAVIOR['03'] = async (B) => {
  await B.viewport(1440, 900);
  await B.goto('/t/cache.html', 1100);
  const IDX = 'document.querySelector(".fj-now-index").textContent.trim()';
  const before = await B.ev(IDX);
  need(/\d+\s*\/\s*\d+/.test(String(before)), '找不到 .fj-now-index（步进演示结构变了）');
  const tabindex = await B.ev('(function(){var s=document.querySelector(".flow-journey");return s?s.getAttribute("tabindex"):null})()');
  need(tabindex === '0', '.flow-journey 不可聚焦（tabindex=' + tabindex + '），键盘步进无从谈起');
  await B.ev('(function(){var s=document.querySelector(".flow-journey");s.focus();s.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}));return 1})()');
  await B.sleep(250);
  const after = await B.ev(IDX);
  const path1 = await B.ev('location.pathname');
  need(after !== before, '按 → 步骤没推进：' + before + ' → ' + after);
  need(path1 === '/t/cache.html', '按 → 把整页翻走了：' + path1);
  await B.ev('(function(){var s=document.querySelector(".flow-journey");s.focus();s.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true}));return 1})()');
  await B.sleep(250);
  const back = await B.ev(IDX);
  const path2 = await B.ev('location.pathname');
  need(back === before, '按 ← 没退回第一步：' + back + ' ≠ ' + before);
  need(path2 === '/t/cache.html', '按 ← 把整页翻走了：' + path2);
  return before + ' → ' + after + ' → ' + back + ' · URL 始终 /t/cache.html';
};

/* 05 首页加载后不滚也在后台铺完 912 张卡（requestIdleCallback 无条件 pump()）。
   性质：一次交互都没有时，DOM 里的卡片必须远少于全站总数——补齐只许由「读者真的要用」触发。 */
BEHAVIOR['05'] = async (B) => {
  const total = TERMS.length;
  await B.viewport(1440, 900);
  await B.goto('/?from=idle', 700);
  const atLoad = await B.ev('document.querySelectorAll(".grid > .card").length');
  await B.sleep(3200);   // 越过 setTimeout(arm, 2000) 与 IO rootMargin，仍不滚、不点、不按键
  const idle = await B.ev('document.querySelectorAll(".grid > .card").length');
  need(idle < 200, '不滚不点静置 3.9 秒已铺 ' + idle + ' 张卡（上限 200，站上 ' + total + '）——又在偷偷 pump');
  need(idle >= atLoad, '卡片数反而变少了：' + atLoad + ' → ' + idle);
  const more = await B.ev('(document.querySelector("[data-more-count]")||{}).textContent||""');
  need(firstNum(more) < total, '进度已经报满：' + more);
  need(await B.ev('(function(){var b=document.querySelector("[data-more-all]");return b?!b.hidden:false})()'), '「加载剩余全部」按钮不见了（可发现性丢了）');
  return '加载时 ' + atLoad + ' 张 → 静置 3.2s 后 ' + idle + ' 张（总数 ' + total + '）· 进度「' + more + '」';
};

/* 06 筛选面板收起后留一个透明盒子偷点击（154×332，压在侧栏链接上）。
   性质：面板收起时，它占过的每一寸地都不许再接走点击——用 elementsFromPoint 逐点验。 */
BEHAVIOR['06'] = async (B) => {
  await B.viewport(1440, 900);
  await B.goto('/?from=panel', 900);
  need(await B.ev('document.querySelector(".filter-panel").open') === false, '默认态筛选面板是展开的，断言无从下手');
  const disp = await B.ev('getComputedStyle(document.querySelector(".filter-panel__body")).display');
  need(disp === 'none', '收起时 .filter-panel__body 的 display 是 ' + disp + '（不是 none 就还占着布局）');
  const rect = JSON.parse(await B.ev('JSON.stringify((function(){var r=document.querySelector(".filter-panel__body").getBoundingClientRect();return [r.width,r.height]})())'));
  need(rect[0] === 0 && rect[1] === 0, '收起的面板 body 仍占 ' + rect.join('×') + ' 的盒子');
  const bad = JSON.parse(await B.ev(`JSON.stringify((function(){
    var p=document.querySelector(".filter-panel").getBoundingClientRect();
    var s=document.querySelector(".filter-panel__summary").getBoundingClientRect();var bad=[];
    for(var y=Math.round(s.bottom)+2;y<=Math.round(s.bottom)+340;y+=20){
      for(var x=Math.round(p.left)+2;x<=Math.round(p.right)-2;x+=20){
        if(y>window.innerHeight||x<0||x>=window.innerWidth)continue;
        var e=document.elementFromPoint(x,y);
        if(e&&e.closest&&e.closest(".filter-panel__body"))bad.push(x+","+y);}}
    return bad;})())`));
  need(bad.length === 0, bad.length + ' 个点被收起的筛选面板接走点击（例：' + bad.slice(0, 3).join(' | ') + '）');
  const radios = await B.ev('document.querySelectorAll(".filter-panel input").length');
  need(radios > 0, '筛选面板里的单选不见了');
  return '收起态 body 0×0 · display none · 340px 见方逐点 0 次命中错层 · ' + radios + ' 个单选仍在 DOM';
};

/* 07 分节标题「已显示 N」在补齐后不更新。
   性质：分节标题上的数字只能是该分类的真实总数；补齐到全站之后，它必须等于 DOM 里那一类的卡片数。 */
BEHAVIOR['07'] = async (B) => {
  const staticBad = [];
  let titles = 0;
  for (const rel of ['index.html', 'all.html', ...CAT_SLUGS.map((c) => c + '/index.html'), 'en/index.html', 'en/all.html']) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    for (const m of readOf(rel).matchAll(/<div class="cat-title">([\s\S]*?)<\/div>/g)) {
      titles++;
      if (/已显示|shown/i.test(m[1])) staticBad.push(rel + '：' + m[1].replace(/<[^>]*>/g, '').trim().slice(0, 30));
    }
  }
  need(titles > 0, '一个分节标题都没扫到，断言空转');
  need(staticBad.length === 0, '产物里 ' + staticBad.length + ' 处分节标题带补齐中间量：' + staticBad.slice(0, 3).join('；'));
  await B.viewport(1440, 900);
  await B.goto('/?from=count', 900);
  await B.ev('(function(){var b=document.querySelector("[data-more-all]");if(b&&!b.hidden)b.click();return 1})()');
  const done = await B.waitFor('(document.querySelector("[data-more-count]")||{}).textContent||""', (t) => /912\s*\/\s*912/.test(t), 25000);
  need(done !== null, '补齐没有跑完，进度停在 ' + (await B.ev('(document.querySelector("[data-more-count]")||{}).textContent||""')));
  const rows = JSON.parse(await B.ev(`JSON.stringify([...document.querySelectorAll(".cat-section")].map(function(sec){
    var t=sec.querySelector(".cat-title");var sp=t&&t.querySelector("span");
    var key=sec.getAttribute("data-cat-section");
    return [key, sp?sp.textContent.trim():"", document.querySelectorAll('.card[data-cat="'+key+'"]').length];}))`));
  need(rows.length > 0, '没有分节，断言空转');
  const bad = rows.filter(([, text, n]) => /已显示|shown/i.test(text) || digits(text) !== n);
  need(bad.length === 0, bad.length + ' 个分节标题与真实卡片数不符：' + bad.slice(0, 4).map((r) => r[0] + '「' + r[1] + '」实有 ' + r[2]).join('；'));
  return titles + ' 个标题静态扫描无「已显示」· 补齐后 ' + rows.length + ' 个分节标题数字全部等于真实卡片数';
};

/* 10 词条页页内目录压标题（left: calc(50% - 590px) 假设正文恒 980px）。
   性质：侧轨右边缘距正文左边缘至少 8px；留不够必须退回胶囊横条，不许半截压上去。
   复现用户环境：把正文撑到接近 1300px（提交信息记录的现场），再逐档量。 */
BEHAVIOR['10'] = async (B) => {
  const cases = [[1920, 0], [1440, 0], [1400, 0], [1920, 1300], [1440, 1300], [1100, 0]];
  const rows = [];
  for (const [w, wide] of cases) {
    await B.viewport(w, 900);
    await B.goto('/t/cache.html?from=toc', 700);
    if (wide) await B.ev('(function(){var s=document.createElement("style");s.textContent="main{max-width:' + wide + 'px !important}";document.head.appendChild(s);return 1})()');
    await B.sleep(450);   // 让 resize / ResizeObserver 的 rAF 跑完
    const m = JSON.parse(await B.ev(`JSON.stringify((function(){
      var toc=document.querySelector(".toc"), body=document.querySelector(".detail-body");
      if(!toc||!body)return {miss:1};
      var a=toc.getBoundingClientRect(), b=body.getBoundingClientRect();
      var ox=Math.min(a.right,b.right)-Math.max(a.left,b.left);
      var oy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
      return {pos:getComputedStyle(toc).position,gap:Math.round(b.left-a.right),
              overlap:Math.round(ox>0&&oy>0?ox:0)};})())`));
    need(!m.miss, 'w=' + w + ' 找不到 .toc 或 .detail-body');
    rows.push(w + (wide ? '/正文' + wide : '') + ':' + (m.pos === 'fixed' ? 'gap' + m.gap : m.pos));
    if (m.pos === 'fixed') {
      need(m.overlap === 0, 'w=' + w + (wide ? ' 正文 ' + wide + 'px' : '') + ' 目录轨道压住正文 ' + m.overlap + 'px（间距 ' + m.gap + 'px，下限 8px）');
      need(m.gap >= 7, 'w=' + w + (wide ? ' 正文 ' + wide + 'px' : '') + ' 目录轨道距正文仅 ' + m.gap + 'px（下限 8px）');
    }
  }
  return rows.join(' · ');
};

/* 11 shake 演示的正则漏反斜杠（/^1[3-9]d{9}$/），11 位手机号永远判错。
   性质：源里的手机号规则必须是 \d{9}；页面上 11 位真号码必须判对、10 位必须判错。 */
BEHAVIOR['11'] = async (B) => {
  const src = readOf('src/main.js');
  need(/1\[3-9\]\\d\{9\}/.test(src), 'src/main.js 里找不到 /^1[3-9]\\d{9}$/');
  need(!/1\[3-9\]d\{9\}/.test(src), 'src/main.js 里又出现了漏反斜杠的 1[3-9]d{9}');
  await B.viewport(1440, 900);
  await B.goto('/motion/index.html', 1200);
  need(await B.ev('!!document.querySelector("[data-shake-input]")'), '动效页没有 [data-shake-input] 演示');
  const peek = 'document.querySelector("[data-shake-input]").className';
  await B.ev('(function(){var i=document.querySelector("[data-shake-input]");i.value="13800138000";i.dispatchEvent(new Event("input",{bubbles:true}));return 1})()');
  await B.sleep(80);
  const good = await B.ev(peek);
  need(!/is-bad/.test(good), '11 位手机号被判定格式错误（class=' + good + '）——正则漏了反斜杠');
  await B.ev('(function(){var i=document.querySelector("[data-shake-input]");i.value="1380013800";i.dispatchEvent(new Event("input",{bubbles:true}));return 1})()');
  await B.sleep(80);
  const short = await B.ev(peek);
  need(/is-bad/.test(short), '10 位号码没被判错（class=' + short + '）——校验形同虚设');
  return '正则 \\d{9} 完整 · 11 位通过 · 10 位判错';
};

/* 12 ripple 每次点击多插一个没有样式的 .rp 节点。
   性质：涟漪节点必须有实际尺寸（有样式）、动画结束后必须移除，不许出现无样式的 .rp。 */
BEHAVIOR['12'] = async (B) => {
  await B.viewport(1440, 900);
  await B.goto('/motion/index.html', 1200);
  const SEL = 'document.querySelectorAll("[data-ripple]")[0]';
  need(await B.ev('!!document.querySelectorAll("[data-ripple]")[0]'), '动效页没有 [data-ripple] 演示');
  const before = await B.ev(SEL + '.children.length');
  await B.ev('(function(){var b=document.querySelectorAll("[data-ripple]")[0];b.click();b.click();return 1})()');
  await B.sleep(120);
  const mid = JSON.parse(await B.ev('JSON.stringify([...' + SEL + '.children].map(function(c){return [c.tagName,c.className,c.offsetWidth,c.offsetHeight]}))'));
  need(mid.length >= 1, '点击后没有插入涟漪节点');
  const unstyled = mid.filter((c) => !(c[2] > 0 && c[3] > 0));
  need(unstyled.length === 0, unstyled.length + ' 个涟漪节点没有尺寸（没有样式）：' + JSON.stringify(unstyled.slice(0, 2)));
  need(await B.ev('document.querySelectorAll(".rp").length') === 0, '又出现了没有样式的 .rp 节点');
  await B.sleep(900);
  const after = await B.ev(SEL + '.children.length');
  need(after === before, '涟漪节点没有清干净：' + before + ' → ' + after);
  return '点击 2 次插入 ' + mid.length + ' 个节点 · 全部有尺寸 · 900ms 后回到 ' + after + ' 个 · 无 .rp';
};

/* 13 carousel 的 ←/→ 按钮从未接线。
   性质：点 → 轨道必须位移一格，点 ← 必须退回原位。 */
BEHAVIOR['13'] = async (B) => {
  await B.viewport(1440, 900);
  await B.goto('/motion/index.html', 1200);
  const TF = '(function(){var t=document.querySelector("[data-carousel-track]");return t?getComputedStyle(t).transform:"none"})()';
  need(await B.ev('!!document.querySelector("[data-carousel-track]")'), '动效页没有 [data-carousel-track] 演示');
  const t0 = await B.ev(TF);
  await B.ev('(function(){document.querySelector("[data-carousel-next]").click();return 1})()');
  await B.sleep(500);
  const t1 = await B.ev(TF);
  need(t1 !== t0, '点 → 轨道没有位移（按钮没接线）：' + t0);
  const m1 = /matrix\([^)]*?,\s*(-?[\d.]+),\s*[-\d.]+\)$/.exec(t1);
  need(m1 && Number(m1[1]) < 0, '→ 之后横向位移不为负：' + t1);
  await B.ev('(function(){document.querySelector("[data-carousel-prev]").click();return 1})()');
  await B.sleep(500);
  const t2 = await B.ev(TF);
  need(t2 === t0, '点 ← 没有退回原位：' + t2 + ' ≠ ' + t0);
  return '轨道 ' + t0 + ' → ' + t1 + ' → ' + t2;
};

/* 14 tabs 三个标签按钮无 handler。
   性质：点第 N 个标签，面板文案必须变成该按钮自己声明的 data-tab-text，且 aria-selected 跟着走。 */
BEHAVIOR['14'] = async (B) => {
  await B.viewport(1440, 900);
  await B.goto('/motion/index.html', 1200);
  const n = await B.ev('document.querySelectorAll("[data-tab]").length');
  need(n >= 2, '标签按钮只有 ' + n + ' 个');
  const p0 = await B.ev('document.querySelector("[data-tab-panel]").textContent.trim()');
  need(p0.length > 0, '面板初始文案是空的');
  for (let i = 0; i < n; i++) {
    await B.ev('(function(){document.querySelector(\'[data-tab="' + i + '"]\').click();return 1})()');
    await B.sleep(170);
    const want = await B.ev('document.querySelector(\'[data-tab="' + i + '"]\').getAttribute("data-tab-text")');
    const got = await B.ev('document.querySelector("[data-tab-panel]").textContent.trim()');
    need(got === want, '点第 ' + (i + 1) + ' 个标签面板没换：「' + got + '」≠「' + want + '」');
    const arr = JSON.parse(await B.ev('JSON.stringify([...document.querySelectorAll("[data-tab]")].map(function(b){return b.getAttribute("aria-selected")}))'));
    need(arr[i] === 'true' && arr.filter((x) => x === 'true').length === 1, '点第 ' + (i + 1) + ' 个标签后 aria-selected 没跟着走：' + JSON.stringify(arr));
  }
  return n + ' 个标签逐个点过 · 面板文案与 aria-selected 全部对上';
};

/* 15 卡片空框（content-visibility:auto 让屏幕外卡片只画占位框）。
   性质：任何 CSS 都不许声明 content-visibility:auto；产物不许有 data-cards 分级；屏幕外卡片的计算值必须是 visible。 */
BEHAVIOR['15'] = async (B) => {
  const files = fs.readdirSync(path.join(ROOT, 'assets')).filter((f) => f.endsWith('.css'));
  const bad = files.filter((f) => /content-visibility\s*:\s*auto/.test(stripCssComments(readOf('assets/' + f))));
  need(bad.length === 0, '又出现了 content-visibility:auto：' + bad.join('、'));
  const graded = HTML.filter((rel) => /data-cards=/.test(readOf(rel)));
  need(graded.length === 0, '产物里还有 data-cards 分级：' + graded.slice(0, 3).join('、'));
  await B.viewport(1440, 900);
  await B.goto('/?from=cv', 900);
  const cv = await B.ev('(function(){var c=document.querySelectorAll(".grid > .card");var off=null;for(var i=0;i<c.length;i++){if(c[i].getBoundingClientRect().top>window.innerHeight){off=c[i];break}}var t=off||c[c.length-1];return t?getComputedStyle(t).contentVisibility:"none"})()');
  need(cv === 'visible', '屏幕外卡片的 content-visibility 是 ' + cv + '（必须是 visible，否则整页截图/打印是空框）');
  return files.length + ' 个 CSS 无 content-visibility:auto · ' + HTML.length + ' 页无 data-cards 分级 · 屏外卡片计算值 visible';
};

/* 18 分组标签间距反了（距上一组 16px、距自己那组 0px）。
   性质：分组标签的上间距必须大于下间距，且首项上间距为 0——「离上一组远、离自己这组近」才是层次。 */
BEHAVIOR['18'] = async (B) => {
  await B.viewport(1440, 900);
  await B.goto('/all.html', 1000);
  const rows = JSON.parse(await B.ev(`JSON.stringify([...document.querySelectorAll(".home-side__title")].map(function(t){
    var c=getComputedStyle(t);var prev=t.previousElementSibling;var next=t.nextElementSibling;
    var tr=t.getBoundingClientRect();
    return {txt:t.textContent.trim().slice(0,8),mt:parseFloat(c.marginTop),mb:parseFloat(c.marginBottom),
      first:t.parentElement.children[0]===t,
      gapPrev:prev?Math.round(tr.top-prev.getBoundingClientRect().bottom):null,
      gapOwn:next?Math.round(next.getBoundingClientRect().top-tr.bottom):null};}))`));
  need(rows.length >= 3, '侧栏分组标签只有 ' + rows.length + ' 个（应 ≥3：浏览 / 最新更新 / 更多）');
  const bad = [];
  for (const r of rows) {
    if (r.first) { if (r.mt !== 0) bad.push(r.txt + ' 首项上间距 ' + r.mt + '（应为 0）'); continue; }
    if (!(r.mt > r.mb)) bad.push(r.txt + ' 上 ' + r.mt + ' ≤ 下 ' + r.mb + '（间距反了）');
    if (!(r.mt >= 16)) bad.push(r.txt + ' 上间距只有 ' + r.mt + 'px（下限 16：要离上一组足够远）');
    if (!(r.mb <= 8)) bad.push(r.txt + ' 下间距 ' + r.mb + 'px（上限 8：要贴住自己这组）');
    if (r.gapPrev !== null && r.gapOwn !== null && r.gapPrev <= r.gapOwn) bad.push(r.txt + ' 实测距上一组 ' + r.gapPrev + ' ≤ 距自己这组 ' + r.gapOwn);
  }
  need(bad.length === 0, bad.length + ' 处分组标签层次不对：' + bad.slice(0, 4).join('；'));
  return rows.map((r) => r.txt + ' 上' + r.mt + '/下' + r.mb).join(' · ');
};

/* 19 面包屑分隔符对比度 1.28:1（用边框色画）。
   性质：分隔符是给人读的字符，对比度必须 ≥ 3:1（WCAG 非正文文本的下限）。 */
BEHAVIOR['19'] = async (B) => {
  await B.viewport(1440, 900);
  await B.goto('/t/cache.html?from=crumb', 1100);
  /* 背景要一路合成：分隔符底下是 88% 白，直接读那一层会把对比度算高 */
  const m = JSON.parse(await B.ev(`JSON.stringify((function(){
    var s=document.querySelector(".breadcrumb-separator");if(!s)return {miss:1};
    var chain=[],el=s;
    while(el){var b=getComputedStyle(el).backgroundColor;var p=b&&b.match(/[\d.]+/g);
      if(p&&p.length>=3){var a=p.length>3?Number(p[3]):1;
        if(a>0)chain.push([Number(p[0]),Number(p[1]),Number(p[2]),a]);
        if(a>=1)break;}
      el=el.parentElement;}
    var out=[255,255,255];
    for(var i=chain.length-1;i>=0;i--){var c=chain[i];
      out=[c[0]*c[3]+out[0]*(1-c[3]),c[1]*c[3]+out[1]*(1-c[3]),c[2]*c[3]+out[2]*(1-c[3])];}
    return {fg:getComputedStyle(s).color,bg:"rgb("+out.map(Math.round).join(", ")+")",txt:s.textContent.trim()};})())`));
  need(!m.miss, '词条页没有 .breadcrumb-separator');
  const parse = (c) => { const p = String(c).match(/[\d.]+/g); return p && p.length >= 3 ? p.slice(0, 3).map(Number) : null; };
  const lum = (rgb) => {
    const ch = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const a = parse(m.fg), b = parse(m.bg);
  need(a && b, '读不到分隔符 / 背景的颜色：' + m.fg + ' / ' + m.bg);
  const l1 = lum(a), l2 = lum(b);
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  need(ratio >= 3, '分隔符「' + m.txt + '」对比度只有 ' + ratio.toFixed(2) + ':1（' + m.fg + ' on ' + m.bg + '，下限 3:1）');
  return '「' + m.txt + '」' + m.fg + ' on ' + m.bg + ' · 对比度 ' + ratio.toFixed(2) + ':1';
};

/* 20 横向滚动死锁（首页滚到底停在 156 张）。
   性质：一次跳到底（像拖滚动条 / 按 End）之后，页面必须能自己把剩余卡片补完，不许卡死。 */
BEHAVIOR['20'] = async (B) => {
  const total = TERMS.length;
  await B.viewport(1440, 900);
  await B.goto('/?from=end', 900);
  const at = await B.ev('document.querySelectorAll(".grid > .card").length');
  need(at < total, '首屏就已铺满 ' + at + ' 张，死锁无从验证');
  await B.ev('(function(){window.scrollTo(0,document.documentElement.scrollHeight);return 1})()');
  const MORE = '(document.querySelector("[data-more-count]")||{}).textContent||""';
  const done = await B.waitFor(MORE, (t) => new RegExp(total + '\\s*/\\s*' + total).test(t), 25000);
  const cards = await B.ev('document.querySelectorAll(".grid > .card").length');
  need(done !== null, '一次跳到底后死锁：停在 ' + cards + ' 张（总数 ' + total + '），进度「' + (await B.ev(MORE)) + '」');
  need(cards === total, '补完后 DOM 里 ' + cards + ' 张 ≠ ' + total);
  return '跳到底前 ' + at + ' 张 → 补完 ' + cards + ' 张 · 进度「' + done + '」';
};

/* ════════════════════════════ 报告与退出码 ════════════════════════════ */

const TITLES = {
  '01': '筛选命中数 = 全站真实条数',
  '02': '自测题答错时正确项高亮',
  '03': '流程演示 ←/→ 不翻页',
  '04': '资源内容指纹（缓存失效）',
  '05': '不滚不偷铺全站',
  '06': '收起的筛选面板不偷点击',
  '07': '分节标题只报真实总数',
  '08': 'all.html 侧栏导航',
  '09': '英文目录页侧栏',
  '10': '页内目录不压正文',
  '11': 'shake 手机号正则',
  '12': 'ripple 节点有样式且会清',
  '13': 'carousel ←/→ 已接线',
  '14': 'tabs 标签已接线',
  '15': '卡片不许跳过绘制',
  '16': '词条中文正式名不重复',
  '17': '正式名 vs 别名撞车（棘轮）',
  '18': '分组标签 24 上 8 下',
  '19': '面包屑分隔符对比度 ≥3:1',
  '20': '一次跳到底不死锁',
};
const STATIC = { '04': t04, '08': t08, '09': t09, '16': t16, '17': t17 };

const only = (() => {
  const i = process.argv.indexOf('--only');
  const raw = i >= 0 ? String(process.argv[i + 1] || '') : '';
  return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : null;
})();
const pick = (id) => !only || only.includes(id);

const t0 = Date.now();
const problems = [];
const say = (mark, line) => console.log(mark + ' ' + line);

for (const id of Object.keys(STATIC).filter(pick).sort()) {
  try {
    const evidence = await STATIC[id]();
    say('✓', id + ' ' + TITLES[id] + ' · ' + evidence);
  } catch (e) {
    problems.push(id + ' ' + TITLES[id] + '：' + e.message);
    say('✗', id + ' ' + TITLES[id] + ' · ' + e.message);
  }
}

const bIds = Object.keys(BEHAVIOR).filter(pick).sort();
if (bIds.length) {
  const srv = await startServer();
  let B = null;
  try {
    B = await startBrowser();
    for (const id of bIds) {
      try {
        const evidence = await BEHAVIOR[id](B);
        say('✓', id + ' ' + TITLES[id] + ' · ' + evidence);
      } catch (e) {
        problems.push(id + ' ' + TITLES[id] + '：' + e.message);
        say('✗', id + ' ' + TITLES[id] + ' · ' + e.message);
      }
    }
  } finally {
    if (B) { try { B.ws.close(); } catch (e) { /* 已关 */ } try { B.child.kill(); } catch (e) { /* 已退 */ } }
    srv.close();
    if (B) { try { fs.rmSync(B.prof, { recursive: true, force: true }); } catch (e) { /* 临时目录 */ } }
  }
}

const ran = Object.keys(STATIC).filter(pick).length + bIds.length;
const ms = Date.now() - t0;
if (problems.length) {
  console.log('\n' + problems.length + ' / ' + ran + ' 条属性不成立（用时 ' + ms + ' ms）');
  process.exit(1);
}
console.log('\nPROPERTY PASS：' + ran + ' 条属性全部成立（用时 ' + ms + ' ms）');
process.exit(0);
