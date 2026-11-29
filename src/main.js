/* src/main.js — 交互层：复制提示词 / 步进演示 / 自测题。
   约束：所有正文都在静态 HTML 里，这个文件只负责切换与反馈，断网也能用。 */

function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('is-on'), 1500);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}

function initCopy() {
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.getAttribute('data-copy');
      const src = document.querySelector('[data-copy-src="' + key + '"]');
      if (!src) return;
      const text = src.textContent.trim();
      if (!text) { toast('这段提示词是空的'); return; }
      const ok = await copyText(text);
      if (!ok) { toast('浏览器拒绝写入剪贴板，请手动选中复制'); return; }
      btn.textContent = '已复制';
      btn.classList.add('is-copied');
      toast('已复制 ' + text.length + ' 字');
      setTimeout(() => { btn.textContent = '复制'; btn.classList.remove('is-copied'); }, 1500);
    });
  });
}

function initFlow() {
  document.querySelectorAll('.flow').forEach((flow) => {
    const steps = Array.from(flow.querySelectorAll('.step'));
    const prev = flow.querySelector('[data-flow-prev]');
    const next = flow.querySelector('[data-flow-next]');
    const prog = flow.querySelector('.flow__progress');
    const tabs = Array.from(flow.querySelectorAll('[data-flow-goto]'));
    if (!steps.length || !prev || !next) return;
    let at = 0;
    const paint = () => {
      steps.forEach((s, i) => { s.hidden = i !== at; });
      prev.disabled = at === 0;
      next.disabled = at === steps.length - 1;
      prog.textContent = (at + 1) + ' / ' + steps.length;
      tabs.forEach((tab, i) => {
        const on = i === at;
        tab.classList.toggle('is-on', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    };
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => { at = Number(tab.dataset.flowGoto) || 0; paint(); });
    });
    prev.addEventListener('click', () => { if (at > 0) { at--; paint(); } });
    next.addEventListener('click', () => { if (at < steps.length - 1) { at++; paint(); } });
    flow.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' && at > 0) { at--; paint(); }
      if (e.key === 'ArrowRight' && at < steps.length - 1) { at++; paint(); }
    });
    paint();
  });
}

function initQuiz() {
  document.querySelectorAll('[data-quiz-reset]').forEach((btn) => {
    const block = btn.closest('.sec, .block, section');
    if (!block) return;
    btn.addEventListener('click', () => {
      block.querySelectorAll('.quiz__opt').forEach((o) => { o.classList.remove('is-right', 'is-wrong'); o.disabled = false; });
      const ex = block.querySelector('.quiz__explain');
      if (ex) ex.hidden = true;
      btn.hidden = true;
    });
  });
  document.querySelectorAll('.quiz__opts').forEach((list) => {
    const block = list.closest('.sec, .block, section');
    const answer = Number(list.getAttribute('data-answer'));
    const opts = Array.from(list.querySelectorAll('.quiz__opt'));
    opts.forEach((opt) => {
      opt.addEventListener('click', () => {
        const i = Number(opt.getAttribute('data-i'));
        opts.forEach((o) => { o.disabled = true; });
        opt.classList.add(i === answer ? 'is-right' : 'is-wrong');
        if (i !== answer && opts[answer]) opts[answer].classList.add('is-right');
        const ex = block.querySelector('.quiz__explain');
        if (ex) ex.hidden = false;
        const reset = block.querySelector('[data-quiz-reset]');
        if (reset) reset.hidden = false;
      });
    });
  });
}

/* ---------- 本地存储：收藏与已读 ---------- */
const KEY_FAV = 'vd:fav';
const KEY_READ = 'vd:read';
const readSet = (k) => { try { return new Set(JSON.parse(localStorage.getItem(k) || '[]')); } catch (e) { return new Set(); } };
const writeSet = (k, s) => { try { localStorage.setItem(k, JSON.stringify([...s].slice(0, 200))); } catch (e) {} };

function initFav() {
  const favs = readSet(KEY_FAV);
  document.querySelectorAll('[data-fav]').forEach((btn) => {
    const slug = btn.getAttribute('data-fav');
    const paint = () => {
      const on = favs.has(slug);
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? '已收藏' : '收藏';
      btn.classList.toggle('is-copied', on);
    };
    paint();
    btn.addEventListener('click', () => {
      if (favs.has(slug)) { favs.delete(slug); toast('已取消收藏'); }
      else { favs.add(slug); toast('已收藏'); }
      writeSet(KEY_FAV, favs);
      paint();
    });
  });
}

function markRead(slug) {
  if (!slug) return;
  const read = readSet(KEY_READ);
  if (read.has(slug)) return;
  read.add(slug);
  writeSet(KEY_READ, read);
  const tag = document.querySelector('[data-read-tag="' + slug + '"]');
  if (tag) tag.hidden = false;
}

/* ---------- 站内搜索：读 index.json，本地过滤 ---------- */
let searchIndex = null;
async function loadIndex() {
  if (searchIndex) return searchIndex;
  const base = (document.querySelector('main') || {}).getAttribute ? (document.querySelector('main').getAttribute('data-base') || '') : '';
  const candidates = [base + 'index.json', '/vibe-dictionary/index.json', 'index.json'];
  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      searchIndex = await res.json();
      return searchIndex;
    } catch (e) {}
  }
  throw new Error('index.json 读取失败');
}

function renderResults(listEl, hintEl, items, query) {
  listEl.textContent = '';
  if (!query) { hintEl.textContent = '输入后显示结果'; return; }
  if (!items.length) { hintEl.textContent = '没有匹配「' + query + '」的词条'; return; }
  hintEl.textContent = '找到 ' + items.length + ' 条';
  const base = document.querySelector('main').getAttribute('data-base') || '';
  items.slice(0, 50).forEach((t) => {
    const card = document.createElement('article');
    card.className = 'card';
    const head = document.createElement('div');
    head.className = 'card-head';
    const link = document.createElement('a');
    link.className = 'card-title-group card-title-link';
    link.href = base + 't/' + t.s + '.html';
    const h3 = document.createElement('h3');
    h3.textContent = t.z;
    const span = document.createElement('span');
    span.textContent = t.e;
    h3.appendChild(span);
    link.appendChild(h3);
    head.appendChild(link);
    card.appendChild(head);
    const tagline = document.createElement('div');
    tagline.className = 'card-tagline card-quote';
    tagline.textContent = '「' + (t.d || '') + '」';
    card.appendChild(tagline);
    const demo = document.createElement('div');
    demo.className = 'card-demo';
    const note = document.createElement('span');
    note.className = 'cd cd--note';
    note.textContent = (t.c || '') + ' · 搜索匹配';
    demo.appendChild(note);
    card.appendChild(demo);
    listEl.appendChild(card);
  });
}

/* 搜索：先按相关度打分，再按分数排序，保证完全匹配排在最前 */
function rankTerm(t, q) {
  const z = String(t.z || '').toLowerCase();
  const e = String(t.e || '').toLowerCase();
  const aliases = (t.a || []).map((x) => String(x).toLowerCase());
  if (z === q || e === q) return 100;
  if (z.startsWith(q) || e.startsWith(q)) return 80;
  if (aliases.includes(q)) return 70;
  if (z.includes(q) || e.includes(q)) return 50;
  if (aliases.some((x) => x.includes(q))) return 40;
  return 10;
}

function filter(index, q) {
  const keys = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!keys.length) return [];
  const hits = index.filter((t) => {
    const hay = (t.z + ' ' + t.e + ' ' + (t.a || []).join(' ') + ' ' + t.d + ' ' + t.c).toLowerCase();
    return keys.every((k) => hay.includes(k));
  });
  const scored = hits.map((t) => ({ t, s: rankTerm(t, keys[0]) + (keys.length > 1 ? 0 : 0) }));
  scored.sort((a, b) => b.s - a.s || String(a.t.z).localeCompare(String(b.t.z)));
  return scored.map((x) => x.t);
}

/* 主题色：读写 localStorage，作用于 html[data-accent]；head 里的内联脚本已预置避免闪烁 */
/* 主题色：6 组预设 + 任意自定义色；自定义走 --accent-custom，其余变量由 CSS color-mix 派生 */
/* 主题色：12 组预设 + 色相滑杆自定义（hsl→hex，无原生取色器），预设存 slug、自定义存色相 */
function initAccentMenu() {
  const KEY = 'vd:accent';
  const HUE_KEY = 'vd:accent-hue';
  if (!document.querySelector('[data-accent-menu]')) return;
  const root = document.documentElement;
  const hslToHex = (h, s, l) => {
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const f = (n) => {
      const k = (n + h / 30) % 12;
      const c = l / 100 - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
      return Math.round(255 * c).toString(16).padStart(2, '0');
    };
    return '#' + f(0) + f(8) + f(4);
  };
  const setPreview = (hex) => { const p = document.querySelector('[data-accent-preview]'); if (p) p.style.background = hex; };
  const applyCustom = (hue) => {
    const hex = hslToHex(hue, 62, 40);
    root.style.setProperty('--accent-custom', hex);
    root.setAttribute('data-accent', 'custom');
    document.querySelectorAll('.accent-dot').forEach((d) => d.setAttribute('aria-pressed', 'false'));
    const slider = document.querySelector('[data-accent-hue]');
    const thumb = document.querySelector('[data-accent-thumb]');
    if (slider) slider.setAttribute('aria-valuenow', String(hue));
    if (thumb) thumb.style.left = (hue / 360) * 100 + '%';
    setPreview(hex);
  };
  const apply = (slug) => {
    root.style.removeProperty('--accent-custom');
    if (slug && slug !== 'orange') root.setAttribute('data-accent', slug);
    else root.removeAttribute('data-accent');
    document.querySelectorAll('.accent-dot').forEach((d) => d.setAttribute('aria-pressed', String(d.dataset.accent === slug)));
    setPreview(getComputedStyle(root).getPropertyValue('--accent').trim());
  };
  const savedHue = localStorage.getItem(HUE_KEY);
  const saved = localStorage.getItem(KEY) || 'orange';
  if (saved === 'custom' && savedHue !== null) applyCustom(Number(savedHue)); else apply(saved);

  document.querySelectorAll('.accent-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      apply(dot.dataset.accent);
      try { localStorage.setItem(KEY, dot.dataset.accent); } catch (e) {}
      const menu = dot.closest('[data-accent-menu]');
      if (menu) menu.open = false;
    });
  });
  const slider = document.querySelector('[data-accent-hue]');
  if (slider) {
    const commit = (hue) => {
      applyCustom(hue);
      try { localStorage.setItem(HUE_KEY, String(hue)); localStorage.setItem(KEY, 'custom'); } catch (e) {}
    };
    const hueFromX = (clientX) => {
      const r = slider.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      return Math.round(ratio * 360);
    };
    slider.addEventListener('pointerdown', (e) => {
      slider.setPointerCapture(e.pointerId);
      commit(hueFromX(e.clientX));
    });
    slider.addEventListener('pointermove', (e) => {
      if (e.buttons) commit(hueFromX(e.clientX));
    });
    slider.addEventListener('keydown', (e) => {
      const cur = Number(slider.getAttribute('aria-valuenow') || 24);
      const step = e.shiftKey ? 30 : 5;
      let next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(360, cur + step);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, cur - step);
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = 360;
      if (next === null) return;
      e.preventDefault();
      commit(next);
    });
  }
}

function initSearch() {
  const input = document.getElementById('searchInput');
  const listEl = document.getElementById('searchResults');
  const hintEl = document.getElementById('searchHint');
  // ⑲ ?q= 深链：URL 带 q 时填入并立即渲染一次
  const qParam = new URLSearchParams(location.search).get('q');
  if (input && qParam) input.value = qParam;
  if (input && listEl && hintEl) {
    let timer = 0;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          const idx = await loadIndex();
          renderResults(listEl, hintEl, filter(idx, input.value), input.value);
        } catch (e) { hintEl.textContent = '搜索索引加载失败，请检查是否通过本地服务器打开'; }
      }, 120);
    });
    input.focus();
  }
  // ⑲ 深链 q 参数：填入后立即按现有渲染函数出结果
  if (input && listEl && hintEl && qParam) {
    loadIndex().then((idx) => {
      renderResults(listEl, hintEl, filter(idx, qParam), qParam);
    }).catch(() => { hintEl.textContent = '搜索索引加载失败，请检查是否通过本地服务器打开'; });
  }
  document.querySelectorAll('[data-open-search]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const base = document.querySelector('main').getAttribute('data-base') || '';
      location.href = base + 'search.html';
    });
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const b = document.querySelector('[data-open-search]');
      if (b) b.click();
    }
  });
}

// 星标用图标精灵（页面里由 build 注入 #i-star），避免每个按钮内联整段 path
const STAR_SVG = '<svg class="i-star" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><use href="#i-star"/></svg>';

/* 收藏页三段（词条 / 风格 / 动效）共用的取消收藏星标：右上角一颗，点完整张卡跳详情 */
function mkFavRemove(key, label, card) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'favorite-button';
  btn.setAttribute('data-fav-remove', key);
  btn.setAttribute('aria-pressed', 'true');
  btn.setAttribute('aria-label', '取消收藏 ' + label);
  btn.innerHTML = STAR_SVG;
  btn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    removeFav(key, card);
  });
  return btn;
}

/* 取消收藏：写回存储 → 摘掉这张卡 → 段标题计数与空态一起同步 */
function removeFav(key, card) {
  const favs = readSet(KEY_FAV);
  favs.delete(key);
  writeSet(KEY_FAV, favs);
  if (card && card.parentNode) card.parentNode.removeChild(card);
  syncFavSections();
  toast('已取消收藏');
}

/* 段标题「词条 N / 风格 N / 动效 N」与空态：计数只认各段网格里的真实卡片数，为 0 的段整段隐藏 */
function syncFavSections() {
  let total = 0;
  [['favSecTerm', 'favGrid'], ['favSecStyle', 'favStyleGrid'], ['favSecFx', 'favFxGrid']].forEach((pair) => {
    const sec = document.getElementById(pair[0]);
    const grid = document.getElementById(pair[1]);
    if (!sec || !grid) return;
    const n = grid.children.length;
    total += n;
    const badge = sec.querySelector('[data-fav-count]');
    if (badge) badge.textContent = String(n);
    sec.hidden = n === 0;
  });
  const empty = document.getElementById('favEmpty');
  if (empty) empty.hidden = total > 0;
}

function mkFavCardHead(t, withRemove, card) {
  const head = document.createElement('div');
  head.className = 'card-head';
  const link = document.createElement('a');
  link.className = 'card-title-group card-title-link';
  link.href = 't/' + t.s + '.html';
  const h3 = document.createElement('h3');
  h3.textContent = t.z;
  const span = document.createElement('span');
  span.textContent = t.e;
  h3.appendChild(span);
  link.appendChild(h3);
  head.appendChild(link);
  if (withRemove) head.appendChild(mkFavRemove(t.s, t.z, card));
  return head;
}

function mkFavMore(text) {
  const span = document.createElement('span');
  span.className = 'fav-more';
  span.textContent = text + ' →';
  return span;
}

/* 风格收藏卡：字段全部来自 build 产出的 favorites-data.json，前端不硬编码任何风格信息 */
function mkFavStyleCard(s) {
  const li = document.createElement('li');
  li.className = 'scard';
  const a = document.createElement('a');
  a.className = 'scard__link';
  a.href = s.url;
  const head = document.createElement('span');
  head.className = 'scard__head';
  const h2 = document.createElement('h2');
  h2.textContent = s.zh;
  const en = document.createElement('i');
  en.textContent = s.en;
  const tag = document.createElement('em');
  tag.className = 'scard__tag';
  tag.textContent = s.tag || '设计风格';
  head.append(h2, en, tag);
  const desc = document.createElement('span');
  desc.className = 'scard__desc';
  desc.textContent = s.summary || '';
  a.append(head, desc);
  // 迷你预览的 HTML 由 build 生成（与风格库同一份），这里只贴进去，前端不重复实现一遍
  if (s.sp) a.insertAdjacentHTML('beforeend', s.sp);
  li.append(a, mkFavRemove('style:' + s.slug, '风格 ' + s.zh, li));
  return li;
}

/* 动效收藏卡：分组名、说明、序号 N/50 与锚点 URL 同样来自 favorites-data.json */
function mkFavFxCard(f) {
  const li = document.createElement('li');
  li.className = 'md-card';
  const a = document.createElement('a');
  a.className = 'md-card__link';
  a.href = f.url;
  const head = document.createElement('span');
  head.className = 'md-card__head';
  const b = document.createElement('b');
  b.textContent = f.name;
  const num = document.createElement('em');
  num.textContent = f.n + ' / ' + f.total;
  head.append(b, num);
  const group = document.createElement('span');
  group.className = 'md-card__group';
  group.textContent = f.group;
  const note = document.createElement('span');
  note.className = 'md-card__note';
  note.textContent = f.note;
  a.append(head, group, note, mkFavMore('在动效页查看'));
  li.append(a, mkFavRemove('fx:' + f.id, '动效 ' + f.name, li));
  return li;
}

function mkFavCardMeta(t, card) {
  const tagline = document.createElement('div');
  tagline.className = 'card-tagline card-quote';
  tagline.textContent = '「' + (t.d || '') + '」';
  card.appendChild(tagline);
  const demo = document.createElement('div');
  demo.className = 'card-demo';
  const note = document.createElement('span');
  note.className = 'cd cd--note';
  note.textContent = (t.c || '') + ' · 收藏于本机';
  demo.appendChild(note);
  card.appendChild(demo);
  return card;
}

function mkFavCard(t, withRemove) {
  const card = document.createElement('article');
  card.className = 'card';
  card.appendChild(mkFavCardHead(t, withRemove, card));
  return mkFavCardMeta(t, card);
}

function fillReadRows(el, byslug, slugs) {
  el.textContent = '';
  el.className = 'read-list';
  slugs.forEach((s) => {
    const t = byslug.get(s);
    if (!t) return;
    const li = document.createElement('li');
    li.className = 'read-item';
    const a = document.createElement('a');
    a.href = 't/' + t.s + '.html';
    a.textContent = t.z;
    li.appendChild(a);
    el.appendChild(li);
  });
  // ⑲ 无已读记录时隐藏整个「最近读过」区块（含标题）
  const title = document.getElementById('readTitle');
  const has = el.children.length > 0;
  if (title) title.hidden = !has;
  el.hidden = !has;
}

/* 收藏页要用的风格 / 动效展示数据，由 tools/build.mjs 生成为 favorites-data.json */
let favDataCache = null;
async function loadFavData() {
  if (favDataCache) return favDataCache;
  const main = document.querySelector('main');
  const base = (main && main.getAttribute('data-base')) || '';
  for (const url of [base + 'favorites-data.json', 'favorites-data.json']) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      favDataCache = await res.json();
      return favDataCache;
    } catch (e) { /* 换下一个候选路径 */ }
  }
  favDataCache = { styles: [], fx: [] };
  return favDataCache;
}

function initFavoritesPage() {
  const favGrid = document.getElementById('favGrid');
  if (!favGrid) return;
  const styleGrid = document.getElementById('favStyleGrid');
  const fxGrid = document.getElementById('favFxGrid');
  const readList = document.getElementById('readList');
  Promise.all([loadIndex(), loadFavData()]).then((results) => {
    const idx = results[0];
    const data = results[1];
    const byslug = new Map(idx.map((t) => [t.s, t]));
    const styleMap = new Map((data.styles || []).map((s) => [s.slug, s]));
    const fxMap = new Map((data.fx || []).map((f) => [f.id, f]));
    [...readSet(KEY_FAV)].forEach((key) => {
      if (key.indexOf('style:') === 0) {
        const s = styleMap.get(key.slice(6));
        if (s && styleGrid) styleGrid.appendChild(mkFavStyleCard(s));
        return;
      }
      if (key.indexOf('fx:') === 0) {
        const f = fxMap.get(key.slice(3));
        if (f && fxGrid) fxGrid.appendChild(mkFavFxCard(f));
        return;
      }
      const t = byslug.get(key);
      if (t) favGrid.appendChild(mkFavCard(t, true));
    });
    syncFavSections();
    if (readList) fillReadRows(readList, byslug, [...readSet(KEY_READ)].reverse().slice(0, 20));
  }).catch(() => {});
}



function warnFileProtocol() {
  if (location.protocol !== 'file:') return;
  const bar = document.createElement('div');
  bar.className = 'warnfile';
  bar.textContent = '当前是 file:// 直接打开，搜索与收藏不可用。请用 node tools/serve.mjs 8100 起本地服务器后访问 http://127.0.0.1:8100/';
  document.body.insertBefore(bar, document.body.firstChild);
}

warnFileProtocol();
initCopy();
initFlow();
initQuiz();
/* 暗色模式：优先用上次选择，其次跟随系统。只改 html[data-mode]，颜色由 CSS 变量接管。 */
function initTheme() {
  const button = document.querySelector('[data-theme-toggle]');
  const root = document.documentElement;
  const saved = localStorage.getItem('vd:theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const initial = saved || (prefersDark ? 'dark' : 'light');

  function apply(mode) {
    if (mode === 'dark') root.dataset.mode = 'dark';
    else delete root.dataset.mode;
    if (button) {
      // 图标由 CSS 根据 html[data-mode] 切换，这里只维护无障碍状态
      button.setAttribute('aria-pressed', mode === 'dark' ? 'true' : 'false');
    }
  }

  apply(initial);
  if (!button) return;
  button.addEventListener('click', () => {
    const next = root.dataset.mode === 'dark' ? 'light' : 'dark';
    localStorage.setItem('vd:theme', next);
    apply(next);
  });
}

/* 可操作迷你界面：保存按钮真的会走 idle → saving → saved/error 并写日志 */
function initDemoUi() {
  document.querySelectorAll('[data-ui]').forEach((ui) => {
    const save = ui.querySelector('[data-ui-save]');
    const reset = ui.querySelector('[data-ui-reset]');
    const status = ui.querySelector('[data-ui-status]');
    const log = ui.querySelector('[data-ui-log]');
    if (!save || !status || !log) return;
    initDemoUiInstance(ui, save, reset, status, log);
  });
}

function sayDemo(status, log, text, tone) {
  status.textContent = text;
  status.className = 'mock__hint mock__hint--' + (tone || 'idle');
  const li = document.createElement('li');
  li.textContent = text;
  log.appendChild(li);
  while (log.children.length > 4) log.removeChild(log.firstChild);
}

function bindDemoSave(save, reset, status, log) {
  const baseLabel = save.textContent;
  let busy = false;
  const say = (text, tone) => sayDemo(status, log, text, tone);
  save.addEventListener('click', () => {
    if (busy) return;
    busy = true;
    save.disabled = true;
    save.textContent = '保存中…';
    save.className = 'mock__btn mock__btn--saving';
    say('已进入保存中，按钮被禁用，防止重复提交', 'saving');
    setTimeout(() => {
      const failed = Math.random() < 0.25;
      if (failed) {
        save.textContent = '重试';
        save.className = 'mock__btn mock__btn--error';
        say('请求失败：按钮变成重试，用户知道可以再来一次', 'error');
      } else {
        save.textContent = '已保存';
        save.className = 'mock__btn mock__btn--ok';
        say('保存成功：界面给出明确结论，不是停在中途', 'ok');
      }
      save.disabled = false;
      busy = false;
      if (reset) reset.hidden = false;
    }, 900);
  });
  if (reset) {
    reset.addEventListener('click', () => {
      save.textContent = baseLabel;
      save.className = 'mock__btn';
      save.disabled = false;
      busy = false;
      reset.hidden = true;
      log.textContent = '';
      say('回到初始状态，可以再试一次', 'idle');
    });
  }
}

function initDemoUiInstance(ui, save, reset, status, log) {
  bindDemoSave(save, reset, status, log);
}

/* 滚动显现：区块进入视口时淡入上移 */
function initScrollReveal() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;
  const targets = document.querySelectorAll('.sec, .cat-card, .md-card, .scard, .trow, .topiccard');
  if (!targets.length) return;
  targets.forEach((el) => el.classList.add('reveal'));
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      io.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
  targets.forEach((el) => io.observe(el));
}

/* 顶部阅读进度条 */
function initScrollProgress() {
  const bar = document.createElement('div');
  bar.className = 'scrollbar-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  const paint = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.width = (max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0) + '%';
  };
  window.addEventListener('scroll', paint, { passive: true });
  window.addEventListener('resize', paint);
  paint();
}

/* 回到顶部：滚过一屏才出现 */
function initToTop() {
  const btn = document.querySelector('[data-to-top]');
  if (!btn) return;
  const onScroll = () => {
    const on = window.scrollY > window.innerHeight * 0.9;
    btn.hidden = false;
    btn.classList.toggle('is-on', on);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  btn.addEventListener('click', () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  });
}


/* ㉑ 第三波：24 个新增动效演示的交互绑定 */
function initMotionNew() {
  document.querySelectorAll('[data-ripple]').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      const r = btn.getBoundingClientRect();
      const el = document.createElement('span');
      el.className = 'rp';
      const size = Math.max(r.width, r.height);
      el.style.width = el.style.height = size + 'px';
      el.style.left = (e.clientX - r.left - size / 2) + 'px';
      el.style.top = (e.clientY - r.top - size / 2) + 'px';
      btn.appendChild(el);
      setTimeout(() => el.remove(), 500);
    });
  });
  document.querySelectorAll('[data-toast-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => toast('这是一条堆叠提示 ' + (document.querySelectorAll('[data-toaster] > *').length + 1)));
  });
  const stickies = document.querySelectorAll('[data-sticky-head]');
  stickies.forEach((head) => {
    const scene = head.parentElement;
    scene.addEventListener('scroll', () => { head.classList.toggle('is-shrunk', scene.scrollTop > 20); }, { passive: true });
  });
  document.querySelectorAll('[data-tab-slide]').forEach((group) => {
    const btns = [...group.querySelectorAll('[data-tabslide-btn]')];
    const bar = group.querySelector('[data-tabslide-bar]');
    const paint = () => {
      const on = group.querySelector('.is-on');
      bar.style.width = on.offsetWidth + 'px';
      bar.style.transform = 'translateX(' + on.offsetLeft + 'px)';
    };
    btns.forEach((b, i) => b.addEventListener('click', () => {
      btns.forEach((x) => x.classList.toggle('is-on', x === b));
      paint();
    }));
    paint();
  });
  document.querySelectorAll('[data-count-up]').forEach((el) => {
    const target = Number(el.getAttribute('data-count-up')) || 0;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 1200);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  document.querySelectorAll('[data-typewriter]').forEach((el) => {
    const text = el.getAttribute('data-text') || '';
    let i = 0;
    const timer = setInterval(() => {
      el.textContent = text.slice(0, ++i);
      if (i >= text.length) clearInterval(timer);
    }, 70);
  });
  document.querySelectorAll('[data-parallax]').forEach((el) => {
    window.addEventListener('scroll', () => {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      el.style.transform = 'translateY(' + ((r.top - innerHeight / 2) * -0.06).toFixed(1) + 'px)';
    }, { passive: true });
  });
  document.querySelectorAll('[data-loupe]').forEach((box) => {
    box.addEventListener('pointermove', (e) => {
      const r = box.getBoundingClientRect();
      box.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      box.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
  });
  document.querySelectorAll('[data-swipe-item]').forEach((item) => {
    const del = item.querySelector('[data-swipe-del]');
    if (del) del.addEventListener('click', () => { item.classList.add('is-out'); setTimeout(() => item.remove(), 260); });
  });
  document.querySelectorAll('[data-longpress]').forEach((btn) => {
    let timer = 0;
    btn.addEventListener('pointerdown', () => { timer = setTimeout(() => { btn.classList.add('is-pressing'); btn.textContent = '松开确认删除'; }, 600); });
    const up = () => { clearTimeout(timer); if (btn.classList.contains('is-pressing')) { toast('已删除'); } btn.classList.remove('is-pressing'); btn.textContent = '按住 600ms 确认删除'; };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
  });
  document.querySelectorAll('[data-shake-input]').forEach((input) => {
    const msg = input.parentElement.querySelector('[data-shake-msg]');
    input.addEventListener('input', () => {
      const bad = !/^1[3-9]d{9}$/.test(input.value.trim());
      input.classList.toggle('is-bad', bad);
      if (msg) msg.classList.toggle('is-on', bad);
    });
  });
  document.querySelectorAll('[data-badge-bump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const badge = document.querySelector('[data-bounce-badge]');
      if (!badge) return;
      badge.textContent = String(Number(badge.textContent || '0') + 1);
      badge.classList.remove('is-bump');
      void badge.offsetWidth;
      badge.classList.add('is-bump');
    });
  });
  document.querySelectorAll('[data-drawer2-open]').forEach((btn) => {
    const wrap = btn.parentElement;
    const mask = wrap.querySelector('[data-drawer2-mask]');
    const panel = wrap.querySelector('[data-drawer2-panel]');
    const close = () => { mask.hidden = true; panel.hidden = true; };
    btn.addEventListener('click', () => { mask.hidden = false; panel.hidden = false; });
    mask.addEventListener('click', close);
    wrap.querySelector('[data-drawer2-close]').addEventListener('click', close);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
  });
}

/* 动效示范页：26 个微交互，全部原生实现 */
function initMotionGroup0() {
// 下拉菜单
  document.querySelectorAll('[data-dd-toggle]').forEach((btn) => {
    const list = btn.parentElement.querySelector('[data-dd-list]');
    btn.addEventListener('click', () => {
      const open = list.hidden;
      list.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
  });
}

function initMotionDemos() {// 磁吸按钮
  document.querySelectorAll('[data-magnet]').forEach((btn) => {
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / 6;
      const dy = (e.clientY - (r.top + r.height / 2)) / 6;
      btn.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    });
    btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
  });

  // 跟随鼠标转动
  document.querySelectorAll('[data-tilt]').forEach((box) => {
    box.addEventListener('pointermove', (e) => {
      const r = box.getBoundingClientRect();
      const rx = ((e.clientY - r.top) / r.height - 0.5) * -14;
      const ry = ((e.clientX - r.left) / r.width - 0.5) * 14;
      box.style.transform = 'perspective(600px) rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)';
    });
    box.addEventListener('pointerleave', () => { box.style.transform = ''; });
  });

  initMotionNew();
  initMotionGroup0();
  initMotionGroup1();
  initMotionGroup2();
  initMotionGroup3();
  initMotionGroup4();
  initMotionGroup5();
  initMotionGroup6();
}

function initMotionGroup1() {
  // 指针响应背景 + 聚光灯
  document.querySelectorAll('[data-pointerbg], [data-spot]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--px', (e.clientX - r.left) + 'px');
      el.style.setProperty('--py', (e.clientY - r.top) + 'px');
    });
  });

  // 光标拖尾
  document.querySelectorAll('[data-trail]').forEach((box) => {
    let last = 0;
    box.addEventListener('pointermove', (e) => {
      const now = performance.now();
      if (now - last < 40) return;
      last = now;
      const r = box.getBoundingClientRect();
      const dot = document.createElement('i');
      dot.style.left = (e.clientX - r.left - 4) + 'px';
      dot.style.top = (e.clientY - r.top - 4) + 'px';
      box.appendChild(dot);
      setTimeout(() => dot.remove(), 520);
    });
  });

}

function initMotionGroup2() {
// 共享元素转场
  const shared = document.querySelector('[data-shared]');
  const moveBtn = document.querySelector('[data-shared-move]');
  if (shared && moveBtn) {
    moveBtn.addEventListener('click', () => {
      const run = () => {
        const cols = document.querySelectorAll('.md-shared__col');
        const target = shared.parentElement === cols[0] ? cols[1] : cols[0];
        target.appendChild(shared);
      };
      if (document.startViewTransition) document.startViewTransition(run);
      else run();
    });
  }
}

function initMotionGroup3() {
  // 图标形变
  document.querySelectorAll('[data-morph]').forEach((btn) => {
    btn.addEventListener('click', () => btn.classList.toggle('is-on'));
  });

  // 点击涟漪
  document.querySelectorAll('[data-ripple]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const r = btn.getBoundingClientRect();
      const size = Math.max(r.width, r.height) * 2;
      const dot = document.createElement('i');
      dot.style.width = dot.style.height = size + 'px';
      dot.style.left = (e.clientX - r.left - size / 2) + 'px';
      dot.style.top = (e.clientY - r.top - size / 2) + 'px';
      btn.appendChild(dot);
      setTimeout(() => dot.remove(), 520);
    });
  });

  // 成功反馈
  document.querySelectorAll('[data-success]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.classList.contains('is-done')) return;
      btn.classList.add('is-done');
      const old = btn.textContent;
      btn.textContent = '已提交 ✓';
      setTimeout(() => { btn.classList.remove('is-done'); btn.textContent = old; }, 1600);
    });
  });

}

function initMotionGroup4() {
  // 数字滚动
  document.querySelectorAll('[data-counter]').forEach((el) => {
    const target = 376;
    let n = 0;
    const step = () => {
      n += Math.max(1, Math.round((target - n) / 12));
      if (n >= target) { el.textContent = String(target); return; }
      el.textContent = String(n);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  // 轻提示
  const toaster = document.querySelector('[data-toaster]');
  const toast = (text) => {
    if (!toaster) return;
    const el = document.createElement('div');
    el.className = 'md-toast';
    el.textContent = text;
    toaster.appendChild(el);
    setTimeout(() => { el.classList.add('is-out'); setTimeout(() => el.remove(), 200); }, 2000);
  };
  document.querySelectorAll('[data-md-toast]').forEach((btn) => btn.addEventListener('click', () => toast('已加入购物袋')));

}

function initMotionGroup5() {
  // 抽屉与弹窗
  const drawer = document.querySelector('[data-drawer]');
  const modal = document.querySelector('[data-modal]');
  document.querySelector('[data-drawer-open]')?.addEventListener('click', () => { drawer.hidden = false; });
  document.querySelector('[data-drawer-close]')?.addEventListener('click', () => { drawer.hidden = true; });
  document.querySelector('[data-modal-open]')?.addEventListener('click', () => { modal.hidden = false; modal.querySelector('button')?.focus(); });
  document.querySelector('[data-modal-close]')?.addEventListener('click', () => { modal.hidden = true; });
  [drawer, modal].forEach((layer) => {
    if (!layer) return;
    layer.addEventListener('click', (e) => { if (e.target === layer) layer.hidden = true; });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (drawer) drawer.hidden = true;
    if (modal) modal.hidden = true;
  });

  // 布局过渡
  document.querySelectorAll('[data-layout-toggle]').forEach((btn) => {
    const grid = btn.parentElement.querySelector('[data-layout]');
    btn.addEventListener('click', () => grid.classList.toggle('is-list'));
  });

  // 折叠展开
  document.querySelectorAll('[data-acc]').forEach((acc) => {
    const head = acc.querySelector('.md-acc__head');
    const body = acc.querySelector('.md-acc__body');
    head.addEventListener('click', () => {
      const open = body.hidden;
      body.hidden = !open;
      head.setAttribute('aria-expanded', String(open));
    });
  });

}

function initMotionGroup6() {
  // 骨架屏：2 秒后换成真实内容
  document.querySelectorAll('[data-skel]').forEach((box) => {
    setTimeout(() => {
      box.innerHTML = '<b style="font-size:12px">内容已到达</b><span style="display:block;font-size:11px;color:var(--text-3)">骨架被真实内容替换</span>';
    }, 2000);
  });

  // 错误反馈
  document.querySelectorAll('[data-err-check]').forEach((btn) => {
    const wrap = btn.parentElement;
    const input = wrap.querySelector('[data-err-input]');
    const msg = wrap.querySelector('[data-err-msg]');
    btn.addEventListener('click', () => {
      const ok = /^1[3-9]\d{9}$/.test(input.value.trim());
      input.classList.toggle('is-bad', !ok);
      msg.textContent = ok ? '' : '手机号格式不正确，需要 11 位数字';
      if (!ok) { input.style.animation = 'none'; void input.offsetWidth; input.style.animation = ''; }
    });
  });

}


/* 并排窗口与协作窗口：点哪个聚焦哪个 */
function initDuoFocus() {
  document.querySelectorAll('[data-duo]').forEach((group) => {
    group.addEventListener('click', (event) => {
      const pane = event.target.closest('[data-duo-focus]');
      if (!pane) return;
      const on = !pane.classList.contains('is-focus');
      group.querySelectorAll('[data-duo-focus]').forEach((item) => item.classList.remove('is-focus'));
      if (on) pane.classList.add('is-focus');
    });
  });
  document.querySelectorAll('[data-ws]').forEach((group) => {
    group.addEventListener('click', (event) => {
      const pane = event.target.closest('[data-ws-focus]');
      if (!pane) return;
      const on = !pane.classList.contains('is-focus');
      group.classList.toggle('has-focus', on);
      group.querySelectorAll('[data-ws-focus]').forEach((item) => item.classList.remove('is-focus'));
      if (on) pane.classList.add('is-focus');
    });
  });
}

/* 流水线：点阶段查看说明，点运行让日志逐行出现 */
function initPipeline() {
  document.querySelectorAll('[data-pipe]').forEach((pipe) => {
    const run = pipe.querySelector('[data-pipe-run]');
    const log = pipe.querySelector('[data-pipe-log]');
    const stages = Array.from(pipe.querySelectorAll('[data-pipe-stage]'));
    if (!run || !log) return;
    const lines = Array.from(log.children);
    lines.forEach((li) => { li.style.animationPlayState = 'paused'; });

    stages.forEach((stage) => {
      stage.addEventListener('click', () => {
        stages.forEach((s) => s.classList.toggle('is-on', s === stage));
      });
    });

    run.addEventListener('click', () => {
      run.disabled = true;
      run.textContent = '运行中…';
      lines.forEach((li) => { li.style.animationPlayState = 'running'; li.style.animationDelay = '0s'; li.style.opacity = '0'; });
      lines.forEach((li, k) => { li.style.animationDelay = (k * 160) + 'ms'; });
      setTimeout(() => {
        run.disabled = false;
        run.textContent = '重新运行';
      }, lines.length * 160 + 300);
    });
  });
}

/* 应用型演示：保存类按钮与网络请求模拟 */
function initAppDemo() {
  document.querySelectorAll('[data-app]').forEach((app) => {
    const btn = app.querySelector('[data-app-action]');
    const status = app.querySelector('[data-app-status]');
    if (!btn || !status) return;
    const label = btn.textContent;
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      btn.disabled = true;
      btn.textContent = '处理中…';
      status.textContent = '请求已发出，等待返回…';
      setTimeout(() => {
        btn.textContent = '已完成';
        btn.disabled = false;
        status.textContent = '返回成功：界面已按结果显示，用户可以继续下一步';
        setTimeout(() => { btn.textContent = label; }, 1400);
      }, 900);
    });
  });

  document.querySelectorAll('[data-net]').forEach((net) => {
    const send = net.querySelector('[data-net-send]');
    const resp = net.querySelector('.net__resp');
    if (!send || !resp) return;
    send.addEventListener('click', () => {
      send.disabled = true;
      send.textContent = '请求中…';
      setTimeout(() => {
        resp.hidden = false;
        send.textContent = '再发一次';
        send.disabled = false;
      }, 700);
    });
  });
}

/* 时序 / 时间线 / 结构 / 表格：点一行聚焦到它 */
function initRowFocus() {
  const selectors = ['.seq__rows', '.tl', '.tree__list', '.mk-table tbody'];
  selectors.forEach((sel) => {
    document.querySelectorAll(sel).forEach((group) => {
      group.addEventListener('click', (event) => {
        const row = event.target.closest('[data-seq-row], [data-tl-row], .tree__row, tr[data-tb-row]');
        if (!row) return;
        const wasOn = row.classList.contains('is-focus');
        group.querySelectorAll('.is-focus').forEach((item) => item.classList.remove('is-focus'));
        if (!wasOn) row.classList.add('is-focus');
      });
    });
  });
}

/* 面板与对比项：点一下聚焦到那一项，其余变淡 */
function initDemoFocus() {
  document.querySelectorAll('.panels').forEach((group) => {
    group.addEventListener('click', (event) => {
      const col = event.target.closest('[data-panel-focus]');
      if (!col) return;
      const on = !col.classList.contains('is-focus');
      group.classList.toggle('has-focus', on);
      group.querySelectorAll('[data-panel-focus]').forEach((item) => item.classList.remove('is-focus'));
      if (on) col.classList.add('is-focus');
    });
  });
  document.querySelectorAll('.cmp2').forEach((group) => {
    group.addEventListener('click', (event) => {
      const col = event.target.closest('[data-cmp-focus]');
      if (!col) return;
      const on = !col.classList.contains('is-focus');
      group.querySelectorAll('[data-cmp-focus]').forEach((item) => item.classList.remove('is-focus'));
      if (on) col.classList.add('is-focus');
    });
  });
}
/* 卡片上的收藏星标：与词条页共用 vd:fav 存储。
   渐进渲染追加的卡片也走这里；data-fav-bound 保证同一按钮只绑一次（重复绑会让一次点击翻转两次）。 */
function bindCardFav(root) {
  const buttons = Array.from((root || document).querySelectorAll('[data-fav-card]:not([data-fav-bound])'));
  if (!buttons.length) return;
  const favs = readSet(KEY_FAV);
  const paint = (btn) => btn.setAttribute('aria-pressed', favs.has(btn.dataset.favCard) ? 'true' : 'false');
  buttons.forEach((btn) => {
    btn.setAttribute('data-fav-bound', '1');
    paint(btn);
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const slug = btn.dataset.favCard;
      if (favs.has(slug)) favs.delete(slug); else favs.add(slug);
      writeSet(KEY_FAV, favs);
      paint(btn);
    });
  });
}
function initCardFav() { bindCardFav(document); }

/* 全部词条页：按难度筛选卡片，字母索引照常可用 */
function initTierFilter() { /* ⑲ 旧难度筛选逻辑已删除 */ }

/* 词条页分节导航：滚动时高亮当前小节 */
function initSectionNav() {
  const nav = document.querySelector('.secnav');
  if (!nav) return;
  const links = Array.from(nav.querySelectorAll('a'));
  const sections = links
    .map((link) => document.getElementById(link.dataset.sec))
    .filter(Boolean);
  if (!sections.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      links.forEach((link) => link.classList.toggle('is-on', link.dataset.sec === entry.target.id));
    });
  }, { rootMargin: '-72px 0px -60% 0px', threshold: 0 });

  sections.forEach((section) => observer.observe(section));
}

/* 词条页页内目录：scroll 节流（rAF）标记当前区块，aria-current="true" 只在一处 */
function initToc() {
  const items = Array.from(document.querySelectorAll('.toc a[href^="#"]'))
    .map((link) => ({ link, section: document.getElementById(link.hash.slice(1)) }));
  if (!items.length || items.some((item) => !item.section)) return;
  let tick = 0;
  let pinned = -1;
  const paint = () => {
    tick = 0;
    const line = window.scrollY + window.innerHeight * 0.3;
    let at = 0;
    items.forEach((item, i) => { if (item.section.getBoundingClientRect().top + window.scrollY <= line) at = i; });
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) at = items.length - 1;
    if (pinned >= 0) at = pinned;   // 末尾两个区块可能落在同一个滚动位置，只能按点击区分
    items.forEach((item, i) => {
      if (i === at) item.link.setAttribute('aria-current', 'true');
      else item.link.removeAttribute('aria-current');
    });
  };
  const onScroll = () => { if (!tick) tick = requestAnimationFrame(paint); };
  items.forEach((item, i) => item.link.addEventListener('click', () => { pinned = i; }));
  ['wheel', 'touchmove', 'keydown'].forEach((type) => window.addEventListener(type, () => { pinned = -1; }, { passive: true }));
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  paint();
}

/* 词条页键盘：左右键切上下词条，Esc 返回所属分类 */
function initTermKeys() {
  const bar = document.querySelector('.term-bar');
  if (!bar) return;
  const categoryLink = bar.querySelector('.crumb a:nth-of-type(2)');
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const target = document.activeElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (categoryLink) window.location.href = categoryLink.href;
  });
}

/* 顶部搜索：输入即出建议，不跳转页面。数据来自 index.json，只在首次聚焦时加载一次。 */
let navIndexCache = null;
let navActive = -1;

async function ensureNavIndex(base) {
  if (navIndexCache) return navIndexCache;
  try {
    const res = await fetch(base + 'index.json');
    navIndexCache = res.ok ? await res.json() : [];
  } catch (e) {
    navIndexCache = [];
  }
  return navIndexCache;
}

function scoreNavTerm(item, kw) {
  const z = String(item.z || '');
  const e = String(item.e || '').toLowerCase();
  const aliases = (item.a || []).map((x) => String(x).toLowerCase());
  if (z === kw || e === kw) return 100;
  if (z.startsWith(kw) || e.startsWith(kw)) return 80;
  if (aliases.some((a) => a === kw)) return 70;
  if (z.includes(kw) || e.includes(kw)) return 50;
  if (aliases.some((a) => a.includes(kw))) return 40;
  return 0;
}

function hideNavSuggest(input, list) {
  list.hidden = true;
  input.setAttribute('aria-expanded', 'false');
  navActive = -1;
}

function renderNavSuggest(input, list, base, items, keyword) {
  list.innerHTML = '';
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'suggest__empty';
    li.textContent = '没有匹配「' + keyword + '」的词条';
    list.appendChild(li);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    return;
  }
  items.forEach((item) => {
    const li = document.createElement('li');
    li.className = 'suggest__item';
    li.setAttribute('role', 'option');
    li.dataset.href = base + 't/' + item.s + '.html';
    const zh = document.createElement('span');
    zh.className = 'suggest__zh';
    zh.textContent = item.z;
    const en = document.createElement('span');
    en.className = 'suggest__en';
    en.textContent = item.e;
    li.appendChild(zh);
    li.appendChild(en);
    list.appendChild(li);
  });
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
}

function searchNav(input, list, base, keyword) {
  const key = keyword.trim().toLowerCase();
  if (!key) { hideNavSuggest(input, list); return; }
  const hits = navIndexCache.filter((item) => {
    const text = (item.z + ' ' + item.e + ' ' + (item.a || []).join(' ')).toLowerCase();
    return text.includes(key);
  });
  hits.sort((a, b) => scoreNavTerm(b, key) - scoreNavTerm(a, key) || String(a.z).localeCompare(String(b.z)));
  renderNavSuggest(input, list, base, hits.slice(0, 8), keyword.trim());
}

function bindNavSearch(input, list, base) {
  input.addEventListener('focus', async () => {
    await ensureNavIndex(base);
    searchNav(input, list, base, input.value);
  });
  input.addEventListener('input', async () => {
    await ensureNavIndex(base);
    searchNav(input, list, base, input.value);
  });
  input.addEventListener('keydown', (event) => {
    const items = list.querySelectorAll('.suggest__item');
    if (event.key === 'Escape') { hideNavSuggest(input, list); input.blur(); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!items.length) return;
      event.preventDefault();
      navActive = event.key === 'ArrowDown'
        ? (navActive + 1) % items.length
        : (navActive - 1 + items.length) % items.length;
      items.forEach((item, i) => item.classList.toggle('is-active', i === navActive));
      return;
    }
    if (event.key === 'Enter') {
      const target = items[navActive] || items[0];
      if (target) { window.location.href = target.dataset.href; }
    }
  });
  list.addEventListener('mousedown', (event) => {
    const item = event.target.closest('.suggest__item');
    if (item) window.location.href = item.dataset.href;
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.navsearch')) hideNavSuggest(input, list);
  });
}

function initNavSearch() {
  const input = document.getElementById('navSearch');
  const list = document.getElementById('navSearchList');
  if (!input || !list) return;
  const base = document.getElementById('main').dataset.base;
  bindNavSearch(input, list, base);
}



/* 跟随光标的细环：只在精确指针设备上启用，纯装饰不影响点击。 */
let cursorFx = null;
let cursorRaf = 0;
let cursorPx = 0;
let cursorPy = 0;

function ensureCursorFx() {
  if (cursorFx) return cursorFx;
  cursorFx = document.createElement('div');
  cursorFx.className = 'cursor-fx';
  cursorFx.setAttribute('aria-hidden', 'true');
  cursorFx.innerHTML = '<svg class="cf-arrow" viewBox="0 0 24 24" width="22" height="22"><path d="M5.5 3.2 L18.8 11.4 L12.6 12.8 L9.9 19.6 Z"></path></svg><i class="cf-ring"></i><i class="cf-text"></i>';
  document.body.appendChild(cursorFx);
  document.documentElement.classList.add('has-cursor-fx');
  return cursorFx;
}

function paintCursorFx() {
  cursorRaf = 0;
  if (!cursorFx) return;
  cursorFx.style.transform = 'translate(' + cursorPx + 'px,' + cursorPy + 'px)';
}

function moveCursorFx(event) {
  ensureCursorFx();
  cursorPx = event.clientX;
  cursorPy = event.clientY;
  cursorFx.classList.add('on');
  const target = event.target;
  const isText = Boolean(target.closest('input, textarea, [contenteditable="true"]'));
  const isLink = Boolean(target.closest('a, button, [role="button"], select, summary, label, .card__link, .flowtab'));
  cursorFx.classList.toggle('is-text', isText);
  cursorFx.classList.toggle('is-link', !isText && isLink);
  if (!cursorRaf) cursorRaf = requestAnimationFrame(paintCursorFx);
}

function initCursorRing() {
  if (window.matchMedia('(pointer: coarse)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('pointermove', moveCursorFx, { passive: true });
  document.addEventListener('mousemove', moveCursorFx, { passive: true });
  document.addEventListener('pointerleave', () => { if (cursorFx) cursorFx.classList.remove('on'); });
}





/* 朗读：用浏览器自带的语音合成，不引入任何服务。不支持时按钮直接隐藏。 */
function initSpeak() {
  const buttons = document.querySelectorAll('[data-speak]');
  if (!buttons.length) return;
  if (!('speechSynthesis' in window)) {
    buttons.forEach((btn) => { btn.hidden = true; });
    return;
  }
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(btn.dataset.speak || '');
      utter.lang = 'zh-CN';
      utter.rate = 0.95;
      utter.onstart = () => btn.classList.add('is-on');
      utter.onend = () => btn.classList.remove('is-on');
      window.speechSynthesis.speak(utter);
    });
  });
}

function initCopyMarkdown() {
  document.querySelectorAll('[data-copy-md]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const title = (document.querySelector('h1') || {}).textContent || '';
      const blocks = [];
      blocks.push('# ' + title.trim());
      document.querySelectorAll('.block').forEach((b) => {
        const h = b.querySelector('h2');
        if (h) blocks.push('## ' + h.textContent.trim());
        b.querySelectorAll('.def b, .eg, blockquote, .prompt__text, .points li, .step__body b').forEach((n) => {
          const t = (n.textContent || '').trim();
          if (t) blocks.push('- ' + t.replace(/\s+/g, ' '));
        });
      });
      const ok = await copyText(blocks.join('\n'));
      toast(ok ? '已复制 Markdown（' + blocks.length + ' 行）' : '复制失败，请手动选择');
    });
  });
}

/* 首版筛选 + 排序：分类 chips 与折叠面板共用一份状态，条件写 URL（replaceState），popstate 恢复。
   只在渲染了筛选面板的目录页（index.html / all.html）生效；其余页面无面板，直接返回。 */
function initCatalogFilter() {
  const panel = document.querySelector('[data-filter-panel]');
  const sections = Array.from(document.querySelectorAll('[data-cat-section]'));
  if (!panel || !sections.length) return;
  const wrap = sections[0].parentElement;
  const chips = Array.from(document.querySelectorAll('[data-filter-cat]'));
  const letterMenu = panel.querySelector('[data-filter-letter-menu]');
  const letterLabel = panel.querySelector('[data-filter-letter-label]');
  const letterButtons = letterMenu ? Array.from(letterMenu.querySelectorAll('[data-filter-letter]')) : [];
  const letterSelect = letterButtons.length ? { options: letterButtons.map((b) => ({ value: b.dataset.filterLetter })) } : null;
  const hitsEl = panel.querySelector('[data-filter-hits]');
  const clearBtn = panel.querySelector('[data-filter-clear]');
  const TIER_RANK = { a: 0, b: 1, c: 2 };
  const recs = new Map();
  /* 渐进渲染追加的卡片要能被筛选识别：按 root 增量登记，已登记的跳过 */
  function scan(root) {
    const nodes = (root || document).querySelectorAll(root ? '.card' : '.cat-section .card');
    nodes.forEach((card) => {
      if (recs.has(card)) return;
      const h3 = card.querySelector('h3');
      recs.set(card, {
        card,
        zh: (h3 && h3.firstChild ? h3.firstChild.nodeValue : '').trim(),
        tier: card.dataset.tier || 'b',
        cat: card.dataset.cat || '',
        letter: (card.dataset.letter || '').toUpperCase(),
        prereq: Number(card.dataset.prereq || 0),
        hanzi: Number(card.dataset.hanzi || 0),
        updated: card.dataset.updated || '',
      });
    });
  }
  scan();
  const byZh = (x, y) => x.zh.localeCompare(y.zh, 'zh-Hans-CN');
  const comparators = {
    intro: (x, y) => (x.prereq - y.prereq) || (TIER_RANK[x.tier] - TIER_RANK[y.tier]) || (x.hanzi - y.hanzi) || byZh(x, y),
    updated: (x, y) => String(y.updated).localeCompare(String(x.updated)) || byZh(x, y),
    alpha: (x, y) => byZh(x, y),
  };
  const knownCats = new Set(chips.map((c) => c.dataset.filterCat));
  const knownLetters = new Set(letterSelect ? Array.from(letterSelect.options).map((o) => o.value) : ['all']);
  const state = { cat: 'all', tier: 'all', letter: 'all', sort: 'intro' };
  const isDefault = () => state.cat === 'all' && state.tier === 'all' && state.letter === 'all' && state.sort === 'intro';

  function readUrl() {
    const q = new URLSearchParams(location.search);
    const cat = (q.get('cat') || 'all').toLowerCase();
    const tier = (q.get('tier') || 'all').toLowerCase();
    const rawLetter = q.get('letter') || 'all';
    const letter = rawLetter.toLowerCase() === 'all' ? 'all' : rawLetter.toUpperCase();
    const sort = (q.get('sort') || 'intro').toLowerCase();
    state.cat = knownCats.has(cat) ? cat : 'all';
    state.tier = ['all', 'a', 'b', 'c'].indexOf(tier) >= 0 ? tier : 'all';
    state.letter = knownLetters.has(letter) ? letter : 'all';
    state.sort = Object.prototype.hasOwnProperty.call(comparators, sort) ? sort : 'intro';
  }
  function writeUrl() {
    const q = new URLSearchParams();
    if (state.cat !== 'all') q.set('cat', state.cat);
    if (state.tier !== 'all') q.set('tier', state.tier);
    if (state.letter !== 'all') q.set('letter', state.letter.toLowerCase());
    if (state.sort !== 'intro') q.set('sort', state.sort);
    const qs = q.toString();
    history.replaceState({ vdFilter: { cat: state.cat, tier: state.tier, letter: state.letter, sort: state.sort } }, '',
      location.pathname + (qs ? '?' + qs : '') + location.hash);
  }
  function syncControls() {
    chips.forEach((ch) => ch.setAttribute('aria-pressed', String(ch.dataset.filterCat === state.cat)));
    panel.querySelectorAll('input[name="tier"]').forEach((i) => { i.checked = i.value === state.tier; });
    panel.querySelectorAll('input[name="sort"]').forEach((i) => { i.checked = i.value === state.sort; });
    if (letterButtons.length) {
      letterButtons.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.filterLetter === state.letter)));
      if (letterLabel) letterLabel.textContent = state.letter === 'all' ? '全部' : state.letter;
    }
    if (clearBtn) clearBtn.disabled = isDefault();
  }
  function apply() {
    const cmp = comparators[state.sort];
    let hits = 0;
    sections.forEach((section) => {
      const grid = section.querySelector('.grid');
      if (!grid) return;
      const visible = [];
      Array.from(grid.children).forEach((card) => {
        const r = recs.get(card);
        if (!r) return;
        const ok = (state.cat === 'all' || r.cat === state.cat)
          && (state.tier === 'all' || r.tier === state.tier)
          && (state.letter === 'all' || r.letter === state.letter);
        card.hidden = !ok;
        if (ok) visible.push(r);
      });
      visible.sort(cmp);
      visible.forEach((r) => grid.appendChild(r.card));
      section.hidden = visible.length === 0;
      hits += visible.length;
    });
    // 分类顺序恒定：不管选哪个排序，章节都按构建时的分类顺序排列，只在章节内部排序。
    // （之前的做法是按「该分类最优卡」重排章节，导致默认排序下首屏跳到后端接口类内容。）
    sections.forEach((s) => { if (s.hidden) wrap.appendChild(s); });
    if (hitsEl) hitsEl.textContent = '命中 ' + hits + ' 条';
    syncControls();
    return hits;
  }

  chips.forEach((ch) => {
    ch.addEventListener('click', () => {
      const cat = ch.dataset.filterCat;
      state.cat = (cat === 'all' || cat === state.cat) ? 'all' : cat;
      apply();
      writeUrl();
    });
  });
  panel.querySelectorAll('input[name="tier"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      state.tier = input.value;
      apply();
      writeUrl();
    });
  });
  panel.querySelectorAll('input[name="sort"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      state.sort = input.value;
      apply();
      writeUrl();
    });
  });
  letterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = btn.dataset.filterLetter;
      state.letter = v === 'all' ? 'all' : v.toUpperCase();
      apply();
      writeUrl();
      if (letterMenu) letterMenu.open = false;
    });
  });
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      state.cat = 'all';
      state.tier = 'all';
      state.letter = 'all';
      state.sort = 'intro';
      apply();
      writeUrl();
      panel.open = false;
    });
  }
  window.addEventListener('popstate', () => {
    readUrl();
    apply();
    panel.open = !isDefault();
  });

  readUrl();
  apply();
  panel.open = !isDefault();
  return { apply, scan };
}

/* 卡片渐进渲染：首屏只交付前几张，点「显示其余 N 条」再从 data/cards-<cat>.json 补齐。
   补齐目标按卡片自带的 data-sub（分类页的二级 section）或 data-cat（首页/all 的分类 section）定位，
   每个网格已有几张就跳过几张，所以二级分组后每张卡仍落回自己那一栏。
   追加后补绑收藏、重新登记筛选记录并重跑一次 apply()，筛选/排序对新增卡片立即生效。 */
function initCatMore() {
  const buttons = Array.from(document.querySelectorAll('.cat-more'));
  if (!buttons.length) return;
  const gridMap = (attr) => {
    const map = new Map();
    document.querySelectorAll('[' + attr + ']').forEach((sec) => {
      const grid = sec.querySelector('.grid');
      if (grid) map.set(sec.getAttribute(attr), grid);
    });
    return map;
  };
  const subGrids = gridMap('data-sub-section');
  const catGrids = gridMap('data-cat-section');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const cat = btn.dataset.cat || 'all';
      const base = btn.dataset.base || '';
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = '加载中…';
      fetch(base + 'data/cards-' + cat + '.json')
        .then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
        .then((all) => {
          const list = Array.isArray(all) ? all : [];
          const buckets = new Map();
          list.forEach((html) => {
            const sub = /data-sub="([^"]*)"/.exec(html);
            const key = (sub && subGrids.has(sub[1])) ? 's:' + sub[1] : 'c:' + ((/data-cat="([^"]*)"/.exec(html) || [])[1] || '');
            if (!buckets.has(key)) buckets.set(key, []);
            buckets.get(key).push(base ? html.split('href="t/').join('href="' + base + 't/') : html);
          });
          const grids = [];
          buckets.forEach((cards, key) => {
            const sub = key.slice(2);
            const grid = key[0] === 's' ? subGrids.get(sub) : catGrids.get(sub);
            if (!grid) return;
            const have = grid.querySelectorAll(':scope > .card').length;
            const rest = cards.slice(have);
            if (!rest.length) return;
            grid.insertAdjacentHTML('beforeend', rest.join(''));
            grids.push(grid);
          });
          btn.hidden = true;
          btn.textContent = label;
          grids.forEach((grid) => bindCardFav(grid));
          if (catalogFilter) { grids.forEach((grid) => catalogFilter.scan(grid)); catalogFilter.apply(); }
        })
        .catch(() => {
          btn.disabled = false;
          btn.textContent = '加载失败，点击重试';
        });
    });
  });
}

/* 分类页左侧二级目录：滚动到哪一段就把 aria-current 挪到那一项（无 JS 时留在第一项） */
function initSubNav() {
  const nav = document.querySelector('.catalog-subnav');
  if (!nav || !('IntersectionObserver' in window)) return;
  const links = Array.from(nav.querySelectorAll('a[href^="#"]'));
  const pairs = links.map((a) => [a, document.getElementById(a.getAttribute('href').slice(1))]).filter((p) => p[1]);
  if (!pairs.length) return;
  const setCurrent = (active) => links.forEach((a) => {
    if (a === active) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  const io = new IntersectionObserver((entries) => {
    const hit = entries.filter((e) => e.isIntersecting)
      .sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0];
    if (!hit) return;
    const found = pairs.find((p) => p[1] === hit.target);
    if (found) setCurrent(found[0]);
  }, { rootMargin: '-140px 0px -55% 0px' });
  pairs.forEach((p) => io.observe(p[1]));
}

/* 更新日志：左栏月份跳转 + 右栏类型筛选（其他页没有这些节点，直接返回）。
   筛选用 aria-pressed 表达状态，类型写进 URL 的 ?type=all|feature|new，刷新与分享都能还原；
   「功能更新」= improve + fix，「新增词汇」= new，与构建期的 data-log-kinds 对齐。 */
function initLogFilter() {
  const timeline = document.querySelector('[data-log-timeline]');
  if (!timeline) return;
  const pills = Array.from(document.querySelectorAll('[data-log-filter]'));
  if (!pills.length) return;
  const entries = Array.from(timeline.querySelectorAll('[data-log-entry]'));
  const months = Array.from(timeline.querySelectorAll('[data-log-month]'));
  const jumps = Array.from(document.querySelectorAll('[data-log-jump]'));
  const known = new Set(pills.map((p) => p.dataset.logFilter));
  const readUrl = () => {
    const t = (new URLSearchParams(location.search).get('type') || 'all').toLowerCase();
    return known.has(t) ? t : 'all';
  };
  let type = readUrl();
  const jumpOf = new Map(jumps.map((a) => [a.dataset.logJump, a]));
  const current = () => {
    let best = null;
    months.forEach((m) => { if (!m.hidden && m.getBoundingClientRect().top <= 140) best = m; });
    if (!best) best = months.find((m) => !m.hidden) || null;
    jumps.forEach((a) => {
      const on = !!best && a.dataset.logJump === best.id;
      if (on) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    return best;
  };
  const apply = () => {
    entries.forEach((entry) => {
      const kinds = (entry.dataset.logKinds || '').split(' ');
      entry.hidden = type !== 'all' && kinds.indexOf(type) < 0;
    });
    months.forEach((month) => {
      const on = !!month.querySelector('[data-log-entry]:not([hidden])');
      month.hidden = !on;
      const link = jumpOf.get(month.id);
      const item = link && link.closest('li');
      if (item) item.hidden = !on;
    });
    pills.forEach((pill) => pill.setAttribute('aria-pressed', String(pill.dataset.logFilter === type)));
    current();
  };
  const writeUrl = () => {
    const q = new URLSearchParams(location.search);
    if (type === 'all') q.delete('type'); else q.set('type', type);
    const qs = q.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  };
  pills.forEach((pill) => {
    pill.addEventListener('click', () => {
      type = pill.dataset.logFilter;
      apply();
      writeUrl();
    });
  });
  /* 点月份滚到对应那一段；减少动效时直接跳，不做平滑滚动 */
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  jumps.forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = document.getElementById(a.dataset.logJump);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', '#' + a.dataset.logJump);
      current();
    });
  });
  window.addEventListener('scroll', current, { passive: true });
  apply();
}

let catalogFilter = null;

initFav();
initCopyMarkdown();
initSpeak();
initCursorRing();
initNavSearch();
initTermKeys();
initTheme();
initSectionNav();
initToc();
catalogFilter = initCatalogFilter();
initTierFilter();
initCardFav();
initCatMore();
initSubNav();
initDemoUi();
initDemoFocus();
initRowFocus();
initAppDemo();
initPipeline();
initDuoFocus();
initMotionDemos();
initToTop();
initScrollReveal();
initScrollProgress();
initAccentMenu();
initSearch();
initFavoritesPage();
initLogFilter();
const slugMatch = location.pathname.match(/\/t\/([a-z0-9-]+)\.html$/);
if (slugMatch) markRead(slugMatch[1])
