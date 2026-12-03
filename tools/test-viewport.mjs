/* tools/test-viewport.mjs — R1 的执行者：1920×1080 基准 + 六个回归视口
   输出实测数字，任一不过 exit 1。 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { launchBrowser } from './browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PORT = 5544, CDP = 9944;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml' };
const serve = http.createServer((q, r) => {
  let rel = decodeURIComponent((q.url || '/').split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('nf'); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  r.end(fs.readFileSync(f));
});
await new Promise((res) => serve.listen(PORT, '127.0.0.1', res));

const prof = path.join(os.tmpdir(), 'vibe-vp-' + process.pid);
const child = launchBrowser(['--headless=new', '--remote-debugging-port=' + CDP, '--user-data-dir=' + prof, '--no-first-run', 'about:blank']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 80; i++) {
  try { const j = await (await fetch('http://127.0.0.1:' + CDP + '/json/version')).json(); if (j.webSocketDebuggerUrl) { wsUrl = j.webSocketDebuggerUrl; break; } } catch (e) {}
  await sleep(250);
}
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
let id = 0; const pend = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } });
const send = (m, p = {}, sid) => new Promise((res, rej) => { const mid = ++id; pend.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method: m, params: p, ...(sid ? { sessionId: sid } : {}) })); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
await S('Page.enable'); await S('Runtime.enable');
const ev = async (expr) => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return null; return r.result && r.result.value; };

// /en/frontend/index.html：英文主导航 8 项 + 首项挂分类徽标，是顶栏最宽的形态。
// 1024/1441 两次溢出都发生在英文侧，而此前测试只跑中文页（6 项），英文顶栏的度量规则完全不在覆盖内。
const PAGES = ['/', '/all.html', '/search.html', '/favorites.html', '/frontend/index.html', '/en/frontend/index.html', '/start.html', '/support.html', '/t/state.html', '/t/prompt.html', '/t/cache.html', '/t/multi-turn-rewrite.html'];
const VIEWPORTS = [
  { w: 1920, h: 1080, base: true },
  // 1441：`@media (min-width: 1024px) and (max-width: 1440px)` 的另一侧。1440 与 1441 相差 1px 却换整套
  // 导航度量（13px/8px/nowrap → 14px/11px + 分类徽标回来），1440 落在带内、1920 有 500px 余量，两头都看不见断点缝。
  { w: 1441, h: 900, base: false },
  { w: 1440, h: 900, base: false },
  { w: 1366, h: 768, base: false },
  // 1024：`@media (max-width: 1023px)` 的另一侧——窄屏那套两行顶栏在这里不生效，宽屏的空间又刚好不够，
  // 是英文 7/8 项两次横向溢出（1142>1024、溢出 44px）的发生点，此前整段 1024–1440 只有 1366 一档。
  // 高度取 768（iPad 横屏/最矮的小屏笔电），横向量的是宽度，768 比 800 更省页面高度也更贴近最紧的现实设备。
  { w: 1024, h: 768, base: false },
  // ⑱ 回归——中屏顶栏曾因特异性覆盖导致 477–1000px 区间横向溢出，补中间档只做溢出断言
  { w: 768, h: 1024, base: false },
  { w: 375, h: 812, base: false },
];

const probe = [
  '(function(){',
  '  var doc = document.documentElement;',
  '  var main = document.querySelector(\'.shell\') || document.querySelector(\'main\');',
  '  var h1 = document.querySelector(\'h1\');',
  '  var copyBtn = document.querySelector(\'[data-copy]\');',
  '  var header = document.querySelector(\'header\');',
  '  var mr = main ? main.getBoundingClientRect() : null;',
  // 主导航折行：flex 把标签压成两行时 scrollWidth 不会超（1024 那次就是这样坏的），只能量行盒。
  // 相对单行高度（上下内边距 + line-height）超半行即判折行；容器 flex-wrap: wrap 时按设计允许换行，不判。
  '  var nav = document.querySelector(\'.nav-primary\');',
  '  var navCS = nav ? getComputedStyle(nav) : null;',
  '  var navWrapped = [];',
  '  if (nav && navCS.flexWrap === \'nowrap\') {',
  '    nav.querySelectorAll(\'.nav-primary-item\').forEach(function (el) {',
  '      var cs = getComputedStyle(el);',
  '      var lh = cs.lineHeight === \'normal\' ? parseFloat(cs.fontSize) * 1.2 : parseFloat(cs.lineHeight);',
  '      var oneLine = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + lh;',
  '      var h = el.getBoundingClientRect().height;',
  '      if (h > oneLine + lh / 2) navWrapped.push(el.textContent.trim() + \' \' + Math.round(h) + \' 应 \' + Math.round(oneLine));',
  '    });',
  '  }',
  '  var wide = [];',
  '  document.querySelectorAll(\'body *\').forEach(function (el) {',
  '    var r = el.getBoundingClientRect();',
  '    if (r.width === 0) return;',
  '    if (r.width <= 2 && r.height <= 2) return;',
  '    if (r.right > window.innerWidth + 1 || r.left < -1) {',
  // 首页 ≤720 finder/侧栏 chip 列表为参考站实测 nowrap 横滚（overflow-x:auto 容器内），元素越出视口是滚动内容，不算越界
  '      var scroller = el.closest ? el.closest(\'.catalog-filter-list,.cat-chips\') : null;',
  // 祖先 overflow: hidden/clip 的内容根本没有画到视口外（卡片标题省略号即此），不是视口溢出；
  // auto/scroll 的滚动容器不影响原判定，仍按可见内容检查。
  '      var clipped = false;',
  '      for (var p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {',
  '        var ov = getComputedStyle(p).overflowX;',
  '        if (ov === \'hidden\' || ov === \'clip\') { clipped = true; break; }',
  '      }',
  '      if (!scroller && !clipped) wide.push(el.tagName.toLowerCase() + \':\' + Math.round(r.left) + \'-\' + Math.round(r.right));',
  '    }',
  '  });',
  '  return JSON.stringify({',
  '    scrollW: doc.scrollWidth, winW: window.innerWidth,',
  '    mainLeft: mr ? Math.round(mr.left) : null,',
  '    mainRight: mr ? Math.round(document.documentElement.clientWidth - mr.right) : null,',
  '    mainW: mr ? Math.round(mr.width) : null,',
  // 叙事页（/start、/support）外框是列表页壳、内层才是正文列，量内层才有意义
  '    proseW: (function () {',
  '      var p = document.querySelector(\'.start, .support\');',
  '      return p ? Math.round(p.getBoundingClientRect().width) : null;',
  '    })(),',
  '    h1Top: h1 ? Math.round(h1.getBoundingClientRect().top) : null,',
  '    btnTop: copyBtn ? Math.round(copyBtn.getBoundingClientRect().top) : null,',
  '    btnH: copyBtn ? Math.round(copyBtn.getBoundingClientRect().height) : null,',
  '    headerH: header ? Math.round(header.getBoundingClientRect().height) : null,',
  '    navFlexWrap: navCS ? navCS.flexWrap : null,',
  '    navScrollW: nav ? nav.scrollWidth : null,',
  '    navClientW: nav ? nav.clientWidth : null,',
  '    navWrapped: navWrapped.slice(0, 4),',
  '    overflowers: wide.slice(0, 5),',
  '  });',
  '})()'
].join('\n');

const problems = [];
for (const vp of VIEWPORTS) {
  await S('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: vp.w < 720 });
  for (const url of PAGES) {
    await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + url });
    await sleep(600);
    const raw = await ev(probe);
    if (!raw) { problems.push(vp.w + '×' + vp.h + ' ' + url + '：脚本执行失败'); continue; }
    const d = JSON.parse(raw);
    const tag = vp.w + '×' + vp.h + ' ' + url.padEnd(24);
    // 英文页（/en/…）与中文页同一套版心规则，分类前统一去掉语言前缀，否则 /en/frontend/index.html
    // 会被当成窄页按 640–918 量，而同款中文页量的是 1840 宽列表页规则。
    const pagePath = url.replace(/^\/en(?=\/)/, '');
    // 词条页（/t/*）版心/按钮对齐参考站 vibe-hub.org/frontend：实测 mainW=980（1920/1440/1366 三档）、
    // 复制按钮 .agent-prompt-copy-btn 高 36px（参考站实测 36/36），故 /t/ 页单独适配期望，列表页保持原规则
    const isTerm = pagePath.startsWith('/t/');
    // 叙事页：单列长文（起步路线、支持页），外框为列表页壳，正文列 1080px（RULES R1 表格新增行）
    const isProse = pagePath === '/start.html' || pagePath === '/support.html';
    const notes = [];
    if (d.scrollW > d.winW) notes.push('横向溢出 ' + d.scrollW + '>' + d.winW);
    // 词条页越界容差：参考站 375 实测 .detail-topbar left=-2、right=innerWidth+2（innerWidth 360 时 362），
    // 本页同几何 -2/377（margin-inline -10 位于 overflow:clip 容器内，scrollWidth ≤winW 无真实横向溢出）。
    // 容差 left ≥ -3 且 right ≤ innerWidth + 3，仅对 /t/ 页生效；scrollW > winW 检查保持全局严格。
    if (d.overflowers.length) {
      const real = isTerm ? d.overflowers.filter((s) => {
        const m = /^[a-z0-9-]+:(-?\d+)-(-?\d+)$/.exec(s);
        if (!m) return true;
        const left = Number(m[1]), right = Number(m[2]);
        return left < -3 || right > d.winW + 3;
      }) : d.overflowers;
      if (real.length) notes.push('越界元素 ' + real.join(','));
    }
    // 导航项不得折行：顶栏定高 60px，标签压成两行时页面既不横滚也不报错，肉眼才看得见（1024/1441 两处实测）
    if (d.navWrapped.length) notes.push('主导航折成两行 ' + d.navWrapped.join('；'));
    // 主导航必须真的排得下：≤1023 那套是 flex:none + overflow-x:auto，装不下也不会折行，只会变成横滚
    if (d.navScrollW !== null && d.navScrollW > d.navClientW + 1) notes.push('主导航内容 ' + d.navScrollW + 'px > 容器 ' + d.navClientW + 'px');
    if (vp.base) {
      if (d.mainLeft === null) notes.push('缺少 main');
      else {
        if (Math.abs(d.mainLeft - d.mainRight) > 2) notes.push('正文未居中（左右 ' + d.mainLeft + '/' + d.mainRight + '）');
        const wide = pagePath === '/' || /^\/(all|search|favorites)/.test(pagePath) || (/^\/[a-z]+\/index\.html$/.test(pagePath) && !pagePath.startsWith('/t/'));
        const lo = isTerm ? 970 : isProse ? 1000 : 640;
        const hi = isTerm ? 990 : isProse ? 1120 : wide ? 1842 : 918;
        const measured = isProse && d.proseW !== null ? d.proseW : d.mainW;
        if (measured < lo || measured > hi) {
          notes.push((isProse ? '正文列宽 ' : '正文栏宽 ') + measured + 'px 不在 ' + lo + '-' + hi + ' 区间');
        }
      }
      if (d.h1Top === null || d.h1Top >= 1080) notes.push('首屏看不到 h1（top ' + d.h1Top + '）');
      if (url.includes('/t/')) {
        if (d.btnTop === null || d.btnTop >= 1080) notes.push('首屏看不到复制按钮（top ' + d.btnTop + '）');
        const btnMinH = isTerm ? 36 : 40;
        if (d.btnH !== null && d.btnH < btnMinH) notes.push('复制按钮高度 ' + d.btnH + 'px < ' + btnMinH);
      }
      if (d.headerH === null || d.headerH >= 120) notes.push('顶栏高度 ' + d.headerH + 'px ≥ 120');
    }
    const shown = isProse && d.proseW !== null ? '正文列 ' + d.proseW + '（外框 ' + d.mainW + '）' : '栏宽 ' + d.mainW;
    // flex-wrap: wrap 的档位按设计允许换行（英文 ≤1023 / 1024–1100），日志里标出来，免得看着像漏判
    const wrapNote = d.navFlexWrap === 'wrap' ? ' [flex-wrap:wrap 按设计换行]' : '';
    console.log(tag + ' ' + shown + ' 居中 ' + d.mainLeft + '/' + d.mainRight + wrapNote + (notes.length ? '  ✗ ' + notes.join('；') : '  ok'));
    notes.forEach((n) => problems.push(tag + n));
  }
}

ws.close(); child.kill(); serve.close();
try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) {}

if (problems.length) {
  console.log('');
  problems.slice(0, 12).forEach((p) => console.log('✗ ' + p));
  console.log('视口检查失败（' + problems.length + ' 项）——违反 RULES.md R1');
  process.exit(1);
}
console.log('');
console.log('PASS：1920×1080 基准与 ' + (VIEWPORTS.length - 1) + ' 个回归视口全部符合 R1');