/* src/main.js — 交互层：复制提示词 / 步进演示 / 自测题。
   约束：所有正文都在静态 HTML 里，这个文件只负责切换与反馈，断网也能用。 */

/* 小工具：减少动效 / URL 参数 / 站点根路径 / 事件委托（module 作用域，不污染全局） */
const prefersReduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const urlParams = () => new URLSearchParams(location.search);
const urlParam = (k) => urlParams().get(k);
const basePath = () => { const m = document.querySelector('main'); return (m && m.getAttribute('data-base')) || ''; };
const delegate = (root, type, sel, fn) => root.addEventListener(type, (e) => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(t, e); });
/* Escape 只装一个 document 监听，各演示按登记顺序领走 */
const escHooks = [];
const onEsc = (fn) => {
  escHooks.push(fn);
  if (escHooks.length === 1) {
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') escHooks.forEach((f) => f()); });
  }
};

/* 全站唯一的反馈气泡，同时是全站反馈的读屏播报区：role=status 等价于 aria-live=polite，
   复制成功/失败、收藏/取消收藏都从这一处播报，不再新造第二个 live 区域
   （页面里那 9 个 aria-live 在每节末尾的 .cat-status 上，管的是卡片加载，不是点击反馈）。
   传 href 时气泡本身是个链接（「已收藏 · 去收藏页」点得动），标签名随形态切换。 */
/* 卡片入场动画：走 CSS 类 .card-in（120ms 淡入），逐张写 animation-delay 做 stagger。
   不用 WAAPI 是有意的——animationName / animation-delay 都要能被直接读出来，
   减少动效时由 CSS 媒体查询整段关掉，退化成直接出现。 */
const PLAY_GAP = 24;
const addIn = (nodes, gap) => {
  nodes.forEach((el, i) => {
    if (gap) el.style.animationDelay = Math.min(i, 12) * gap + 'ms';
    el.classList.add('card-in');
  });
};
/* 已经存在的卡片要重放：先摘类、强制一次重排、再挂回去（筛选后整批淡入用这条） */
const replayIn = (nodes) => {
  if (!nodes.length) return;
  nodes.forEach((el) => el.classList.remove('card-in'));
  void document.body.offsetWidth;
  addIn(nodes, 0);
};

/* 提示条：href 给了就渲染成 <a>（「已收藏 · 去收藏页」那条，点气泡即跳转）；
   第四个参数是可选的动作按钮 { label, run }，只给会丢数据的操作（收藏撤销）用。
   带动作时不设固定 ms，气泡停 6 秒——1.2 秒就消失的「撤销」等于没给机会。 */
function toast(msg, href, ms, action) {
  let el = document.querySelector('.toast');
  if (el && Boolean(href) !== (el.tagName === 'A')) { el.remove(); el = null; }
  if (!el) {
    el = document.createElement(href ? 'a' : 'div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    if (href) el.style.textDecoration = 'none';
    document.body.appendChild(el);
  }
  if (href) el.setAttribute('href', href); else el.removeAttribute('href');
  el.textContent = msg;
  el.classList.toggle('has-action', Boolean(action));
  if (action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast__action';
    btn.setAttribute('data-undo', '');
    btn.textContent = action.label;
    btn.addEventListener('click', () => {
      clearTimeout(toast._t);
      el.classList.remove('is-on');
      action.run();
    });
    el.appendChild(btn);
  }
  el.classList.add('is-on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('is-on'), ms || (action ? 6000 : 1500));
}

/* 动效页的堆叠提示：每条一个节点，旧的不被新的一条顶掉（与下面的全站单条 toast 分开） */
function toastStack(msg) {
  const toaster = document.querySelector('[data-toaster]');
  if (!toaster) return;
  const el = document.createElement('div');
  el.className = 'md-toast';
  el.textContent = msg;
  toaster.appendChild(el);
  setTimeout(() => { el.classList.add('is-out'); setTimeout(() => el.remove(), 200); }, 2000);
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

/* 复制按钮的「已复制 ✓」态：只换文字标签，图标留着；1.2s 后复原成原始文案。
   html[data-page="term"] .agent-prompt-copy-btn.is-copied 已有绿色态，可以直接复用。 */
function flashCopied(btn, label, ms) {
  const target = btn.querySelector('.detail-copy-label') || btn.querySelector('span:last-of-type') || btn;
  if (!btn.dataset.copyLabel) btn.dataset.copyLabel = target.textContent;
  target.textContent = label;
  btn.classList.add('is-copied');
  clearTimeout(btn._copyT);
  btn._copyT = setTimeout(() => {
    target.textContent = btn.dataset.copyLabel;
    btn.classList.remove('is-copied');
  }, ms || 1200);
}

/* 剪贴板被拒时把正文选中，让「请手动选择」离 Ctrl+C 只差一次按键 */
function selectContents(el) {
  try {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  } catch (e) {}
}

function initCopy() {
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.getAttribute('data-copy');
      const src = document.querySelector('[data-copy-src="' + key + '"]');
      if (!src) return;
      const text = src.textContent.trim();
      const en = isEnPage();
      if (!text) { toast(en ? 'This prompt is empty' : '这段提示词是空的', '', 1200); return; }
      if (!(await copyText(text))) {
        selectContents(src);
        toast(en ? 'Copy failed — select the text and copy it' : '复制失败，请手动选择', '', 1600);
        return;
      }
      flashCopied(btn, en ? 'Copied ✓' : '已复制 ✓');
      toast(en ? 'Copied ' + text.length + ' characters' : '已复制 ' + text.length + ' 字', '', 1200);
    });
  });
}

/* ---------- 本地存储：收藏与已读 ---------- */
const KEY_FAV = 'vd:fav';
const KEY_READ = 'vd:read';
const readSet = (k) => { try { return new Set(JSON.parse(localStorage.getItem(k) || '[]')); } catch (e) { return new Set(); } };
const writeSet = (k, s) => { try { localStorage.setItem(k, JSON.stringify([...s].slice(0, 200))); } catch (e) {} };

/* 导航「收藏」上的计数徽标：读的就是同一个 vd:fav，数量为 0 时连节点都不留（不留空壳）。
   属性叫 data-fav-badge 而不是 data-fav-count：收藏页模板已经用 data-fav-count="term|style|fx" 表示各段计数，不能撞名。
   中英两站的导航项都以 favorites.html 结尾，一个选择器覆盖 742×2 个词条页与目录页。 */
function syncFavBadge() {
  const link = document.querySelector('.nav-primary a[href$="favorites.html"]');
  if (!link) return;
  const n = readSet(KEY_FAV).size;
  let badge = link.querySelector('[data-fav-badge]');
  if (!n) { if (badge) badge.remove(); return; }
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'nav-fav-count';
    badge.setAttribute('data-fav-badge', '');
    link.appendChild(badge);
  }
  badge.textContent = String(n);
}

function markRead(slug) {
  if (!slug) return;
  const read = readSet(KEY_READ);
  if (read.has(slug)) return;
  read.add(slug);
  writeSet(KEY_READ, read);
}

/* ---------- 站内搜索：读 index.json，本地过滤 ---------- */
/* 两份索引各管一侧，按 html lang 分叉：中文页读站点根的 index.json（首屏要加载的那份，
   给它加英文字段就是白白胖一圈），英文页读 en/index.json（英文名 + 英文一句话定义，
   由 build 从 terms-en 的 definition 生成）。差异只有文件名，URL 候选与兜底同一条。 */
const indexFile = () => (isEnPage() ? 'en/index.json' : 'index.json');
let searchIndex = null;
async function loadIndex() {
  if (searchIndex) return searchIndex;
  const base = basePath();
  const rel = indexFile();
  const candidates = [base + rel, '/vibe-dictionary/' + rel, rel];
  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      searchIndex = await res.json();
      return searchIndex;
    } catch (e) {}
  }
  throw new Error(rel + ' 读取失败');
}

/* 英文搜索结果行：与 /en/index.html 的 .trow 同一形态——英文名主位、中文名副标签、链接走 en/t/，
   第三行是英文一句话定义（en/index.json 的 d）。中文页的搜索结果卡也是三行，两边行数对齐。 */
function mkSearchRow(t, base) {
  const li = document.createElement('li');
  li.className = 'trow';
  const a = document.createElement('a');
  a.href = base + 'en/t/' + t.s + '.html';
  const main = document.createElement('span');
  main.className = 'trow__main';
  const b = document.createElement('b');
  b.textContent = t.e || t.s;
  const i = document.createElement('i');
  i.textContent = t.z || '';
  main.appendChild(b);
  main.appendChild(i);
  // 第三行：英文一句话定义。索引里没有 d 时整行不渲染（不留一条空行）
  if (t.d) {
    const desc = document.createElement('span');
    desc.className = 'trow__desc';
    desc.textContent = t.d;
    main.appendChild(desc);
  }
  const arrow = document.createElement('span');
  arrow.className = 'trow__arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '→';
  a.appendChild(main);
  a.appendChild(arrow);
  li.appendChild(a);
  return li;
}

/* 编辑距离：只为「你打的字跟哪个词长得像」服务，两个词都很短，朴素实现够用，不引库 */
function editDistance(a, b) {
  const m = a.length, n = b.length;
  if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/* 「猜你在找」：零命中时给三条最接近的词条。三档相似度取最好的一档——
   完全相等 0 < 互为子串 1 < 1 + 编辑距离/较长词长；中文名、英文名、别名都参与，
   1.75 以上算「不像」直接不给，宁可少给也不给错。 */
function nearMisses(index, query, limit) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !Array.isArray(index)) return [];
  // 拼写宽容度按语言分开：中文一个字就是一个词，差两三个字仍然意思相近；
  // 英文差一个字母就是另一个词，只收真正的拼写错误（<=2 个编辑）。
  const loose = /[\u3400-\u9fff]/.test(q) ? 0.7 : 0.25;
  const out = [];
  index.forEach((t) => {
    let best = Infinity;
    [t.z, t.e].concat(t.a || []).forEach((key) => {
      const k = String(key || '').toLowerCase();
      if (!k || best === 0) return;
      if (k === q) best = 0;
      else if (best > 1 && (k.includes(q) || q.includes(k))) best = 1;
      else if (best > 1) {
        const d = editDistance(k, q);
        const len = Math.max(k.length, q.length);
        if (d <= 2 || d / len <= loose) best = Math.min(best, 1 + d / len);
      }
    });
    if (best < 1.75) out.push({ t, s: best });
  });
  out.sort((x, y) => x.s - y.s || String(x.t.z).localeCompare(String(y.t.z)));
  return out.slice(0, limit).map((x) => x.t);
}

/* 零命中兜底：骨架由模板渲染（<div data-search-empty hidden> 里 p>q + ul[data-search-sug] + 浏览全部链接），
   这里只负责填 <q> 与三条「猜你在找」，再切 hidden；有结果时收起并清空。
   容器不存在（模板侧还没落地）就整段静默跳过，不报错也不造第二个兜底。 */
function renderSearchEmpty(query, hide) {
  const box = document.querySelector('[data-search-empty]');
  if (!box) return;
  const list = box.querySelector('[data-search-sug]');
  if (hide) {
    box.hidden = true;
    if (list) list.textContent = '';
    return;
  }
  const en = isEnPage();
  const q = box.querySelector('q');
  if (q) q.textContent = String(query || '');
  const hits = nearMisses(searchIndex, query, 3);
  if (list) {
    list.textContent = '';
    const base = basePath();
    hits.forEach((t) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = base + (en ? 'en/t/' : 't/') + t.s + '.html';
      a.textContent = en ? (t.e || t.z) : t.z;
      li.appendChild(a);
      list.appendChild(li);
    });
    const cap = box.querySelector('[data-sug-label]');
    if (hits.length && !cap) {
      const label = document.createElement('p');
      label.setAttribute('data-sug-label', '');
      label.textContent = en ? 'Closest matches:' : '猜你在找：';
      list.parentNode.insertBefore(label, list);
    } else if (!hits.length && cap) cap.remove();
  }
  box.hidden = false;
}

function renderResults(listEl, hintEl, items, query) {
  const en = isEnPage();
  listEl.textContent = '';
  // 有结果就收起零命中兜底，零命中才填它（hide 传的是「有没有结果」）
  renderSearchEmpty(query, items.length > 0);
  if (!query) { hintEl.textContent = en ? 'Type to see results' : '输入后显示结果'; return; }
  if (!items.length) { hintEl.textContent = en ? 'No term matches “' + query + '”' : '没有匹配「' + query + '」的词条'; return; }
  hintEl.textContent = en ? items.length + (items.length === 1 ? ' result' : ' results') : '找到 ' + items.length + ' 条';
  const base = basePath();
  items.slice(0, 50).forEach((t) => {
    if (en) { listEl.appendChild(mkSearchRow(t, base)); return; }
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
  const scored = hits.map((t) => ({ t, s: rankTerm(t, keys[0]) }));
  scored.sort((a, b) => b.s - a.s || String(a.t.z).localeCompare(String(b.t.z)));
  return scored.map((x) => x.t);
}

/* 主题色：读写 localStorage，作用于 html[data-accent]；head 里的内联脚本已预置避免闪烁 */
/* 主题色：6 组预设 + 任意自定义色；自定义走 --accent-custom，其余变量由 CSS color-mix 派生 */
/* 主题色：12 组预设 + 色相滑杆自定义（hsl→hex，无原生取色器），预设存 slug、自定义存色相 */
function initAccentMenu() {
  const KEY = 'vd:accent';
  const HUE_KEY = 'vd:accent-hue';
  const menu = document.querySelector('[data-accent-menu]');
  if (!menu) return;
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

  delegate(menu, 'click', '.accent-dot', (dot) => {
    apply(dot.dataset.accent);
    try { localStorage.setItem(KEY, dot.dataset.accent); } catch (e) {}
    menu.open = false;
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
  const loadFail = () => (isEnPage() ? 'Search index failed to load. Open the site through a local server.' : '搜索索引加载失败，请检查是否通过本地服务器打开');
  if (!input || !listEl || !hintEl) return;
  let timer = 0;
  const run = async (q) => {
    try {
      const idx = await loadIndex();
      renderResults(listEl, hintEl, filter(idx, q), q);
    } catch (e) { hintEl.textContent = loadFail(); }
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => run(input.value), 120);
  });
  input.focus();
  // ⑲ ?q= 深链：中英两边同一套——先回填输入框，再就地触发一次联想，
  // 渲染走与手动输入完全相同的一条 debounce 路径（以前是两条分头写的）
  const qParam = urlParam('q');
  if (qParam) {
    input.value = qParam;
    input.dispatchEvent(new Event('input'));
  }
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
  btn.setAttribute('aria-label', (isEnPage() ? 'Remove ' : '取消收藏 ') + label);
  btn.innerHTML = STAR_SVG;
  btn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    removeFav(key, card);
  });
  return btn;
}

/* 取消收藏：写回存储 → 摘掉这张卡 → 段标题计数与空态一起同步 → 给一次撤销机会。
   撤销要能把卡放回原位，所以摘之前先记下原来的父节点与下一个兄弟；加回时照原位插回去，
   计数与空态仍交给 syncFavSections 重算，不另写一套。 */
function removeFav(key, card) {
  const en = isEnPage();
  const favs = readSet(KEY_FAV);
  favs.delete(key);
  writeSet(KEY_FAV, favs);
  const parent = card && card.parentNode ? card.parentNode : null;
  const next = card ? card.nextSibling : null;
  if (parent) parent.removeChild(card);
  syncFavSections();
  syncFavBadge();
  toast(en ? 'Removed' : '已取消收藏', '', 0, {
    label: en ? 'Undo' : '撤销',
    run: () => {
      const back = readSet(KEY_FAV);
      back.add(key);
      writeSet(KEY_FAV, back);
      if (parent) parent.insertBefore(card, next && next.parentNode === parent ? next : null);
      syncFavSections();
      syncFavBadge();
      toast(en ? 'Restored' : '已恢复收藏', '', 1500);
    },
  });
}

/* 收藏页侧栏收起来的分组多于这个数，才给「还有 N 个分类没有收藏」的展开入口。
   少几个就当它不存在——为了省掉的几行噪声再做一个折叠控件，噪声反而换了个形状。 */
const SUBNAV_MORE_LIMIT = 3;
/* 侧栏一次成型后的行序与 <details> 容器：每次重算都按这份顺序重排，行不会因为挪进挪出而乱序 */
let subnavFold = null;

/* 收藏页侧栏：只留真的 ≥1 条收藏的分组行，计数为 0 的收进 <details>。
   返回是否还剩至少一行在台面上——全部为 0 时调用方要整列收起，空态自己会说话。 */
function foldEmptySubnavRows(nav) {
  if (!subnavFold || subnavFold.nav !== nav) {
    const more = document.createElement('details');
    more.className = 'subnav-more';
    more.dataset.subnavMore = '';
    const summary = document.createElement('summary');
    summary.className = 'subnav-more__summary';
    const list = document.createElement('div');
    list.className = 'subnav-more__list';
    more.append(summary, list);
    nav.appendChild(more);
    subnavFold = { nav, more, summary, list, rows: Array.from(nav.querySelectorAll('a')) };
  }
  const fold = subnavFold;
  let shown = 0;
  fold.rows.forEach((row) => {
    const span = row.querySelector('[data-group-count]');
    const n = span ? Number(span.textContent) || 0 : 0;
    const home = n > 0 ? nav : fold.list;
    if (n > 0) shown++;
    // 构建期这些行是带 hidden 出来的（水合前不铺几十个「某某 0」），数完才放行
    row.hidden = false;
    // 顺序即行序：一行一行插在 <details> 前面，收起来的按原序进它的列表
    if (row.parentNode !== home) home.insertBefore(row, home === nav ? fold.more : null);
  });
  const hidden = fold.rows.length - shown;
  const manyHidden = hidden > SUBNAV_MORE_LIMIT;
  fold.more.hidden = !manyHidden;
  if (!manyHidden) fold.more.open = false;
  fold.summary.textContent = isEnPage()
    ? hidden + ' more categories with nothing saved'
    : '还有 ' + hidden + ' 个分类没有收藏';
  return shown > 0;
}

/* 段标题「词条 N / 风格 N / 动效 N」、侧栏与胶囊上的分组计数、空态：计数只认网格里真实存在的卡片数。
   词条那一段的卡片按「分类 / 二级分类」落进构建期就渲染好的网格（data-fav-grid），
   这里逐格数一遍：某个二级分类的格子空了，它的 section 与侧栏那一行一起收起；整段空了连词条段一起收起。
   分组 section 的显示/隐藏不在这里直接写 hidden——胶囊筛选也管同一批 section，
   两个 owner 会互相覆盖，所以这里只写 data-filled，由 initGroupFilter 统一算 hidden。 */
function syncFavSections() {
  const setCount = (key, n) => {
    document.querySelectorAll('[data-group-count="' + key + '"]').forEach((el) => { el.textContent = String(n); });
  };
  const perCat = new Map();
  document.querySelectorAll('[data-fav-grid]').forEach((grid) => {
    const key = grid.dataset.favGrid || '';
    const at = key.indexOf('/');
    const cat = at < 0 ? key : key.slice(0, at);
    const sub = at < 0 ? '' : key.slice(at + 1);
    const n = grid.querySelectorAll(':scope > .card').length;
    setCount(key, n);
    if (sub && sub !== '-') {
      const subSec = grid.closest('.subsec');
      if (subSec) subSec.hidden = n === 0;
    }
    perCat.set(cat, (perCat.get(cat) || 0) + n);
  });
  perCat.forEach((n, cat) => setCount(cat, n));
  document.querySelectorAll('[data-cat-section]').forEach((sec) => {
    sec.dataset.filled = (perCat.get(sec.dataset.catSection) || 0) > 0 ? '1' : '0';
  });
  // 胶囊：计数为 0 的整枚隐藏（侧栏行不在这里隐藏，交给 foldEmptySubnavRows 收进折叠区）
  document.querySelectorAll('[data-group-count]').forEach((el) => {
    const n = Number(el.textContent) || 0;
    const chip = el.closest('[data-filter-group]');
    if (chip && chip.dataset.filterGroup !== 'all') chip.hidden = n === 0;
  });

  const termTotal = [...perCat.values()].reduce((a, b) => a + b, 0);
  const styleGrid = document.getElementById('favStyleGrid');
  const fxGrid = document.getElementById('favFxGrid');
  const counts = { term: termTotal, style: styleGrid ? styleGrid.children.length : 0, fx: fxGrid ? fxGrid.children.length : 0 };
  let total = 0;
  ['term', 'style', 'fx'].forEach((kind) => {
    total += counts[kind];
    const sec = document.getElementById(kind === 'term' ? 'favSecTerm' : kind === 'style' ? 'favSecStyle' : 'favSecFx');
    if (!sec) return;
    const badge = sec.querySelector('[data-fav-count]');
    if (badge) badge.textContent = String(counts[kind]);
    sec.hidden = counts[kind] === 0;
  });
  const allChip = document.querySelector('[data-filter-group="all"] [data-group-count]');
  if (allChip) allChip.textContent = String(total);
  const empty = document.getElementById('favEmpty');
  if (empty) empty.hidden = total > 0;
  // 一行收藏都没有时侧栏整列收起（复用布局已有的 .no-side），空态才占满内容宽度
  const aside = document.querySelector('.catalog-layout .catalog-sidebar');
  if (aside) {
    const subnav = aside.querySelector('.catalog-subnav');
    const anyRow = subnav ? foldEmptySubnavRows(subnav) : true;
    aside.hidden = !anyRow;
    const layout = aside.closest('.catalog-layout');
    if (layout) layout.classList.toggle('no-side', !anyRow);
  }
  if (favGroupFilter) favGroupFilter.apply();
}

function mkFavCardHead(t, withRemove, card) {
  const head = document.createElement('div');
  head.className = 'card-head';
  const link = document.createElement('a');
  link.className = 'card-title-group card-title-link';
  // 英文页的卡片链到英文词条页，标题只留英文名（中文名落在英文页就是汉字残留）
  const en = isEnPage();
  link.href = (en ? 'en/t/' : 't/') + t.s + '.html';
  const h3 = document.createElement('h3');
  h3.textContent = en ? t.e : t.z;
  if (!en) {
    const span = document.createElement('span');
    span.textContent = t.e;
    h3.appendChild(span);
  }
  link.appendChild(h3);
  head.appendChild(link);
  if (withRemove) head.appendChild(mkFavRemove(t.s, en ? t.e : t.z, card));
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
  // 英文页不放摘要行：index.json 里的 d 是中文定义的前 40 字，贴到英文卡上就是汉字残留。
  // 英文摘要只在服务端渲染的 en/ 页面里存在，前端拿不到，所以英文卡只出英文名 + 本机落款。
  if (!isEnPage()) {
    const tagline = document.createElement('div');
    tagline.className = 'card-tagline card-quote';
    tagline.textContent = '「' + (t.d || '') + '」';
    card.appendChild(tagline);
  }
  const demo = document.createElement('div');
  demo.className = 'card-demo';
  const note = document.createElement('span');
  note.className = 'cd cd--note';
  note.textContent = isEnPage() ? 'Saved on this device' : (t.c || '') + ' · 收藏于本机';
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
  const base = basePath();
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
  /* 卡片落格：构建期按「分类 / 二级分类」渲染好了网格（data-fav-grid="<分类>/<二级>"），
     二级分类对不上（词条没有 sub，或 sub 不在 subcats.json 里）就落该分类的 "-" 兜底格，
     分类本身对不上才退回容器本身，卡片不会因为分组而丢。 */
  const cellFor = (t, subs) => favGrid.querySelector('[data-fav-grid="' + t.c + '/' + (subs[t.s] || '-') + '"]')
    || favGrid.querySelector('[data-fav-grid="' + t.c + '/-"]')
    || favGrid;
  Promise.all([loadIndex(), loadFavData()]).then((results) => {
    const idx = results[0];
    const data = results[1];
    const byslug = new Map(idx.map((t) => [t.s, t]));
    const styleMap = new Map((data.styles || []).map((s) => [s.slug, s]));
    const fxMap = new Map((data.fx || []).map((f) => [f.id, f]));
    const subs = data.subs || {};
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
      if (t) cellFor(t, subs).appendChild(mkFavCard(t, true));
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

/* 滚动显现：区块进入视口时淡入上移 */
function initScrollReveal() {
  if (prefersReduce()) return;
  if (!('IntersectionObserver' in window)) return;
  const targets = document.querySelectorAll('.sec, .md-card, .scard, .trow');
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

/* 英文词条页自测：与中文侧同机制（点选项才算、点完才显示对错与解析、可重做）。
   中文页的这套逻辑是每页内联脚本 + .flow-practice-option；英文页 742 页共用这里一份，
   DOM 用 [data-enquiz] 划定作用域，所以中文页（没有 data-enquiz）完全不受影响。 */
function initEnQuiz() {
  document.querySelectorAll('[data-enquiz]').forEach((box) => {
    const answer = Number(box.getAttribute('data-answer'));
    const explain = box.querySelector('[data-quiz-explain]');
    const reset = box.querySelector('[data-quiz-reset]');
    const opts = Array.from(box.querySelectorAll('[data-quiz-opt]'));
    if (!opts.length) return;
    const clear = () => opts.forEach((o) => { o.classList.remove('is-right', 'is-wrong'); o.setAttribute('aria-pressed', 'false'); });
    opts.forEach((btn, i) => {
      btn.addEventListener('click', () => {
        clear();
        btn.classList.add(i === answer ? 'is-right' : 'is-wrong');
        btn.setAttribute('aria-pressed', 'true');
        if (i !== answer && answer >= 0 && opts[answer]) opts[answer].classList.add('is-right');
        if (explain) explain.hidden = false;
        if (reset) reset.hidden = false;
      });
    });
    if (reset) reset.addEventListener('click', () => {
      clear();
      if (explain) explain.hidden = true;
      reset.hidden = true;
      opts[0].focus();
    });
  });
}

/* 英文词条页的「复制为 Markdown」：中文侧是每页一段内联脚本 + 结构化字段，英文侧 742 页共用
   这一份，直接从页面已有的区块取文本——所以不需要新写英文正文，也不会与页面漂移。
   只在英文页生效：中文页仍走自己那段内联脚本（toast 文案与字段选取都是中文侧的历史行为）。 */
function enTermMarkdown() {
  const body = document.querySelector('.detail-body');
  if (!body) return '';
  const clean = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const out = [];
  const h1 = body.querySelector('h1');
  // h1 里的 <em> 是中文名，复制出去只留英文名
  if (h1) {
    const clone = h1.cloneNode(true);
    const em = clone.querySelector('em');
    if (em) em.remove();
    out.push('# ' + clean(clone));
  }
  body.querySelectorAll(':scope > section[id]').forEach((sec) => {
    if (sec.hasAttribute('data-enquiz')) return;
    const title = clean(sec.querySelector('h2'));
    if (!title) return;
    out.push('', '## ' + title);
    sec.querySelectorAll(':scope > .lead, :scope > .block__note').forEach((p) => out.push(clean(p)));
    const pre = Array.from(sec.querySelectorAll(':scope > p code')).map((c) => c.textContent.trim());
    if (pre.length) out.push(pre.join(', '));
    sec.querySelectorAll('.enstep').forEach((s, i) => out.push((i + 1) + '. **' + clean(s.querySelector('b')) + '** — ' + clean(s.querySelector('p'))));
    sec.querySelectorAll('.point').forEach((p) => {
      out.push('', '### ' + clean(p.querySelector('h3')).replace(/^\d+\s*/, ''));
      out.push(clean(p.querySelector('p')));
    });
    sec.querySelectorAll('.prompt2__col').forEach((c) => out.push('- **' + clean(c.querySelector('b')) + '**: ' + clean(c.querySelector('p'))));
    const rel = Array.from(sec.querySelectorAll('.learning-links a strong')).map(clean);
    if (rel.length) out.push(rel.map((n) => '- ' + n).join('\n'));
  });
  return out.join('\n').trim();
}

function initEnTermCopy() {
  const btn = document.querySelector('[data-copy-md-term]');
  if (!btn || !isEnPage()) return;
  btn.addEventListener('click', async () => {
    const md = enTermMarkdown();
    if (!md) { toast('Nothing to copy on this page', '', 1200); return; }
    if (!(await copyText(md))) {
      selectContents(document.querySelector('.detail-body') || btn);
      toast('Copy failed — select the text and copy it', '', 1600);
      return;
    }
    flashCopied(btn, 'Copied ✓');
    toast('Copied as Markdown', '', 1200);
  });
}

/* 回到顶部：滚过一屏才出现 */
function initToTop() {
  const btn = document.querySelector('[data-to-top]');
  if (!btn) return;
  const onScroll = () => {
    const vis = window.scrollY > window.innerHeight * 0.9;
    btn.hidden = false;
    btn.classList.toggle('is-on', vis);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: prefersReduce() ? 'auto' : 'smooth' });
  });
}

/* ㉑ 第三波：24 个新增动效演示的交互绑定 */
function initMotionNew() {
  document.querySelectorAll('[data-toast-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => toastStack('这是一条堆叠提示 ' + (document.querySelectorAll('[data-toaster] > *').length + 1)));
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
      const y = (r.top - innerHeight / 2) * -0.06;
      el.style.transform = 'translateY(' + y.toFixed(1) + 'px)';
      // 前景（标题与副标题）反向挪 0.7 倍：同一屏里背景与前景速度不同，才有纵深
      el.style.setProperty('--py', y.toFixed(1) + 'px');
    }, { passive: true });
  });
  document.querySelectorAll('[data-loupe]').forEach((box) => {
    box.addEventListener('pointermove', (e) => {
      const r = box.getBoundingClientRect();
      box.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      box.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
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
      const bad = !/^1[3-9]\d{9}$/.test(input.value.trim());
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
    let drag = null;
    const close = () => {
      mask.hidden = true;
      panel.hidden = true;
      panel.style.transform = '';
      panel.style.transition = '';
    };
    btn.addEventListener('click', () => { mask.hidden = false; panel.hidden = false; panel.style.transform = ''; });
    mask.addEventListener('click', close);
    wrap.querySelector('[data-drawer2-close]').addEventListener('click', close);
    // 按住面板向右拖可关：跟手位移，拖过面板一半宽（最多 80px）就关，否则弹回原位
    panel.addEventListener('pointerdown', (e) => {
      drag = { id: e.pointerId, x: e.clientX, dx: 0 };
      panel.setPointerCapture(e.pointerId);
      panel.style.transition = 'none';
    });
    panel.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dx = Math.max(0, e.clientX - drag.x);
      panel.style.transform = 'translate3d(' + drag.dx + 'px,0,0)';
    });
    const end = (e) => {
      if (!drag || (e.pointerId && e.pointerId !== drag.id)) return;
      const far = drag.dx > Math.min(panel.offsetWidth * 0.5, 80);
      drag = null;
      panel.style.transition = '';
      if (far) close(); else panel.style.transform = '';
    };
    panel.addEventListener('pointerup', end);
    panel.addEventListener('pointercancel', end);
    onEsc(() => { if (!panel.hidden) close(); });
  });
}

/* 动效示范页：26 个微交互，全部原生实现 */
function initMotionGroup0() {
// 下拉菜单
  document.querySelectorAll('[data-dd-toggle]').forEach((btn) => {
    const dd = btn.parentElement;
    const list = btn.parentElement.querySelector('[data-dd-list]');
    const close = () => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', () => {
      const open = list.hidden;
      list.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    });
    // 点外面收起：挂在 document 上，点击点落在 .md-dd 之外才算外面
    document.addEventListener('click', (e) => { if (!dd.contains(e.target)) close(); });
    onEsc(close);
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
  initCarousel();
  initMotionTabs();
  initSwipeRows();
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
  onEsc(() => {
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

/* 轮播：左右按钮、左右方向键、按住拖动三种操作；位移只写 transform，不触发重排。
   两端不循环（首/尾页按钮置 disabled）——拖出边界按 0.35 阻尼回弹，松手吸附到最近一页。
   prefers-reduced-motion 下过渡由全局规则关掉，这里也直接跳位。 */
function initCarousel() {
  document.querySelectorAll('.md-carousel').forEach((box) => {
    const track = box.querySelector('[data-carousel-track]');
    if (!track) return;
    const prev = box.querySelector('[data-carousel-prev]');
    const next = box.querySelector('[data-carousel-next]');
    const last = track.children.length - 1;
    if (last < 1) return;
    let i = 0;
    let drag = null;
    let pageW = 1;
    const width = () => (pageW = box.clientWidth || 1);
    const place = (px, animate) => {
      track.style.transition = animate && !prefersReduce() ? '' : 'none';
      track.style.transform = 'translate3d(' + px + 'px,0,0)';
    };
    const paint = (animate) => {
      place(-i * width(), animate !== false);
      if (prev) prev.disabled = i <= 0;
      if (next) next.disabled = i >= last;
    };
    const go = (n) => { i = Math.min(last, Math.max(0, n)); paint(true); };
    if (prev) prev.addEventListener('click', () => go(i - 1));
    if (next) next.addEventListener('click', () => go(i + 1));
    // 焦点在 ← / → 按钮上时按键会冒泡到这里
    box.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') go(i - 1);
      else if (e.key === 'ArrowRight') go(i + 1);
    });
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, dx: 0, w: width(), base: -i * pageW };
      track.setPointerCapture(e.pointerId);
      place(drag.base, false);
    });
    track.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const min = -last * drag.w;
      let px = drag.base + (e.clientX - drag.x);
      if (px > 0) px *= 0.35;                                  // 左端越界：阻尼
      else if (px < min) px = min + (px - min) * 0.35;          // 右端越界：阻尼
      drag.dx = px - drag.base;
      place(px, false);
    });
    const end = (e) => {
      if (!drag || (e.pointerId && e.pointerId !== drag.id)) return;
      const far = Math.abs(drag.dx) > Math.min(drag.w * 0.15, 60);
      const step = drag.dx < 0 ? 1 : -1;
      drag = null;
      if (far) go(i + step); else paint(true);
    };
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    window.addEventListener('resize', () => paint(false));
    paint(false);
  });
}

/* 标签切换：点哪个就把面板文案换成它 data-tab-text 上的那句（文案在 build 期按语种写好），
   面板重挂一次淡入动画，当前标签 aria-selected=true。 */
function initMotionTabs() {
  document.querySelectorAll('.md-tabs').forEach((box) => {
    const btns = [...box.querySelectorAll('[data-tab]')];
    const panel = box.querySelector('[data-tab-panel]');
    if (!btns.length || !panel) return;
    const pick = (btn) => {
      btns.forEach((b) => {
        b.classList.toggle('is-on', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      panel.textContent = btn.getAttribute('data-tab-text') || panel.textContent;
      panel.style.animation = 'none';
      void panel.offsetWidth;
      panel.style.animation = '';
    };
    btns.forEach((b) => b.addEventListener('click', () => pick(b)));
  });
}

/* 列表删除：按住向左拖，span 跟手位移露出删除按钮；松手按 40% 阈值吸附，越界按 0.3 阻尼回弹。
   只改 span 的 transform（按钮固定在最右侧，关着时被 span 整片盖住），所以不触发重排。
   键盘用户 Tab 到删除按钮时自动展开，不必先学会拖。 */
function initSwipeRows() {
  document.querySelectorAll('[data-swipe-item]').forEach((item) => {
    const del = item.querySelector('[data-swipe-del]');
    const body = item.querySelector('span');
    if (!del || !body) return;
    let open = false;
    let drag = null;
    const limit = () => Math.min(del.offsetWidth + 4, item.clientWidth * 0.6);
    const place = (px, animate) => {
      body.style.transition = animate && !prefersReduce() ? '' : 'none';
      body.style.transform = 'translate3d(' + px + 'px,0,0)';
    };
    const set = (next, animate) => { open = next; place(next ? -limit() : 0, animate); };
    item.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-swipe-del]')) return;
      drag = { id: e.pointerId, x: e.clientX, dx: 0, w: limit(), base: open ? -limit() : 0 };
      item.setPointerCapture(e.pointerId);
      place(drag.base, false);
    });
    item.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      let px = drag.base + (e.clientX - drag.x);
      if (px > 0) px *= 0.3;                                      // 右端越界：阻尼
      else if (px < -drag.w) px = -drag.w + (px + drag.w) * 0.3;   // 左端越界：阻尼
      drag.dx = px - drag.base;
      place(px, false);
    });
    const end = (e) => {
      if (!drag || (e.pointerId && e.pointerId !== drag.id)) return;
      const reach = drag.w * 0.4;
      const next = open ? drag.dx > -reach : drag.dx < -reach;
      drag = null;
      set(next, true);
    };
    item.addEventListener('pointerup', end);
    item.addEventListener('pointercancel', end);
    del.addEventListener('focus', () => set(true, true));
    del.addEventListener('click', () => {
      item.classList.add('is-out');
      setTimeout(() => item.remove(), 260);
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
  const en = isEnPage();
  const paint = (btn) => {
    const on = favs.has(btn.dataset.favCard);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    // 英文页没有中文页那段内联脚本，按钮的可读标签在这里跟着状态走（中文卡片保持原样）
    if (en) {
      btn.setAttribute('aria-label', on ? 'Remove from saved' : 'Save this term');
      // 视觉提示跟着同一个标签走：这里原先是 title，浏览器会画一个系统级灰框
      btn.setAttribute('data-tip', btn.getAttribute('aria-label'));
    }
  };
  buttons.forEach((btn) => {
    btn.setAttribute('data-fav-bound', '1');
    paint(btn);
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const slug = btn.dataset.favCard;
      const wasOn = favs.has(slug);
      if (wasOn) favs.delete(slug); else favs.add(slug);
      writeSet(KEY_FAV, favs);
      paint(btn);
      syncFavBadge();
      const on = favs.has(slug);
      // 收藏要给出「下一步」：气泡本身链到收藏页，键盘与读屏都能顺着点过去
      if (on) {
        toast(en ? 'Saved · view saved' : '已收藏 · 去收藏页', basePath() + (en ? 'en/favorites.html' : 'favorites.html'), 1200);
        return;
      }
      // 取消收藏反过来要给一次撤销：星标是用户一点点攒起来的，误点一下不该直接没
      toast(en ? 'Removed' : '已取消收藏', '', 0, {
        label: en ? 'Undo' : '撤销',
        run: () => {
          favs.add(slug);
          writeSet(KEY_FAV, favs);
          paint(btn);
          syncFavBadge();
          toast(en ? 'Restored' : '已恢复收藏', '', 1500);
        },
      });
    });
  });
}
function initCardFav() {
  bindCardFav(document);
  syncFavBadge();
  // 词条页的星标由词条页内联脚本处理（存储与它自己的 toast 都在那边），这里只把导航计数补上
  delegate(document, 'click', '[data-fav-term]', syncFavBadge);
}

/* 风格详情页「动手调」：三个 range 的值写进 .tune 上的 --tune-*，预览区靠这几条 CSS 规则读它们，
   所以一次拖动只改三个变量，不逐个元素写 inline style；.tune 之外的元素一个都没被选中过。
   默认值不写死，读预览自己的计算样式（swiss 的标题本来就是 800，organic 的卡片本来就是 18px），
   滑块停在哪个数就等于「没调过」，恢复默认只是把三个滑块放回这些数。 */
function initStyleTune() {
  const box = document.querySelector('[data-tune]');
  const card = box && box.querySelector('.sp__card');
  if (!card) return;
  const knobs = Array.from(box.querySelectorAll('[data-tune-knob]'));
  const reset = box.querySelector('[data-tune-reset]');
  const head = box.querySelector('.sp__hero h4');
  const PROP = { radius: '--tune-radius', weight: '--tune-weight', contrast: '--tune-contrast' };
  const UNIT = { radius: 'px', weight: '', contrast: '%' };
  const snap = (v, k) => Math.min(Number(k.max), Math.max(Number(k.min), Math.round(v / Number(k.step)) * Number(k.step)));
  const defaults = {};
  knobs.forEach((k) => {
    const key = k.dataset.tuneKnob;
    // 圆角与字重读预览自己的计算样式；对比度的「原本」就是该风格自己的文字色，即滑块的满值
    const raw = key === 'radius' ? parseFloat(getComputedStyle(card).borderTopLeftRadius)
      : key === 'weight' ? parseFloat(getComputedStyle(head).fontWeight) : NaN;
    defaults[key] = Number.isFinite(raw) ? snap(raw, k) : Number(k.max);
    k.value = defaults[key];
  });
  const paint = () => {
    let tuned = false;
    knobs.forEach((k) => {
      const key = k.dataset.tuneKnob;
      const v = Number(k.value);
      box.style.setProperty(PROP[key], v + (key === 'radius' ? 'px' : ''));
      const out = box.querySelector('[data-tune-out="' + key + '"]');
      if (out) out.textContent = v + UNIT[key];
      if (v !== defaults[key]) tuned = true;
    });
    // 拖回默认值等于没调过：摘掉 data-tuned，预览回到数据层给的原样
    if (tuned) box.setAttribute('data-tuned', ''); else box.removeAttribute('data-tuned');
    if (reset) reset.disabled = !tuned;
  };
  knobs.forEach((k) => k.addEventListener('input', paint));
  if (reset) reset.addEventListener('click', () => { knobs.forEach((k) => { k.value = defaults[k.dataset.tuneKnob]; }); paint(); });
  paint();
}

/* 词条页页内目录侧轨：left 按正文的实测左边缘算，不再假设正文恒为 980px 居中。
   写死的 calc(50% - 590px) 一旦碰上更宽的正文，轨道右边缘就落进正文、压住标题。
   轨道优先停在 CSS 给的原位置（任何正常宽度下都不产生视觉变化），只在这会破坏
   「轨道右边缘距正文左边缘 ≥8px」时向左收；收到左边缘不足 8px 就交给
   data-toc-rail="off"，退回窄屏那套胶囊横条。窄屏形态仍由 CSS 媒体查询决定。 */
function initTocRail(toc) {
  const html = document.documentElement;
  const GAP = 8;   // 轨道右边缘与正文左边缘的最小间距
  const EDGE = 8;  // 轨道左边缘离视口的最小距离
  const body = document.querySelector('.detail-body');
  if (!body) return;
  let key = '';
  const apply = () => {
    const box = body.getBoundingClientRect();
    // 位置没变就别再动 DOM：ResizeObserver 会为高度变化重复回调，而高度不影响横向定位
    const k = window.innerWidth + '|' + box.left + '|' + box.width;
    if (k === key) return;
    key = k;
    // 先退回 CSS 原样，量到的才是设计意图：形态、轨宽、默认 left 都不受自己上一次写入影响
    html.removeAttribute('data-toc-rail');
    toc.style.removeProperty('--toc-left');
    const cs = getComputedStyle(toc);
    if (cs.position !== 'fixed') return;   // 窄屏形态是胶囊横条，横向不干预
    const left = box.left - GAP - toc.offsetWidth;
    if (left < EDGE) { html.setAttribute('data-toc-rail', 'off'); return; }
    const design = parseFloat(cs.left);    // CSS 自己算出的默认位置
    const target = Number.isFinite(design) ? Math.min(left, design) : left;
    if (target !== design) toc.style.setProperty('--toc-left', target + 'px');   // 只有必须左收时才写变量
  };
  let tick = 0;
  const queue = () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; apply(); }); };
  window.addEventListener('resize', queue, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(queue).observe(body);
  apply();
}

/* 词条页两侧浮动导航：位置按 .detail-body 的实测边缘算，不再假设正文恒为 980px 居中。
   CSS 原式 50%±514 是「版心 980、正文 916、再让 24px」算出来的：正文一变宽按钮就挤进正文，
   变窄就飘远。这里与 TOC 侧轨同一套机制——先退回 CSS 原样、量到设计位置与成品尺寸，只在原式
   会挤进正文时才把变量写出去，所以正常宽度下一个像素都不动（JS 不跑也还是原式）。
   挤到「贴视口 8px 边、离正文仍不足 8px」时交给 data-fnav="off"，退回窄屏那套横排。 */
function initFloatNav() {
  const html = document.documentElement;
  const body = document.querySelector('.detail-body');
  const left = document.querySelector('.float-nav.left');
  const right = document.querySelector('.float-nav.right');
  if (!body || !(left || right)) return;
  const GAP = 56;       // 24px 设计间距 + main 的 32px 内边距 = 今天实测的间距，横向不重新设计
  const MIN_GAP = 8;    // 挤到最紧时按钮与正文之间的最小间距
  const EDGE = 8;       // 按钮离视口左右边缘的最小距离
  let key = '';
  const apply = () => {
    const box = body.getBoundingClientRect();
    // 位置没变就别再动 DOM：ResizeObserver 会为高度变化重复回调，而高度不影响横向定位
    const k = html.clientWidth + '|' + box.left + '|' + box.width;
    if (k === key) return;
    key = k;
    // 先退回 CSS 原样，量到的才是设计意图，也不会把上一次写入的结果当成基线
    html.removeAttribute('data-fnav');
    if (left) left.style.removeProperty('--fnav-left');
    if (right) right.style.removeProperty('--fnav-right');
    // 窄屏（≤1140）是页面流里的横排，横向不归这里管
    if (getComputedStyle(left || right).position !== 'fixed') return;
    const lb = left && left.getBoundingClientRect();
    const rb = right && right.getBoundingClientRect();
    // 左按钮用 right 定位、从右往左量：值越大越靠外。目标是右边缘停在正文左边缘外 GAP 处
    let lv = null;
    if (lb && lb.right > box.left - GAP + 0.5) {
      const t = Math.max(box.left - GAP, EDGE + lb.width);   // 再往左按钮就出屏
      if (t > box.left - MIN_GAP) html.setAttribute('data-fnav', 'off');
      else lv = html.clientWidth - t;
    }
    // 右按钮用 left 定位：同样只往外推，目标是把左边缘停在正文右边缘外 GAP 处
    let rv = null;
    if (rb && rb.left < box.right + GAP - 0.5) {
      const t = Math.min(box.right + GAP, html.clientWidth - EDGE - rb.width);
      if (t < box.right + MIN_GAP) html.setAttribute('data-fnav', 'off');
      else rv = t;
    }
    if (html.hasAttribute('data-fnav')) return;   // 有一侧放不下就整体退回横排，不混着两种形态
    if (lv !== null) left.style.setProperty('--fnav-left', lv.toFixed(2) + 'px');
    if (rv !== null) right.style.setProperty('--fnav-right', rv.toFixed(2) + 'px');
  };
  let tick = 0;
  const queue = () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; apply(); }); };
  window.addEventListener('resize', queue, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(queue).observe(body);
  apply();
}

/* 词条页页内目录：scroll 节流（rAF）标记当前区块，aria-current="true" 只在一处 */
function initToc() {
  const toc = document.querySelector('.toc');
  if (toc) initTocRail(toc);
  const items = Array.from(document.querySelectorAll('.toc a[href^="#"]'))
    .map((link) => ({ link, section: document.getElementById(link.hash.slice(1)) }));
  if (!toc || !items.length || items.some((item) => !item.section)) return;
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
  delegate(toc, 'click', 'a[href^="#"]', (a) => {
    const i = items.findIndex((item) => item.link === a);
    if (i >= 0) pinned = i;
  });
  ['wheel', 'touchmove', 'keydown'].forEach((type) => window.addEventListener(type, () => { pinned = -1; }, { passive: true }));
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  paint();
}

/* 顶部搜索：输入即出建议，不跳转页面。数据来自 index.json，只在首次聚焦时加载一次。 */
let navIndexCache = null;
let navActive = -1;
// 英文页共用同一份 index.json（一份索引一个真源，不会与第二份索引漂移）：
// 差异只在渲染侧——英文页把英文名放到主标签位、中文名降为副标签，链接一律走 en/t/。
const isEnPage = () => document.documentElement.lang === 'en';

/* 目录页（首页 / 分类页）里由 JS 写出的那几处运行时文案：筛选命中数、首字母「全部」、
   卡片滚动补齐的三条进度。同一份 main.js 服务中英两站，这里按 html lang 分叉；
   中文分支就是原来的字面量，中文页行为一字不变。 */
const L10N = isEnPage() ? {
  hits: (n) => n + (n === 1 ? ' term' : ' terms'),
  letterAll: 'All',
  loading: 'Loading more…',
  added: (n) => 'Loaded ' + n + ' more — keep scrolling for the rest',
  done: (n) => 'All ' + n + ' terms loaded',
  fail: 'Load failed, scroll down to retry',
  progress: (n, total) => 'Loaded ' + n + ' / ' + total,
  moreAll: 'Load the rest',
} : {
  hits: (n) => '命中 ' + n + ' 条',
  letterAll: '全部',
  loading: '正在加载更多…',
  added: (n) => '已补入 ' + n + ' 条，继续向下滚动加载剩余内容',
  done: (n) => '全部 ' + n + ' 条已加载完成',
  fail: '加载失败，向下滚动可重试',
  progress: (n, total) => '已加载 ' + n + ' / ' + total,
  moreAll: '加载剩余全部',
};

async function ensureNavIndex(base) {
  if (navIndexCache) return navIndexCache;
  try {
    const res = await fetch(base + indexFile());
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

/* 联想下拉的一行：主标签 + 副标签，data-href 供回车与点击跳转（bindNavSearch 已经认它）。
   英文页：链接落到 en/t/，英文名占主位、中文名降为副标签。 */
function mkSuggestItem(href, main, alt) {
  const li = document.createElement('li');
  li.className = 'suggest__item';
  li.setAttribute('role', 'option');
  li.dataset.href = href;
  const head = document.createElement('span');
  head.className = 'suggest__zh';
  head.textContent = main;
  li.appendChild(head);
  if (alt) {
    const sub2 = document.createElement('span');
    sub2.className = 'suggest__en';
    sub2.textContent = alt;
    li.appendChild(sub2);
  }
  return li;
}

function renderNavSuggest(input, list, base, items, keyword) {
  const en = isEnPage();
  const termHref = (slug) => base + (en ? 'en/t/' : 't/') + slug + '.html';
  list.innerHTML = '';
  const show = () => { list.hidden = false; input.setAttribute('aria-expanded', 'true'); };
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'suggest__empty';
    li.textContent = en ? 'No term matches “' + keyword + '”' : '没有匹配「' + keyword + '」的词条';
    list.appendChild(li);
    // 零命中也不是死路：三条最接近的词条 + 一条「浏览全部」，都能点、都能回车
    nearMisses(navIndexCache, keyword, 3).forEach((item) => {
      list.appendChild(mkSuggestItem(termHref(item.s), en ? item.e : item.z, en ? item.z : item.e));
    });
    list.appendChild(mkSuggestItem(base + (en ? 'en/all.html' : 'all.html'),
      (en ? 'Browse all ' : '浏览全部 ') + navIndexCache.length + (en ? ' terms' : ' 条'), ''));
    show();
    return;
  }
  items.forEach((item) => {
    list.appendChild(mkSuggestItem(termHref(item.s), en ? item.e : item.z, en ? item.z : item.e));
  });
  show();
}

function searchNav(input, list, base, keyword) {
  const key = keyword.trim().toLowerCase();
  if (!key) { hideNavSuggest(input, list); return; }
  const hits = navIndexCache.filter((item) => {
    const text = (item.z + ' ' + item.e + ' ' + (item.a || []).join(' ')).toLowerCase();
    return text.includes(key);
  });
  const en = isEnPage();
  hits.sort((a, b) => scoreNavTerm(b, key) - scoreNavTerm(a, key)
    || String(en ? a.e : a.z).localeCompare(String(en ? b.e : b.z)));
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
  if (prefersReduce()) return;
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
  const letterValues = letterButtons.map((b) => b.dataset.filterLetter);
  const hitsEl = panel.querySelector('[data-filter-hits]');
  const clearBtn = panel.querySelector('[data-filter-clear]');
  const recs = new Map();
  /* 渐进渲染追加的卡片要能被筛选识别：按 root 增量登记，已登记的跳过 */
  function scan(root) {
    const nodes = (root || document).querySelectorAll(root ? '.card' : '.cat-section .card');
    nodes.forEach((card) => {
      if (recs.has(card)) return;
      const h3 = card.querySelector('h3');
      recs.set(card, {
        card,
        idx: recs.size,
        zh: (h3 && h3.firstChild ? h3.firstChild.nodeValue : '').trim(),
        tier: card.dataset.tier || 'b',
        cat: card.dataset.cat || '',
        letter: (card.dataset.letter || '').toUpperCase(),
        updated: card.dataset.updated || '',
      });
    });
  }
  scan();
  const byZh = (x, y) => x.zh.localeCompare(y.zh, 'zh-Hans-CN');
  const comparators = {
    // 构建时已按「二级顺序→入门置顶→字母序」排好，这里保持 DOM 顺序，避免二次重排
    intro: (a, b) => a.idx - b.idx,
    updated: (x, y) => String(y.updated).localeCompare(String(x.updated)) || byZh(x, y),
    alpha: (x, y) => byZh(x, y),
  };
  const knownCats = new Set(chips.map((c) => c.dataset.filterCat));
  const knownLetters = new Set(letterValues.length ? letterValues : ['all']);
  const state = { cat: 'all', tier: 'all', letter: 'all', sort: 'intro' };
  const isDefault = () => state.cat === 'all' && state.tier === 'all' && state.letter === 'all' && state.sort === 'intro';
  /* 全站条数：「命中 N 条」在默认态下要报全站，不是「此刻渲染出来的那几十张」。
     有哨兵的分类读它声明的总数，一次就铺满的分类数卡片。 */
  const totalKnown = sections.reduce((n, sec) => {
    const sent = sec.querySelector('.cat-sentinel');
    const declared = sent ? Number(sent.dataset.total || 0) : 0;
    const grid = sec.querySelector('.grid');
    return n + (declared || (grid ? grid.children.length : 0));
  }, 0);

  function readUrl() {
    const q = urlParams();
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
      if (letterLabel) letterLabel.textContent = state.letter === 'all' ? L10N.letterAll : state.letter;
    }
    if (clearBtn) clearBtn.disabled = isDefault();
  }
  /* 第 6 条：筛选一点整页重排（文档高度 14159 → 4953），视口里的内容是被整块换掉的。
     所以用户操作路径做两件事：记下第一张可见卡的位置、排序完把它的位置还回去；
     另外给新面孔里的卡片补一段 120ms 淡入（只动可见的那几十张）。追加式加载调用 apply() 不带参数，
     不会跟浏览器的滚动锚定抢滚动位置。 */
  const fadeIn = (nodes) => replayIn(nodes.slice(0, 30));
  const firstVisible = () => {
    const cards = document.querySelectorAll('.cat-section .card:not([hidden])');
    for (const card of cards) {
      const top = card.getBoundingClientRect().top;
      if (top >= 0 && top < window.innerHeight) return { card, top };
    }
    return null;
  };
  function apply(opts) {
    const cmp = comparators[state.sort];
    const anchor = opts && opts.anchor ? firstVisible() : null;
    const fresh = [];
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
      /* 只挪真正不在位的卡：appendChild 会把已经排在原位的卡也重新插一遍，节点重新插入
         等于让它重挂 CSS 动画，已带 .card-in 的卡片会从 opacity:0 再淡入一次——滚一下补
         一批卡，整节看得见的卡就闪一下（实测一帧能拉起数百个 vdCardIn）。目标顺序逐个对
         位，顺序本来就对时一次 DOM 操作都不做。 */
      const moving = new Set(visible.map((r) => r.card));
      const order = Array.from(grid.children).filter((c) => !moving.has(c)).concat(visible.map((r) => r.card));
      let cursor = grid.firstElementChild;
      order.forEach((el) => {
        if (el === cursor) { cursor = cursor.nextElementSibling; return; }
        grid.insertBefore(el, cursor);
      });
      if (opts && opts.fade && !section.hidden) visible.forEach((r) => fresh.push(r.card));
      section.hidden = visible.length === 0;
      hits += visible.length;
    });
    // 分类顺序恒定：不管选哪个排序，章节都按构建时的分类顺序排列，只在章节内部排序。
    // （之前的做法是按「该分类最优卡」重排章节，导致默认排序下首屏跳到后端接口类内容。）
    sections.forEach((s) => { if (s.hidden) wrap.appendChild(s); });
    if (hitsEl) hitsEl.textContent = draining ? L10N.loading : L10N.hits(isDefault() ? (totalKnown || hits) : hits);
    syncControls();
    if (anchor && anchor.card.isConnected && !anchor.card.hidden) {
      // 锚点卡还在就把它的位置还回去；它被筛掉了就交给浏览器夹取滚动位置，不硬拖
      const shift = anchor.card.getBoundingClientRect().top - anchor.top;
      if (Math.abs(shift) > 1) window.scrollBy(0, shift);
    }
    fadeIn(fresh);
    return hits;
  }
  /* 用户改筛选才需要锚点与淡入；逐次追加卡片的内部调用走普通 apply()。
     另外先确认「全站都进过 DOM」：只渲染了首屏那几十张时排序与命中数都是错的
     （实测首页点「A 精讲」报 14 条，真实是 78 条），所以筛选动作先把剩余卡片补齐再排。
     补齐期间命中数位显示「正在加载更多…」，补完一次性给最终数字。 */
  let draining = false;
  const drainThenApply = () => {
    if (!catMore || draining || !catMore.pending()) return;
    draining = true;
    // 只改命中数那一个字面量：整页重排没必要，批次落地时的内部 apply() 会继续显示「加载中」
    if (hitsEl) hitsEl.textContent = L10N.loading;
    catMore.pump().then(() => {
      draining = false;
      apply();
    });
  };
  const applyUser = () => {
    apply({ anchor: true, fade: true });
    drainThenApply();
  };

  if (chips.length) {
    delegate(document, 'click', '[data-filter-cat]', (ch) => {
      const cat = ch.dataset.filterCat;
      state.cat = (cat === 'all' || cat === state.cat) ? 'all' : cat;
      applyUser();
      writeUrl();
    });
  }
  delegate(panel, 'change', 'input[name="tier"]', (input) => {
    if (!input.checked) return;
    state.tier = input.value;
    applyUser();
    writeUrl();
  });
  delegate(panel, 'change', 'input[name="sort"]', (input) => {
    if (!input.checked) return;
    state.sort = input.value;
    applyUser();
    writeUrl();
  });
  if (letterMenu) {
    delegate(letterMenu, 'click', '[data-filter-letter]', (btn) => {
      const v = btn.dataset.filterLetter;
      state.letter = v === 'all' ? 'all' : v.toUpperCase();
      applyUser();
      writeUrl();
      letterMenu.open = false;
    });
  }
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      state.cat = 'all';
      state.tier = 'all';
      state.letter = 'all';
      state.sort = 'intro';
      applyUser();
      writeUrl();
      panel.open = false;
    });
  }
  window.addEventListener('popstate', () => {
    readUrl();
    applyUser();
    panel.open = !isDefault();
  });

  readUrl();
  apply();
  panel.open = !isDefault();
  // 带筛选的深链（?tier=a / ?letter=m）一进来就是筛选态：同样要先把全站补齐，
  // 否则「命中 14 条」既是错数字，被筛掉的卡片也从来没进过 DOM。
  // 放到微任务里：initCatMore() 在本函数之后才跑，此刻 catMore 还是 null。
  if (!isDefault()) Promise.resolve().then(drainThenApply);
  // isFiltered 给延迟排序的追加路径用：筛选生效时不能攒批
  return { apply, scan, isFiltered: () => !isDefault() };
}

/* 收藏 / 风格库 / 动效三页的顶部胶囊：点一下只看这一组，再点一下（或点「全部」）回到全部。
   与 initCatalogFilter 不是同一套：那套是给词条用的（还要管难度、首字母、排序，并把隐藏的 section
   挪到队尾），这三页只需要「整组显示 / 整组隐藏」，也不能重排——侧栏锚点按页面顺序锚定。
   分组是否「有内容」由各页写在 data-filled 上（收藏页按本机收藏条数为 0 的分组整段收起），
   这里只负责把 data-filled 与当前选中组算成 hidden，保证只有一个 owner 写 hidden。 */
function initGroupFilter() {
  const chips = Array.from(document.querySelectorAll('[data-filter-group]'));
  if (!chips.length) return null;
  const state = { group: 'all' };
  const sectionsOf = () => Array.from(document.querySelectorAll('[data-cat-section]'));
  function apply() {
    sectionsOf().forEach((sec) => {
      const filled = sec.dataset.filled !== '0';
      sec.hidden = !filled || (state.group !== 'all' && sec.dataset.catSection !== state.group);
    });
    chips.forEach((ch) => ch.setAttribute('aria-pressed', String(ch.dataset.filterGroup === state.group)));
  }
  /* 点侧栏锚点先复位筛选：锚到的分组可能正被胶囊隐藏着，跳到看不见的地方等于点了没反应 */
  const reset = () => {
    if (state.group === 'all') return;
    state.group = 'all';
    apply();
  };
  delegate(document, 'click', '[data-filter-group]', (ch) => {
    const g = ch.dataset.filterGroup;
    state.group = (g === 'all' || g === state.group) ? 'all' : g;
    apply();
  });
  delegate(document, 'click', '.catalog-subnav a[href^="#"]', reset);
  apply();
  return { apply, reset };
}

/* 卡片渐进渲染：首屏只交付前几张，滚到底部的哨兵 .cat-sentinel 进入视口再从 data/cards-<cat>.json 补齐一批。
   补齐目标按卡片自带的 data-sub（分类页的二级 section）或 data-cat（首页/all 的分类 section）定位，
   每个网格已有几张就跳过几张，所以二级分组后每张卡仍落回自己那一栏。
   每批追加后补绑收藏、重新登记筛选记录并重跑一次 apply()，筛选/排序对新增卡片立即生效。

   只靠 IntersectionObserver 会在「一次滚到底」时永久卡死：补进去的内容把哨兵推到了视口上方，
   而视口附近已经没有哨兵，于是谁都不再触发（实测：一次滚到底停在 130 张，9 个哨兵全在视口上方）。
   所以另给三条出路，任何一条走通都能看到全部：
   ① 到底就排空（pump）：滚到页面底部就按帧把剩余卡片一批一批补完；一帧 CAT_BATCH 张，
      742 张最多 50 来帧（不到 1 秒），不会一口气插几百个节点卡死主线程；
   ② 显式「加载剩余全部」按钮：键盘与读屏可用，不依赖滚动也能把剩余拉下来；
   ③ 全局进度「已加载 N / 总数」：到没到底一眼看得出，不再是一个黄金死局。
   IntersectionObserver 不可用时仍一次性补齐全部，不留看不到的内容。 */
const CAT_BATCH = 12;
/* 全站卡片都不再跳过绘制（content-visibility 已移除），所以每帧总共只补 12 张，而不是「每个二级分组
   各补 12 张」：后端页有 7 个分组，一批会同时排 84 张卡（实测 116ms 长任务）。降级路径
   （size=Infinity，一次补全）不受预算约束，否则没有 IntersectionObserver 的浏览器会缺卡。 */
const CAT_BATCH_PER_FRAME = 12;

function initCatMore() {
  const sentinels = Array.from(document.querySelectorAll('.cat-sentinel'));
  if (!sentinels.length) return { pump: () => Promise.resolve(), pending: () => false };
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
  // 片段按 data-sub / data-cat 归到各自的网格，顺序与 build 时的服务端渲染一致
  const bucketsOf = (list, base) => {
    const buckets = new Map();
    list.forEach((html) => {
      const sub = /data-sub="([^"]*)"/.exec(html);
      const key = (sub && subGrids.has(sub[1])) ? 's:' + sub[1] : 'c:' + ((/data-cat="([^"]*)"/.exec(html) || [])[1] || '');
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(base ? html.split('href="t/').join('href="' + base + 't/') : html);
    });
    const out = [];
    buckets.forEach((cards, key) => {
      const sub = key.slice(2);
      const grid = key[0] === 's' ? subGrids.get(sub) : catGrids.get(sub);
      if (grid) out.push({ grid, cards });
    });
    return out;
  };
  // 每个哨兵只取一次 JSON，失败就清掉缓存让下次滚动重试
  const cardsOf = (sent) => {
    if (!sent.cards) {
      const base = sent.dataset.base || '';
      const cat = sent.dataset.cat;
      sent.cards = fetch(base + 'data/cards-' + cat + '.json')
        .then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
        .then((all) => bucketsOf(Array.isArray(all) ? all : [], base))
        .catch((err) => { sent.cards = null; throw err; });
    }
    return sent.cards;
  };
  const statusOf = (sent) => (sent.nextElementSibling && sent.nextElementSibling.classList.contains('cat-status')
    ? sent.nextElementSibling : null);
  // 进度「已加载 N / 总数」只认真实存在的节点。总数 = 各哨兵声明的分类总数
  // + 没有哨兵、一次就铺完的小分类（否则分母会比真相少几十张，数到了还在长）
  const cardsNow = () => [...new Set(document.querySelectorAll(
    '.grid > :is(.card, .scard, .md-card), .cat-section :is(.card, .scard, .md-card), [data-sub-section] :is(.card, .scard, .md-card)'
  ))];
  const ownedSections = sentinels.map((sent) => sent.parentElement).filter(Boolean);
  const atInit = cardsNow();
  const owned = atInit.filter((el) => ownedSections.some((sec) => sec.contains(el))).length;
  const total = sentinels.reduce((n, sent) => n + Number(sent.dataset.total || 0), 0) + (atInit.length - owned);
  let loaded = atInit.length;
  // 追加卡片入场：120ms 淡入，每张 24ms 错开（减少动效由 CSS 媒体查询整段关掉）
  const playIn = (nodes) => addIn(nodes, PLAY_GAP);
  // 全局进度 + 显式兜底按钮：一个块放在目录尾部，归根到底时就在眼前
  const wrap = sentinels[sentinels.length - 1].parentElement.parentElement;
  const bar = document.createElement('div');
  bar.className = 'catalog-more';
  const countEl = document.createElement('p');
  countEl.className = 'block__note';
  countEl.setAttribute('data-more-count', '');
  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.className = 'filter-clear';
  moreBtn.setAttribute('data-more-all', '');
  moreBtn.textContent = L10N.moreAll;
  bar.appendChild(countEl);
  bar.appendChild(moreBtn);
  if (wrap) wrap.appendChild(bar);
  const paintMore = () => {
    const n = Math.min(loaded, total);
    countEl.textContent = L10N.progress(n, total);
    if (moreBtn) moreBtn.hidden = n >= total;
  };
  paintMore();
  // 补一批：size 传 Infinity 就是一次性补全（降级路径）。返回 Promise，排空循环靠它串行。
  // 补完还有剩余就重新观察同一个哨兵——新卡片把它推下去，下次进入视口再补下一批。
  const fill = (sent, size) => {
    if (sent.busy || sent.gone) return null;
    sent.busy = true;
    const region = sent.parentElement;
    const status = statusOf(sent);
    if (region) region.setAttribute('aria-busy', 'true');
    if (status) status.textContent = L10N.loading;
    return cardsOf(sent).then((buckets) => {
      const touched = [];
      const fresh = [];
      let added = 0;
      let left = 0;
      // 每帧总预算：所有页面一致；降级路径（size=Infinity）不受限
      let budget = size === Infinity ? Infinity : CAT_BATCH_PER_FRAME;
      buckets.forEach(({ grid, cards }) => {
        // 卡片族三选一：词条 .card / 风格 .scard / 动效 .md-card（风格库页也用哨兵补齐）
        const have = grid.querySelectorAll(':scope > :is(.card, .scard, .md-card)').length;
        const rest = cards.slice(have, have + Math.min(size, budget));
        budget -= rest.length;
        left += Math.max(0, cards.length - have - rest.length);
        if (!rest.length) return;
        grid.insertAdjacentHTML('beforeend', rest.join(''));
        Array.from(grid.children).slice(have).forEach((el) => fresh.push(el));
        touched.push(grid);
        added += rest.length;
      });
      touched.forEach((grid) => bindCardFav(grid));
      /* 分节标题里的条数只报总数，不跟着补齐改写成「· 已显示 N」：
         那是给无限滚动实现看的中间量，读者每补一批就要重读一遍同一个数字。 */
      if (touched.length && catalogFilter) {
        touched.forEach((grid) => catalogFilter.scan(grid));
        // 默认态下排空期间先不重排（一次排空要过几十批），排完再一次性 apply()；
        // 但筛选生效时必须每批都立刻重排，否则新卡片会在屏幕上冒一下再消失
        if (!pumping || catalogFilter.isFiltered()) catalogFilter.apply();
      }
      if (region) region.removeAttribute('aria-busy');
      sent.busy = false;
      loaded += added;
      playIn(fresh);
      paintMore();
      if (left > 0 && added > 0) {
        sent.left = left;
        if (status) status.textContent = L10N.added(added);
        if (io) requestAnimationFrame(() => io.observe(sent));
        return { added, left };
      }
      // 没剩了（或者数据里剩下的卡片找不到容器）：收尾，不再重新观察——否则会反复触发同一批空数据
      sent.left = 0;
      sent.gone = true;
      if (status) status.textContent = L10N.done(sent.dataset.total || '');
      sent.remove();
      return { added, left: 0 };
    }).catch(() => {
      if (region) region.removeAttribute('aria-busy');
      sent.busy = false;
      if (status) status.textContent = L10N.fail;
      if (io) requestAnimationFrame(() => io.observe(sent));
      return { added: 0, left: -1, error: true };
    });
  };
  // 到底就排空：一帧一批，直到没有哨兵还有剩余。返回 Promise——筛选要靠它「等全部到位再排序」，
  // 否则「命中 N 条」数的是此刻渲染出来的那几十张，而站上有 912 条。
  let pumping = false;
  let pumpWaiters = [];
  const settlePump = () => {
    pumping = false;
    const waiters = pumpWaiters;
    pumpWaiters = [];
    waiters.forEach((resolve) => resolve());
  };
  const pump = () => new Promise((resolve) => {
    pumpWaiters.push(resolve);
    if (pumping) return;
    pumping = true;
    let idle = 0;
    const step = () => {
      const rest = sentinels.filter((sent) => !sent.gone && sent.left !== 0);
      const next = rest.find((sent) => !sent.busy);
      if (!rest.length) {
        settlePump();
        if (catalogFilter) catalogFilter.apply();
        paintMore();
        return;
      }
      if (!next) {
        // 还有在飞的批次：等它落地再接着补；但不能一直等（网络挂住就不再自动排空）
        if (++idle > 300) { settlePump(); paintMore(); return; }
        requestAnimationFrame(step);
        return;
      }
      idle = 0;
      const job = fill(next, CAT_BATCH);
      if (!job) { requestAnimationFrame(step); return; }
      job.then((res) => {
        if (res && res.error) { settlePump(); paintMore(); return; }
        requestAnimationFrame(step);
      });
    };
    step();
  });
  const atEnd = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 240;
  const maybeDrain = () => { if (atEnd()) pump(); };
  window.addEventListener('scroll', maybeDrain, { passive: true });
  window.addEventListener('resize', maybeDrain, { passive: true });
  moreBtn.addEventListener('click', pump);
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);   // 先退订，补齐后再决定要不要观察回来
        fill(entry.target, CAT_BATCH);
      });
    }, { rootMargin: '800px 0px' })
    : null;
  // 降级：没有 IntersectionObserver 就直接补齐全部，内容不会永远看不到
  if (!io) {
    sentinels.forEach((sent) => fill(sent, Infinity));
    paintMore();
    return { pump, pending: () => sentinels.some((sent) => !sent.gone && sent.left !== 0) };
  }
  /* 加载期也不观察哨兵：补齐批次要等读者真的开始用这一页。HTML 里已经有每节首屏那几张，
     剩下的在 data/cards-<cat>.json 里，观察哨兵就等于「现在就把 JSON 拉下来并渲染一批」。
     4x CPU 降速实测（首页，308KB JSON / 45KB gzip）：一进页面就观察 → 加载后立刻拉取+解析+
     插 12 张卡，TBT 1171ms → 421ms、最长任务 734ms → 349ms 全部消掉，DCL 2447 → 1981ms。
     这不是砍功能，只是把同一份工作挪到读者真的滚起来之后：滚轮/按键/指针/触摸任一动作、
     带锚点的深链、以及 2s 兜底都会 arm()。兜底只 arm（观察哨兵，补视口附近那几批），
     不 pump（排空全站）——排空留给滚到底、右下按钮和打印，否则又回到上一版的老路。
     要完整列表的入口都还在：滚动到哪儿补哪儿、到底自动排空、右下「加载剩余全部」按钮、
     以及下面的打印钩子。 */
  let armed = false;
  const arm = () => {
    if (armed) return;
    armed = true;
    sentinels.forEach((sent) => io.observe(sent));
    maybeDrain();   // 首屏就不够一屏时，arm 之后照样补齐
  };
  ['scroll', 'wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, arm, { passive: true }));
  window.addEventListener('focusin', arm);   // 键盘/读屏用户不滚屏，Tab 进来也算开始用
  setTimeout(arm, 2000);
  if (location.hash) arm();
  window.addEventListener('beforeprint', () => pump());
  /* 还剩没补的卡片吗？筛选靠它决定「先补齐再排序」——判据是哨兵自己的状态，
     不依赖 loaded/total（总数含一次铺满的小分类，两者不总是相等）。 */
  const pending = () => sentinels.some((sent) => !sent.gone && sent.left !== 0);
  return { pump, pending };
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
    const t = (urlParam('type') || 'all').toLowerCase();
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
    const q = urlParams();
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
  jumps.forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = document.getElementById(a.dataset.logJump);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: prefersReduce() ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', '#' + a.dataset.logJump);
      current();
    });
  });
  window.addEventListener('scroll', current, { passive: true });
  apply();
}

/* 一级分类栏的吸顶与外观全交给 components.css 第 32 节：它现在是「换页」链接，
   不再拿滚动位置把链接标成当前分组（aria-current="true" 会和 aria-current="page" 打架），
   也不再需要 JS 计算栏高、滚到分组；这套旧逻辑同时是 getBoundingClientRect 空引用的来源。 */

/* 方向感知转场（见 assets/base.css 的那组横向关键帧）：按下词条页两侧的「← 上一个 / → 下一个」
   时把方向记进 sessionStorage，落地页第一拍写到 html[data-navdir]。其它入口不写这个键，
   落地页读不到就仍是纵向淡入。只在普通左键点击时记，右键/中键开新标签页不算一次导航。 */
const KEY_NAVDIR = 'vd:navdir';

function initDirNav() {
  let dir = '';
  try {
    dir = sessionStorage.getItem(KEY_NAVDIR) || '';
    sessionStorage.removeItem(KEY_NAVDIR);
  } catch (e) { /* 隐私模式禁用了 sessionStorage：退回纵向淡入 */ }
  if (dir === 'prev' || dir === 'next') document.documentElement.dataset.navdir = dir;
  delegate(document, 'click', 'a.float-nav', (link, event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const side = link.classList.contains('left') ? 'prev' : link.classList.contains('right') ? 'next' : '';
    if (!side) return;
    try { sessionStorage.setItem(KEY_NAVDIR, side); } catch (e) { /* 同上：记不了就仍是纵向 */ }
  });
}

/* 共享元素展开（样式与原理见 assets/base.css 的 morph 那段）：卡片 → 词条详情 → 返回时收回。
   本站是静态多页，跳详情是一次真正的导航，所以用的是跨文档过渡：出发页给被点的那张卡片写
   view-transition-name: morph，落地页给 .detail-hero 写同一个名字，浏览器把两边当成同一个元素
   自己插值位置与尺寸——和参考站同一个名字、同一套缓动，区别只在于它换的是 SPA 内的视图。
   为什么借 sessionStorage 传话：落地页只知道自己是谁，不知道上一页点的是哪张卡；回退时列表页
   也不知道是从哪个词条回来的。出发页写一次、落地页读一次，两个方向就都通了。
   减少动效时不写这个属性，浏览器不做插值，等于直接跳转。 */
const KEY_MORPH = 'vd:morph';
// 两个来源都要认：location.pathname 是 /t/html.html，而卡片 href 可能是 t/html.html
// （根目录页）、../t/html.html（分类页）——少了「或开头」这一支，从首页点卡片就永远匹配不上。
const TERM_HREF = /(?:^|\/)t\/([a-z0-9-]+)\.html$/;

function slugFromUrl(url) {
  const m = String(url || '').match(TERM_HREF);
  return m ? m[1] : '';
}

/* 跨文档过渡在跑时，落地页的快照是趁正文还停在 opacity:0 的那一刻拍的：浏览器淡进来的其实是一屏
   空白，等过渡收尾真内容才一次性露出来，于是同一次进场被演了两遍（过渡一遍、CSS 淡入一遍）。
   所以只在「过渡真的要接管这次导航」时打上 data-vt-entry，让 base.css 的整页淡入与
   components.css 的分节淡入让路——它们本来就是给没有过渡的场景当兜底的。
   pagereveal 的 viewTransition 为空时（直接打开链接、浏览器不做过渡）什么都不写，兜底照旧。
   别在过渡结束时摘掉这个属性：摘掉等于重新触发那两条 animation，收尾时会再闪第二下。 */
function initViewTransitionEntry() {
  // 同一件事已由 build.mjs 内联进 <head> 的那段小脚本做了（它必然早于 pagereveal），别绑第二遍。
  if (window.__vdEarlyVT) return;
  window.addEventListener('pagereveal', (e) => {
    if (e.viewTransition) document.documentElement.dataset.vtEntry = '';
  });
}

function initSharedMorph() {
  // 没有跨文档过渡的浏览器（或 pageswap 尚未实现）没必要配合：写了名字也只是普通跳转
  if (!('onpageswap' in window)) return;
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 名字在同一个文档里必须唯一：留在上一张卡上的 morph 会让这次过渡直接作废，
  // 所以每次写新名字前先把上次那个摘掉（bfcache 恢复回来的旧页面尤其会遇到）。
  let named = null;
  const nameMorph = (el) => {
    if (!el || reduce()) return;
    if (named && named !== el) named.style.viewTransitionName = '';
    named = el;
    el.style.viewTransitionName = 'morph';
  };
  const writeKey = (slug) => {
    try { sessionStorage.setItem(KEY_MORPH, slug); } catch (e) { /* 隐私模式：这次不做展开 */ }
  };
  // 卡片上的链接形态在三个渲染器里不同（.card__link / .card-title-link），统一从 href 反查
  const cardFor = (slug) => {
    const link = document.querySelector('a[href$="t/' + slug + '.html"]');
    return link ? link.closest('.card') : null;
  };

  const self = slugFromUrl(location.pathname);

  /* 「落地命名」与「出发点击」这两件事都得赶在 pagereveal 和第一次点击之前，而 main.js 是 type=module，
     冷缓存时要走网络：实测 pagereveal 之后 517ms 才执行，两次都赶不上。它们因此由 build.mjs 内联进
     每个页面的 <head>（阻塞脚本，必然先跑）。内联脚本设 __vdEarlyVT 让这里让位——不是省事，
     是因为同一个 morph 名字在同一文档里只能有一个主人：两边都写，一个查到的是「第一个指向该词条的
     链接」、另一个写的是「真被点的那个」，两份同名会让这次过渡直接作废。
     万一某页没有内联脚本（旧页面），下面这一段原样兜底。 */
  if (!window.__vdEarlyVT) {
    // 落地：上一页留下的 morph 指向谁，就把这一页对应的那一端写成交入的那端
    let pending = '';
    try { pending = sessionStorage.getItem(KEY_MORPH) || ''; sessionStorage.removeItem(KEY_MORPH); } catch (e) { /* 同上 */ }
    if (pending && !reduce()) {
      if (self) { if (self === pending) nameMorph(document.getElementById('detail-hero')); }
      else nameMorph(cardFor(pending));
    }
    if (!self) {
      // 从列表页出发：名字要同步写下去，快照在 pageswap 之后才拍，晚一拍就来不及
      delegate(document, 'click', 'a[href]', (link, event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const slug = slugFromUrl(link.getAttribute('href'));
        if (!slug || reduce()) return;
        const card = cardFor(slug);
        if (!card) return;            // 不是从卡片点进去的（搜索结果、收藏条）：没有可展开的起点
        writeKey(slug);
        nameMorph(card);
      });
      return;
    }
  }
  if (!self) return;

  // 从详情页往外走：返回按钮、面包屑、浏览器后退都算，统一在 pageswap 里把大标题交出去
  window.addEventListener('pageswap', (e) => {
    // 词条页之间互相跳不是「收回去」：别让大标题在半空里飘一下
    if (slugFromUrl(e.activation && e.activation.entry && e.activation.entry.url)) return;
    if (reduce()) return;
    writeKey(self);
    nameMorph(document.getElementById('detail-hero'));
  });
}

/* 动效卡片点开成大面板（样式见 assets/components.css 的 .md-fxmodal 那一组）。
   面板里放的不是复制品，而是那张卡里活的 .md-demo：搬进去、关掉再搬回原位，
   演示内部的状态和事件监听因此都还在——克隆一份只会得到一屏没有监听的死按钮，
   磁吸、拖尾、轮播这些演示都是初始化时直接绑在节点上的。原位置先留一个空 .md-demo 占高，
   否则卡片会当场塌陷、整页网格跟着跳一下。
   键盘：卡片标题本身就是 <button>（Tab 到位、Enter/Space 打开），Esc 关闭并把焦点还回去。 */
function initMotionCards() {
  const panel = document.querySelector('[data-fxmodal]');
  if (!panel) return;
  const box = panel.querySelector('.md-fxmodal__panel');
  const stage = panel.querySelector('.md-fxmodal__stage');
  const titleEl = panel.querySelector('.md-fxmodal__title');
  const numEl = panel.querySelector('.md-fxmodal__num');
  const noteEl = panel.querySelector('.md-fxmodal__note');
  let opener = null;   // 打开它的那张卡：关掉后焦点要还回去
  let demo = null;     // 被搬进面板的演示节点
  let ghost = null;    // 原位置的占高空壳

  const tabbable = () => [].slice.call(panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
    .filter((el) => el.getClientRects().length > 0);

  function close() {
    if (!panel.classList.contains('is-open')) return;
    panel.classList.remove('is-open');
    if (demo && ghost) ghost.replaceWith(demo);
    demo = null; ghost = null;
    if (opener) {
      const btn = opener.querySelector('[data-fx-open]');
      if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
    }
    opener = null;
  }

  function open(card, trigger) {
    const source = card && card.querySelector('.md-demo');
    if (!source) return;
    close();
    opener = card; demo = source;
    ghost = document.createElement('div');
    ghost.className = 'md-demo';
    source.replaceWith(ghost);
    stage.appendChild(source);
    const head = card.querySelector('.md-card__open');
    titleEl.textContent = head ? head.querySelector('b').textContent : '';
    numEl.textContent = head ? head.querySelector('em').textContent : '';
    noteEl.textContent = card.querySelector('.md-card__note').textContent;
    box.setAttribute('aria-label', titleEl.textContent);
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
    panel.classList.add('is-open');
    // 关闭按钮在面板头条里；幕布同样带 data-fxmodal-close，但它不可聚焦，所以要限定 button
    const first = panel.querySelector('button[data-fxmodal-close]');
    if (first) first.focus();
  }

  // 卡片的标题按钮与「卡片其余空白处」都能打开；演示本体和卡片里别的控件有自己的事要做
  delegate(document, 'click', '[data-fx-open]', (btn) => open(btn.closest('.md-card'), btn));
  delegate(document, 'click', '.md-card', (card, event) => {
    if (event.target.closest('.md-demo, button, a, input, select, textarea, summary')) return;
    open(card, card.querySelector('[data-fx-open]'));
  });
  delegate(document, 'click', '[data-fxmodal-close]', (el, event) => { event.preventDefault(); close(); });
  onEsc(close);
  // 面板里的 Tab 不往外跑：键盘用户不会掉进背后那张 50 卡的网格
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const list = tabbable();
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
}

let catalogFilter = null;
let catMore = null;
let favGroupFilter = null;

/* ---------- 全站文字提示：替代浏览器原生的 title 灰框 ---------- */
/* 一个挂在 <body> 上的 fixed 节点 + 事件委托，触发元素只带 data-tip、不参与布局。
   不是子孙关系是关键：主题色圆点躺在 .accent-menu 的下拉里，而它外面套着 .nav（带
   backdrop-filter 与 z-index，一个改包含块、一个建层叠上下文），下拉本身将来加 overflow 也会
   切掉 ::after。挂在 body 上、position: fixed，祖先这几件事一个都够不着它。
   悬停等 400ms 再出，鼠标扫过一排 12 个圆点不会闪一片；键盘 :focus-visible 命中时立刻出
   （延迟是为了鼠标，不是为了键盘）。无障碍：名字仍由各元素自己的 aria-label 提供，
   这里只做视觉补充，不碰 aria-describedby、也不新造第二个名字。 */
function initTips() {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);
  let timer = 0;
  const gap = 8, pad = 8;   // 与触发元素的间距 / 与视口边缘的最小留白

  const place = (el) => {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return false;      // 元素被折叠（菜单已关）就不显示
    const w = tip.offsetWidth, h = tip.offsetHeight;
    // 竖直：默认在下方，底部放不下翻到上方；上方也放不下时贴边
    let top = r.bottom + gap;
    if (top + h > window.innerHeight - pad) top = Math.max(pad, r.top - gap - h);
    // 水平：与元素居中对齐，再夹进视口——右边缘的「切换暗色模式」会自动往左让
    let left = r.left + r.width / 2 - w / 2;
    left = Math.min(Math.max(pad, left), window.innerWidth - pad - w);
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
    return true;
  };
  const hide = () => {
    clearTimeout(timer);
    timer = 0;
    tip.classList.remove('is-on');
    tip.hidden = true;
  };
  const show = (el, delay) => {
    const text = el.getAttribute('data-tip');
    if (!text) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      tip.textContent = text;
      tip.hidden = false;          // opacity: 0 时已在布局里，能量到真实尺寸
      if (!place(el)) { tip.hidden = true; return; }
      tip.classList.add('is-on');
    }, delay);
  };

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;                 // 触摸没有悬停概念，别闪
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el) show(el, 400);
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el) return;
    // 指针只是从按钮的图标挪到同一颗按钮的文字上时，还在同一个触发元素里，不该重来一遍 400ms
    if (e.relatedTarget && el.contains(e.relatedTarget)) return;
    hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el) return;
    // 只在键盘可见焦点时出：鼠标点按钮留下的 :focus 不该弹提示
    let keyboard = false;
    try { keyboard = el.matches(':focus-visible'); } catch (err) { keyboard = true; }
    if (keyboard) show(el, 0);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('click', hide);
  window.addEventListener('scroll', hide, { passive: true, capture: true });
  window.addEventListener('resize', hide);
  onEsc(hide);
}

initDirNav();
initViewTransitionEntry();
initSharedMorph();
initMotionCards();
initTips();
initSpeak();
initCursorRing();
initNavSearch();
initTheme();
initFloatNav();
initToc();
catalogFilter = initCatalogFilter();
favGroupFilter = initGroupFilter();
initCardFav();
initStyleTune();
catMore = initCatMore();
initSubNav();
initDemoFocus();
initAppDemo();
initPipeline();
initDuoFocus();
initMotionDemos();
initToTop();
initEnQuiz();
initEnTermCopy();
initScrollReveal();
initScrollProgress();
initAccentMenu();
initSearch();
initFavoritesPage();
initLogFilter();
const slugMatch = location.pathname.match(/\/t\/([a-z0-9-]+)\.html$/);
if (slugMatch) markRead(slugMatch[1])
