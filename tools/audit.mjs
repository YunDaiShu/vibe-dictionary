/* tools/audit.mjs — 全局规则与无障碍复查（RULES.md R11）
   用真实浏览器把「全站生效」的规则逐条验一遍，任何一项不过直接 exit 1。
   检查项：重复 id、view-transition 重名、图片 alt、按钮/链接可读名称、
   圆角形状（该圆的圆、该曲的曲）、[hidden] 是否真的隐藏、暗色对比度、
   减少动效下内容是否仍可见、是否加载了不存在的字体、外部请求数、控制台报错。 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';

const ROOT = path.resolve(import.meta.dirname, '..');
const PORT = 6400 + Math.floor(Math.random() * 200);
const CDP = 10400 + Math.floor(Math.random() * 200);
const problems = [];
const say = (k, v) => console.log(k.padEnd(26, ' ') + v);
const fail = (msg) => { problems.push(msg); };

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent((req.url || '/').split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const candidates = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const browser = candidates.find((p) => fs.existsSync(p));
if (!browser) { console.log('跳过：未找到 Edge/Chrome 可执行文件'); server.close(); process.exit(0); }

const profile = path.join(os.tmpdir(), 'vibe-audit-' + process.pid);
const child = spawn(browser, ['--headless=new', '--remote-debugging-port=' + CDP, '--user-data-dir=' + profile, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let wsUrl = null;
for (let i = 0; i < 80; i += 1) {
  try {
    const info = await (await fetch('http://127.0.0.1:' + CDP + '/json/version')).json();
    if (info.webSocketDebuggerUrl) { wsUrl = info.webSocketDebuggerUrl; break; }
  } catch (e) { /* 浏览器还没起来 */ }
  await sleep(250);
}
if (!wsUrl) { console.log('无法连接浏览器调试端口'); child.kill(); server.close(); process.exit(1); }

const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
let seq = 0;
const pending = new Map();
const consoleErrors = [];
const requests = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(String(msg.params.exceptionDetails.text).slice(0, 120));
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push('console.error');
  if (msg.method === 'Network.requestWillBeSent') requests.push(msg.params.request.url);
  if (msg.id && pending.has(msg.id)) {
    const task = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? task.reject(new Error('cdp error')) : task.resolve(msg.result);
  }
});
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (method, params) => send(method, params, sessionId);
await S('Page.enable');
await S('Runtime.enable');
await S('Network.enable');

const evaluate = async (expression) => {
  const out = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (out.exceptionDetails) return '__ERR__';
  return out.result && out.result.value;
};

const open = async (url, wait = 900) => {
  await S('Emulation.setEmulatedMedia', { features: [] });
  await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + url });
  await sleep(wait);
};

const setViewport = (width, height, mobile = false) => S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });

/* ── 1. 结构：重复 id、转场重名、无障碍名称 ── */
const pages = ['/index.html', '/t/cache.html', '/t/prompt.html', '/motion/index.html', '/styles/index.html', '/start.html', '/support.html', '/t/multi-turn-rewrite.html'];
await setViewport(1440, 900);
for (const page of pages) {
  await open(page);
  const dupIds = await evaluate('(function(){var seen={},dup=[];document.querySelectorAll("[id]").forEach(function(el){if(seen[el.id])dup.push(el.id);seen[el.id]=1;});return dup.length?dup.join(","):"none";})()');
  if (dupIds !== 'none') fail(page + '：重复 id → ' + dupIds);

  const vtDup = await evaluate('(function(){var seen={},dup=[];document.querySelectorAll("*").forEach(function(el){var n=getComputedStyle(el).viewTransitionName;if(n&&n!=="none"){if(seen[n])dup.push(n);seen[n]=1;}});return dup.length?dup.join(","):"none";})()');
  if (vtDup !== 'none') fail(page + '：view-transition-name 重名 → ' + vtDup);

  const a11y = await evaluate('(function(){var bad=[];document.querySelectorAll("img").forEach(function(i){if(!i.hasAttribute("alt"))bad.push("img");});document.querySelectorAll("button").forEach(function(b){if(!b.textContent.trim()&&!b.getAttribute("aria-label"))bad.push("button");});document.querySelectorAll("a").forEach(function(a){if(!a.textContent.trim()&&!a.getAttribute("aria-label"))bad.push("a");});return bad.length?bad.join(","):"none";})()');
  if (a11y !== 'none') fail(page + '：缺少可读名称 → ' + a11y);
}
say('结构检查（6 页）', '重复 id / 转场重名 / 可读名称');

/* ── 2. 圆角形状：该圆的圆，该曲的曲 ── */
await open('/t/cache.html');
const roundCheck = await evaluate('(function(){var out=[];var circles=[".step__no",".mock__dot"];var cards=[".card-block"];circles.forEach(function(s){var e=document.querySelector(s);if(e)out.push(s+"="+getComputedStyle(e).cornerShape);});cards.forEach(function(s){var e=document.querySelector(s);if(e)out.push(s+"="+getComputedStyle(e).cornerShape);});return out.join("|");})()');
if (String(roundCheck).includes('.step__no=superellipse(2)')) fail('圆点被套上了连续曲率：' + roundCheck);
say('圆角形状', String(roundCheck));

/* ── 2.5 词条页：前后导航只能有一个入口，且 fixed 元素必须真的在视口里 ── */
await open('/t/cost-estimate.html');
await evaluate('window.scrollTo(0, document.body.scrollHeight * 0.45)');
await sleep(400);
// 只允许一套横向前后导航：多套会让同一个词条出现两种入口（其中一种还是竖排的）
const navSets = await evaluate('(function(){return [document.querySelectorAll(".pager").length, document.querySelectorAll(".sideprev,.sidenext").length, document.querySelectorAll(".prevnext").length].join("/");})()');
const [pagerCount, sideCount, bottomCount] = String(navSets).split('/').map(Number);
if (pagerCount > 1) fail('/t/cost-estimate.html：.pager 出现 ' + pagerCount + ' 次');
if (sideCount > 0) fail('/t/cost-estimate.html：仍存在竖排浮标 .sideprev/.sidenext（与 pager 重复）');
if (bottomCount > 1) fail('/t/cost-estimate.html：底部前后导航出现 ' + bottomCount + ' 次');
const fixedOffscreen = await evaluate('(function(){var bad=[];document.querySelectorAll("*").forEach(function(el){var s=getComputedStyle(el);if(s.position!=="fixed"||s.display==="none"||!el.getBoundingClientRect().height)return;var r=el.getBoundingClientRect();if(r.top<0||r.top>window.innerHeight-20)bad.push((el.className||el.tagName)+"@"+Math.round(r.top));});return bad.length?bad.join(","):"none";})()');
if (fixedOffscreen !== 'none') fail('固定元素不在视口内（可能是包含块被 transform 劫持）→ ' + fixedOffscreen);
say('前后导航 / 固定元素', 'pager ' + pagerCount + ' · 竖排浮标 ' + sideCount + ' · 底部 ' + bottomCount + ' · 越界 ' + fixedOffscreen);
const clipped = await evaluate('(function(){var bad=[];document.querySelectorAll(".chip,.btn,.pager__btn").forEach(function(el){if(el.scrollHeight>el.clientHeight+2)bad.push((el.className||"")+":"+el.scrollHeight+">"+el.clientHeight);});return bad.length?bad.join(","):"none";})()');
if (clipped !== 'none') fail('控件内文字被裁切 → ' + clipped);
say('控件裁切', String(clipped));

/* ── 3. [hidden] 是否真的隐藏 ── */
await open('/motion/index.html');
const hiddenCheck = await evaluate('(function(){var bad=[];document.querySelectorAll("[hidden]").forEach(function(el){var d=getComputedStyle(el).display;if(d!=="none")bad.push((el.className||el.tagName)+":"+d);});return bad.length?bad.join(","):"none";})()');
if (hiddenCheck !== 'none') fail('[hidden] 元素仍然可见 → ' + hiddenCheck);
say('[hidden] 生效', String(hiddenCheck));

/* ── 4. 暗色对比度（正文 ≥4.5，状态标签 ≥4.5） ── */
await open('/t/prompt.html');
await evaluate('document.documentElement.setAttribute("data-mode","dark")');
await sleep(300);
const contrastExpr = (selector) => '(function(){var e=document.querySelector(' + JSON.stringify(selector) + ');if(!e)return "missing";var s=getComputedStyle(e);var pick=function(v){return (v.match(/[0-9.]+/g)||[0,0,0]).map(Number);};var fg=pick(s.color);var bg=s.backgroundColor;var node=e;while(node&&(bg==="rgba(0, 0, 0, 0)"||bg==="transparent")){node=node.parentElement;if(!node)break;bg=getComputedStyle(node).backgroundColor;}if(!node||bg==="rgba(0, 0, 0, 0)")bg=getComputedStyle(document.body).backgroundColor;var bc=pick(bg);var lum=function(c){var v=c/255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);};var l1=0.2126*lum(fg[0])+0.7152*lum(fg[1])+0.0722*lum(fg[2]);var l2=0.2126*lum(bc[0])+0.7152*lum(bc[1])+0.0722*lum(bc[2]);var hi=Math.max(l1,l2),lo=Math.min(l1,l2);return ((hi+0.05)/(lo+0.05)).toFixed(2);})()';
// 词条页模板 ③v2 迁移到参考站结构（agent-prompt-card），对比度对象改为同语义的 badge 标签
for (const [name, sel, min] of [['正文', 'p', 4.5], ['模糊提示标签', '.agent-prompt-badge.is-avoid', 4.5], ['精确提示标签', '.agent-prompt-badge.is-good', 4.5]]) {
  const ratio = Number(await evaluate(contrastExpr(sel)));
  if (!Number.isFinite(ratio)) { fail('暗色对比度无法测量：' + name); continue; }
  if (ratio < min) fail('暗色对比度不足：' + name + ' ' + ratio + ' < ' + min);
  say('暗色对比度 ' + name, ratio + '（需 ≥' + min + '）');
}

// ⑬/⑭ 回归：分类页曾因就地过滤把唯一 section 隐藏，页面只剩标题；分类页必须有可见卡片
await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/frontend/index.html' });
await sleep(1100);
const catVisible = await evaluate('(function(){return [...document.querySelectorAll(".card")].filter(function(c){return c.getBoundingClientRect().height>0;}).length;})()');
if (Number(catVisible) === 0) fail('分类页可见卡片数为 0（就地过滤回归）');
say('分类页可见卡片', catVisible + ' 张');

/* ── 5. 减少动效下内容仍可见 ── */
await S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/index.html' });
await sleep(1100);
const reduced = await evaluate('(function(){var hiddenReveal=[...document.querySelectorAll(".reveal")].filter(function(el){return getComputedStyle(el).opacity==="0";}).length;var h1=getComputedStyle(document.querySelector("h1")).opacity;var cards=[...document.querySelectorAll(".card")];var invisible=cards.filter(function(c){return getComputedStyle(c).opacity==="0";}).length;var visibleCards=cards.filter(function(c){return c.getBoundingClientRect().height>0;}).length;return hiddenReveal+"|"+h1+"|"+cards.length+"|"+invisible+"|"+visibleCards;})()');
const [hiddenReveal, h1Opacity, cardCount, invisibleCards, visibleCards] = String(reduced).split('|');
if (Number(hiddenReveal) > 0) fail('减少动效下有 ' + hiddenReveal + ' 个 .reveal 元素不可见');
if (Number(h1Opacity) === 0) fail('减少动效下标题不可见');
if (Number(invisibleCards) > 0) fail('减少动效下有 ' + invisibleCards + ' 张卡片不可见');
// ⑬ 回归：空收藏过滤曾使首页全部卡片 hidden，工具套件未捕获；首页必须有可见卡片
if (Number(visibleCards) === 0) fail('首页可见卡片数为 0（收藏过滤回归）');
say('减少动效', '不可见 .reveal ' + hiddenReveal + ' · 标题 alpha ' + h1Opacity + ' · 卡片 ' + cardCount + ' 张 · 可见 ' + visibleCards + ' 张');

/* ── 6. 字体与外部请求 ── */
const fontInfo = await evaluate('(function(){var h=document.querySelector("h1");return getComputedStyle(h).fontFamily;})()');
if (!String(fontInfo).includes('system-ui')) fail('标题字体没有回落到系统栈：' + fontInfo);
say('标题字体', String(fontInfo).split(',')[0] + ' …');

const external = requests.filter((url) => !url.startsWith('http://127.0.0.1') && !url.startsWith('data:'));
if (external.length) fail('出现外部请求 → ' + external.slice(0, 3).join(', '));
say('外部请求', String(external.length) + ' 个');

/* ── 7. 控制台报错 ── */
if (consoleErrors.length) fail('运行时报错 → ' + consoleErrors.slice(0, 3).join(' | '));
say('运行时报错', String(consoleErrors.length) + ' 条');

ws.close();
child.kill();
server.close();
try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* 清理失败不影响结论 */ }

console.log('');
if (problems.length) {
  for (const p of problems) console.log('✗ ' + p);
  console.log('\n审计失败（' + problems.length + ' 项）');
  process.exit(1);
}
console.log('审计通过：结构、圆角、隐藏、暗色对比度、减少动效、字体、外部请求、控制台');
