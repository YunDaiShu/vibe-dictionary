// 分类页分段：有子分类就按子分类切段，没有就整块输出
export function categorySections(group, base, catLabel, helpers) {
  const { cardItem, esc } = helpers;
  const buckets = new Map();
  for (const item of group) {
    const key = item.subcategory || '';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }

  const onlyOneBucket = buckets.size === 1 && buckets.has('');
  if (onlyOneBucket) {
    const cards = group.map((item) => cardItem(item, base, catLabel)).join('');
    return '<ul class="cards" data-stagger>' + cards + '</ul>';
  }

  const parts = [];
  for (const [sub, list] of buckets) {
    const title = sub || catLabel;
    const cards = list.map((item) => cardItem(item, base, catLabel)).join('');
    parts.push('<section class="subsec"><h2 class="subsec__title">' + esc(title)
      + '<span>' + list.length + ' 个条目</span></h2>'
      + '<ul class="cards" data-stagger>' + cards + '</ul></section>');
  }
  return parts.join('');
}

// 首字母：用英文名首字母，非字母归到「其他」
export function initialOf(term) {
  const first = String(term.en || '').trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(first) ? first : '#';
}

// 字母索引条：A–Z 中实际存在的字母 + 其他
export function letterIndex(terms, esc) {
  const letters = [...new Set(terms.map(initialOf))].sort((a, b) => {
    if (a === '#') return 1;
    if (b === '#') return -1;
    return a.localeCompare(b);
  });
  const links = letters.map((ch) => '<a href="#letter-' + (ch === '#' ? 'other' : ch) + '">' + esc(ch) + '</a>');
  return '<nav class="letbar" aria-label="字母索引">' + links.join('') + '</nav>';
}

// 按首字母分组输出卡片
export function letterSections(terms, base, catLabelOf, helpers) {
  const { cardItem, esc } = helpers;
  const buckets = new Map();
  for (const item of terms) {
    const key = initialOf(item);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }
  const keys = [...buckets.keys()].sort((a, b) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)));
  return keys.map((key) => {
    const list = buckets.get(key);
    const cards = list.map((item) => cardItem(item, base, catLabelOf(item))).join('');
    const id = 'letter-' + (key === '#' ? 'other' : key);
    return '<section class="lettsec" id="' + id + '"><h2 class="lettsec__title">' + esc(key)
      + '<span>' + list.length + ' 条</span></h2>'
      + '<ul class="cards" data-stagger>' + cards + '</ul></section>';
  }).join('');
}

// 难度筛选条
export function tierFilter() {
  const items = [
    ['all', '全部'],
    ['a', '精选'],
    ['b', '标准'],
    ['c', '对照'],
  ];
  const chips = items.map(([key, label], i) => '<button type="button" class="tierchip' + (i === 0 ? ' is-on' : '')
    + '" data-tier-filter="' + key + '">' + label + '</button>');
  return '<div class="tierbar" role="group" aria-label="按难度筛选">' + chips.join('') + '</div>';
}

// 相关词条：同分类 +2，互为前置 +3，共享前置 +1
export function relatedTerms(current, all, limit) {
  const prereq = new Set(current.prerequisites || []);
  const scored = all
    .filter((item) => item.slug !== current.slug)
    .map((item) => {
      let score = 0;
      if (item.category === current.category) score += 2;
      if ((item.prerequisites || []).includes(current.slug)) score += 3;
      if (prereq.has(item.slug)) score += 3;
      if ((item.prerequisites || []).some((slug) => prereq.has(slug))) score += 1;
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((x, y) => y.score - x.score || (String(x.item.slug) < String(y.item.slug) ? -1 : String(x.item.slug) > String(y.item.slug) ? 1 : 0));
  return scored.slice(0, limit).map((entry) => entry.item);
}
