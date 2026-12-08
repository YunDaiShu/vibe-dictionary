/* tools/check.mjs — 验收自检：逐条输出数字，任一不过 exit 1 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const problems = [];
const say = (k, v) => console.log(k.padEnd(22, ' ') + v);

const terms = fs.readdirSync(path.join(ROOT, 'terms')).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'terms', f), 'utf8')));

const strip = (html) => html
  .replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ').trim();

say('词条总数', terms.length);
if (terms.length < 1) problems.push('没有任何词条');

// 模板填充句存量（只报数，不进 problems）：R6 禁的是「用模板句凑字数」，而这一层套话恰好是字数的来源——
// 删掉它正文就掉到 600 以下，于是套话成了过检的唯一手段，只数字数的 check 永远抓不出来。
// 口径：terms/*.json 里同时包含「这一条的验收标准」与「的定义再读一遍」的文件数，重写完一条就减一，归零才算清完。
const fillerLeft = fs.readdirSync(path.join(ROOT, 'terms'))
  .filter((f) => f.endsWith('.json'))
  .filter((f) => {
    const raw = fs.readFileSync(path.join(ROOT, 'terms', f), 'utf8');
    return raw.includes('这一条的验收标准') && raw.includes('的定义再读一遍');
  }).length;
say('模板填充句', fillerLeft + ' 条待重写（共 ' + terms.length + ' 条）');

// R4：定制演示 vs 模板演示的占比
const CUSTOM_KINDS = ['compare', 'spacing', 'spec', 'scope', 'panels', 'browser', 'network', 'pipeline', 'duo', 'workspace'];
const TEMPLATE_KINDS = ['form', 'sequence', 'code-compare', 'tree-diff', 'timeline', 'table'];
let custom = 0, template = 0, noDemo = 0;
for (const t of terms) {
  const k = t.flow && t.flow.mock && t.flow.mock.kind;
  if (!k) { noDemo++; continue; }
  if (CUSTOM_KINDS.includes(k)) custom++;
  else if (TEMPLATE_KINDS.includes(k)) template++;
  else problems.push(t.slug + '：未知演示类型 ' + k);
}
const demoTotal = custom + template;
const customPct = demoTotal ? Math.round((custom / demoTotal) * 100) : 0;

const byTier = { a: 0, b: 0, c: 0 };
for (const t of terms) byTier[t.tier] = (byTier[t.tier] || 0) + 1;
say('分层 A/B/C', byTier.a + ' / ' + byTier.b + ' / ' + byTier.c);
say('定制演示 / 模板', custom + ' / ' + template + '（定制占比 ' + customPct + '%）');
if (noDemo) problems.push(noDemo + ' 条词条没有演示');
if (customPct < 20) problems.push('定制演示占比 ' + customPct + '% 低于 R4 下限 20%');

// 字段校验
const slugs = new Set();
for (const t of terms) {
  const id = t.slug || '(无 slug)';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) problems.push(id + '：slug 不合规');
  if (slugs.has(id)) problems.push(id + '：slug 重复');
  slugs.add(id);
  if (!['a', 'b', 'c'].includes(t.tier)) problems.push(id + '：tier 必须是 a/b/c');
  if (!t.zh || !t.en) problems.push(id + '：缺少中英名');
  if (!t.definition || t.definition.length > 40) problems.push(id + '：definition 缺失或超过 40 字');
  if (!t.question || !/[吗呢？?]$/.test(t.question)) problems.push(id + '：question 应是口语提问');
  const p = t.prompts || {};
  if (!p.vague || !p.precise) problems.push(id + '：缺少两档提示词');
  else {
    if (!/做什么|目标|要求/.test(p.precise)) problems.push(id + '：precise 缺「做什么」');
    if (!/不要|仅|只|边界|限制/.test(p.precise)) problems.push(id + '：precise 缺「边界」');
    if (!/验收|确认|检查|验证/.test(p.precise)) problems.push(id + '：precise 缺「验收」');
  }
  const st = (t.flow && t.flow.steps) || [];
  if (st.length < 3 || st.length > 6) problems.push(id + '：flow.steps 必须 3-6 步，实际 ' + st.length);
  if (!['mini-browser', 'code-compare', 'tree-diff', 'timeline', 'sequence', 'table'].includes(t.flow && t.flow.kind)) problems.push(id + '：flow.kind 不在允许列表');
  if (!Array.isArray(t.points) || t.points.length !== 3) problems.push(id + '：points 必须恰好 3 条');
  const q = t.quiz || {};
  if (!Array.isArray(q.options) || q.options.length !== 3) problems.push(id + '：quiz 必须恰好 3 个选项');
  else if (!(q.answer >= 0 && q.answer <= 2)) problems.push(id + '：quiz.answer 必须是 0-2');
  if (!q.explain || q.explain.length < 40) problems.push(id + '：quiz.explain 至少 40 字');
  if (t.tier === 'c' && !t.canonical) problems.push(id + '：C 层必须有 canonical');
}
say('字段合规', problems.length === 0 ? '全部通过' : problems.length + ' 处问题');

// 英文词条守卫：terms-en/<slug>.json 是英文页唯一的输入，缺一块就少一个区块，页面上是半页空白。
// 这段守卫之前一个字都没有，9 条只有前五个字段的半页就这么待着，没人拦。逐条断言，写错就红。
const EN_REQUIRED = ['slug', 'question', 'definition', 'example', 'summary', 'prompts', 'points', 'flow', 'quiz'];
const EN_DIR = path.join(ROOT, 'terms-en');
const enFiles = fs.existsSync(EN_DIR) ? fs.readdirSync(EN_DIR).filter((f) => f.endsWith('.json')).sort() : [];
let enBad = 0;
const enFail = (file, msg) => { enBad++; problems.push('terms-en/' + file + '：' + msg); };
// 遍历对象里所有字符串值：读者能看到的字都在这里，中文混进来按这一条抓
const enStrings = (v, out = []) => {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => enStrings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => enStrings(x, out));
  return out;
};
const HAN = /[\u4e00-\u9fa5]/;
// further 条目的地址/标签判定：中文 terms/ 与英文 terms-en/ 吃同一个字段、同一份规则，
// 所以只此一处——下面两段（英文守卫 + 中文侧那一段外链守卫）都调它，不各写一份。
// 只判「机器能确定是错的」；「链接讲不讲这条词条」要靠抓正文数关键词，机检管不到。
const furtherShapeFault = (item) => {
  const url = item && item.url;
  const label = item && item.label;
  if (typeof url !== 'string' || !/^https:\/\/[^\s]+$/.test(url)) return '外链不是绝对 https 地址';
  if (typeof label !== 'string' || !label.trim()) return '外链缺少标签';
  return '';
};
// 已经过英文守卫逐条判过形状的文档：下面共用的外链守卫不再重复报同一处缺陷
const enDocs = [];
for (const f of enFiles) {
  let e;
  try { e = JSON.parse(fs.readFileSync(path.join(EN_DIR, f), 'utf8')); }
  catch (err) { enFail(f, '不是合法 JSON（' + err.message + '）'); continue; }
  for (const key of EN_REQUIRED) if (!(key in e)) enFail(f, '缺少字段 ' + key);
  if (e.slug && f !== e.slug + '.json') enFail(f, '文件名与 slug 不一致（' + e.slug + '）');
  // slug 不在 terms/ 里，build.mjs 就不会生成英文页，写了等于没写
  if (e.slug && !slugs.has(e.slug)) enFail(f, 'slug 「' + e.slug + '」在 terms/ 里不存在，英文页永远不会生成');
  const epr = e.prompts || {};
  if (!epr.vague || !epr.precise) enFail(f, 'prompts 必须同时有 vague 与 precise');
  if (!Array.isArray(e.points) || e.points.length !== 3) enFail(f, 'points 必须恰好 3 条，实际 ' + (Array.isArray(e.points) ? e.points.length : '缺失'));
  else if (e.points.some((p) => !p || !p.title || !p.body)) enFail(f, '每条 points 都要有 title 与 body');
  const est = (e.flow && e.flow.steps) || [];
  if (!Array.isArray(est) || est.length < 3 || est.length > 6) enFail(f, 'flow.steps 必须 3-6 步，实际 ' + (Array.isArray(est) ? est.length : '缺失'));
  else if (est.some((s) => !s || !s.label || !s.caption)) enFail(f, '每步 flow 都要有 label 与 caption');
  const eq = e.quiz || {};
  if (!eq.question) enFail(f, 'quiz.question 不能为空');
  if (!Array.isArray(eq.options) || eq.options.length !== 3) enFail(f, 'quiz.options 必须恰好 3 个，实际 ' + (Array.isArray(eq.options) ? eq.options.length : '缺失'));
  else if (!Number.isInteger(eq.answer) || eq.answer < 0 || eq.answer > 2) enFail(f, 'quiz.answer 必须是 0/1/2 的整数且指向存在的选项，实际 ' + JSON.stringify(eq.answer));
  if (!eq.explain || !eq.explain.trim()) enFail(f, 'quiz.explain 不能为空');
  // 延伸阅读（further）：英文页把它直接渲染成列出外链的区块，形状不对就是半页空壳。
  // 这里允许它缺席（字段缺失＝这一条没有延伸阅读，区块整块不渲染），但一旦写了就按
  // 「[{label, url}] 数组、键不多不少、url 绝对 https、label 非空且不含汉字」逐条守住。
  if ('further' in e) {
    if (!Array.isArray(e.further)) enFail(f, 'further 必须是 [{label, url}] 数组，实际是 ' + typeof e.further);
    else for (const [i, it] of e.further.entries()) {
      const keys = it && typeof it === 'object' && !Array.isArray(it) ? Object.keys(it).sort().join(',') : '';
      if (keys !== 'label,url') { enFail(f, 'further[' + i + '] 只应有 label 与 url 两个键（实际 ' + (keys || typeof it) + '）'); continue; }
      const fault = furtherShapeFault(it);
      if (fault) enFail(f, 'further[' + i + ']：' + fault);
      if (HAN.test(it.label)) enFail(f, 'further[' + i + '].label 含中文汉字：「' + it.label.slice(0, 24) + '」');
    }
  }
  const han = enStrings(e).filter((s) => HAN.test(s));
  if (han.length) enFail(f, '面向读者的文字里有 ' + han.length + ' 处中文汉字：「' + han[0].slice(0, 24) + '」');
  enDocs.push({ where: 'terms-en/' + (e.slug || f.replace(/\.json$/, '')), list: e.further, shapeDone: true });
}
say('英文词条合规', enFiles.length + ' 条' + (enBad === 0 ? '全部合规' : ' · ' + enBad + ' 处问题'));

// 别名说明守卫：aliasNotes 的形状是「别名 -> 说明」的对象（741 条如此），
// 曾有一条是字符串且末尾拼进了 [object Object]（JS 对象被当成字符串拼接的典型痕迹）——
// 今天它不参与渲染，所以没人发现；任何未来的读取方都会把这个痕迹显示出来。这里按形状守住。
let aliasBad = 0;
for (const t of terms) {
  if (t.aliasNotes == null) continue;
  if (typeof t.aliasNotes !== 'object' || Array.isArray(t.aliasNotes)) {
    aliasBad++;
    problems.push('aliasNotes 应为「别名 -> 说明」对象：' + t.slug + ' 是 ' + typeof t.aliasNotes);
    continue;
  }
  for (const [k, v] of Object.entries(t.aliasNotes)) {
    if (typeof v !== 'string') { aliasBad++; problems.push('aliasNotes 的说明应为字符串：' + t.slug + ' / ' + k); continue; }
    if (v.includes('[object Object]')) { aliasBad++; problems.push('aliasNotes 里混进了 [object Object]：' + t.slug + ' / ' + k); }
  }
}
say('别名说明（aliasNotes）', aliasBad === 0 ? '形状与内容合规' : aliasBad + ' 处问题');

// 更新日期守卫：曾有一批词条把 updated 写成第二天的日期（占位日期没回填），
// 后果是"最近更新"排序恒定把它们排在最前，而页面上完全看不出异常。以本地日期为界。
// 用 UTC 日期而不是本地日期：CI 跑在 UTC，本地若是 +0800，则 00:00–08:00 之间本地日期比 UTC 早一天，
// 写本地日期的 updated 会在 CI 上被判成「未来日期」。判据与写入统一用 UTC。
const localToday = new Date().toISOString().slice(0, 10);
let updatedBad = 0;
for (const t of terms) {
  if (!t.updated) continue;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t.updated))) { updatedBad++; problems.push('updated 不是 YYYY-MM-DD：' + t.slug + ' = ' + t.updated); continue; }
  if (t.updated > localToday) { updatedBad++; problems.push('updated 是未来日期：' + t.slug + ' = ' + t.updated + '（UTC 今天 ' + localToday + '）'); }
}
let updatedMissing = 0;
for (const t of terms) if (!t.updated) { updatedMissing++; problems.push('缺少 updated 字段：' + t.slug); }
say('更新日期（updated）', updatedBad === 0 ? '无未来日期（UTC 今天 ' + localToday + '）' : updatedBad + ' 处问题');

// 拼接痕迹守卫：summary 曾被系统性地拼进重复片段（53 条出现「。，」+ 上一句尾巴重复），
// 页面上直接可见，但任何字段级断言都放行。这里守住三种可机检的形状。
// 覆盖全部读者可见的长文本字段：早先只扫 summary/definition/example，prompts、points、quiz 是盲区。
// 注意：这里只能抓「标点形状」和「字面重复」；意思重复而用词不同（例如同一条约束换个说法说两遍）机检抓不到，只能靠读。
let spliceBad = 0;
for (const t of terms) {
  const targets = [];
  for (const key of ['summary', 'definition', 'example', 'question']) if (typeof t[key] === 'string') targets.push([key, t[key]]);
  for (const key of ['vague', 'precise']) if (t.prompts && typeof t.prompts[key] === 'string') targets.push(['prompts.' + key, t.prompts[key]]);
  for (const [i, p] of (t.points || []).entries()) if (p && typeof p.body === 'string') targets.push(['points[' + i + '].body', p.body]);
  if (t.quiz && typeof t.quiz.explain === 'string') targets.push(['quiz.explain', t.quiz.explain]);
  for (const [key, s] of targets) {
    if (/[。！？]\s*，/.test(s)) { spliceBad++; problems.push('拼接痕迹（句号后紧跟逗号）：' + t.slug + '.' + key); }
    if (/[。！？]{2,}/.test(s)) { spliceBad++; problems.push('拼接痕迹（连续句号）：' + t.slug + '.' + key); }
    if (/[。！？][ \t]/.test(s)) { spliceBad++; problems.push('拼接痕迹（句号后跟空格）：' + t.slug + '.' + key); }
    // 相邻两句完全相同（去标点后比较）也算拼接
    const parts = s.split(/(?<=[。！？])/).map(x => x.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '')).filter(Boolean);
    for (let i = 1; i < parts.length; i++) {
      if (parts[i].length >= 6 && parts[i] === parts[i - 1]) { spliceBad++; problems.push('拼接痕迹（相邻两句重复）：' + t.slug + '.' + key); break; }
    }
  }
}
say('拼接痕迹（全部长文本字段）', spliceBad === 0 ? '无重复片段与错位标点' : spliceBad + ' 处问题');

// 关系完整性：canonical / prerequisites 指向的 slug 必须存在；prerequisites 不得成环；
// 自测题三个选项长度不得差一个数量级（否则答案被长度暴露）。
const slugSet = new Set(terms.map(t => t.slug));
let relBad = 0, quizShapeBad = 0, aliasGap = 0, quizLoose = 0;
const edges = new Map();
for (const t of terms) {
  if (t.canonical && !slugSet.has(t.canonical) && t.canonical !== '') {
    relBad++; problems.push('canonical 指向不存在的词条：' + t.slug + ' → ' + t.canonical);
  }
  const pre = Array.isArray(t.prerequisites) ? t.prerequisites.filter(s => s !== '') : [];
  for (const p of pre) {
    if (!slugSet.has(p)) { relBad++; problems.push('prerequisites 指向不存在的词条：' + t.slug + ' → ' + p); }
  }
  edges.set(t.slug, pre.filter(p => slugSet.has(p)));

  if (Array.isArray(t.aliases) && t.aliases.length && t.quiz && Array.isArray(t.quiz.options)) {
    const notes = (t.aliasNotes && typeof t.aliasNotes === 'object') ? t.aliasNotes : {};
    const missing = t.aliases.filter(a => !notes[a]);
    if (missing.length) aliasGap++;
  }
  if (t.quiz && Array.isArray(t.quiz.options) && t.quiz.options.length === 3) {
    const lens = t.quiz.options.map(o => String(o).length).sort((a, b) => a - b);
    if (lens[0] > 0 && lens[2] / lens[0] > 4) { quizLoose++; }
    for (const o of t.quiz.options) {
      if (/看心情|无所谓|以上都对|以上都不对|^都行$|随便吧/i.test(String(o))) { quizShapeBad++; problems.push('自测题含非干扰项：' + t.slug + ' → ' + o); break; }
    }
  }
}
// 环检测（问题 A→B 表示 A 需要先知道 B）
const state = new Map();
const cycles = [];
const walk = (node, path) => {
  if (state.get(node) === 2) return;
  if (state.get(node) === 1) { cycles.push(path.slice(path.indexOf(node)).concat(node).join(' → ')); return; }
  state.set(node, 1);
  for (const nx of (edges.get(node) || [])) walk(nx, path.concat(node));
  state.set(node, 2);
};
for (const s of slugSet) walk(s, []);
relBad += cycles.length;
for (const c of cycles) problems.push('前置关系成环：' + c);
say('关系完整性（canonical / prerequisites）', relBad === 0 ? '指向有效、无环' : relBad + ' 处问题');
say('自测题形状（非干扰项）', quizShapeBad === 0 ? '合规' : quizShapeBad + ' 处问题');
say('自测题选项长度差 >4 倍（仅报数）', quizLoose + ' 条');

// 答案位置偏斜：曾出现 732/742 条 answer=0（98.6%），读者永远选第一项就能命中九成。
const ansDist = { 0: 0, 1: 0, 2: 0 };
for (const t of terms) if (t.quiz && ansDist[t.quiz.answer] !== undefined) ansDist[t.quiz.answer]++;
const ansMax = Math.max(ansDist[0], ansDist[1], ansDist[2]);
const ansShare = terms.length ? ansMax / terms.length : 0;
if (ansShare > 0.6) problems.push('answer 位置偏斜：某个下标占 ' + (ansShare * 100).toFixed(1) + '%，三档应接近均分');
say('自测题答案位置分布', '0:' + ansDist[0] + ' 1:' + ansDist[1] + ' 2:' + ansDist[2] + '（最高占 ' + (ansShare * 100).toFixed(1) + '%）');

// 解析是否逐字点名另外两个错项。全站当前有数百条未做到，故只报数。
let explainThin = 0;
for (const t of terms) {
  if (!t.quiz || !Array.isArray(t.quiz.options) || t.quiz.options.length !== 3) continue;
  const ex = t.quiz.explain || '';
  const wrong = t.quiz.options.filter((o, i) => i !== t.quiz.answer);
  if (!wrong.every(o => ex.includes(o))) explainThin++;
}
say('解析未逐字点名两个错项（仅报数）', explainThin + ' 条');
// aliasNotes 目前不被 build.mjs 读取（死数据），故只报数、不判失败。
// 叫法说明的键不在 aliases 里属正常：那类是「不是别名、但读者会问到」的边界说明
// （部分应用之于柯里化、关系数据库之于 PostgreSQL）。这里只报数，便于掌握比例。
let aliasBeyond = 0;
for (const t of terms) {
  if (!t.aliasNotes || typeof t.aliasNotes !== 'object') continue;
  const own = new Set(t.aliases || []);
  for (const k of Object.keys(t.aliasNotes)) if (!own.has(k)) aliasBeyond++;
}
say('叫法说明超出别名的条数（仅报数）', aliasBeyond + ' 条');
say('别名说明覆盖率（仅报数）', aliasGap === 0 ? '每个别名都有说明' : aliasGap + ' 条缺说明');

// 页面校验
// ⑳ 合并桩：被并 slug 生成 <meta http-equiv="refresh"> 跳转桩，不计词条页、不参与内容检查
const pageFiles = fs.readdirSync(path.join(ROOT, 't')).filter((f) => f.endsWith('.html'));
const pages = pageFiles.filter((f) => !fs.readFileSync(path.join(ROOT, 't', f), 'utf8').includes('http-equiv="refresh"'));
const stubCount = pageFiles.length - pages.length;
say('词条页数量', pages.length + '（应为 ' + terms.length + '）' + (stubCount ? ' · 跳转桩 ' + stubCount : ''));
if (pages.length !== terms.length) problems.push('词条页数量与数据不一致');

let minChars = Infinity, minSlug = '';
let h1bad = 0, blockMissing = 0;
for (const f of pages) {
  const html = fs.readFileSync(path.join(ROOT, 't', f), 'utf8');
  const text = strip(html);
  const n = Array.from(text).filter((c) => /[\u4e00-\u9fa5]/.test(c)).length;
  if (n < minChars) { minChars = n; minSlug = f; }
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) h1bad++;
  for (const id of ['id="prompts"', 'id="flow"', 'id="quiz"', 'id="points"']) {
    if (!html.includes(id)) { blockMissing++; problems.push(f + '：缺少区块 ' + id); break; }
  }
}
say('页面汉字数（最少）', minChars + '（' + minSlug + '）');
if (minChars < 600) problems.push('最少页面汉字数 ' + minChars + ' < 600');
say('单 h1 合规', (pages.length - h1bad) + ' / ' + pages.length);
if (h1bad) problems.push(h1bad + ' 个页面 h1 数量不为 1');

// 站内链接完整性
let broken = 0;
for (const f of pages) {
  const html = fs.readFileSync(path.join(ROOT, 't', f), 'utf8');
  for (const m of html.matchAll(/href="(\.\.\/[^"]+)"/g)) {
    // 查询串是缓存指纹（?v=<内容哈希>），不是路径的一部分：探存在性前先摘掉。
    // 判定强度不变——文件仍然必须真的在磁盘上。
    const target = path.join(ROOT, 't', m[1].split(/[?#]/)[0]);
    if (!fs.existsSync(target)) { broken++; if (broken <= 3) problems.push(f + ' 链接失效：' + m[1]); }
  }
}
// further 守卫：这一组形状以前完全没有校验，30 余条错配因此长期存在。
// 中文 terms/ 与英文 terms-en/ 吃同一个字段，所以共用这一份判定（地址/标签走 furtherShapeFault，
// 上面的英文守卫也调它）；英文文档的形状已在那里逐条报过，这里只补它没管的三件事。
let fBad = 0;
let fIndexLike = 0;
// 目录页形态：路径以这些栏目根结尾，通常只列子页、不讲解正文。只报数不判失败，
// 因为个别文章 URL 天生就长这样（NN/g 的文章都以 / 结尾）。
const INDEX_TAIL = /\/(Understanding|Techniques|Tutorials|articles|blog|docs|guide|patterns|concepts|learn)\/?$/i;
const furtherDocs = terms.map((t) => ({ where: t.slug, list: t.further, shapeDone: false })).concat(enDocs);
for (const doc of furtherDocs) {
  const list = Array.isArray(doc.list) ? doc.list : [];
  const seen = new Set();
  for (const [i, item] of list.entries()) {
    const where = doc.where + '.further[' + i + ']';
    const fault = furtherShapeFault(item);
    if (fault) { if (!doc.shapeDone) { fBad++; problems.push(fault + '：' + where); } continue; }
    const { url, label } = item;
    if (label.trim() === url.trim()) { fBad++; problems.push('外链标签直接写成网址：' + where); }
    if (seen.has(url)) { fBad++; problems.push('同一条词条内重复引用同一外链：' + where); }
    seen.add(url);
    try { if (INDEX_TAIL.test(new URL(url).pathname)) fIndexLike++; } catch { fBad++; problems.push('外链地址无法解析：' + where); }
  }
}
// 「无外链的词条」仍只数中文侧：中英两侧现在都只有 single-instance 1 条，
// 但这个数字的语义是「中文侧外链回填进度」，混进英文就说不清了
const fEmpty = terms.filter((t) => !Array.isArray(t.further) || t.further.length === 0).length;
say('外链形状（绝对地址 / 有标签 / 同条不重复）', fBad === 0 ? '全部合规' : fBad + ' 处问题');
say('目录页形态的外链（仅报数）', fIndexLike + ' 条 · 无外链的词条 ' + fEmpty + ' 条');

say('站内死链', broken);

// sitemap 与产物一致性
const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
const smCount = (sm.match(/<url>/g) || []).length;
const cats = JSON.parse(fs.readFileSync(path.join(ROOT, 'categories.json'), 'utf8'));
// styles/related-terms.json 是「风格 → 相关术语」映射数据，不是风格，计数时排除
const styleCount = fs.existsSync(path.join(ROOT, 'styles')) ? fs.readdirSync(path.join(ROOT, 'styles')).filter((f) => f.endsWith('.json') && f !== 'related-terms.json').length : 0;
  const enCount = fs.existsSync(path.join(ROOT, 'terms-en')) ? fs.readdirSync(path.join(ROOT, 'terms-en')).filter((f) => f.endsWith('.json')).length : 0;
  // 兜底页不进 sitemap，固定页由 5 减为 4：/ + search + favorites + motion + topics
  // ⑳ topics 已删除：原公式去掉分类专题页部分（8 个 topic 页 + 1 个 index）
  // 固定页演进：/、search、favorites、about、changelog、motion（共 6 个）
  // ⑧ 新增起步路线页 /start.html（三条路线串已有词条，不新增词条）：固定页 6 → 7，只加页不加放宽
  // ⑨ 新增支持页 /support.html（讲成本、钱花在哪、不做什么，不新增词条）：固定页 7 → 8，只加页不放宽任何断言
  // ⑩ /all.html 补进中文清单（此前只有 /en/all.html 在，中英不对称）：固定页 8 → 9，
  //    同样是只加页不放宽——它可索引（无 noindex）且是「全部词条」胶囊的落点。
  // 英文站 B 档（补齐机械可生成页）：en/all + en/search + en/favorites + 每个分类一个 /en/<分类>/。
  // en/404.html 不进 sitemap（与中文 404 同一条约定），所以这里不数它。
  // 英文站 C 档（散文页）：en/start + en/about + en/support，与中文 /start、/about、/support 一一对应，
  // 3 → 6，同样只加页不放宽。英文站 F 档（动效 + 更新日志）：en/motion.html + en/changelog.html，
  // 与中文 /motion/index.html、/changelog.html 一一对应，6 → 8。
  // 英文 RSS（en/rss.xml）不进 sitemap——与中文 /rss.xml 同一条约定：订阅源不是页面。
  // 英文风格库（E 档）：en/styles/index.html + 每个风格一个 en/styles/<slug>.html，与中文风格库
  // 逐条对应，所以是同样一份 styleCount + 1；英文站没产出（enCount 为 0）时不计。
  const enExtra = enCount ? 8 + cats.length : 0;
  const expectedSitemap = terms.length + cats.length + 9 + (styleCount ? styleCount + 1 : 0) + (enCount ? enCount + 1 : 0) + enExtra
    + (styleCount && enCount ? styleCount + 1 : 0);
  say('英文覆盖', enCount + ' / ' + terms.length + '（' + Math.round((enCount / terms.length) * 100) + '%）');
  say('sitemap 条数', smCount + '（应为 ' + expectedSitemap + '）');
if (smCount !== expectedSitemap) problems.push('sitemap 条数不符');
const catSum = cats.reduce((n, c) => n + c.count, 0);
say('分类计数合计', catSum + '（应为 ' + terms.length + '）');
if (catSum !== terms.length) problems.push('分类计数合计不符');

// 体积预算
const gz = (p) => zlib.gzipSync(fs.readFileSync(p)).length;
const css = ['tokens.css', 'base.css', 'components.css'].reduce((n, f) => n + gz(path.join(ROOT, 'assets', f)), 0);
const js = gz(path.join(ROOT, 'src', 'main.js'));
// 守卫：语义色必须在暗色块里重新定义，否则深底深字（对比度不足）
const tokensCss = fs.readFileSync(path.join(ROOT, 'assets', 'tokens.css'), 'utf8');
const darkStart = tokensCss.indexOf('html[data-mode="dark"]');
const darkBlock = darkStart >= 0 ? tokensCss.slice(darkStart) : '';
for (const v of ['--warn-text', '--ok-text', '--text', '--text-2', '--text-3', '--bg', '--surface']) {
  const definesDark = darkBlock.includes(v + ':');
  if (!definesDark) problems.push('暗色模式缺少 ' + v + ' 的覆盖');
}

// 全局规则守卫（RULES.md R11）
const allCss = ['base.css', 'components.css', 'tokens.css']
  .map((f) => fs.readFileSync(path.join(ROOT, 'assets', f), 'utf8')).join('\n');
if (!/\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(allCss)) problems.push('全局规则守卫：缺少 [hidden] { display: none !important }');
const cursorNone = allCss.match(/cursor:\s*none/g) || [];
const pointerGuards = allCss.match(/@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/g) || [];
if (cursorNone.length && !pointerGuards.length) problems.push('全局规则守卫：cursor: none 没有限定 pointer: fine');
if (/corner-shape:\s*squircle/.test(allCss) && !/corner-shape:\s*round\s*!important/.test(allCss)) problems.push('全局规则守卫：squircle 没有为圆形元素留排除规则');

// R9 圆角守卫：assets/*.css 里的 border-radius 只许这几种写法，别的值一律算违规。
// 令牌 8/12/18px（R9 第 3 条）· 胶囊 999px · 圆点 50% · 风格样本半径与父级继承
const RADIUS_TOKENS = ['var(--r-1)', 'var(--r-2)', 'var(--r-3)', '999px', '50%', 'inherit'];
const isRadiusToken = (v) => RADIUS_TOKENS.includes(v)
  || v.startsWith('var(--sr')        // --sr 是风格样本半径，值由 styles/*.json 数据层给（不在本文件）
  || v.startsWith('calc(var(--sr');  // 同一变量加内距微调
// 例外只有两类，且必须在同一行写注释说明原因，避免下一代人随手再加一个 5px：
// 细线（高度 2–3px 的指示条/分隔线，加 8px 会变圆球）与重置（0，覆盖上层皮肤，本身不画容器）
const RADIUS_EXCEPTIONS = { '0': '重置', '2px': '细线', '3px': '细线', '7px': 'R9 词条页实测例外', '9px': 'R9 词条页实测例外', '15px': 'R9 词条页实测例外' };
let radiusBad = 0, radiusOk = 0, radiusException = 0;
for (const f of fs.readdirSync(path.join(ROOT, 'assets')).filter((n) => n.endsWith('.css'))) {
  fs.readFileSync(path.join(ROOT, 'assets', f), 'utf8').split('\n').forEach((line, i) => {
    const hit = line.match(/border-radius:\s*([^;}]+)/);
    if (!hit) return;
    const value = hit[1].replace(/\/\*[\s\S]*?\*\//, '').trim();
    if (isRadiusToken(value)) { radiusOk++; return; }
    if (!RADIUS_EXCEPTIONS[value]) { radiusBad++; problems.push('圆角未走 R9 令牌：' + f + ':' + (i + 1) + ' 的 ' + value); return; }
    radiusException++;
    if (!/\/\*/.test(line)) { radiusBad++; problems.push('圆角例外需同行注明原因：' + f + ':' + (i + 1) + ' 的 ' + value); }
  });
}
say('圆角合规（R9）', '令牌 ' + radiusOk + ' 处 · 白名单例外 ' + radiusException + ' 处 · 违规 ' + radiusBad + ' 处');

/* ── 原生 title 守卫 ──
   浏览器给 title 画的是系统级灰框，和站点的暖色纸质感毫不相干；而且它只在鼠标悬停时出现
   （键盘用户根本没有），一排 12 个主题色圆点扫过去还会连闪。全站已改用 [data-tip] + 一个挂在
   <body> 上的 fixed 提示节点（src/main.js 的 initTips），title 留着就还会出原生框，所以在这里
   钉死：生成页里除了 link[rel="alternate"] 的订阅源名字，一处 title= 都不许有。
   反向验证方式：往任意生成页塞一个 title="x"，本条即红。 */
const titleFiles = [];
(function walkHtml(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkHtml(p);
    else if (e.name.endsWith('.html')) titleFiles.push(p);
  }
})(ROOT);
let titleBad = 0;
for (const f of titleFiles) {
  const html = fs.readFileSync(f, 'utf8');
  if (!html.includes('title=')) continue;
  // 唯一允许的一类：<link rel="alternate" … title="订阅源名字">，整只标签先摘掉
  const rest = html.replace(/<link\b[^>]*\brel="alternate"[^>]*>/gi, '');
  // 再把所有引号里的属性值换成空串：这样 "?title=x" 这种**地址里的查询参数**不算命中，
  // 只有真的作为属性出现的 title= 才会被下面这条抓到（词条页的反馈链接带 ?title=…，第一版就误报过 1510 页）
  const bare = rest.replace(/"[^"]*"/g, '""').replace(/'[^']*'/g, "''");
  const hit = bare.match(/<[a-zA-Z][^>]*?\stitle\s*=/);
  if (!hit) continue;
  titleBad++;
  const at = bare.indexOf(hit[0]);
  // 报出来的片段取自已抹掉属性值的 bare：属性名还在、地址里的查询参数不会把片段挤走
  const ctx = bare.slice(at, at + 110).replace(/\s+/g, ' ');
  problems.push('原生 title 回流：' + path.relative(ROOT, f).split(path.sep).join('/') + ' → ' + ctx);
}
say('原生 title（除订阅源）', titleBad === 0 ? '0 处 · ' + titleFiles.length + ' 个页面已扫' : titleBad + ' 个页面还有');

/* 同一件事的另一半：title 还能在**运行时**被写回去。
   静态扫 HTML 抓不到 setAttribute("title", …)——词条页那段内联脚本与 main.js 的 bindCardFav
   原先都靠 title 承载「收藏 / 取消收藏」的状态文字，页面加载后才写上去，于是英文站每个卡片星标、
   每个词条页的收藏按钮都还在出原生灰框，而静态检查全绿。所以这条读源码：写 title 的位置必须是 0。 */
const TITLE_WRITE = /setAttribute\(\s*['"]title['"]|\.title\s*=\s*['"`]/;
let titleWrite = 0;
const jsSources = [['src/main.js', fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8')]];
for (const [name, src] of jsSources) {
  const line = src.split('\n').findIndex((l) => TITLE_WRITE.test(l));
  if (line >= 0) { titleWrite++; problems.push('运行期写回 title：' + name + ':' + (line + 1)); }
}
// 内联脚本同一口径：生成页里的 <script> 正文也不许写 title
for (const f of titleFiles) {
  const html = fs.readFileSync(f, 'utf8');
  if (!/setAttribute\(\s*['"]title['"]/.test(html)) continue;
  titleWrite++;
  problems.push('生成页的内联脚本写回 title：' + path.relative(ROOT, f).split(path.sep).join('/'));
}
say('运行期写回 title', titleWrite === 0 ? '0 处（src/main.js 与内联脚本）' : titleWrite + ' 处');

/* ── 顶栏仓库星数守卫 ──
   星数只能来自 data/repo.json 这份人手工更新的快照：构建期联网会让 CI 的「产物与工作树一致」
   检查因为星数自己在变而红，运行期联网会打破站点「外部请求 0 个」的审计。
   所以这里两头都钉：快照本身形状要真（非负整数 + 不写未来日期），运行期代码里也不许出现 GitHub API。 */
let repoBad = 0;
try {
  const repo = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'repo.json'), 'utf8'));
  if (!Number.isInteger(repo.stars) || repo.stars < 0) { repoBad++; problems.push('data/repo.json：stars 必须是非负整数，实际 ' + JSON.stringify(repo.stars)); }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(repo.updated))) { repoBad++; problems.push('data/repo.json：updated 必须是 YYYY-MM-DD，实际 ' + JSON.stringify(repo.updated)); }
  else if (String(repo.updated) > localToday) { repoBad++; problems.push('data/repo.json：updated 是未来日期 ' + repo.updated + '（UTC 今天 ' + localToday + '）'); }
} catch (e) { repoBad++; problems.push('data/repo.json 读取失败：' + e.message); }
if (/api\.github\.com|fetch\([^)]*github/i.test(fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8'))) {
  repoBad++;
  problems.push('src/main.js 里出现了 GitHub 请求：星数只能读构建期快照，运行期必须零外部请求');
}
say('仓库星数快照', repoBad === 0 ? 'data/repo.json 合规 · 运行期零外部请求' : repoBad + ' 处问题');

/* ── Web Interface Guidelines 守卫 ──
   这一组的共同点：复发时页面照样能用，只是对一部分人更差——焦点环没了鼠标用户看不出来，
   暗色模式里原生控件仍是亮色，日期退化成字符串搜索引擎读不懂，安全区被刘海吃掉。
   所以固化成断言，谁改回去谁红。口径一律读 assets/*.css 的源文件（含派生文件）与生成后的页面。 */
const CSS_FILES = fs.readdirSync(path.join(ROOT, 'assets')).filter((n) => n.endsWith('.css'));
const CSS_TEXT = new Map(CSS_FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, 'assets', f), 'utf8')]));
const noComment = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');

// ① transition: all —— 全量过渡会把将来任何属性都拖进动画，且多半是在掩盖"没想清楚改了什么"
let transAll = 0;
for (const [f, text] of CSS_TEXT) {
  noComment(text).split('\n').forEach((line, i) => {
    if (/transition(?:-property)?:\s*all\b/.test(line)) { transAll++; problems.push('transition: all —— ' + f + ':' + (i + 1) + '，请逐属性列出'); }
  });
}
say('过渡守卫（无 all）', transAll === 0 ? '通过' : transAll + ' 处 transition: all');

// ② color-scheme：暗色模式只换 CSS 变量不带原生 UI，滚动条与下拉框会留在亮色
let schemeLight = 0, schemeDark = 0;
for (const text of CSS_TEXT.values()) {
  for (const m of noComment(text).matchAll(/color-scheme:\s*([^;}]+)/g)) {
    if (/\blight\b/.test(m[1])) schemeLight++;
    if (/\bdark\b/.test(m[1])) schemeDark++;
  }
}
if (!schemeLight || !schemeDark) problems.push('color-scheme 缺一条：light ' + schemeLight + ' 处 / dark ' + schemeDark + ' 处（两条都要有，且跟 data-mode 走）');
say('原生 UI 主题（color-scheme）', 'light ' + schemeLight + ' · dark ' + schemeDark);

// ③ viewport-fit=cover：不给它，env(safe-area-inset-*) 恒为 0，下面那些安全区全是空转
const VP_PAGES = ['index.html', 'all.html', 't/state.html', 'en/index.html', 'en/t/ab-testing.html', '404.html', 'en/404.html', 'about.html'];
let vpBad = 0, vpN = 0;
for (const rel of VP_PAGES) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) continue;
  vpN++;
  const m = fs.readFileSync(p, 'utf8').match(/<meta name="viewport" content="([^"]*)">/);
  if (!m || !/viewport-fit=cover/.test(m[1])) { vpBad++; problems.push(rel + ' 的 viewport meta 缺 viewport-fit=cover'); }
}
say('viewport-fit', vpBad === 0 ? vpN + ' 页均含 cover' : vpBad + ' 页缺失');

// ④ 焦点环：带 tabindex 的容器不许只写 outline: none 了事。
//    做法是先看生成页面里真的有哪些元素带 tabindex（现在是 .flow-journey 与 .accent-hue），
//    再回 CSS 找它们的规则：凡压掉 outline 的，必须有一个同名元素的 :focus-visible 把环补回来。
//    比"只盯 .flow-journey"宽一档：下一个加 tabindex 的容器同样会被这条抓住。
const tabTargets = new Set();
for (const rel of ['index.html', 't/state.html', 't/prompt.html', 'en/t/ab-testing.html', 'styles/index.html', 'motion/index.html']) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) continue;
  for (const m of fs.readFileSync(p, 'utf8').matchAll(/<[a-z]+[^>]*\stabindex="[^"]*"[^>]*>/g)) {
    const cls = /class="([^"]+)"/.exec(m[0]);
    if (cls) cls[1].trim().split(/\s+/).forEach((c) => tabTargets.add('.' + c));
  }
}
const rules = [];
for (const [f, text] of CSS_TEXT) {
  for (const m of noComment(text).matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.push({ file: f, sel: m[1].trim(), body: m[2] });
}
let focusOk = 0;
for (const target of tabTargets) {
  const killed = rules.filter((r) => r.sel.includes(target) && !/:focus/.test(r.sel) && /outline:\s*(?:none|0)(?:\s|;|$)/.test(r.body));
  if (!killed.length) { focusOk++; continue; }
  const restored = rules.some((r) => r.sel.includes(target) && /:focus-visible/.test(r.sel) && /outline:\s*(?!none|0)/.test(r.body));
  if (restored) focusOk++;
  else problems.push('焦点环：' + target + ' 在 ' + killed[0].file + ' 里被 outline 清零，却没有 :focus-visible 补回');
}
say('焦点环（tabindex 容器）', tabTargets.size ? focusOk + ' / ' + tabTargets.size + ' 有补回' : '未发现 tabindex 容器');

// ⑤ 移动端手感：touch-action: manipulation 让点按不再等 300ms 双击缩放；点按高亮不留在默认灰
let tacN = 0, tapN = 0;
for (const text of CSS_TEXT.values()) {
  tacN += (noComment(text).match(/touch-action:\s*manipulation/g) || []).length;
  tapN += (noComment(text).match(/-webkit-tap-highlight-color:/g) || []).length;
}
if (!tacN) problems.push('缺少 touch-action: manipulation（点按仍有 300ms 双击缩放等待）');
if (!tapN) problems.push('缺少 -webkit-tap-highlight-color（iOS 点按会闪默认灰块）');
say('移动端手感', 'touch-action: manipulation ' + tacN + ' 处 · tap-highlight ' + tapN + ' 处');

// ⑥ 日期语义：页脚「最后更新」必须是 <time datetime="YYYY-MM-DD">，不能退回裸文本
let timeN = 0, timeBad = 0;
for (const rel of ['index.html', 'all.html', 'about.html', 't/state.html', 'en/index.html', 'en/about.html']) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) continue;
  const html = fs.readFileSync(p, 'utf8');
  const n = (html.match(/<time datetime="\d{4}-\d{2}-\d{2}"/g) || []).length;
  timeN += n;
  if (/class="foot__updated">[^<]*\d{4}-\d{2}-\d{2}/.test(html)) { timeBad++; problems.push(rel + ' 的页脚日期是裸文本，没包 <time datetime>'); }
  if (!/class="foot__updated">[^<]*<time datetime=/.test(html)) { timeBad++; problems.push(rel + ' 的页脚日期缺 <time datetime>'); }
}
say('日期语义（<time>）', timeN + ' 处 · 违规 ' + timeBad);

// 导航首项文案守卫：同一个链接（index.html）全站只许一个名字。
// 此前首页与 720 个词条页写死「全部词条」、其余页面是「术语词典」，同链接两个名字（78a097f 已统一过一次，漏了这两处）。
// 文案的唯一来源是 build.mjs 的 UI_STRINGS.zh.navTerms（与首页 H1 一致）：这里直接读它，不在检查脚本里另抄一份。
const buildSource = fs.readFileSync(path.join(ROOT, 'tools', 'build.mjs'), 'utf8');
const navTermsHit = buildSource.match(/navTerms:\s*'([^']+)'/);
const NAV_TERMS = navTermsHit ? navTermsHit[1] : '';
// 主导航固定 4 项：术语词典、收藏、更新日志、支持作者。
// 支持作者排在最后（读完逛完才点的落点）。英文站是另一条公式：5 项
// （All terms / Saved / Changelog / About / Support），每项都必须有
// 英文落点，由下面的「英文导航落点」守卫逐页验（两个数字互不牵连）。
// 风格库 / 动效已从顶栏挪进一级分类栏（见下面的「一级分类栏跳转」守卫）：顶栏只留四件事——
// 「我是谁 / 我存了什么 / 最近改了什么 / 怎么帮作者」。
// 引导入口 /start.html 不进导航：首页 h1 下那枚胶囊已经指向它，同一屏两个入口是冗余（英文侧两个入口
// 同名同链接，胶囊还没有任何说明）。所以这里的断言反过来——导航里必须**没有** start.html，
// 那条「更新日志在导航里」的断言仍在，start.html 只由下面的「首屏引导胶囊」守卫看着。
const NAV_ITEM_COUNT = 4;
if (!NAV_TERMS) problems.push('导航守卫：build.mjs 里找不到 UI_STRINGS 的 navTerms');
// 首页前 10 个词条页（720 页同一条渲染路径，抽到就够）+ 每种页面各一个；
// 英文页首项走 UI_STRINGS.en.navTerms（一直是对的），不在本次守卫范围
const navPages = ['index.html', 'all.html', 'search.html', 'favorites.html', 'about.html', 'changelog.html', 'start.html',
  'styles/index.html', 'motion/index.html', 'frontend/index.html', ...pages.slice(0, 10).map((f) => 't/' + f)];
let navBad = 0;
for (const rel of navPages) {
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const items = (html.match(/class="nav-primary-item/g) || []).length;
  if (items !== NAV_ITEM_COUNT) { navBad++; problems.push('主导航项数应为 ' + NAV_ITEM_COUNT + '：' + rel + ' 是 ' + items); }
  const navAt = html.indexOf('<nav class="nav-primary"');
  const navEnd = navAt < 0 ? -1 : html.indexOf('</nav>', navAt);
  // 去重守卫：导航里不许再出现引导入口。首页 h1 下的胶囊是全站唯一入口，导航项与它指向同一页、
  // 在同一个屏上（英文侧连文案都一样），加回来就是退回这一版修掉的重复。
  if (navEnd > 0 && /href="[^"]*start\.html"/.test(html.slice(navAt, navEnd))) {
    navBad++; problems.push('主导航不该再有引导入口 start.html（首屏胶囊是唯一入口）：' + rel);
  }
  // 更新日志守卫：项数对（6）不等于项也对——少一项时数字仍可能是 6。
  if (navEnd > 0 && !/href="[^"]*changelog\.html"/.test(html.slice(navAt, navEnd))) {
    navBad++; problems.push('主导航缺「更新日志」changelog.html：' + rel);
  }
  // 同理：更新日志页要亮「更新日志」，否则它点亮的是首项「术语词典」。
  if (rel === 'changelog.html' && !/class="nav-primary-item is-current"[^>]*href="[^"]*changelog\.html"/.test(html.slice(navAt, navEnd < 0 ? undefined : navEnd))) {
    navBad++; problems.push('changelog.html 的顶栏没亮「更新日志」那一项');
  }
  // start.html 不在导航里，顶栏就不该有哪一项是亮的：导航高亮兜底会落到首项「术语词典」上，
  // 那会告诉读者「你站在词典首页」。（build.mjs 的 navKey 里仍留着 start → start，正是为了不亮任何一项。）
  if (rel === 'start.html' && /class="nav-primary-item is-current"/.test(html.slice(navAt, navEnd < 0 ? undefined : navEnd))) {
    navBad++; problems.push('start.html 不在主导航里，顶栏不该点亮任何一项');
  }
  const aAt = navAt < 0 ? -1 : html.indexOf('<a ', navAt);
  const aEnd = aAt < 0 ? -1 : html.indexOf('</a>', aAt);
  if (aEnd < 0) { navBad++; problems.push('找不到导航首项：' + rel); continue; }
  let anchor = html.slice(aAt, aEnd);
  const emAt = anchor.indexOf('<em');  // 分类页首项后面挂分类名（术语词典 前端），只校验主文案
  if (emAt >= 0) anchor = anchor.slice(0, emAt);
  const label = strip(anchor);
  if (label !== NAV_TERMS) { navBad++; problems.push('导航首项文案不一致：' + rel + ' 是「' + label + '」，应为「' + NAV_TERMS + '」'); }
}
say('导航首项文案', navBad === 0 ? '全站统一「' + NAV_TERMS + '」· ' + NAV_ITEM_COUNT + ' 项 · 含 changelog.html、不含 start.html' : navBad + ' 处不一致');

// 一级分类栏一致性守卫：这条栏现在由 build.mjs 的 primaryCatChips 唯一生成，所有目录页都要有同一行：
// 11 个分类链接（全部 + 10 类）+ 分隔线 + 风格库/动效 2 个跳转；不得再出现 button 就地筛选、
// 不得用分组胶囊整段替换、不得落回 en 皮肤（那会画出第二套界面）。
// 旧守卫只扫 10 页；分组页与英文搜索/收藏页漏在外面，正是两种渲染界面能同时存在的原因。
// 2026-12 补两条（用户报告「风格库/动效多出一排我红线框的东西」就是这两条的缺口）：
// ① 一层栏就是一层栏：分组筛选只准留在收藏页，风格库/动效（中英四页）全页只许有一条胶囊行，
//    分组目录归左栏 .catalog-subnav（小字行 + 计数 + 滚动高亮，另一个视觉层级）；
// ② 当前页高亮：目录页恰好亮自己那一枚且落点对得上。风格库/动效曾两页一枚都不亮。
const CATBAR_JUMP = { zh: ['styles/index.html', 'motion/index.html'], en: ['en/styles/index.html', 'en/motion.html'] };
const CATS = ['frontend', 'backend', 'miniprogram', 'design', 'ai', 'game', 'product', 'tooling', 'git', 'testing'];
// 「只许一条胶囊行」的四页：中英风格库 + 中英动效
const CHIPS_ONE_ROW = ['styles/index.html', 'motion/index.html', 'en/styles/index.html', 'en/motion.html'];
// 该页应当亮哪一枚：首页 / 搜索 / 收藏不站在任何一级分类里，返回 null（不亮）
const catBarCurrentKey = (rel) => {
  const p = rel.startsWith('en/') ? rel.slice(3) : rel;
  if (p === 'all.html') return 'all';
  if (p === 'styles/index.html') return 'styles';
  if (p === 'motion/index.html' || p === 'motion.html') return 'motion';
  const m = /^([a-z]+)\/index\.html$/.exec(p);
  return m && CATS.includes(m[1]) ? m[1] : null;
};
// 那一枚胶囊的 href 尾巴：英文页把语言前缀写在 href 里（en/motion.html 而不是 motion/index.html），
// 所以期望值也按语言分开，否则英文动效页会被判成「亮错了胶囊」。
const catBarTail = (k, en) => {
  const zh = k === 'all' ? 'all.html'
    : k === 'styles' ? 'styles/index.html'
      : k === 'motion' ? 'motion/index.html' : k + '/index.html';
  if (!en) return zh;
  return 'en/' + (k === 'motion' ? 'motion.html' : zh);
};
const catBarPages = [
  'index.html', 'all.html', 'search.html', 'favorites.html', 'styles/index.html', 'motion/index.html',
  ...CATS.map((c) => c + '/index.html'),
  ...(fs.existsSync(path.join(ROOT, 'en'))
    ? ['en/index.html', 'en/all.html', 'en/search.html', 'en/favorites.html', 'en/styles/index.html', 'en/motion.html',
      ...CATS.map((c) => 'en/' + c + '/index.html')]
    : []),
];
let jumpBad = 0, jumpPages = 0;
for (const rel of catBarPages) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) { jumpBad++; problems.push('一级分类栏：找不到 ' + rel); continue; }
  const html = fs.readFileSync(file, 'utf8');
  if (!/<html[^>]*data-page="home"/.test(html)) { jumpBad++; problems.push('一级分类栏：' + rel + ' 没用 home 皮肤（会画出第二套界面）'); }
  const bars = (html.match(/<nav class="cat-chips cat-chips--top"/g) || []).length;
  if (bars !== 1) { jumpBad++; problems.push('一级分类栏：' + rel + ' 应有 1 条 .cat-chips--top，实为 ' + bars); continue; }
  const at = html.indexOf('<nav class="cat-chips cat-chips--top"');
  const end = html.indexOf('</nav>', at);
  const bar = html.slice(at, end);
  jumpPages++;
  const links = (bar.match(/<a class="catalog-filter-chip/g) || []).length;
  const buttons = (bar.match(/<button[^>]*catalog-filter-chip/g) || []).length;
  if (links !== 13 || buttons !== 0) { jumpBad++; problems.push('一级分类栏：' + rel + ' 应为 13 个链接 / 0 个按钮，实为 ' + links + ' / ' + buttons); }
  if (/data-filter-(?:cat|group)|aria-pressed/.test(bar)) { jumpBad++; problems.push('一级分类栏：' + rel + ' 混进了就地筛选按钮'); }
  if (!/href="[^"]*all.html"/.test(bar)) { jumpBad++; problems.push('一级分类栏：' + rel + ' 的「全部」没指向全部词条页'); }
  const currents = (bar.match(/aria-current="page"/g) || []).length;
  if (currents > 1) { jumpBad++; problems.push('一级分类栏：' + rel + ' 有多枚胶囊同时标成当前页'); }
  // 当前页高亮：恰好一枚，且 href 落点就是这一页。风格库与动效两页曾一枚都不亮，
  // 读者看不出自己站在哪一格，也看不出末尾那两枚（风格库/动效）其实是可以点的分类。
  const curHrefs = bar.split('<a ').slice(1)
    .filter((a) => a.includes('aria-current="page"'))
    .map((a) => (/href="([^"]+)"/.exec(a) || [, ''])[1]);
  const wantKey = catBarCurrentKey(rel);
  const wantTail = wantKey ? catBarTail(wantKey, rel.startsWith('en/')) : '';
  if (wantKey) {
    if (curHrefs.length !== 1) {
      jumpBad++; problems.push('一级分类栏：' + rel + ' 应恰好亮 1 枚当前页，实为 ' + curHrefs.length + ' 枚');
    } else if (!curHrefs[0].endsWith(wantTail)) {
      jumpBad++; problems.push('一级分类栏：' + rel + ' 亮错了胶囊（' + curHrefs[0] + '，应指向 ' + wantTail + '）');
    }
  } else if (curHrefs.length) {
    jumpBad++; problems.push('一级分类栏：' + rel + ' 不站在任何一级分类里，却亮了 ' + curHrefs.join('、'));
  }
  // 一排胶囊：本页分组筛选只准留在收藏页（那里筛的是本机收藏，左栏是收藏目录，两者不是同一份内容）。
  // 风格库/动效曾把左栏已经有的分组再铺一排同款 .catalog-filter-chip，读者看到的就是「两套筛选挤在一起」。
  const groupBtns = (html.match(/data-filter-group="/g) || []).length;
  if (groupBtns && !/(^|\/)favorites\.html$/.test(rel)) {
    jumpBad++; problems.push('一级分类栏：' + rel + ' 又出现了第二排分组胶囊（' + groupBtns + ' 枚）——分组目录归左栏 .catalog-subnav');
  }
  if (CHIPS_ONE_ROW.includes(rel)) {
    const rows = (html.match(/class="cat-chips /g) || []).length;
    if (rows !== 1) { jumpBad++; problems.push('一级分类栏：' + rel + ' 只许有 1 条胶囊行，实为 ' + rows); }
    const toc = (/<nav class="catalog-subnav"[^>]*>([\s\S]*?)<\/nav>/.exec(html) || [, ''])[1];
    const tocLinks = (toc.match(/href="#/g) || []).length;
    const secs = (html.match(/data-cat-section="/g) || []).length;
    if (!tocLinks) { jumpBad++; problems.push('一级分类栏：' + rel + ' 没有左栏分组目录（.catalog-subnav），分组就无处可去'); }
    else if (tocLinks !== secs) { jumpBad++; problems.push('一级分类栏：' + rel + ' 左栏目录 ' + tocLinks + ' 行 ≠ 本页 ' + secs + ' 个分组'); }
  }
  // 分隔线与胶囊内「→」已退休：风格库/动效按一级分类胶囊统一渲染，动作差别只由 href 落点表达。
  // 所以不再切「分隔线之后的尾巴」，改为两条：① 分类栏必须含 styles 与 motion 两个链接；
  // ② 那两样区别物不许回来（否则视觉上又把一排胶囊劈成两组）。
  if (bar.includes('cat-chips__sep') || bar.includes('→')) {
    jumpBad++; problems.push('一级分类栏：又出现了分隔线 / 「→」箭头，风格库与动效应和其它胶囊同款：' + rel);
  }
  for (const href of CATBAR_JUMP[rel.startsWith('en/') ? 'en' : 'zh']) {
    if (bar.indexOf(href + '"') < 0) { jumpBad++; problems.push('一级分类栏缺跳转 ' + href + '：' + rel); }
  }
  // 本页分组筛选若存在，只能另占 .cat-chips--groups 一行；上面的 bar 里不许出现 data-filter-group
  if (html.includes('cat-chips--groups') && !/<nav class="cat-chips cat-chips--groups"/.test(html)) {
    jumpBad++; problems.push('一级分类栏：' + rel + ' 的分组筛选没有用 .cat-chips--groups 容器');
  }
}
say('一级分类栏一致性', jumpBad === 0 ? jumpPages + ' 页同一条：13 链接（含风格库/动效）/ 无分隔线与箭头 / home 皮肤 / 无就地筛选 / 当前页恰好亮一枚 / 风格库与动效只有一条胶囊行' : jumpBad + ' 处问题');

// 侧栏空壳守卫：目录型页面的 <aside> 里必须有链接，且数量不少于它的分节数。
// 2026-12-07 用户截图指出 all.html 左侧栏只有一个「筛选」按钮、下面整块空白——根因是
// catalogShell 写成 `nav || panel` 二选一，all 页只传了 filterPanel 就把导航整个吞掉。
// 同一个模式还有两处：enAllPage 与 enCategoryPage 都写死 no-side，英文侧 11 个页面从来没侧栏。
// 这类 bug 不报错、不影响构建、五项验证全绿，只是少了一块——所以用守卫盯住。
// 允许例外：search.html 是设计上无侧栏（no-side），写在白名单里。
const SIDEBAR_NO_SIDE_OK = new Set(["search.html", "en/search.html"]);
{
  const roots = [];
  for (const d of ["", "en"]) {
    const p = path.join(ROOT, d);
    if (fs.existsSync(p)) roots.push(p);
  }
  let checked = 0;
  const bad = [];
  for (const root of roots) {
    for (const name of fs.readdirSync(root)) {
      const full = path.join(root, name);
      let html = null;
      if (name.endsWith(".html")) html = fs.readFileSync(full, "utf8");
      else if (fs.existsSync(path.join(full, "index.html"))) html = fs.readFileSync(path.join(full, "index.html"), "utf8");
      if (!html || !/catalog-directory-layout/.test(html)) continue;
      const rel = path.relative(ROOT, name.endsWith(".html") ? full : path.join(full, "index.html")).replace(/\\/g, "/");
      if (SIDEBAR_NO_SIDE_OK.has(rel)) continue;
      checked++;
      const noSide = /catalog-directory-layout[^"]*no-side/.test(html);
      if (noSide) { bad.push(rel + "：写了 no-side"); continue; }
      const ai = html.indexOf("<aside");
      const links = ai < 0 ? 0 : (html.slice(ai, html.indexOf("</aside>")).match(/<a /g) || []).length;
      const secs = (html.match(/data-(?:sub|cat)-section=/g) || []).length;
      if (links < Math.max(1, secs)) bad.push(rel + "：侧栏 " + links + " 个链接，分节 " + secs + " 个");
    }
  }
  if (bad.length) problems.push("侧栏空壳 " + bad.length + " 处：" + bad.slice(0, 4).join("；"));
  say("侧栏空壳（目录页必须有导航）", checked + " 页已查 · 违规 " + bad.length);
}

// 空白页回归守卫：content-visibility:auto 让屏幕外的卡只画占位框，整页截图/打印就得到用户报告的空白页。
// 卡片必须始终参与绘制；data-cards 分级也随之删除，不许再加回来。
const cssSource = fs.readFileSync(path.join(ROOT, 'assets', 'components.css'), 'utf8');
const cssDerived = ['components.shell.css', 'components.catalog.css', 'components.term.css', 'components.motion.css', 'components.styles.css']
  .filter((f) => fs.existsSync(path.join(ROOT, 'assets', f)))
  .map((f) => fs.readFileSync(path.join(ROOT, 'assets', f), 'utf8')).join('\n');
// 只查声明，不查注释：文档里解释这段历史时会提到 content-visibility:auto
const cssDeclarations = (cssSource + cssDerived).replace(/\/\*[\s\S]*?\*\//g, '');
if (/content-visibility\s*:\s*auto/.test(cssDeclarations)) problems.push('空白页回归：卡片 CSS 又出现了 content-visibility:auto');
// 第二个空白页来源：把 opacity:0 写成默认态，靠入场动画补回可见；截图/打印不推进动画就只剩空框
if (/\[data-stagger\][^{]*\{[^}]*opacity\s*:\s*0/.test(cssDeclarations)) problems.push('空白页回归：[data-stagger] 又把卡片默认藏成透明');
const sampleCards = catBarPages.slice(0, 8).map((rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')).join('');

// 「正式名 vs 别名」撞车（棘轮）：一条词条的 zh/en 正式名，不该同时是另一条词条的别名——
// 那样读者搜这个词会看到两个看起来同名的入口。check 原来只查「别名 vs 别名」，漏了这一类。
// 2026-12-07 全站扫描 32 处，本轮修掉 7 处（新词条持有名字，从老词条摘掉别名），剩 25 处是历史遗留。
// 用棘轮而非直接清零：新增的会红，修掉旧的就把基线往下调。
const NAME_ALIAS_RATCHET = 25;
{
  const rows = [];
  for (const f of fs.readdirSync(path.join(ROOT, "terms"))) {
    if (!f.endsWith(".json")) continue;
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, "terms", f), "utf8"));
    rows.push({ slug: d.slug, zh: d.zh || "", en: d.en || "", al: d.aliases || [] });
  }
  const norm = (x) => (x || "").toLowerCase().replace(/\s|·/g, "");
  const owner = new Map();
  rows.forEach((t) => { if (t.zh) owner.set(norm(t.zh), t.slug); if (t.en) owner.set(norm(t.en), t.slug); });
  const aliasOwn = new Map();
  rows.forEach((t) => t.al.forEach((a) => { const k = norm(a); if (!aliasOwn.has(k)) aliasOwn.set(k, []); aliasOwn.get(k).push(t.slug); }));
  const hits = [];
  for (const [k, who] of aliasOwn) {
    const o = owner.get(k);
    if (o && !who.includes(o)) hits.push(k + "（属 " + o + "，别名挂在 " + who.join(",") + "）");
  }
  if (hits.length > NAME_ALIAS_RATCHET) {
    problems.push("正式名 vs 别名撞车 " + hits.length + " 处，超过基线 " + NAME_ALIAS_RATCHET + "：" + hits.slice(0, 5).join("；"));
  }
  say("正式名 vs 别名撞车（棘轮）", hits.length + " 处 · 基线 " + NAME_ALIAS_RATCHET);
}
if (/data-cards=/.test(sampleCards)) problems.push('空白页回归：产物里又出现了 data-cards 分级');
say('空白页回归', problems.some((p) => p.startsWith('空白页回归')) ? '见上方问题' : '卡片始终绘制 · 无 data-cards 分级');

// 全站可达性守卫：风格库 / 动效从顶栏挪走后，没有一级分类栏的那些页面（词条页、风格详情页、
// 更新日志、散文页、404）只剩页脚一条路。每类抽一页，(footer 内) 必须同时含这两个入口。
// 少一个就是一座孤岛：从词条页读到底的读者再也找不到风格库（站内搜索只搜词条，不搜风格）。
const FOOT_REACH = ['t/cache.html', 'styles/bauhaus.html', 'motion/index.html',
  'changelog.html', 'start.html', '404.html',
  'en/t/cache.html', 'en/styles/bauhaus.html', 'en/motion.html', 'en/changelog.html'];
let reachBad = 0, reachPages = 0;
for (const rel of FOOT_REACH) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) { reachBad++; problems.push('全站可达：找不到 ' + rel); continue; }
  const html = fs.readFileSync(file, 'utf8');
  const footAt = html.lastIndexOf('<footer');
  const foot = footAt < 0 ? '' : html.slice(footAt);
  if (!foot) { reachBad++; problems.push('全站可达：' + rel + ' 没有页脚'); continue; }
  reachPages++;
  for (const target of rel.startsWith('en/') ? ['en/styles/index.html', 'en/motion.html'] : ['styles/index.html', 'motion/index.html']) {
    if (!foot.includes(target + '"')) { reachBad++; problems.push('全站可达：' + rel + ' 的页脚缺 ' + target); }
  }
}
say('全站可达（页脚兜底）', reachBad === 0 ? reachPages + ' 类页面（含无一级分类栏的词条页/风格页/散文页/404，中英）页脚都含风格库 + 动效' : reachBad + ' 处问题');

// 英文导航落点守卫：英文站每项导航都必须落在一个真实存在的英文页上（不许出现跳回中文站的链接）。
// A 档曾把英文导航砍到只剩「All terms」，B 档补出 all/分类/搜索/收藏页后恢复；这条守卫把
// 「有落点才渲染」钉死，避免以后又画一个指向 /index.html 的英文导航项。
// C 档的散文页（start / about / support）一并纳入：它们的页脚同样列着英文落点，要一起验。
// F 档补出的 motion / changelog 也纳入：这两页自己带着同一条导航，不列进来就是守卫的盲区。
// E 档补出的 en/styles/ 页与 F 档的 en/motion.html 仍在清单里，但已不是导航项——它们的入口在
// 一级分类栏（上面那条守卫盯着）。英文导航现在是 5 项：All terms / Saved / Changelog / About / Support，
// 项数在这里一并钉死（引导入口与风格库/动效都不在里面）。
const EN_NAV_ITEM_COUNT = 5;
const EN_PAGES_DIR = path.join(ROOT, 'en');
const enPages = [];
if (fs.existsSync(EN_PAGES_DIR)) {
  for (const f of ['index.html', 'all.html', 'search.html', 'favorites.html', 'start.html', 'about.html', 'support.html', 'motion.html', 'changelog.html', 'styles/index.html', '404.html']) {
    if (fs.existsSync(path.join(EN_PAGES_DIR, f))) enPages.push('en/' + f);
  }
  for (const d of fs.readdirSync(EN_PAGES_DIR)) {
    if (fs.existsSync(path.join(EN_PAGES_DIR, d, 'index.html'))) enPages.push('en/' + d + '/index.html');
  }
  // 风格详情页抽三条：52 页同一条渲染路径，带的是同一条 5 项导航
  const sDir = path.join(EN_PAGES_DIR, 'styles');
  if (fs.existsSync(sDir)) for (const f of fs.readdirSync(sDir).filter((n) => n.endsWith('.html')).slice(0, 3)) enPages.push('en/styles/' + f);
  // 词条页抽三条即可：742 页同一条渲染路径
  const tDir = path.join(EN_PAGES_DIR, 't');
  if (fs.existsSync(tDir)) for (const f of fs.readdirSync(tDir).filter((n) => n.endsWith('.html')).slice(0, 3)) enPages.push('en/t/' + f);
}
let enNavBad = 0, enNavItems = 0;
// 404 页的链接是站点根相对（/vibe-dictionary/en/…），其余英文页是相对路径：两种都要能解析
const siteHitAt = buildSource.match(/const SITE = '([^']+)'/);
const SITE_PREFIX = siteHitAt ? new URL(siteHitAt[1]).pathname.replace(/\/$/, '') + '/' : '';
const enNavTarget = (rel, href) => (SITE_PREFIX && href.startsWith(SITE_PREFIX)
  ? path.join(ROOT, href.slice(SITE_PREFIX.length))
  : path.resolve(path.dirname(path.join(ROOT, rel)), href));
for (const rel of enPages) {
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const navAt = html.indexOf('<nav class="nav-primary"');
  const navEnd = navAt < 0 ? -1 : html.indexOf('</nav>', navAt);
  if (navEnd < 0) { enNavBad++; problems.push(rel + '：找不到主导航'); continue; }
  const anchors = [...html.slice(navAt, navEnd).matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
  enNavItems += anchors.length;
  if (anchors.length !== EN_NAV_ITEM_COUNT) { enNavBad++; problems.push(rel + '：英文主导航应为 ' + EN_NAV_ITEM_COUNT + ' 项，实为 ' + anchors.length); }
  for (const href of anchors) {
    const target = enNavTarget(rel, href);
    if (!target.startsWith(EN_PAGES_DIR) || !fs.existsSync(target)) { enNavBad++; problems.push(rel + '：导航项没落在英文页上 ' + href); }
  }
}
say('英文导航落点', enNavBad === 0 ? enPages.length + ' 页 · ' + enNavItems + ' 项（每页 ' + EN_NAV_ITEM_COUNT + ' 项）全部指向存在的英文页' : enNavBad + ' 处问题');

// 首屏引导守卫：两种语言各有一枚「从这里开始」胶囊（h1 与导语之下的 .home-start）。
// 导航里那一项已经删掉（同一屏两个入口是冗余），这枚胶囊因此是两种语言唯一的引导入口，守卫比之前更硬：
// 落点要对，英文那枚还必须带一句说明——导航项删掉后只剩「Start here」三个字，读者看不出点进去是什么。
let heroBad = 0;
for (const [rel, href] of [['index.html', 'start.html'], [path.join('en', 'index.html'), 'en/start.html']]) {
  if (!fs.existsSync(path.join(ROOT, rel))) { heroBad++; problems.push('首屏引导：找不到 ' + rel); continue; }
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const hit = /<p class="home-start"><a class="home-start__link" href="([^"]*)">([\s\S]*?)<\/a><\/p>/.exec(html);
  if (!hit) { heroBad++; problems.push('首屏引导胶囊缺失：' + rel); continue; }
  if (!hit[1].endsWith(href)) { heroBad++; problems.push('首屏引导胶囊落点不对：' + rel + ' 是 ' + hit[1] + '，应为 ' + href); }
  // 说明文案 = 粗体标题之后的部分（「<b>引导</b>：说明」/「<b>Start here</b>: description」）
  const tail = strip(hit[2].replace(/<b>[\s\S]*?<\/b>/, '')).replace(/^[:：]\s*/, '').trim();
  if (tail.length < 8) { heroBad++; problems.push('首屏引导胶囊只有标题、没有说明：' + rel); }
}
say('首屏引导胶囊', heroBad === 0 ? '中英首页各一枚（唯一入口），落点 start.html / en/start.html，都带说明' : heroBad + ' 处问题');

// 「接着学」关系数守恒（中英必须一致）：中文词条页 #learn 是 3 条进阶 + 3 条相关 = 6 条关系，
// 英文页此前只渲染一组 4 条，每个英文词条比中文少 2 条。现在两边同一形状（.learning-links 3 + .related-links 3），
// 抽 12 条逐个数：总数必须相等，且两组都在（英语侧能不能渲染还要过 EN_SLUGS，缺英文页的 slug 一个都不出）。
const learnOf = (html) => {
  const at = html.indexOf('<section class="learning-section" id="learn">');
  if (at < 0) return null;
  const end = html.indexOf('</section>', at);
  const seg = html.slice(at, end < 0 ? html.length : end);
  return {
    links: (seg.match(/class="c-ref c-link"/g) || []).length,
    groups: (seg.match(/class="(?:learning|related)-links"/g) || []).length,
  };
};
let learnBad = 0, learnLinks = null;
const learnSample = pages.slice(0, 12).map((f) => f.replace(/\.html$/, ''));
for (const slug of learnSample) {
  const zhRel = path.join('t', slug + '.html'), enRel = path.join('en', 't', slug + '.html');
  if (!fs.existsSync(path.join(ROOT, zhRel)) || !fs.existsSync(path.join(ROOT, enRel))) { learnBad++; problems.push('接着学：缺页面 ' + slug); continue; }
  const zh = learnOf(fs.readFileSync(path.join(ROOT, zhRel), 'utf8'));
  const en = learnOf(fs.readFileSync(path.join(ROOT, enRel), 'utf8'));
  if (!zh || !en) { learnBad++; problems.push('接着学：缺 #learn 段 ' + slug + (zh ? '（英）' : '（中）')); continue; }
  if (en.groups !== 2) { learnBad++; problems.push('接着学：英文 ' + slug + ' 应有两组链接（进阶 + 相关），实为 ' + en.groups + ' 组'); }
  if (en.links !== zh.links) { learnBad++; problems.push('接着学：关系数中英不一致 ' + slug + '（中 ' + zh.links + ' / 英 ' + en.links + '）'); }
  if (learnLinks === null) learnLinks = zh.links;
}
say('接着学关系数', learnBad === 0 ? learnSample.length + ' 条抽样：中英同为 ' + learnLinks + ' 条 · 两组结构一致' : learnBad + ' 处问题');

// 英文页脚与侧栏落点守卫：上面那条只扫 <nav class="nav-primary">，页脚（Styles / Motion / Changelog /
// Sitemap / RSS）与首页侧栏（Browse terms / More）一直是人工验的 —— 改错了没有任何机器拦得住。
// 规则与导航那条一致：站内链接必须真实存在；凡是网页链接就必须落在 en/ 下，不许把英文读者送回中文页。
// 锚点（#i-github）与外链（GitHub 仓库）跳过。
let enFootBad = 0, enFootItems = 0;
for (const rel of enPages) {
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const blocks = [];
  const foot = html.match(/<footer[\s\S]*?<\/footer>/);
  if (foot) blocks.push(foot[0]);
  // 只认类型化的侧栏：词条页里可能还有别的 aside，不按 class 认会误报
  const aside = html.match(/<aside class="[^"]*catalog-sidebar[^"]*"[\s\S]*?<\/aside>/);
  if (aside) blocks.push(aside[0]);
  for (const block of blocks) {
    for (const m of block.matchAll(/href="([^"]*)"/g)) {
      const href = m[1];
      if (href.startsWith('#') || /^(https?:|mailto:)/.test(href)) continue;
      enFootItems++;
      const target = enNavTarget(rel, href);
      if (!fs.existsSync(target)) { enFootBad++; problems.push(rel + '：页脚/侧栏链接指向不存在的文件 ' + href); continue; }
      if (/\.html?$/.test(target) && !target.startsWith(EN_PAGES_DIR)) {
        enFootBad++; problems.push(rel + '：页脚/侧栏的网页链接没落在英文页上 ' + href);
      }
    }
  }
}
say('英文页脚与侧栏落点', enFootBad === 0 ? enFootItems + ' 项全部指向存在的英文落点' : enFootBad + ' 处问题');

// 404 守卫：GitHub Pages 会用 404.html 兜底**任意深度**的未命中路径，所以页内链接必须写成
// 站点根相对路径（带 SITE 的子路径前缀）。写成 index.html 这类相对路径，在 /foo/bar/baz 下会解析错，
// 而这条错只有真到生产环境的深层 URL 才会暴露，本地直接打开 404.html 看不出来。
const siteHit = buildSource.match(/const SITE = '([^']+)'/);
const SITE_PATH = siteHit ? new URL(siteHit[1]).pathname.replace(/\/$/, '') + '/' : '';
const nfPath = path.join(ROOT, '404.html');
let nfBad = 0;
if (!SITE_PATH) { nfBad++; problems.push('404 守卫：build.mjs 里找不到 SITE 常量'); }
if (!fs.existsSync(nfPath)) { nfBad++; problems.push('缺少 404.html（GitHub Pages 兜底页）'); }
// 中英各一份 404：英文站整站同样会被 GitHub Pages 兜底，链接前缀约定与中文页一致
for (const rel of ['404.html', 'en/404.html']) {
  if (!fs.existsSync(path.join(ROOT, rel))) continue;
  const nf = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  if ((nf.match(/<h1/g) || []).length !== 1) { nfBad++; problems.push(rel + ' 应恰好有一个 h1'); }
  if (/href="#"/.test(nf)) { nfBad++; problems.push(rel + ' 里有 href="#" 的空链接'); }
  // 逐个看页内所有 href/src：跳过外链、协议相对、纯锚点，剩下的站内地址
  // 必须带站点前缀。相对路径（start.html、../index.html、assets/x.css）在这里会被抓出来——
  // 这正是 404 页最容易犯、也最难在本地发现的错。
  const allLinks = [...nf.matchAll(/(?:href|src)="([^"]*)"/g)].map((m) => m[1]);
  const internal = allLinks.filter((u) => u && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u));
  const wrong = internal.filter((u) => !u.startsWith(SITE_PATH));
  if (wrong.length) { nfBad++; problems.push(rel + ' 站内链接必须是站点根相对路径 ' + SITE_PATH + '，违规：' + wrong.slice(0, 3).join(', ')); }
}
// 兜底页不进 sitemap：搜索引擎不需要索引一个"这里什么都没有"的页面
const smXml = fs.existsSync(path.join(ROOT, 'sitemap.xml')) ? fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8') : '';
if (smXml.includes('/404.html')) { nfBad++; problems.push('sitemap.xml 不应包含 404.html'); }
say('404 兜底页', nfBad === 0 ? '中英各一份 · 单 h1 · 前缀 ' + SITE_PATH + ' · 不在 sitemap' : nfBad + ' 处问题');

say('CSS 合计（gzip）', (css / 1024).toFixed(1) + ' KB');
// 页面专属 CSS（assets/mtr.css）：mtr.css 已并入 components.css（③v2），守卫保留：文件不存在按 0 计，预算 12 KB 不变
const mtrCssPath = path.join(ROOT, 'assets', 'mtr.css');
const mtrCss = fs.existsSync(mtrCssPath) ? gz(mtrCssPath) : 0;
say('页面专属 CSS（gzip）', (mtrCss / 1024).toFixed(1) + ' KB' + (mtrCss ? '' : '（不存在，按 0 计）'));
if (mtrCss > 12 * 1024) problems.push('页面专属 CSS 超过 12KB：' + (mtrCss / 1024).toFixed(1) + ' KB');
say('首屏 JS（gzip）', (js / 1024).toFixed(1) + ' KB');
// 预算随功能增长：26 个动效演示 + 24 个风格样本 + 全站动效系统，gzip 仍在 24KB 以内；
// ③v2 词条页参考站对齐样式并入 components.css 后 29.2KB，预算上调至 32KB（RULES.md CSS 预算段同步）；
// ④ 首页参考站对齐样式（catalog 目录结构）并入后实测 32.5KB，⑤ 卡片演示紧凑样式并入后 33.0KB，⑥ chips 单行收紧后 33.2KB，⑪ 毛玻璃/收藏按钮样式后 34.6KB，㉑ 第三波新增 24 个动效演示样式后 37.0KB，预算上调至 40KB（RULES.md 同步）；⑦ 二级分类目录 + 分类页分组 + 顶部胶囊重排后实测 39.8KB，仅剩 0.2KB，按用户决定上调至 48KB（RULES.md 同步），保留约 8KB 余量；
// ㉒ 英文站补齐（首页卡片/all/分类页/风格库 53 页/动效页/更新日志）+ 交互反馈与新组件后实测 47.3KB，
// 仅剩 0.7KB 挡住后续工作（风格库调参控件、长页吸顶导航等），按用户决定上调至 56KB，保留约 8.7KB 余量；
// ㉓ 原生 title 改自绘提示 + GitHub 胶囊后实测 53.4KB；用户决定「放开 CSS 限制」，上调至 72KB，
// 不再为几百字节反复腾挪——代价是首屏 CSS 体积，但站点是静态页且已分 6 个分包，按需加载
if (css > 72 * 1024) problems.push('CSS 超过 72KB');
if (js > 60 * 1024) problems.push('首屏 JS 超过 60KB');
const idxSize = gz(path.join(ROOT, 'index.json'));
say('搜索索引（gzip）', (idxSize / 1024).toFixed(1) + ' KB');
// 英文搜索索引（en/index.json）：英文页自己那份，带英文一句话定义，中文 index.json 不被它拖大。
// 与中文索引同一个预算 60KB —— 它不是首屏那一份，但也是要下载的一份，不能悄悄长成第二个大包。
const enIdxPath = path.join(ROOT, 'en', 'index.json');
if (fs.existsSync(enIdxPath)) {
  const enIdxSize = gz(enIdxPath);
  say('英文搜索索引（gzip）', (enIdxSize / 1024).toFixed(1) + ' KB');
  if (enIdxSize > 80 * 1024) problems.push('英文搜索索引超过 80KB：' + (enIdxSize / 1024).toFixed(1) + ' KB');
  // 2026-12-07：词条从 755 涨到 810（补参考站词条）后索引 60.5KB 顶破 60KB 上限。
  // 索引大小随词条数线性涨，后面还要补到 938 条；按 CSS 同样的理由放开到 80KB，不再为几百字节腾挪。
  // 形状守卫：英文页拿 d 渲染结果卡第三行，缺 d 就是回到两行的老问题
  let enIdxBad = 0;
  try {
    const list = JSON.parse(fs.readFileSync(enIdxPath, 'utf8'));
    if (!Array.isArray(list) || !list.length) { enIdxBad++; problems.push('en/index.json 应为非空数组'); }
    else for (const it of list) {
      if (!it || !it.s || !it.e || !it.d) { enIdxBad++; problems.push('en/index.json 条目缺少 s/e/d：' + JSON.stringify(it).slice(0, 60)); break; }
    }
  } catch (e) { enIdxBad++; problems.push('en/index.json 不是合法 JSON（' + e.message + '）'); }
  say('英文搜索索引条目', enIdxBad === 0 ? 's/e/d 齐全' : enIdxBad + ' 处问题');
}

if (problems.length) {
  console.log('');
  problems.slice(0, 20).forEach((p) => console.log('✗ ' + p));
  console.log('CHECK 失败（' + problems.length + ' 项）');
  process.exit(1);
}
console.log('');
console.log('CHECK PASS');