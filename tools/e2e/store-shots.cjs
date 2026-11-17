// Chụp ảnh cho trang Store (1920×1080, giao diện tối) từ bản build tĩnh.
// Chạy: NODE_PATH=<thư mục có puppeteer-core>/node_modules node tools/e2e/store-shots.cjs [vi|en]
// Cần: npx next build; (cd out && python -m http.server 3100). Ảnh ra docs/store/screenshots/<ngôn ngữ>-NN-tên.png
const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer-core');

const LANG = process.argv[2] === 'en' ? 'en' : 'vi';
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'store', 'screenshots');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // Lấy id từ thật để dữ liệu mẫu khớp với app
  const { createJiti } = await import('jiti');
  const jiti = createJiti(__filename, { alias: { '@': path.join(ROOT, 'src') } });
  const { VOCABULARY_TOPICS } = await jiti.import(path.join(ROOT, 'src', 'data', 'vocabData.ts'));
  const ids = VOCABULARY_TOPICS.filter((t) => t.band === '0-3.0').flatMap((t) => t.words.map((w) => w.id));
  const done = ids.slice(0, 160);
  const mistyped = done.filter((_, i) => i % 13 === 4).slice(0, 10);

  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  await page.goto('http://localhost:3100/', { waitUntil: 'networkidle2' });

  await page.evaluate((done, mistyped, lang) => {
    const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
    const history = {};
    [28, 22, 31, 18, 26, 35, 14].forEach((w, i) => {
      history[day(6 - i)] = { words: w, keys: w * 7, correct: Math.round(w * 6.3), xp: w * 11, ms: w * 41000 };
    });
    const srs = {};
    done.forEach((id, i) => {
      const box = 1 + (i % 5);
      srs[id] = { box, due: day(-(i % 6) + 1), wrong: i % 9 === 0 ? 1 : 0, seen: 2 + (i % 4), last: day(1 + (i % 10)), u: Date.now() };
    });
    const stats = {
      xp: 2650, streak: 12, lastActiveDate: day(0), completedWordIds: done, mistypedWordIds: mistyped, highestCombo: 23,
      soundEnabled: false, history, srs, shields: 1, bestEndless: 340,
      daily: { date: day(0), kills: 14, goal: 20, claimed: false },
    };
    localStorage.clear();
    localStorage.setItem('study_voca_stats_v1', JSON.stringify(stats));
    localStorage.setItem('study_voca_profiles_v1', JSON.stringify([
      { id: 'main', name: 'Minh Anh', world: 'warrior', avatar: '🦊', createdAt: '2026-10-01' },
      { id: 'p1', name: 'Khoai', world: 'arena', avatar: '🐯', createdAt: '2026-10-05' },
      { id: 'p2', name: 'Bé Bin', world: 'kid', avatar: '🐼', createdAt: '2026-10-09' },
    ]));
    localStorage.setItem('study_voca_locale', lang);
    localStorage.setItem('study_voca_theme', 'dark');
  }, done, mistyped, LANG);
  await page.reload({ waitUntil: 'networkidle2' });
  await wait(7000); // đợi đảo động thu gọn sau thông báo "từ sắp quên"

  const shot = async (n, name) => { await wait(900); await page.screenshot({ path: path.join(OUT, `${LANG}-${String(n).padStart(2, '0')}-${name}.png`) }); console.log('ok', n, name); };
  const clickText = (text, sel = 'button') => page.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.offsetParent && (x.getAttribute('aria-label') || x.textContent).trim().includes(t)); e?.click(); return !!e; }, text, sel);
  const navLabels = LANG === 'vi' ? { learn: 'Học', exam: 'Luyện thi', games: 'Chơi', notebook: 'Sổ tay', stats: 'Thống kê', home: 'Tổng quan' } : { learn: 'Learn', exam: 'Exam prep', games: 'Play', notebook: 'Notebook', stats: 'Stats', home: 'Overview' };
  const nav = async (k) => { await page.evaluate((t) => [...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === t)?.click(), navLabels[k]); await wait(900); };

  // 1. Tổng quan
  await shot(1, 'dashboard');
  // 2. Học: danh sách chủ đề
  await nav('learn'); await shot(2, 'learn');
  // 3. Phiên học bằng thẻ
  await page.evaluate(() => { const b = document.querySelector('#levels button, main li button'); b?.click(); });
  await wait(900); await shot(3, 'flashcards');
  await page.keyboard.press('Escape'); await wait(500);
  // 4. Trang Chơi
  await nav('games'); await shot(4, 'games');
  // 5. Một trò đang chơi (game đầu tiên trong danh sách nổi bật)
  await page.evaluate(() => document.querySelector('[data-testid="game-card"]')?.click()); await wait(600);
  await page.evaluate(() => { [...document.querySelectorAll('[data-testid="source-topic"]')].find((b) => !b.disabled && !b.querySelector('svg.lucide-lock'))?.click(); });
  await wait(300);
  await page.evaluate(() => document.querySelector('[data-testid="launch"]')?.click());
  await wait(11000); await shot(5, 'game');
  await page.reload({ waitUntil: 'networkidle2' }); await wait(1200);
  // 6. Luyện thi, bộ IT
  await nav('exam'); await page.click('[data-testid="exam-card-it"]'); await shot(6, 'exam-prep');
  // 7. Cửa hàng
  await page.click('[data-testid="shop-nav"]'); await wait(700);
  await page.click('[data-testid="shop-select-frame-ember"]'); await shot(7, 'shop');
  // 8. Hồ sơ cho cả gia đình (nền Tổng quan)
  await nav('home'); await wait(3500);
  await page.click('[data-testid="profile-chip"]'); await shot(8, 'profiles');
  await page.keyboard.press('Escape'); await wait(500);
  // 9. Sổ tay từ khó
  await nav('notebook'); await shot(9, 'notebook');
  // 10. Thống kê
  await page.evaluate((t) => [...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === t)?.click(), navLabels.stats);
  await shot(10, 'stats');

  await browser.close();
})();
