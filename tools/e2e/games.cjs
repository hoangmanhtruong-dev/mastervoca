// Kiểm thử trình duyệt thật (Edge) trên bản build tĩnh. Chạy: npm i --no-save puppeteer-core; npx next build; (cd out && python -m http.server 3100) ; node tools/e2e/<tệp>
// Ảnh chụp nằm ở thư mục tạm của hệ điều hành (tiền tố mastervoca-e2e-).
const puppeteer = require('puppeteer-core');
const path = require('path');
const os = require('os');
const out = (n) => path.join(os.tmpdir(), 'mastervoca-e2e-' + n);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 800 });
  let errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text().slice(0, 200)));

  const seed = async () => {
    await page.evaluate(() => {
      const d = new Date().toISOString().slice(0, 10);
      localStorage.setItem('study_voca_stats_v1', JSON.stringify({ xp: 800, streak: 3, lastActiveDate: d, completedWordIds: [], mistypedWordIds: [], highestCombo: 0, soundEnabled: false }));
      localStorage.setItem('study_voca_profiles_v1', JSON.stringify([{ id: 'main', name: 'Tester', world: 'warrior', avatar: '🦊', createdAt: '2026-01-01' }]));
      localStorage.setItem('study_voca_entitlement_v1', JSON.stringify({ plan: 'lifetime', source: 'store' }));
    });
  };
  await page.goto('http://localhost:3100/', { waitUntil: 'networkidle2' });
  await seed();

  const open = async () => {
    await page.reload({ waitUntil: 'networkidle2' });
    await wait(900);
    await page.evaluate(() => [...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === 'Chơi')?.click());
    await wait(600);
    await page.evaluate(() => [...document.querySelectorAll('main button')].find((b) => /chế độ khác/.test(b.textContent))?.click());
    await wait(500);
  };
  await open();
  const count = await page.evaluate(() => document.querySelectorAll('[data-testid="game-card"]').length);
  console.log('game cards:', count);

  const report = [];
  for (let i = 0; i < count; i++) {
    errs = [];
    await open();
    const name = await page.evaluate((i) => {
      const c = document.querySelectorAll('[data-testid="game-card"]')[i];
      const n = (c?.innerText || '').split('\n').filter(Boolean)[0] || `#${i}`;
      c?.click();
      return n;
    }, i);
    await wait(500);
    // chọn nguồn từ: chủ đề đầu tiên dùng được
    await page.evaluate(() => {
      const t = [...document.querySelectorAll('[data-testid="source-topic"]')].find((b) => !b.disabled && !b.querySelector('svg.lucide-lock'));
      t?.click();
    });
    await wait(300);
    const launched = await page.evaluate(() => {
      const b = document.querySelector('[data-testid="launch"]');
      if (!b || b.disabled) return false;
      b.click();
      return true;
    });
    await wait(2800);
    const state = await page.evaluate(() => ({
      canvas: document.querySelectorAll('canvas').length,
      inGame: !document.querySelector('[data-testid="game-card"]'),
      text: document.body.innerText.slice(0, 60).replace(/\s+/g, ' '),
    }));
    // gõ vài phím để thử xử lý phím
    await page.keyboard.type('abc');
    await wait(400);
    await page.screenshot({ path: out(`g-${String(i).padStart(2, '0')}.png`) });
    report.push({ i, name, launched, inGame: state.inGame, canvas: state.canvas, errs: [...new Set(errs)].slice(0, 3) });
  }
  for (const r of report) console.log(`${r.launched && r.inGame && !r.errs.length ? 'OK  ' : 'CHECK'} ${r.i} ${r.name} launched=${r.launched} inGame=${r.inGame} canvas=${r.canvas} ${r.errs.join(' | ')}`);
  await browser.close();
})();
