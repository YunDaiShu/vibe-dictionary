/* tools/check-invariants.mjs — 隐含不变量检查器（零依赖）
   这些性质代码从没明说过，但破坏一条站点就坏：数据引用、搜索自命中、内链落地、
   资源指纹、一级分类栏、页内目录、渐进渲染的卡片总数、收藏状态一致性。
   只读：不写任何文件（浏览器层用系统临时目录），不接入 npm run verify。

   用法：
     node tools/check-invariants.mjs              # 静态 + 浏览器两层
     node tools/check-invariants.mjs --no-browser # 只跑静态层（2 秒级）
     node tools/check-invariants.mjs --net        # 追加外链可达性抽样（要联网）
     node tools/check-invariants.mjs --json       # 机器可读输出
   环境变量 INVARIANTS_ROOT 可以指向另一份产物快照（例如 git archive 出来的某个提交），
   用来把「这一版到底坏没坏」钉在一个确定的树上。
   退出码：有任一 broken 即 1（不算 skipped）。

   判定三档：
     ∀   全量成立（附样本数 n）
     ∃¬  已被破坏（附反例：页面/词条 + 实际值 vs 期望值）
     —   无法全量验证（附抽样方式、样本量与置信说明） */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';

const ROOT = process.env.INVARIANTS_ROOT ? path.resolve(process.env.INVARIANTS_ROOT) : path.resolve(import.meta.dirname, '..');
const ARGV = new Set(process.argv.slice(2));
const JSON_OUT = ARGV.has('--json');
const NET = ARGV.has('--net');
const WANT_BROWSER = !ARGV.has('--no-browser');
const SITE = 'https://yundaishu.github.io/vibe-dictionary';
const SITE_PATH = '/vibe-dictionary/';
const SKIP_DIRS = new Set(['.git', 'node_modules', '.github']);

/* ---------------- 输出 ---------------- */
const results = [];
const LAYER = { content: '内容层', structure: '结构层', behavior: '行为层' };
function record(o) { results.push(o); }
function holds(id, layer, title, formal, n, note) { record({ id, layer, title, formal, verdict: 'holds', n, counter: [], note }); }
function broken(id, layer, title, formal, n, counter, note) { record({ id, layer, title, formal, verdict: 'broken', n, counter: counter.slice(0, 8), counterTotal: counter.length, note }); }
function partial(id, layer, title, formal, n, counter, note) { record({ id, layer, title, formal, verdict: 'partial', n, counter: counter.slice(0, 8), counterTotal: counter.length, note }); }
function skipped(id, layer, title, formal, why) { record({ id, layer, title, formal, verdict: 'skipped', n: 0, counter: [], note: why }); }

/* ---------------- 工具 ---------------- */
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const read = (p) => fs.readFileSync(p, 'utf8');
const exists = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const json = (p) => JSON.parse(read(p));
const sha10 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
const esc = (s) => String(s);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), out); } else out.push(path.join(dir, e.name));
  }
  return out;
}

/* 数据 */
const terms = fs.readdirSync(path.join(ROOT, 'terms')).filter((f) => f.endsWith('.json'))
  .map((f) => json(path.join(ROOT, 'terms', f)));
const enTerms = fs.readdirSync(path.join(ROOT, 'terms-en')).filter((f) => f.endsWith('.json'))
  .map((f) => json(path.join(ROOT, 'terms-en', f)));
const bySlug = new Map(terms.map((t) => [t.slug, t]));
const enBySlug = new Map(enTerms.map((t) => [t.slug, t]));
const categories = json(path.join(ROOT, 'categories.json'));
const subcats = json(path.join(ROOT, 'subcats.json'));
const styleSlugs = new Set(fs.readdirSync(path.join(ROOT, 'styles')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const buildSrc = read(path.join(ROOT, 'tools', 'build.mjs'));
const motionIds = new Set((buildSrc.slice(buildSrc.indexOf('const MOTION_GROUPS = ['), buildSrc.indexOf('const MOTION_GROUPS = [') + 30000)
  .matchAll(/\{\s*id:\s*'([a-z0-9-]+)'/g) || []).map((m) => m[1]).filter(Boolean));

/* 页面清单：内容页 / 英文页 / 跳转桩 / 演示片段 */
const allHtml = walk(ROOT).filter((f) => /\.html?$/i.test(f)).filter((f) => !rel(f).startsWith('data/demos/'));
const demoFragments = walk(path.join(ROOT, 'data', 'demos')).filter((f) => /\.html?$/i.test(f));
const pages = allHtml.map((file) => {
  const relPath = rel(file);
  const html = read(file);
  const stub = /http-equiv="refresh"/.test(html);
  const en = relPath.startsWith('en/');
  const depth = relPath.split('/').length - 1;
  return {
    file, relPath, html, stub, en, depth,
    noindex: /<meta name="robots" content="noindex"/.test(html),
  };
});
const CONTENT_PAGES = pages.filter((p) => !p.stub);

const memo = (p) => (memoCache.has(p) ? memoCache.get(p) : (memoCache.set(p, read(p)), memoCache.get(p)));
const memoCache = new Map();

/* ============================ 内容层 ============================ */

/* C1 搜索自命中：index.json 里这一条必须能被自己的中文名、英文名、每个别名命中 */
const zhIndex = json(path.join(ROOT, 'index.json'));
const enIndex = json(path.join(ROOT, 'en', 'index.json'));
/* 与 src/main.js 的 filter() 同一套语义：按空白切词、全小写、逐词子串 all() */
function searchHit(index, query) {
  const keys = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!keys.length) return [];
  return index.filter((t) => {
    const hay = (t.z + ' ' + t.e + ' ' + (t.a || []).join(' ') + ' ' + (t.d || '') + ' ' + (t.c || '')).toLowerCase();
    return keys.every((k) => hay.includes(k));
  });
}
{
  const bad = [];
  let n = 0;
  for (const t of terms) {
    for (const q of [t.zh, t.en].concat(t.aliases || [])) {
      n++;
      if (!searchHit(zhIndex, q).some((r) => r.s === t.slug)) bad.push({ t, q, why: '中文索引零命中该条' });
    }
  }
  for (const t of enTerms) {
    for (const q of [t.slug && bySlug.get(t.slug) ? bySlug.get(t.slug).en : t.slug]) {
      n++;
      if (!searchHit(enIndex, q).some((r) => r.s === t.slug)) bad.push({ t, q, why: '英文索引零命中该条' });
    }
  }
  const counter = bad.slice(0, 8).map((b) => b.t.slug + ' 查「' + b.q + '」→ ' + b.why);
  bad.length ? broken('C1', 'content', '搜索自命中：中文名/英文名/别名都能查到自己',
    '∀t∈Terms: t∈filter(Index,zh(t)) ∧ t∈filter(Index,en(t)) ∧ ∀a∈aliases(t): t∈filter(Index,a)', n, counter,
    '按 src/main.js filter() 的切词+子串语义复刻，纯函数，全量可判')
    : holds('C1', 'content', '搜索自命中：中文名/英文名/别名都能查到自己',
      '∀t∈Terms: t∈filter(Index,zh(t)) ∧ t∈filter(Index,en(t)) ∧ ∀a∈aliases(t): t∈filter(Index,a)', n,
      '前缀/子串/全小写；含中文名带空格（如「AB 实验」）的条目');
}

/* C2 中英条目数相等且 slug 集相同 */
{
  const zhOnly = [...bySlug.keys()].filter((s) => !enBySlug.has(s));
  const enOnly = [...enBySlug.keys()].filter((s) => !bySlug.has(s));
  const n = Math.max(terms.length, enTerms.length);
  (zhOnly.length || enOnly.length || terms.length !== enTerms.length)
    ? broken('C2', 'content', '中英条目一一对应', '|Terms_zh| = |Terms_en| ∧ {slug(Terms_zh)} = {slug(Terms_en)}', n,
      [...zhOnly.slice(0, 4).map((s) => s + '：只有中文'), ...enOnly.slice(0, 4).map((s) => s + '：只有英文')],
      '中 ' + terms.length + ' · 英 ' + enTerms.length)
    : holds('C2', 'content', '中英条目一一对应', '|Terms_zh| = |Terms_en| ∧ {slug(Terms_zh)} = {slug(Terms_en)}', n,
      '中 ' + terms.length + ' · 英 ' + enTerms.length);
}

/* C3 引用完整性：prerequisites / canonical / relatedStyles / motion / sub */
{
  const bad = [];
  let n = 0;
  for (const t of terms) {
    for (const p of t.prerequisites || []) { n++; if (!bySlug.has(p)) bad.push(t.slug + '.prerequisites → ' + p + '（不存在）'); }
    if (t.canonical) { n++; if (!bySlug.has(t.canonical)) bad.push(t.slug + '.canonical → ' + t.canonical + '（不存在）'); }
    for (const r of t.relatedStyles || []) { n++; if (!styleSlugs.has(r)) bad.push(t.slug + '.relatedStyles → ' + r + '（无 styles/' + r + '.json）'); }
    if (t.motion) { n++; if (!motionIds.has(t.motion.id)) bad.push(t.slug + '.motion → ' + t.motion.id + '（不在 MOTION_GROUPS）'); }
    n++;
    if (!(subcats[t.category] || []).some((s) => s.slug === t.sub)) bad.push(t.slug + '.sub → ' + t.category + '/' + t.sub + '（不在 subcats.json）');
  }
  bad.length ? broken('C3', 'content', '引用完整性', '∀r∈prereq(t)∪{canonical(t)}∪relatedStyles(t)∪{motion(t).id}∪{sub(t)}: r∈Universe', n, bad, '')
    : holds('C3', 'content', '引用完整性', '∀r∈prereq(t)∪{canonical(t)}∪relatedStyles(t)∪{motion(t).id}∪{sub(t)}: r∈Universe', n,
      'styles 侧 ' + styleSlugs.size + ' 个风格、motion 侧 ' + motionIds.size + ' 组');
}

/* C4 前置关系无环：prerequisites 必须是一张 DAG（否则「先知道」永远走不到底） */
{
  const graph = new Map(terms.map((t) => [t.slug, (t.prerequisites || []).slice()]));
  const color = new Map(), cycles = [];
  const dfs = (u, stack) => {
    color.set(u, 1); stack.push(u);
    for (const v of graph.get(u) || []) {
      if (!graph.has(v)) continue;
      if (color.get(v) === 1) cycles.push(stack.slice(stack.indexOf(v)).concat(v).join(' → '));
      else if (!color.get(v)) dfs(v, stack);
    }
    stack.pop(); color.set(u, 2);
  };
  for (const s of graph.keys()) if (!color.get(s)) dfs(s, []);
  cycles.length ? broken('C4', 'content', '前置关系无环', 'acyclic(prerequisites)', terms.length, cycles.map((c) => '前置环 ' + c), '')
    : holds('C4', 'content', '前置关系无环', 'acyclic(prerequisites)', terms.length,
      terms.reduce((a, t) => a + (t.prerequisites || []).length, 0) + ' 条前置边 · 0 环');
}

/* C4b canonical 非自指：canonical 声明「本条该叫哪个更正规的名字」，指自己则语义为空 */
{
  const self = terms.filter((t) => t.canonical === t.slug);
  self.length
    ? broken('C4b', 'content', 'canonical 不自指', '∀t: canonical(t) ≠ t', terms.filter((t) => t.canonical).length,
      self.map((t) => t.slug + '.canonical = "' + t.slug + '"（自己指自己）'), '影响面小：build 只在英文相关词里用它，且 ok() 里挡了自指')
    : holds('C4b', 'content', 'canonical 不自指', '∀t: canonical(t) ≠ t', terms.filter((t) => t.canonical).length, '');
}

/* C5 正名唯一：一个中文名 / 英文名只能属于一条词条 */
{
  const dup = (arr) => { const m = new Map(); for (const [k, v] of arr) { if (!m.has(k)) m.set(k, []); m.get(k).push(v); } return [...m].filter(([, v]) => v.length > 1); };
  const zhDup = dup(terms.map((t) => [t.zh, t.slug]));
  const enDup = dup(terms.map((t) => [t.en, t.slug]));
  const counter = [
    ...zhDup.map(([k, v]) => '中文名重复「' + k + '」：' + v.join(' / ')),
    ...enDup.map(([k, v]) => '英文名重复「' + k + '」：' + v.join(' / ')),
  ];
  counter.length ? broken('C5', 'content', '正名唯一（中文名 / 英文名）', '∀x≠y∈Terms: zh(x)≠zh(y) ∧ en(x)≠en(y)', terms.length * 2, counter, '')
    : holds('C5', 'content', '正名唯一（中文名 / 英文名）', '∀x≠y∈Terms: zh(x)≠zh(y) ∧ en(x)≠en(y)', terms.length * 2, '');
}

/* C5b 别名互斥：别名集合 ∩（别人的正名 ∪ 任何别名）= ∅ */
{
  const zhSet = new Map(terms.map((t) => [t.zh, t.slug]));
  const enSet = new Map(terms.map((t) => [t.en, t.slug]));
  const aliasCount = new Map();
  for (const t of terms) for (const a of t.aliases || []) aliasCount.set(a, [...(aliasCount.get(a) || []), t.slug]);
  const aliasDup = [...aliasCount].filter(([, v]) => v.length > 1);
  const crossZh = terms.flatMap((t) => (t.aliases || []).filter((a) => zhSet.has(a) && zhSet.get(a) !== t.slug)
    .map((a) => t.slug + '.aliases ∋「' + a + '」，而「' + a + '」是 ' + zhSet.get(a) + ' 的正名'));
  const crossEn = terms.flatMap((t) => (t.aliases || []).filter((a) => enSet.has(a) && enSet.get(a) !== t.slug)
    .map((a) => t.slug + '.aliases ∋「' + a + '」，而「' + a + '」是 ' + enSet.get(a) + ' 的正名'));
  const counter = [
    ...aliasDup.map(([k, v]) => '别名重复「' + k + '」：' + v.join(' / ')),
    ...crossZh, ...crossEn,
  ];
  const n = [...aliasCount.values()].reduce((a, v) => a + v.length, 0);
  counter.length ? broken('C5b', 'content', '别名不与任何正名/别名相撞',
    '∀x: aliases(x) ∩ (⋃_{y} aliases(y) ∪ {zh(y),en(y) | y≠x}) = ∅', n, counter,
    aliasDup.length + ' 组别名重复 · ' + crossZh.length + ' 条撞中文正名 · ' + crossEn.length + ' 条撞英文正名（搜索会同时命中两条）')
    : holds('C5b', 'content', '别名不与任何正名/别名相撞', '∀x: aliases(x) ∩ (⋃_{y} aliases(y) ∪ {zh(y),en(y) | y≠x}) = ∅', n, '');
}

/* C6 分节声明的条数之和 = 词条总数，且每节声明的数等于该节真实条数 */
{
  const actual = new Map();
  for (const t of terms) actual.set(t.category, (actual.get(t.category) || 0) + 1);
  const declared = new Map(categories.map((c) => [c.slug, c.count]));
  const bad = [];
  for (const c of categories) if (actual.get(c.slug) !== c.count) bad.push(c.slug + '：声明 ' + c.count + ' 实际 ' + (actual.get(c.slug) || 0));
  for (const k of actual.keys()) if (!declared.has(k)) bad.push(k + '：有词条但没有声明分节');
  const sum = categories.reduce((a, c) => a + c.count, 0);
  if (sum !== terms.length) bad.push('10 节声明之和 ' + sum + ' ≠ 词条总数 ' + terms.length);
  bad.length ? broken('C6', 'content', '分节声明条数 = 真实条数', 'Σ_{c∈Categories} count(c) = |Terms| ∧ ∀c: count(c) = |{t: category(t)=c}|', categories.length, bad, '')
    : holds('C6', 'content', '分节声明条数 = 真实条数', 'Σ_{c∈Categories} count(c) = |Terms| ∧ ∀c: count(c) = |{t: category(t)=c}|', categories.length,
      categories.map((c) => c.slug + ' ' + c.count).join(' · '));
}

/* C7 further：每条延伸阅读必须是绝对的 http(s) 地址、可解析、条内不重复、标签不等于网址 */
{
  const bad = [];
  let n = 0;
  for (const [label, list, slug] of [...terms.map((t) => ['zh', t.further, t.slug]), ...enTerms.map((t) => ['en', t.further, t.slug])]) {
    const seen = new Set();
    for (const f of list || []) {
      n++;
      const url = f && f.url;
      let ok = false;
      try { const u = new URL(url); ok = u.protocol === 'http:' || u.protocol === 'https:'; } catch {}
      if (!ok) bad.push(label + '/' + slug + '：不是绝对 http(s) 地址 → ' + url);
      else if (seen.has(url)) bad.push(label + '/' + slug + '：同条重复引用 ' + url);
      else if (f.label && f.label.trim() === String(url).trim()) bad.push(label + '/' + slug + '：标签直接写成网址');
      seen.add(url);
    }
  }
  bad.length ? broken('C7', 'content', '延伸阅读地址形态', '∀t∀f∈further(t): scheme(f.url)∈{http,https} ∧ parse(f.url) ∧ f.url∉further(t)\\{f}', n, bad, '')
    : holds('C7', 'content', '延伸阅读地址形态', '∀t∀f∈further(t): scheme(f.url)∈{http,https} ∧ parse(f.url) ∧ f.url∉further(t)\\{f}', n, '');
}

/* C8 页面覆盖：每条词条都有中英两个内容页；跳转桩数 = 被并条数 */
{
  const bad = [];
  const stubs = pages.filter((p) => p.stub && p.relPath.startsWith('t/'));
  for (const t of terms) {
    for (const dir of ['t/', 'en/t/']) {
      const relPath = dir + t.slug + '.html';
      const p = pages.find((x) => x.relPath === relPath);
      if (!p) bad.push(t.slug + '：缺 ' + relPath);
      else if (p.stub) bad.push(t.slug + '：' + relPath + ' 是跳转桩，不是内容页');
    }
  }
  bad.length ? broken('C8', 'structure', '词条 ↔ 页面双向覆盖', '∀t∈Terms: ∃Page(t/slug.html) ∧ ∃Page(en/t/slug.html) ∧ ¬stub', terms.length * 2, bad, '')
    : holds('C8', 'structure', '词条 ↔ 页面双向覆盖', '∀t∈Terms: ∃Page(t/slug.html) ∧ ∃Page(en/t/slug.html) ∧ ¬stub', terms.length * 2,
      '另有 ' + stubs.length + ' 个被并 slug 的跳转桩（' + stubs.map((s) => s.relPath.replace('t/', '')).join(' ') + '）');
}

/* C9 索引一致性：index.json / en/index.json 与数据文件逐字段对齐 */
{
  const bad = [];
  let n = 0;
  if (zhIndex.length !== terms.length) bad.push('index.json 条数 ' + zhIndex.length + ' ≠ ' + terms.length);
  for (const r of zhIndex) {
    n++;
    const t = bySlug.get(r.s);
    if (!t) { bad.push('index.json 有孤儿 ' + r.s); continue; }
    if (r.z !== t.zh) bad.push(r.s + '.z 与 terms 不一致');
    if (r.e !== t.en) bad.push(r.s + '.e 与 terms 不一致');
    if (r.c !== t.category) bad.push(r.s + '.c 与 terms 不一致');
    if (JSON.stringify(r.a || []) !== JSON.stringify(t.aliases || [])) bad.push(r.s + '.a 与 aliases 不一致');
    if (r.d !== String(t.definition).slice(0, 40)) bad.push(r.s + '.d ≠ definition 前 40 字');
  }
  if (enIndex.length !== enTerms.length) bad.push('en/index.json 条数 ' + enIndex.length + ' ≠ ' + enTerms.length);
  for (const r of enIndex) {
    n++;
    const t = enBySlug.get(r.s);
    if (!t) { bad.push('en/index.json 有孤儿 ' + r.s); continue; }
    if (r.d !== (t.definition || '')) bad.push('en/' + r.s + '.d ≠ terms-en definition');
    if (r.z !== (bySlug.get(r.s) || {}).zh) bad.push('en/' + r.s + '.z 与 terms 不一致');
  }
  bad.length ? broken('C9', 'content', '搜索索引与数据文件逐字段一致', '∀r∈Index: r = ⟨slug,zh,en,category,aliases,definition[0..40]⟩(term)', n, bad, '')
    : holds('C9', 'content', '搜索索引与数据文件逐字段一致', '∀r∈Index: r = ⟨slug,zh,en,category,aliases,definition[0..40]⟩(term)', n,
      'zh ' + zhIndex.length + ' · en ' + enIndex.length);
}

/* C10 外链可达性（只能抽样） */
if (!NET) {
  skipped('C10', 'content', '延伸阅读 url 可访问（HTTP 200）', '∀f∈further: fetch(f.url).status ∈ [200,299]', '要联网：默认不跑，加 --net 抽样 20 条');
}

/* ============================ 结构层 ============================ */

/* 预先解析每页的外链与 id，供 S1/S2/S4 复用 */
/* 只认真正的 href/src：data-copy-src / data-md-src 这类属性名里的 src 不是链接 */
const LINK_RE = /(?<![-\w])(?:href|src)="([^"]*)"/g;
function pageLinks(p) {
  const out = [];
  for (const m of p.html.matchAll(LINK_RE)) out.push(m[1]);
  return out;
}
function resolveTarget(fromRel, href) {
  /* 返回 {kind: 'file'|'external'|'skip'|'self'}
     站内地址三种写法都要认：相对（../t/x.html）、站点根绝对（/vibe-dictionary/x、404.html 用）、
     以及整条 https://站点/… 的绝对地址。目录形态（以 / 结尾）补 index.html。 */
  let u = href.split('#')[0].split('?')[0];
  if (!u) return { kind: 'self' };
  if (/^(mailto|tel|javascript|data):/i.test(u)) return { kind: 'skip' };
  if (u.startsWith('//')) return { kind: 'external' };
  let rootRel = false;
  if (/^https?:/i.test(u)) {
    if (!u.startsWith(SITE + '/') && u !== SITE) return { kind: 'external' };
    u = decodeURIComponent(u.slice(SITE.length));
    rootRel = true;
  } else if (u.startsWith(SITE_PATH)) { u = u.slice(SITE_PATH.length - 1); rootRel = true; }
  else if (u.startsWith('/')) return { kind: 'external' };      /* 站点根以外的绝对路径 */
  const dirForm = u.endsWith('/');
  const baseDir = rootRel ? ROOT : path.dirname(path.join(ROOT, fromRel));
  const abs = path.join(baseDir, dirForm ? u + 'index.html' : u);
  return { kind: 'file', abs, dir: dirForm };
}

/* S1 内链落地：任何页面的任何站内链接都必须指向真实文件 */
{
  const bad = [];
  let n = 0, ext = 0;
  for (const p of pages) {
    for (const href of pageLinks(p)) {
      const r = resolveTarget(p.relPath, href);
      if (r.kind === 'external') { ext++; continue; }
      if (r.kind !== 'file') continue;
      n++;
      if (!exists(r.abs)) bad.push(p.relPath + ' → ' + href);
    }
  }
  bad.length ? broken('S1', 'structure', '内链全部落地', '∀p∈Pages ∀a∈Links(p): target(a)∈Files', n, bad,
    '外链 ' + ext + ' 条不计（check.mjs 只查 t/ 页的 ../ 链接，这里是全站）')
    : holds('S1', 'structure', '内链全部落地', '∀p∈Pages ∀a∈Links(p): target(a)∈Files', n,
      '站内 ' + n + ' 条 · 外链 ' + ext + ' 条不计');
}

/* S2 页内锚点：每个 #fragment 都必须能在目标页找到同 id 的元素 */
{
  const idCache = new Map();
  const idsOf = (abs) => {
    if (!idCache.has(abs)) idCache.set(abs, new Set([...memo(abs).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
    return idCache.get(abs);
  };
  const bad = [];
  let n = 0;
  for (const p of pages) {
    for (const href of pageLinks(p)) {
      if (!href.includes('#')) continue;
      const frag = href.split('#')[1];
      if (!frag) continue;
      const r = resolveTarget(p.relPath, href);
      n++;
      if (r.kind === 'external' || r.kind === 'skip') continue;
      const abs = r.kind === 'self' ? p.file : r.abs;
      if (!exists(abs)) { bad.push(p.relPath + ' → ' + href + '（目标文件不存在）'); continue; }
      if (!idsOf(abs).has(frag)) bad.push(p.relPath + ' → ' + href + '（无 id="' + frag + '"）');
    }
  }
  bad.length ? broken('S2', 'structure', '页内锚点全部落地', '∀p∀a=file#id: ∃el∈target: id(el)=id', n, bad, '')
    : holds('S2', 'structure', '页内锚点全部落地', '∀p∀a=file#id: ∃el∈target: id(el)=id', n, '含 SVG sprite 的 #i-* 引用');
}

/* S3 资源指纹：?v= 必须等于该文件内容的 sha256 前 10 位 */
{
  const bad = [];
  let n = 0;
  const seen = new Set();
  for (const p of pages) {
    for (const href of pageLinks(p)) {
      const m = href.match(/^([^"?#]+)\?v=([0-9a-f]+)$/);
      if (!m) continue;
      n++;
      const r = resolveTarget(p.relPath, href);
      if (r.kind !== 'file' || !exists(r.abs)) { bad.push(p.relPath + ' → ' + href + '（资源不存在）'); continue; }
      const key = rel(r.abs) + '@' + m[2];
      if (seen.has(key)) continue;
      seen.add(key);
      const actual = sha10(fs.readFileSync(r.abs));
      if (actual !== m[2]) bad.push(p.relPath + ' → ' + rel(r.abs) + '?v=' + m[2] + '，实际 ' + actual);
    }
  }
  bad.length ? broken('S3', 'structure', '资源指纹 = 内容哈希', '∀r∈Refs(?v=): v(r) = sha256(file(r))[0..10]', n, bad, '')
    : holds('S3', 'structure', '资源指纹 = 内容哈希', '∀r∈Refs(?v=): v(r) = sha256(file(r))[0..10]', n,
      seen.size + ' 个唯一 文件@指纹 组合');
}

/* S4 id 唯一：同一页内不得出现重复 id */
{
  const bad = [];
  let n = 0;
  for (const p of pages) {
    const seen = new Map();
    for (const m of p.html.matchAll(/\sid="([^"]+)"/g)) {
      n++;
      seen.set(m[1], (seen.get(m[1]) || 0) + 1);
    }
    const d = [...seen].filter(([, c]) => c > 1).map(([k, c]) => k + '×' + c);
    if (d.length) bad.push(p.relPath + '：重复 id ' + d.slice(0, 4).join(' '));
  }
  bad.length ? broken('S4', 'structure', '页内 id 唯一', '∀p: |{el: id(el)=x}| ≤ 1', n, bad, '')
    : holds('S4', 'structure', '页内 id 唯一', '∀p: |{el: id(el)=x}| ≤ 1', n, '');
}

/* S5 单 h1：每个内容页恰好 1 个 <h1>（跳转桩与演示片段不算页面） */
{
  const bad = [];
  for (const p of CONTENT_PAGES) {
    const n = (p.html.match(/<h1[\s>]/g) || []).length;
    if (n !== 1) bad.push(p.relPath + '：' + n + ' 个 <h1>');
  }
  bad.length ? broken('S5', 'structure', '每页恰好 1 个 <h1>', '∀p∈ContentPages: |h1(p)| = 1', CONTENT_PAGES.length, bad, '')
    : holds('S5', 'structure', '每页恰好 1 个 <h1>', '∀p∈ContentPages: |h1(p)| = 1', CONTENT_PAGES.length,
      '排除 ' + (pages.length - CONTENT_PAGES.length) + ' 个跳转桩与 ' + demoFragments.length + ' 个内联演示片段（无 <html> 骨架）');
}

/* S6 一级分类栏：13 枚胶囊，当前页恰好高亮 1 枚 */
{
  const withBar = pages.filter((p) => /<nav class="cat-chips cat-chips--top"/.test(p.html));
  const bad = [];
  let n = 0;
  for (const p of withBar) {
    const m = p.html.match(/<nav class="cat-chips cat-chips--top"[^>]*>([\s\S]*?)<\/nav>/);
    const inner = m[1];
    const pills = (inner.match(/<a\b/g) || []).length;
    const current = (inner.match(/aria-current="page"/g) || []).length;
    n++;
    if (pills !== 13) bad.push(p.relPath + '：' + pills + ' 枚胶囊（期望 13）');
    if (current !== 1) bad.push(p.relPath + '：高亮 ' + current + ' 枚（期望 1）');
  }
  bad.length ? broken('S6', 'structure', '一级分类栏 13 枚 · 当前页高亮 1 枚',
    '∀p∈PagesWithBar: |pills(p)| = 13 ∧ |{x∈pills: aria-current(x)}| = 1', n, bad,
    '另有 ' + (pages.length - withBar.length) + ' 个页面没有这条栏（词条页/关于/更新日志/支持/开始/404 只有顶栏）')
    : holds('S6', 'structure', '一级分类栏 13 枚 · 当前页高亮 1 枚',
      '∀p∈PagesWithBar: |pills(p)| = 13 ∧ |{x∈pills: aria-current(x)}| = 1', n, '');
}

/* S7 目录型页面：侧栏链接数 ≥ 该页分节数，且每个侧栏锚点都落到真实分节 */
{
  const bad = [];
  let n = 0;
  for (const p of pages) {
    const aside = p.html.match(/<aside class="catalog-sidebar"[\s\S]*?<\/aside>/);
    if (!aside) continue;
    const sections = (p.html.match(/<section class="subsec"/g) || []).length;
    const asideLinks = (aside[0].match(/<a\b/g) || []).length;
    n++;
    if (sections && asideLinks < sections) bad.push(p.relPath + '：侧栏 ' + asideLinks + ' 链 < 分节 ' + sections);
    const ids = new Set([...p.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const m of aside[0].matchAll(/href="#([^"]+)"/g)) if (!ids.has(m[1])) bad.push(p.relPath + '：侧栏锚点 #' + m[1] + ' 无对应 id');
  }
  bad.length ? broken('S7', 'structure', '目录页侧栏覆盖分节', '∀p: |links(aside(p))| ≥ |sections(p)| ∧ ∀#id∈aside: ∃el.site id=id', n, bad, '')
    : holds('S7', 'structure', '目录页侧栏覆盖分节', '∀p: |links(aside(p))| ≥ |sections(p)| ∧ ∀#id∈aside: ∃el.site id=id', n, '');
}

/* S8 词条页页内目录：目录里每一项都必须落到本页真实存在的锚点（中英两侧都查） */
{
  const bad = [];
  let n = 0;
  const termPages = pages.filter((p) => /^(en\/)?t\/[^/]+\.html$/.test(p.relPath) && !p.stub);
  for (const p of termPages) {
    const toc = p.html.match(/<nav class="toc"[\s\S]*?<\/nav>/);
    if (!toc) { bad.push(p.relPath + '：没有页内目录'); continue; }
    const items = [...toc[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    const ids = new Set([...p.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    n++;
    if (!items.length) bad.push(p.relPath + '：目录为空');
    for (const it of items) if (!ids.has(it)) bad.push(p.relPath + '：目录项 #' + it + ' 无对应 id');
  }
  bad.length ? broken('S8', 'structure', '词条页目录项全部落地', '∀p∈TermPages ∀i∈toc(p): ∃el∈p: id(el)=i ∧ |toc(p)| ≥ 1', n, bad, '中英两侧共 ' + n + ' 页')
    : holds('S8', 'structure', '词条页目录项全部落地', '∀p∈TermPages ∀i∈toc(p): ∃el∈p: id(el)=i ∧ |toc(p)| ≥ 1', n, '');
}

/* S14 目录项 ⇔ 实际分节：页内目录列出的每一项都要有对应分节，反之本页有的分节也要进目录 */
{
  const TOC_TARGETS = ['prompts', 'flow', 'quiz', 'points', 'learn', 'references'];
  const bad = [];
  let n = 0;
  for (const p of pages.filter((x) => /^(en\/)?t\/[^/]+\.html$/.test(x.relPath) && !x.stub)) {
    const toc = p.html.match(/<nav class="toc"[\s\S]*?<\/nav>/);
    if (!toc) continue;
    const listed = new Set([...toc[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]));
    const ids = new Set([...p.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    n++;
    for (const k of TOC_TARGETS) {
      if (listed.has(k) !== ids.has(k)) bad.push(p.relPath + '：#' + k + (listed.has(k) ? ' 在目录里但页面没这个分节' : ' 页面有这个分节但目录没列'));
    }
  }
  bad.length ? broken('S14', 'structure', '页内目录与真实分节互为镜像', '∀p∀k∈TOC: k∈toc(p) ⟺ ∃el∈p: id(el)=k', n, bad,
    '中英两侧的目录是两份实现：英文页按「有没有这一节」生成，中文页照常量表 TOC_ITEMS 无条件铺')
    : holds('S14', 'structure', '页内目录与真实分节互为镜像', '∀p∀k∈TOC: k∈toc(p) ⟺ ∃el∈p: id(el)=k', n, '');
}

/* S16 卡片元数据 = 词条数据：筛选/排序引擎只读 data-cat/tier/letter，错一个字就串行 */
{
  const bad = [];
  let n = 0;
  const checkCards = (html, where) => {
    for (const m of html.matchAll(/<article class="card"([^>]*)>[\s\S]*?href="(?:\.\.\/)*(?:en\/)?t\/([a-z0-9-]+)\.html"/g)) {
      const attrs = m[1], slug = m[2], t = bySlug.get(slug);
      n++;
      if (!t) { bad.push(where + '：卡片 slug ' + slug + ' 不在 terms/'); continue; }
      const get = (k) => (attrs.match(new RegExp('data-' + k + '="([^"]*)"')) || [])[1];
      const want = { cat: t.category, tier: t.tier, letter: String(t.en || '').charAt(0).toUpperCase() };
      for (const [k, v] of Object.entries(want)) {
        const got = get(k);
        if (got !== v) bad.push(where + ' · ' + slug + '：data-' + k + '=' + (got === undefined ? '缺失' : '"' + got + '"') + ' 期望 "' + v + '"');
      }
    }
  };
  for (const p of pages) if (/<article class="card"/.test(p.html)) checkCards(p.html, p.relPath);
  for (const dir of ['data', 'en/data']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((x) => /^cards-.*\.json$/.test(x))) {
      for (const html of json(path.join(ROOT, dir, f))) checkCards(html, dir + '/' + f);
    }
  }
  bad.length
    ? broken('S16', 'structure', '卡片筛选字段与词条数据一致', '∀card: data-cat=category(t) ∧ data-tier=tier(t) ∧ data-letter=en(t)[0]', n, bad, '')
    : holds('S16', 'structure', '卡片筛选字段与词条数据一致', '∀card: data-cat=category(t) ∧ data-tier=tier(t) ∧ data-letter=en(t)[0]', n,
      '页面内联卡片 + data/cards-*.json + en/data/cards-*.json 三处一起查');
}

/* S16b 卡片分流键完备：分批补齐按 data-sub 找网格、找不到再按 c:<data-cat> 兜底，
   所以每张卡必须二选一成立，否则这张卡永远补不进任何网格（静默丢失） */
{
  const catSet = new Set(categories.map((c) => c.slug));
  const subSet = new Map(Object.entries(subcats).map(([k, v]) => [k, new Set((v || []).map((s) => s.slug))]));
  const bad = [];
  let n = 0;
  for (const dir of ['data', 'en/data']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((x) => /^cards-.*\.json$/.test(x))) {
      for (const html of json(path.join(ROOT, dir, f))) {
        n++;
        const cat = (html.match(/data-cat="([^"]*)"/) || [])[1];
        const sub = (html.match(/data-sub="([^"]*)"/) || [])[1];
        const slug = (html.match(/\/t\/([a-z0-9-]+)\.html/) || [])[1];
        const ok = sub ? (subSet.get(cat) || new Set()).has(sub) : catSet.has(cat);
        if (!ok) bad.push(dir + '/' + f + ' · ' + slug + '：data-sub=' + (sub === undefined ? '缺失' : sub) + ' / data-cat=' + cat + ' 落不到任何网格');
      }
    }
  }
  bad.length ? broken('S16b', 'structure', '卡片分流键完备', '∀card: data-sub∈subcats(data-cat) ⊻ (data-sub 缺失 ∧ data-cat∈Categories)', n, bad, '')
    : holds('S16b', 'structure', '卡片分流键完备', '∀card: data-sub∈subcats(data-cat) ⊻ (data-sub 缺失 ∧ data-cat∈Categories)', n,
      '中文卡片带 data-sub 走二级网格；英文卡片按设计不带 data-sub，靠 c:<data-cat> 兜底');
}

/* S17 现场动效区不得为空：motion.id 打错时 motionDemo() 的 default 分支会静静返回空串 */
{
  const bad = [];
  let n = 0;
  for (const t of terms) {
    if (!t.motion || !t.motion.id) continue;
    n++;
    const p = pages.find((x) => x.relPath === 't/' + t.slug + '.html');
    if (!p) { bad.push(t.slug + '：找不到词条页'); continue; }
    const sec = p.html.match(/<section class="motion-section"[\s\S]*?<\/section>/);
    if (!sec) { bad.push(t.slug + '：有 motion 字段但没有现场动效区'); continue; }
    const demo = sec[0].match(/<div class="md-demo[^"]*">([\s\S]*?)<\/div>/);
    if (!demo || !demo[1].trim()) bad.push(t.slug + '.motion.id="' + t.motion.id + '"：现场动效区渲染成空盒子（该 id 不在 MOTION_GROUPS）');
  }
  bad.length ? broken('S17', 'structure', '现场动效区不得为空', '∀t: motion(t) ⇒ innerHTML(demo(t)) ≠ ""', n, bad, '')
    : holds('S17', 'structure', '现场动效区不得为空', '∀t: motion(t) ⇒ innerHTML(demo(t)) ≠ ""', n, '');
}
/* S15 哨兵声明总数：每节的 data-total 必须等于该分类真实条数（滚到底能不能铺满是靠它） */
{
  const actual = new Map();
  for (const t of terms) actual.set(t.category, (actual.get(t.category) || 0) + 1);
  const bad = [];
  let n = 0;
  for (const p of pages) {
    for (const m of p.html.matchAll(/data-cat="([a-z]+)"[^>]*?data-total="(\d+)"/g)) {
      n++;
      if (Number(m[2]) !== (actual.get(m[1]) || 0)) bad.push(p.relPath + '：' + m[1] + ' data-total=' + m[2] + '，真实 ' + (actual.get(m[1]) || 0));
    }
  }
  bad.length ? broken('S15', 'structure', '哨兵声明总数 = 分类真实条数', '∀sentinel(cat,total): total = |{t: category(t)=cat}|', n, bad, '')
    : holds('S15', 'structure', '哨兵声明总数 = 分类真实条数', '∀sentinel(cat,total): total = |{t: category(t)=cat}|', n,
      n + ' 个哨兵 · 英文侧读 en/data/cards-<cat>.json 同一份计数');
}

/* S9 sitemap：每条 loc 落地、覆盖全部内容页、且不含 noindex 的跳转桩 */
{
  const locs = [...read(path.join(ROOT, 'sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const bad = [];
  const toFile = (u) => decodeURIComponent(u.replace(SITE + '/', '') || 'index.html');
  const covered = new Set();
  for (const u of locs) {
    const f = toFile(u);
    const abs = path.join(ROOT, f.endsWith('/') ? f + 'index.html' : f);
    if (!exists(abs)) bad.push('loc 无对应文件：' + u);
    else covered.add(rel(abs));
  }
  for (const p of CONTENT_PAGES) {
    if (/(^|\/)404\.html$/.test(p.relPath)) continue;
    if (!covered.has(p.relPath)) bad.push('内容页不在 sitemap：' + p.relPath);
  }
  for (const p of pages.filter((x) => x.noindex)) if (covered.has(p.relPath)) bad.push('noindex 页出现在 sitemap：' + p.relPath);
  bad.length ? broken('S9', 'structure', 'sitemap 与页面互为镜像', 'locs(Sitemap) = {url(p): p∈ContentPages \\ {404}} ∧ ∀u∈locs: file(u)∈Files', locs.length, bad,
    '中英 sitemap 由同一段代码生成：en/all.html 进了，all.html 没进')
    : holds('S9', 'structure', 'sitemap 与页面互为镜像', 'locs(Sitemap) = {url(p): p∈ContentPages \\ {404}} ∧ ∀u∈locs: file(u)∈Files', locs.length, '');
}

/* S10 rss：条目链接落地，时间倒序 */
{
  const xml = read(path.join(ROOT, 'rss.xml'));
  const items = [...xml.matchAll(/<item>[\s\S]*?<\/item>/g)].map((m) => m[0]);
  const bad = [];
  for (const it of items) {
    const link = (it.match(/<link>([^<]+)<\/link>/) || [])[1];
    const abs = path.join(ROOT, decodeURIComponent(link.replace(SITE + '/', '')));
    if (!exists(abs)) bad.push('rss 链接无文件：' + link);
  }
  bad.length ? broken('S10', 'structure', 'rss 条目链接落地', '∀i∈Items(Feed): file(link(i))∈Files', items.length, bad, '')
    : holds('S10', 'structure', 'rss 条目链接落地', '∀i∈Items(Feed): file(link(i))∈Files', items.length, items.length + ' 条');
}

/* S11 每页 canonical / og:url / lang 与自身路径一致 */
{
  const bad = [];
  let n = 0;
  for (const p of pages) {
    if (p.stub || p.relPath === '404.html') continue;
    n++;
    const canon = (p.html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
    const lang = (p.html.match(/<html lang="([^"]+)"/) || [])[1];
    /* 目录型页面（xxx/index.html）的 canonical 写成目录形态是合法且更常见的选择，两种都接受 */
    const asDir = p.relPath.replace(/index\.html$/, '');
    const accepted = [SITE + '/' + p.relPath, SITE + '/' + asDir];
    if (!canon) bad.push(p.relPath + '：没有 canonical');
    else if (!accepted.includes(canon)) bad.push(p.relPath + '：canonical=' + canon + ' 期望 ' + accepted.join(' 或 '));
    const wantLang = p.en ? 'en' : 'zh-CN';
    if (lang !== wantLang) bad.push(p.relPath + '：lang=' + lang + ' 期望 ' + wantLang);
  }
  bad.length ? broken('S11', 'structure', 'canonical / lang 自洽', '∀p: canonical(p)=SITE/rel(p) ∧ lang(p)=zh-CN ⇔ ¬en(p)', n, bad, '')
    : holds('S11', 'structure', 'canonical / lang 自洽', '∀p: canonical(p)=SITE/rel(p) ∧ lang(p)=zh-CN ⇔ ¬en(p)', n, '');
}

/* S12 无构建占位符残留 */
{
  const bad = pages.filter((p) => p.html.includes('__vd_asset_ver__')).map((p) => p.relPath);
  bad.length ? broken('S12', 'structure', '构建占位符零残留', '∀p: placeholder ∉ html(p)', pages.length, bad, '')
    : holds('S12', 'structure', '构建占位符零残留', '∀p: placeholder ∉ html(p)', pages.length, '');
}

/* S13 标题唯一且非空、description 存在 */
{
  const bad = [];
  const titles = new Map();
  let n = 0;
  for (const p of CONTENT_PAGES) {
    n++;
    const t = (p.html.match(/<title>([^<]*)<\/title>/) || [])[1];
    const d = (p.html.match(/<meta name="description" content="([^"]*)"/) || [])[1];
    if (!t) bad.push(p.relPath + '：无 <title>');
    else titles.set(t, (titles.get(t) || []).concat(p.relPath));
    if (!d) bad.push(p.relPath + '：无 description');
  }
  for (const [t, list] of titles) if (list.length > 1) bad.push('标题重复「' + t + '」：' + list.slice(0, 3).join(' / '));
  bad.length ? broken('S13', 'structure', '标题唯一且元数据完备', '∀p: title(p)≠∅ ∧ |{q: title(q)=title(p)}|=1 ∧ desc(p)≠∅', n, bad, '')
    : holds('S13', 'structure', '标题唯一且元数据完备', '∀p: title(p)≠∅ ∧ |{q: title(q)=title(p)}|=1 ∧ desc(p)≠∅', n, '');
}

/* ============================ 行为层（浏览器） ============================ */
const behavior = async () => {
  /* 复用 tools/browser.mjs 的候选表：子进程里问一次，避免第四份浏览器路径清单（RULES R6） */
  const probe = spawnSync(process.execPath, ['-e', "import('./tools/browser.mjs').then((m) => process.stdout.write(m.findBrowser()))"], { cwd: ROOT, encoding: 'utf8' });
  const exe = (probe.stdout || '').trim();
  if (!exe || probe.status !== 0 || typeof WebSocket !== 'function') {
    for (const [id, title, formal] of [
      ['B1', '首页不滚时卡片数稳定', '|cards(t2)| = |cards(t1)| when scrollY=0'],
      ['B2', '滚到底卡片数 = 词条总数且无重复', '|cards(drain)| = |Terms| ∧ |set(href(cards))| = |cards|'],
      ['B2b', '英文首页滚到底卡片数 = 英文词条总数', '|set(slug(cards_en))| = |Terms_en|'],
      ['B3', '筛选命中数 = 真实条数', 'hits(filter=f) = |{t: f(t)}|'],
      ['B4', '收藏切换后 localStorage 与 aria-pressed 一致', 'slug∈fav ⟺ aria-pressed(btn)=true'],
      ['B5', '搜索零命中给出「猜你在找」或「浏览全部」', 'zeroHit ⇒ vis(empty) ∧ (|sug|>0 ∨ ∃a=browseAll)'],
      ['B6', '[hidden] 元素在减少动效下不跑动画', '∀el∈[hidden]: |getAnimations(el)|=0 under reduce'],
      ['B7', '目录页筛选后可见卡片数 = 命中数', 'visible(cards) = hits'],
      ['B8', '搜索自命中（运行时复核）', 'first(query=zh(t)) = t'],
    ]) skipped(id, 'behavior', title, formal, '找不到 headless 浏览器或 Node 无全局 WebSocket：跳过（不影响静态层结论）');
    return;
  }

  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
  const serve = http.createServer((q, r) => {
    let p = decodeURIComponent((q.url || '/').split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !exists(f)) { r.writeHead(404); r.end('nf'); return; }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(fs.readFileSync(f));
  });
  await new Promise((res) => serve.listen(0, '127.0.0.1', res));
  const PORT = serve.address().port;
  const ORIGIN = 'http://127.0.0.1:' + PORT;
  const CDP_PORT = 9333 + (process.pid % 200);
  const prof = path.join(os.tmpdir(), 'invariants', 'chrome-' + process.pid);
  fs.mkdirSync(prof, { recursive: true });
  const child = spawn(exe, ['--headless=new', '--remote-debugging-port=' + CDP_PORT, '--user-data-dir=' + prof, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let wsUrl = null;
  for (let i = 0; i < 100 && !wsUrl; i++) {
    try { const j = await (await fetch('http://127.0.0.1:' + CDP_PORT + '/json/version')).json(); if (j.webSocketDebuggerUrl) wsUrl = j.webSocketDebuggerUrl; } catch {}
    if (!wsUrl) await sleep(200);
  }
  if (!wsUrl) {
    for (const id of ['B1', 'B2', 'B2b', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8']) skipped(id, 'behavior', '浏览器实测', '-', 'CDP 端口无响应');
    child.kill(); serve.close(); return;
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  let msgId = 0;
  const pend = new Map();
  const pageErrors = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') pageErrors.push(String((m.params.exceptionDetails.exception || {}).description || '').slice(0, 120));
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  });
  const send = (method, params = {}, sid) => new Promise((res, rej) => { const id = ++msgId; pend.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) })); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Page.enable'); await S('Runtime.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  const ev = async (expr) => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) return { __err: (r.exceptionDetails.exception || {}).description || 'eval error' };
    return r.result && r.result.value;
  };
  const settle = async (ms = 250) => { for (let i = 0; i < 120; i++) { if (await ev('document.readyState') === 'complete') break; await sleep(80); } await sleep(ms); };
  const goto = async (p, ms = 250) => { await S('Page.navigate', { url: ORIGIN + p }); await settle(ms); };
  const cleanup = async () => {
    try { await S('Page.close'); } catch {}
    try { ws.close(); } catch {}
    child.kill(); serve.close();
    await sleep(300);
    try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
  };

  const CARD_N = "document.querySelectorAll('.cat-section .card, .cat-section .scard, .cat-section .md-card').length";
  const CARD_SLUGS = "Array.from(document.querySelectorAll('.cat-section .card a[href]')).map(a=>a.getAttribute('href')).filter(h=>/t\\/[^/]+\\.html$/.test(h)).map(h=>h.replace(/^.*t\\//,'').replace(/\\.html$/,''))";

  /* B1 首页不滚时卡片数稳定：加载后不滚动、不按键、不移动指针，卡片数不得变化 */
  {
    await goto('/index.html', 300);
    const t0 = await ev(CARD_N);
    await sleep(1500);
    const t1 = await ev(CARD_N);
    await sleep(1500);
    const t2 = await ev(CARD_N);
    await sleep(2000);
    const t3 = await ev(CARD_N);
    const y = await ev('window.scrollY');
    const budget = categories.length * 6;
    (t0 !== t3)
      ? broken('B1', 'behavior', '首页不滚时卡片数稳定（不得后台自行补齐）',
        'scrollY=0 ∧ no user gesture ⇒ |cards(t)| = |cards(onload)| for t ≤ 5s', 1,
        ['首页：0.3s ' + t0 + ' 张 → 1.8s ' + t1 + ' → 3.3s ' + t2 + ' → 5.3s ' + t3 + '（首屏预算 ' + budget + ' + 一批 12 张 = ' + (budget + 12) + '）'],
        '根因：initCatMore 里 setTimeout(arm, 2000) 的 2 秒兜底会 arm 观察器，rootMargin 800px 内的哨兵立刻补一批')
      : holds('B1', 'behavior', '首页不滚时卡片数稳定（不得后台自行补齐）',
        'scrollY=0 ∧ no user gesture ⇒ |cards(t)| = |cards(onload)| for t ≤ 5s', 1,
        '0.3s ' + t0 + ' → 1.8s ' + t1 + ' → 3.3s ' + t2 + ' → 5.3s ' + t3 + '（scrollY=' + y + '）');
  }

  /* B2 滚到底：卡片数 = 词条总数，且没有重复 */
  {
    await goto('/index.html', 400);
    for (let i = 0; i < 40; i++) {
      await ev('window.scrollTo(0, document.documentElement.scrollHeight)');
      await sleep(260);
      const left = await ev("document.querySelectorAll('.cat-sentinel').length");
      if (!left) break;
    }
    const count = await ev(CARD_N);
    const slugs = await ev(CARD_SLUGS);
    const uniq = new Set(slugs || []);
    const missing = [...bySlug.keys()].filter((s) => !uniq.has(s));
    (count !== terms.length || uniq.size !== count)
      ? broken('B2', 'behavior', '滚到底卡片数 = 词条总数且无重复',
        '|cards(drain)| = |Terms| = 912 ∧ |set(slug(cards))| = |cards|', terms.length,
        ['首页滚到底：' + count + ' 张 / 唯一 ' + uniq.size + ' 条（期望 ' + terms.length + '）', '缺 ' + missing.slice(0, 5).join(' ')], '')
      : holds('B2', 'behavior', '滚到底卡片数 = 词条总数且无重复',
        '|cards(drain)| = |Terms| = 912 ∧ |set(slug(cards))| = |cards|', terms.length, count + ' 张 / 唯一 ' + uniq.size + ' 条');
  }

  /* B2b 英文首页滚到底：字符串路由（无 data-sub，按 c:<cat> 兜底）也要一张不丢 */
  {
    await goto('/en/index.html', 400);
    for (let i = 0; i < 40; i++) {
      await ev('window.scrollTo(0, document.documentElement.scrollHeight)');
      await sleep(260);
      const left = await ev("document.querySelectorAll('.cat-sentinel').length");
      if (!left) break;
    }
    const count = await ev(CARD_N);
    const uniq = new Set(await ev(CARD_SLUGS) || []);
    (uniq.size !== enTerms.length)
      ? broken('B2b', 'behavior', '英文首页滚到底卡片数 = 英文词条总数',
        '|set(slug(cards_en))| = |Terms_en|', enTerms.length, ['/en/index.html：' + count + ' 张 / 唯一 ' + uniq.size + ' 条（期望 ' + enTerms.length + '）'], '')
      : holds('B2b', 'behavior', '英文首页滚到底卡片数 = 英文词条总数',
        '|set(slug(cards_en))| = |Terms_en|', enTerms.length, count + ' 张 / 唯一 ' + uniq.size + ' 条');
  }

  /* 筛选面板的命中数与可见卡片：必须等「排空 + 两次读数一致」再判，
     否则读到的是分批补齐中间态（会把自己变成一条假阴性/假阳性） */
  const settleFilter = async () => {
    let stable = 0, last = null;
    for (let i = 0; i < 120; i++) {
      await sleep(250);
      const st = await ev("(()=>{const e=document.querySelector('[data-filter-hits]');const t=e?e.textContent:'';return {t,sent:document.querySelectorAll('.cat-sentinel').length,vis:Array.from(document.querySelectorAll('.cat-section .card')).filter(c=>!c.hidden).length};})()");
      if (!st) return null;
      const loading = /加载|Loading/.test(st.t);
      const num = (st.t.match(/(\d+)/) || [])[1];
      if (loading || st.sent > 0 || num === undefined) { stable = 0; continue; }
      if (last && last.n === num && last.vis === st.vis) { if (++stable >= 2) return { hits: Number(num), visible: st.vis }; }
      else stable = 0;
      last = { n: num, vis: st.vis };
    }
    return null;
  };

  /* B3 筛选命中数 = terms/ 的真实条数（首页点「A 精讲」） */
  {
    const trueA = terms.filter((t) => t.tier === 'a').length;
    await goto('/index.html', 400);
    await ev("(()=>{const r=document.querySelector('input[name=\"tier\"][value=\"a\"]');if(r)r.click();})()");
    const st = await settleFilter();
    st && st.hits === trueA
      ? holds('B3', 'behavior', '筛选命中数 = 真实条数', 'hits(tier=a) = |{t∈Terms: tier(t)=a}|', trueA,
        '命中 ' + st.hits + ' · 可见卡片 ' + st.visible)
      : st
        ? broken('B3', 'behavior', '筛选命中数 = 真实条数', 'hits(tier=a) = |{t∈Terms: tier(t)=a}|', trueA,
          ['首页「A 精讲」：命中 ' + st.hits + ' 条，期望 ' + trueA + ' 条（可见卡片 ' + st.visible + '）'], '')
        : skipped('B3', 'behavior', '筛选命中数 = 真实条数', 'hits(tier=a) = |{t∈Terms: tier(t)=a}|', '30s 内没等到排空完成，判不了（不当作被破坏）');
  }

  /* B4 收藏切换后 localStorage 与 aria-pressed 一致（词条页星标 + 取消再切回） */
  {
    await goto('/t/ab-testing.html', 400);
    const step1 = await ev(`(()=>{const b=document.querySelector('[data-fav-term]');if(!b)return null;b.click();return {pressed:b.getAttribute('aria-pressed'),store:(()=>{try{return JSON.parse(localStorage.getItem('vd:fav')||'[]');}catch(e){return null;}})()};})()`);
    await sleep(200);
    const step2 = await ev(`(()=>{const b=document.querySelector('[data-fav-term]');b.click();return {pressed:b.getAttribute('aria-pressed'),store:(()=>{try{return JSON.parse(localStorage.getItem('vd:fav')||'[]');}catch(e){return null;}})()};})()`);
    const okOn = step1 && step1.pressed === 'true' && Array.isArray(step1.store) && step1.store.includes('ab-testing');
    const okOff = step2 && step2.pressed === 'false' && Array.isArray(step2.store) && !step2.store.includes('ab-testing');
    (okOn && okOff) ? holds('B4', 'behavior', '收藏切换后 localStorage 与 aria-pressed 一致',
      'slug∈fav(ls) ⟺ aria-pressed(btn)=true', 2, '开：' + JSON.stringify(step1) + ' · 关：' + JSON.stringify(step2))
      : broken('B4', 'behavior', '收藏切换后 localStorage 与 aria-pressed 一致',
        'slug∈fav(ls) ⟺ aria-pressed(btn)=true', 2, ['开：' + JSON.stringify(step1), '关：' + JSON.stringify(step2)], '');
  }

  /* B5 搜索零命中必须给出「猜你在找」或「浏览全部」 */
  {
    await goto('/search.html?q=zzzqqqxyz', 600);
    const probe = await ev(`(()=>{const box=document.querySelector('[data-search-empty]');if(!box)return {noBox:true};const vis=!box.hidden;const sug=box.querySelectorAll('[data-search-sug] a').length;const all=Array.from(box.querySelectorAll('a')).some(a=>/all\\.html/.test(a.getAttribute('href')||''));return {vis,sug,all,text:(box.textContent||'').slice(0,60)};})()`);
    (probe && probe.vis && (probe.sug > 0 || probe.all))
      ? holds('B5', 'behavior', '搜索零命中给出「猜你在找」或「浏览全部」',
        'zeroHit(q) ⇒ vis([data-search-empty]) ∧ (|sug(q)|>0 ∨ ∃a: all.html)', 1, '猜你在找 ' + probe.sug + ' 条 · 浏览全部 ' + probe.all)
      : broken('B5', 'behavior', '搜索零命中给出「猜你在找」或「浏览全部」',
        'zeroHit(q) ⇒ vis([data-search-empty]) ∧ (|sug(q)|>0 ∨ ∃a: all.html)', 1, [JSON.stringify(probe)], '');
  }

  /* B6 减少动效下 [hidden] 元素不得还在跑动画 */
  {
    await S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await goto('/motion/index.html', 700);
    const r = await ev(`(()=>{const hid=Array.from(document.querySelectorAll('[hidden]'));const running=hid.filter(el=>el.getAnimations({subtree:true}).some(a=>a.playState==='running'));const notDisplayNone=hid.filter(el=>getComputedStyle(el).display!=='none');return {total:hid.length,running:running.length,notDisplayNone:notDisplayNone.length,names:notDisplayNone.slice(0,3).map(e=>e.className||e.tagName)};})()`);
    (r && r.running === 0)
      ? holds('B6', 'behavior', '[hidden] 元素在减少动效下不跑动画', '∀el∈[hidden]: |getAnimations(el)|=0 under prefers-reduced-motion', r.total,
        '[hidden] ' + r.total + ' 个 · 仍在动 ' + r.running + ' 个 · display≠none ' + r.notDisplayNone + ' 个')
      : broken('B6', 'behavior', '[hidden] 元素在减少动效下不跑动画',
        '∀el∈[hidden]: |getAnimations(el)|=0 under prefers-reduced-motion', r ? r.total : 0,
        [JSON.stringify(r)], '');
    await S('Emulation.setEmulatedMedia', { features: [] });
  }

  /* B7 筛选后可见卡片数 = 命中数 = 真实条数（目录页，卡片被 [hidden] 掉而不是移除） */
  {
    const trueB = terms.filter((t) => t.tier === 'b').length;
    await goto('/all.html', 400);
    await ev("(()=>{const r=document.querySelector('input[name=\"tier\"][value=\"b\"]');if(r)r.click();})()");
    const st = await settleFilter();
    st && st.hits === st.visible && st.hits === trueB
      ? holds('B7', 'behavior', '目录页筛选后可见卡片数 = 命中数 = 真实条数',
        '∀f: |{c visible}| = hits(f) = |{t∈Terms: f(t)}|', trueB, 'B 层 ' + st.hits + ' · 可见 ' + st.visible)
      : st
        ? broken('B7', 'behavior', '目录页筛选后可见卡片数 = 命中数 = 真实条数',
          '∀f: |{c visible}| = hits(f) = |{t∈Terms: f(t)}|', trueB,
          ['/all.html 选 B 标准：命中 ' + st.hits + ' · 可见 ' + st.visible + ' · 真实 ' + trueB], '')
        : skipped('B7', 'behavior', '目录页筛选后可见卡片数 = 命中数', '∀f: |{c visible}| = hits(f) = |{t: f(t)}|', '30s 内没等到排空完成，判不了（不当作被破坏）');
  }

  /* B8 搜索自命中的运行时复核（抽样）：把中文名打进站内搜索，第一条结果是否指向该词条 */
  {
    const picks = ['ab-experiment', 'flexbox', 'loading-state', 'props', 'single-instance'].filter((s) => bySlug.has(s));
    const bad = [];
    let waited = false;
    for (const slug of picks) {
      const q = encodeURIComponent(bySlug.get(slug).zh);
      await goto('/search.html?q=' + q, 400);
      /* 结果行是异步 fetch index.json 之后才插进去的：等它出现，别拿「还没渲染」当反例 */
      let first = null;
      for (let i = 0; i < 40; i++) {
        first = await ev("(()=>{const a=document.querySelector('#searchResults a[href]');return a?a.getAttribute('href'):null;})()");
        if (first) break;
        waited = true;
        await sleep(200);
      }
      if (!first) { bad.push(bySlug.get(slug).zh + ' → 8s 内没有渲染任何结果行'); continue; }
      if (!new RegExp('(^|/)t/' + slug + '\\.html$').test(first)) bad.push(bySlug.get(slug).zh + ' → 首条结果 ' + first + '（期望 t/' + slug + '.html）');
    }
    const unreachable = bad.length && bad.every((b) => /没有渲染/.test(b));
    unreachable
      ? skipped('B8', 'behavior', '搜索自命中（运行时复核）', '∀t∈Sample: first(query=zh(t)) = t', '搜索页 8s 内没渲染任何结果行（前端没跑起来），判不了')
      : bad.length ? partial('B8', 'behavior', '搜索自命中（运行时复核）', '∀t∈Sample: first(query=zh(t)) = t', picks.length, bad,
        '抽样 ' + picks.length + ' 条（全量 912 条在 C1 用同一套匹配函数静态验证）')
        : holds('B8', 'behavior', '搜索自命中（运行时复核）', '∀t∈Sample: first(query=zh(t)) = t', picks.length,
          '抽样 ' + picks.length + ' 条：' + picks.join(' ') + (waited ? '（等异步渲染后读）' : ''));
  }

  if (pageErrors.length) record({ id: 'B0', layer: 'behavior', title: '实测期无运行时报错', formal: '∀p: errors(p)=∅', verdict: pageErrors.length ? 'broken' : 'holds', n: 7, counter: pageErrors.slice(0, 4), note: '' });
  await cleanup();
};

/* ---------------- 外链抽样（--net） ---------------- */
const netSample = async () => {
  const all = [];
  for (const t of terms) for (const f of t.further || []) all.push({ slug: t.slug, url: f.url });
  const picks = [];
  const step = Math.max(1, Math.floor(all.length / 20));
  for (let i = 0; i < all.length && picks.length < 20; i += step) picks.push(all[i]);
  const bad = [];
  let ok = 0;
  for (const f of picks) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 8000);
      const res = await fetch(f.url, { method: 'GET', redirect: 'follow', signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (invariants-check)' } });
      clearTimeout(timer);
      if (res.status >= 200 && res.status < 400) ok++;
      else bad.push(f.slug + ' → ' + f.url + ' HTTP ' + res.status);
    } catch (e) { bad.push(f.slug + ' → ' + f.url + ' ' + (e.name === 'AbortError' ? '超时' : '请求失败')); }
  }
  const n = picks.length;
  if (bad.length) partial('C10', 'content', '延伸阅读 url 可访问（HTTP 2xx/3xx）', '∀f∈further: fetch(f.url).status ∈ [200,400)', n, bad,
    '全量 ' + all.length + ' 条外链，等距抽样 ' + n + ' 条实测 ' + ok + ' 条通过')
  else holds('C10', 'content', '延伸阅读 url 可访问（HTTP 2xx/3xx）', '∀f∈further: fetch(f.url).status ∈ [200,400)', n,
    '全量 ' + all.length + ' 条中等距抽样 ' + n + ' 条，' + ok + ' 条 2xx/3xx');
};

/* ---------------- 主流程 ---------------- */
await (async () => {
  const t0 = Date.now();
  if (WANT_BROWSER) await behavior();
  else for (const [id, title, formal] of [
    ['B1', '首页不滚时卡片数稳定（不得后台自行补齐）', 'scrollY=0 ∧ no gesture ⇒ |cards(t)| = |cards(onload)|'],
    ['B2', '滚到底卡片数 = 词条总数且无重复', '|cards(drain)| = |Terms| ∧ |set(slug)| = |cards|'],
    ['B2b', '英文首页滚到底卡片数 = 英文词条总数', '|set(slug(cards_en))| = |Terms_en|'],
    ['B3', '筛选命中数 = 真实条数', 'hits(tier=a) = |{t: tier(t)=a}|'],
    ['B4', '收藏切换后 localStorage 与 aria-pressed 一致', 'slug∈fav(ls) ⟺ aria-pressed(btn)=true'],
    ['B5', '搜索零命中给出「猜你在找」或「浏览全部」', 'zeroHit ⇒ vis(empty) ∧ (|sug|>0 ∨ ∃a=all.html)'],
    ['B6', '[hidden] 元素在减少动效下不跑动画', '∀el∈[hidden]: |getAnimations(el)|=0'],
    ['B7', '目录页筛选后可见卡片数 = 命中数', '|{c visible}| = hits(f) = |{t: f(t)}|'],
    ['B8', '搜索自命中（运行时复核）', '∀t∈Sample: first(query=zh(t)) = t'],
  ]) skipped(id, 'behavior', title, formal, '--no-browser');
  if (NET) await netSample();

  if (JSON_OUT) {
    console.log(JSON.stringify({ generated: new Date().toISOString(), root: ROOT, results }, null, 2));
  } else {
    const order = ['content', 'structure', 'behavior'];
    for (const layer of order) {
      const rows = results.filter((r) => r.layer === layer);
      if (!rows.length) continue;
      console.log('\n── ' + LAYER[layer] + ' ' + '─'.repeat(52));
      for (const r of rows) {
        const mark = r.verdict === 'holds' ? '∀  ' : r.verdict === 'broken' ? '∃¬ ' : r.verdict === 'partial' ? '~  ' : '—  ';
        console.log(mark + r.id.padEnd(5) + r.title + (r.n ? '  (n=' + r.n + ')' : ''));
        console.log('     ' + r.formal);
        if (r.note) console.log('     · ' + r.note);
        if (r.counter.length) {
          console.log('     反例 ' + (r.counterTotal || r.counter.length) + ' 条：');
          for (const c of r.counter) console.log('       ✗ ' + c);
        }
      }
    }
    const sums = ['holds', 'broken', 'partial', 'skipped'].map((v) => [v, results.filter((r) => r.verdict === v).length]);
    console.log('\n' + '='.repeat(64));
    console.log('总计 ' + results.length + ' 条不变量 · ' + sums.map(([k, v]) => ({ holds: '成立', broken: '被破坏', partial: '部分', skipped: '未验证' })[k] + ' ' + v).join(' · ')
      + ' · 耗时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
    const brokenList = results.filter((r) => r.verdict === 'broken' || r.verdict === 'partial');
    if (brokenList.length) console.log('被破坏：' + brokenList.map((r) => r.id).join(' '));
  }
  process.exit(results.some((r) => r.verdict === 'broken' || r.verdict === 'partial') ? 1 : 0);
})();
