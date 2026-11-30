// Xuất logo ra PNG nền trong suốt bằng Edge chạy ẩn (dùng phông Segoe UI của Windows).
// Cách dùng: node tools/brand/render-logo.mjs  -> assets/brand/icon-full.png, icon-mark.png, lockup.png
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const page = pathToFileURL(path.join(root, 'assets/brand/logo.html')).href;
const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
if (!exe) throw new Error('Không tìm thấy Microsoft Edge');
const port = 9377;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'logo-'));
const browser = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => undefined);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const wait = new Map();
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data);
    if (d.id) wait.get(d.id)?.(d);
  });
  const cmd = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await cmd('Page.enable');
  await cmd('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  for (const [variant, w, h, out] of [['full', 1024, 1024, 'icon-full.png'], ['mark', 1024, 1024, 'icon-mark.png'], ['lockup', 3000, 1024, 'lockup.png']]) {
    await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await cmd('Page.navigate', { url: `${page}?variant=${variant}` });
    await sleep(800);
    const r = await cmd('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    fs.writeFileSync(path.join(root, 'assets/brand', out), Buffer.from(r.result.data, 'base64'));
    console.log('wrote', out);
  }
  ws.close();
} finally {
  browser.kill();
}
process.exit(0);
