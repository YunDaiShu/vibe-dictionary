// 相关词条：词条页底部「接着学」的推荐（只此一个导出，其余分段渲染已由 build.mjs 内联实现）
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
