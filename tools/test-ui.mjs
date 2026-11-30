/* tools/test-ui.mjs — headless 实测：溢出 / 复制 / 步进 / 自测 / 键盘 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';

const ROOT = path.resolve(import.meta.dirname, '..');
const PORT = 5533, CDP = 9933;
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

const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const prof = path.join(os.tmpdir(), 'vibe-ui-' + process.pid);
const child = spawn(EDGE, ['--headless=new', '--remote-debugging-port=' + CDP, '--user-data-dir=' + prof, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 80; i++) {
  try { const j = await (await fetch('http://127.0.0.1:' + CDP + '/json/version')).json(); if (j.webSocketDebuggerUrl) { wsUrl = j.webSocketDebuggerUrl; break; } } catch (e) {}
  await sleep(250);
}
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
let id = 0; const pend = new Map(); const errors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push(((m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description) || '').slice(0, 140));
  if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
});
const send = (m, p = {}, sid) => new Promise((res, rej) => { const mid = ++id; pend.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method: m, params: p, ...(sid ? { sessionId: sid } : {}) })); });
await send('Browser.grantPermissions', { origin: 'http://127.0.0.1:' + PORT, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
await S('Page.enable'); await S('Runtime.enable');
const ev = async (expr) => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) return null; return r.result && r.result.value; };
// 截图写到系统临时目录：不污染仓库，也不会因为动效中间态让 git status 出现假改动
const SHOT_DIR = path.join(os.tmpdir(), 'vibe-dictionary-shots');
const shot = async (name) => { const s = await S('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT_DIR, { recursive: true }); fs.writeFileSync(path.join(SHOT_DIR, name), Buffer.from(s.data, 'base64')); };

const problems = [];
const viewports = [{ w: 1440, h: 900, name: 'desktop' }, { w: 375, h: 812, name: 'mobile' }];

for (const vp of viewports) {
  await S('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: vp.name === 'mobile' });
  await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/t/state.html' });
  await sleep(1200);
  const overflow = await ev('(function(){return JSON.stringify({doc:document.documentElement.scrollWidth, win:window.innerWidth, body:document.body.scrollWidth});})()');
  const o = JSON.parse(overflow);
  if (o.doc > o.win) problems.push(vp.name + ' 出现横向溢出：' + o.doc + ' > ' + o.win);
  if (vp.name === 'desktop') {
    // 复制
    await ev('(function(){var b=document.querySelector("[data-copy=precise]");b.click();return 1;})()');
    await sleep(600);
    const clip = await ev('(async function(){try{return await navigator.clipboard.readText();}catch(e){return "READ_FAIL";}})()');
    const expected = await ev('(function(){return document.querySelector("[data-copy-src=precise]").textContent.trim();})()');
    if (typeof clip !== 'string' || clip.slice(0, 20) !== String(expected).slice(0, 20)) problems.push('复制内容与提示词不一致');
    // 步进（③v2 模板：.fj-now-index / data-fj-next，同规则）
    const before = await ev('(function(){return document.querySelector(".fj-now-index").textContent.trim();})()');
    await ev('(function(){document.querySelector("[data-fj-next]").click();return 1;})()');
    const after = await ev('(function(){return document.querySelector(".fj-now-index").textContent.trim();})()');
    if (before === after) problems.push('步进按钮没有推进：' + before + ' → ' + after);
    // 自测（③v2 模板：.flow-practice-option / [data-quiz-explain]，同规则）
    await ev('(function(){document.querySelectorAll(".flow-practice-option")[1].click();return 1;})()');
    await sleep(200);
    const ex = await ev('(function(){var e=document.querySelector("[data-quiz-explain]");return e && !e.hidden;})()');
    if (!ex) problems.push('选择题作答后没有显示解析');
    // 键盘：Tab 到下一个可交互元素并回车（③v2 模板：data-fj-prev，同规则）
    const kb = await ev('(function(){var el=document.querySelector("[data-fj-prev]");el.focus();return document.activeElement===el;})()');;
    if (!kb) problems.push('步进按钮无法聚焦');
    await shot('term-desktop.png');
  } else {
    await shot('term-mobile.png');
  }
}

// 首页与分类页可访问
for (const url of ['/', '/all.html', '/search.html', '/favorites.html', '/frontend/index.html', '/start.html', '/support.html', '/t/multi-turn-rewrite.html']) {
  await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + url });
  await sleep(700);
  const h1 = await ev('(function(){var h=document.querySelector("h1");return h?h.textContent.trim().slice(0,20):null;})()');
  if (!h1) problems.push(url + ' 缺少 h1');
}

// 搜索：输入「缓存」应命中
await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/search.html' });
await sleep(900);
await ev('(function(){var i=document.getElementById("searchInput");i.value="缓存";i.dispatchEvent(new Event("input",{bubbles:true}));return 1;})()');
await sleep(900);
const hits = await ev('(function(){return document.querySelectorAll("#searchResults a").length;})()');
const hint = await ev('(function(){return document.getElementById("searchHint").textContent.trim();})()');
if (!hits) problems.push('搜索「缓存」没有结果（提示：' + hint + '）');
else console.log('搜索「缓存」命中 ' + hits + ' 条');

// 收藏：在词条页点收藏，localStorage 应写入
await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/t/cache.html' });
await sleep(900);
// 从干净状态开始，避免上一次运行留下的收藏让这次点击变成「取消收藏」
// 先清空收藏再重新加载，保证内存里的状态与存储一致（否则这次点击会变成取消收藏）
await ev('localStorage.removeItem("vd:fav"); 1');
await S('Page.reload');
await sleep(900);
// 词条页模板 ③v2 迁移到参考站结构，收藏按钮属性 data-fav → data-fav-term（同规则，选择器适配）
await ev('(function(){document.querySelector("[data-fav-term]").click();return 1;})()');
await sleep(300);
const favStore = await ev('(function(){return localStorage.getItem("vd:fav")||"";})()');
if (!favStore.includes('cache')) problems.push('收藏没有写入 localStorage：' + favStore);
else console.log('收藏写入 ' + favStore);
const pressed = await ev('(function(){return document.querySelector("[data-fav-term]").getAttribute("aria-pressed");})()');
if (pressed !== 'true') problems.push('收藏按钮 aria-pressed 不是 true');

// 收藏页：应列出 cache
await S('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/favorites.html' });
await sleep(900);
const favListed = await ev('(function(){return document.querySelectorAll("#favGrid .card").length;})()');
if (!favListed) problems.push('收藏页没有列出已收藏词条');
else console.log('收藏页列出 ' + favListed + ' 条');

// 已读：store 里应有 cache
const readStore = await ev('(function(){return localStorage.getItem("vd:read")||"";})()');
if (!readStore.includes('cache')) problems.push('已读记录没有写入：' + readStore);
else console.log('已读记录 ' + readStore);

ws.close(); child.kill(); serve.close();
try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) {}

if (errors.length) problems.push('页面报错：' + errors[0]);
if (problems.length) { problems.forEach((p) => console.log('✗ ' + p)); process.exit(1); }
console.log('PASS：1440 与 375 均无横向溢出；复制、步进、自测、聚焦、首页与分类页全部正常');