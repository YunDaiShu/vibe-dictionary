/* tools/browser.mjs — 跨平台找到 headless 浏览器并启动它
   test-viewport / test-ui / audit 三个实测脚本共用这一份候选列表，不许各写一份（RULES R6）。
   查找顺序：环境变量 CHROME_PATH → Windows → Linux → macOS，用 fs.existsSync 逐个探。 */
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const WINDOWS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
];
const LINUX = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
];
const MACOS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];
// 容器里以 root 跑 headless Chrome 的常规要求，只加在 CI 环境
const CI_ARGS = ['--no-sandbox', '--disable-dev-shm-usage'];

const die = (title, lines) => {
  console.error('✗ ' + title);
  for (const line of lines) console.error(line ? '  ' + line : '');
  process.exit(1);
};

export function findBrowser() {
  const override = (process.env.CHROME_PATH || '').trim();
  if (override) {
    if (!fs.existsSync(override)) {
      die('CHROME_PATH 指向的文件不存在：' + override, [
        '改成一个真实存在的 Chrome/Edge/Chromium 可执行文件，或删掉 CHROME_PATH 让它自动探测。',
      ]);
    }
    return override;
  }

  const tried = [...WINDOWS, ...LINUX, ...MACOS];
  const found = tried.find((p) => fs.existsSync(p));
  if (!found) {
    die('找不到可用的 headless 浏览器，以下路径都不存在：', [
      ...tried,
      '',
      '可以用环境变量 CHROME_PATH 指定浏览器可执行文件，例如：',
      '  CHROME_PATH=/usr/bin/google-chrome node tools/audit.mjs',
    ]);
  }
  return found;
}

/* 接住脚本原有的启动参数，只在 CI 环境追加容器专用参数；成功时不多打印任何东西。 */
export function launchBrowser(args) {
  const exe = findBrowser();
  const finalArgs = process.env.CI ? [...args, ...CI_ARGS] : args;
  return spawn(exe, finalArgs, { stdio: 'ignore' });
}
