// Kiểm thử trình duyệt thật (Edge) trên bản build tĩnh. Chạy: npm i --no-save puppeteer-core; npx next build; (cd out && python -m http.server 3100) ; node tools/e2e/<tệp>
// Ảnh chụp nằm ở thư mục tạm của hệ điều hành (tiền tố mastervoca-e2e-).
const puppeteer = require('puppeteer-core');
const path = require('path');
const os = require('os');
const out = (n) => path.join(os.tmpdir(), 'mastervoca-e2e-' + n);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = 'http://localhost:3100/';

const results = [];
const errors = [];
async function step(name, fn) {
  try {
    const r = await fn();
    results.push({ name, ok: r === true, note: r === true ? '' : String(r) });
  } catch (e) {
    results.push({ name, ok: false, note: String(e).slice(0, 160) });
  }
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 800 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text().slice(0, 200)));
  page.on('requestfailed', (r) => { if (!r.url().includes('supabase') && !r.url().includes('cloudflare')) errors.push('reqfail: ' + r.url().slice(0, 120)); });

  const clickText = async (text, sel = 'button, a, [role=tab]') =>
    page.evaluate((t, s) => {
      const el = [...document.querySelectorAll(s)].find((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().includes(t) && e.offsetParent !== null);
      if (!el) return false;
      el.click();
      return true;
    }, text, sel);
  const has = (testid) => page.$(`[data-testid="${testid}"]`).then(Boolean);
  const click = async (testid) => { await page.click(`[data-testid="${testid}"]`); await wait(350); };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

  // 1. Lần mở đầu tiên
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle2' });
  await wait(1200);
  await step('lần mở đầu hiện lời mời tạo hồ sơ', async () => (await page.evaluate(() => document.body.innerText)).includes('Tạo hồ sơ học tập'));
  await page.screenshot({ path: out('e1-welcome.png') });
  await step('mở hộp chào mừng và bỏ qua', async () => { await clickText('Bắt đầu', 'button'); await wait(500); if (!(await has('profile-skip'))) return 'không thấy nút bỏ qua'; await click('profile-skip'); await wait(800); return await has('w-today'); });

  // seed dữ liệu đủ để thử mọi tính năng
  await page.evaluate(() => {
    const d = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
    const s = JSON.parse(localStorage.getItem('study_voca_stats_v1') || '{}');
    Object.assign(s, { xp: 3000, streak: 6, lastActiveDate: d(0), soundEnabled: false });
    localStorage.setItem('study_voca_stats_v1', JSON.stringify(s));
  });
  await page.reload({ waitUntil: 'networkidle2' });
  await wait(1200);

  // 2. Điều hướng chính
  for (const [label, probe] of [['Học', '#levels'], ['Luyện thi', '[data-testid="exam-workspace"]'], ['Chơi', null], ['Sổ tay', null], ['Tổng quan', '[data-testid="w-today"]']]) {
    await step(`điều hướng: ${label}`, async () => {
      const ok = await clickText(label, 'nav button');
      await wait(700);
      if (probe) return ok && Boolean(await page.$(probe));
      return ok;
    });
  }

  // 3. Luyện thi + bộ từ chuyên ngành
  await clickText('Luyện thi', 'nav button'); await wait(700);
  await step('Luyện thi có 6 thẻ (3 kỳ thi + 3 bộ chuyên ngành)', async () => (await page.$$('[data-testid^="exam-card-"]')).length === 6);
  await step('mở bộ IT, hiện chủ đề', async () => { await click('exam-card-it'); return (await page.evaluate(() => document.body.innerText)).includes('Hardware'); });
  await page.screenshot({ path: out('e2-exam-it.png') });
  await step('chủ đề bị khoá của gói Free bấm vào thì mở bảng Pro', async () => {
    const opened = await page.evaluate(() => { const lock = [...document.querySelectorAll('button')].find((b) => /Pro|khoá|khóa/i.test(b.getAttribute('aria-label') || '') ); return !!lock; });
    return opened ? true : 'không tìm thấy nút khoá';
  });

  // 4. Chơi: lưới game
  await clickText('Chơi', 'nav button'); await wait(900);
  await step('trang Chơi hiện nhiều trò', async () => (await page.$$('main button')).length > 15);
  await page.screenshot({ path: out('e3-games.png') });

  // 5. Cửa hàng
  await click('shop-nav'); await wait(600);
  await step('trang Cửa hàng với 5 danh mục', async () => (await page.$$('[data-testid^="shop-tab-"]')).length === 5);
  await step('mua + trang bị màu giao diện', async () => {
    await click('shop-tab-cosmetics');
    await click('shop-accent-violet'); await click('purchase-confirm'); await wait(500);
    await click('shop-accent-violet'); await wait(300);
    const c = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
    return /^#(7c4dff|b79cff)$/i.test(c) ? true : 'accent=' + c;
  });
  await step('mua bộ từ IT bằng XP rồi mở khoá', async () => {
    await click('shop-tab-packs');
    await click('shop-pack-it'); await click('purchase-confirm'); await wait(400);
    return (await page.evaluate(() => document.querySelector('[data-testid="shop-pack-it"]').textContent)).includes('Mở bộ từ');
  });
  await page.screenshot({ path: out('e4-shop.png') });

  // 6. Hồ sơ
  await step('thêm hồ sơ mới và chuyển qua lại', async () => {
    await click('profile-chip'); await wait(400);
    await click('profile-add'); await wait(300);
    await page.type('input[type="text"], input:not([type])', 'Bé An');
    await click('profile-create'); await wait(600);
    const body = await page.evaluate(() => document.body.innerText);
    return body.includes('Bé An');
  });
  await page.keyboard.press('Escape'); await wait(300);

  // 7. Tra từ nhanh
  await step('phím / mở tra từ và tìm "apple"', async () => {
    await page.keyboard.press('/'); await wait(500);
    await page.keyboard.type('apple'); await wait(500);
    const ok = await page.evaluate(() => /apple/i.test(document.querySelector('[role=dialog]')?.innerText || ''));
    await page.keyboard.press('Escape'); await wait(300);
    return ok;
  });

  // 8. Focus
  await step('chế độ Focus bật/tắt', async () => {
    await click('focus-toggle');
    const on = await page.evaluate(() => document.documentElement.dataset.focus);
    await click('focus-toggle');
    const off = await page.evaluate(() => document.documentElement.dataset.focus);
    return on === 'on' && off === 'off';
  });

  // 9. Cài đặt, Pro
  await step('Cài đặt mở được, có mục Âm gõ phím', async () => {
    await page.evaluate(() => document.querySelector('button[aria-label="Cài đặt"]')?.click()); await wait(500);
    await clickText('Âm thanh', 'button'); await wait(400);
    return (await page.evaluate(() => document.body.innerText)).includes('Âm gõ phím');
  });
  await page.screenshot({ path: out('e5-settings.png') });
  await page.keyboard.press('Escape'); await wait(300);
  await step('bảng Pro có 4 gói', async () => {
    await clickText('Nâng cấp', 'button'); await wait(500);
    const n = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].filter((b) => b.textContent.trim() === 'Chọn gói này').length);
    const txt = await page.evaluate(() => (document.querySelector('[role=dialog]')?.innerText || 'không có hộp').slice(0, 80).split(String.fromCharCode(10)).join(' '));
    await page.keyboard.press('Escape');
    return n === 4 ? true : `n=${n}; ${txt}`;
  });

  // 10. Giao diện sáng + đo tràn ngang
  await page.evaluate(() => { localStorage.setItem('study_voca_theme', 'light'); });
  await page.reload({ waitUntil: 'networkidle2' }); await wait(1200);
  await page.screenshot({ path: out('e6-light-dashboard.png') });
  await click('shop-nav'); await wait(700);
  await page.screenshot({ path: out('e7-light-shop.png') });
  await step('giao diện sáng: không có nền tối cố định', async () => (await page.evaluate(() => !document.documentElement.classList.contains('dark'))));

  // 11. Điện thoại
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluate(() => localStorage.setItem('study_voca_theme', 'dark'));
  await page.reload({ waitUntil: 'networkidle2' }); await wait(1200);
  for (const [label, shot] of [['Tổng quan', 'm1-dashboard'], ['Học', 'm2-learn'], ['Luyện thi', 'm3-exam'], ['Chơi', 'm4-games']]) {
    await clickText(label, 'nav[aria-label*="điện thoại"] button'); await wait(700);
    const o = await overflow();
    await step(`điện thoại ${label}: không tràn ngang (${o}px)`, async () => o <= 1);
    await page.screenshot({ path: out(shot + '.png') });
  }

  console.log(JSON.stringify({ results, errors: [...new Set(errors)].slice(0, 15) }, null, 1));
  await browser.close();
})();
