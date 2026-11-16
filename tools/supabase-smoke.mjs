// Kiểm tra nhanh backend Supabase bằng khoá CÔNG KHAI (đóng vai khách chưa đăng nhập).
//   node tools/supabase-smoke.mjs
// Cần .env.local (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).
// Xác nhận: migration đã chạy, bảng xếp hạng đọc được, còn mọi bảng/hàm nhạy cảm bị chặn với khách.
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!URL_ || !KEY) {
  console.error('Thiếu NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY trong .env.local');
  process.exit(1);
}

const call = async (method, path, body) => {
  const res = await fetch(`${URL_}${path}`, {
    method,
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // không phải JSON
  }
  return { status: res.status, json };
};

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};
const denied = (r) => [401, 403].includes(r.status) || (r.json && /permission denied|row-level security|not_authenticated/i.test(JSON.stringify(r.json)));

const lb = await call('POST', '/rest/v1/rpc/get_leaderboard', { p_game: 'endless', p_period: 'all', p_limit: 5 });
if (lb.status === 404) {
  console.log('Migration CHƯA được chạy (không thấy hàm get_leaderboard). Hãy chạy supabase/migrations/*.sql trong SQL Editor rồi chạy lại.');
  process.exit(2);
}
check('khách đọc được bảng xếp hạng (RPC get_leaderboard)', lb.status === 200 && Array.isArray(lb.json), `HTTP ${lb.status}`);

for (const table of ['scores', 'profiles', 'word_progress', 'user_stats', 'daily_history', 'custom_topics']) {
  const r = await call('GET', `/rest/v1/${table}?select=*&limit=1`);
  const empty = r.status === 200 && Array.isArray(r.json) && r.json.length === 0;
  check(`khách KHÔNG đọc được bảng ${table}`, denied(r) || empty, `HTTP ${r.status}`);
}

for (const [fn, args] of [
  ['submit_score', { p_game: 'endless', p_score: 1 }],
  ['set_display_name', { p_adjective: 'Swift', p_animal: 'Fox' }],
  ['delete_my_account', {}],
  ['get_my_profile', {}],
  ['get_my_rank', { p_game: 'endless', p_period: 'all' }],
]) {
  const r = await call('POST', `/rest/v1/rpc/${fn}`, args);
  check(`khách KHÔNG gọi được ${fn}`, denied(r), `HTTP ${r.status}`);
}

const w = await call('POST', '/rest/v1/word_progress', { user_id: '00000000-0000-0000-0000-000000000000', word_id: 'x' });
check('khách KHÔNG ghi được word_progress', denied(w), `HTTP ${w.status}`);

console.log(failed === 0 ? '\nTất cả kiểm tra đều đạt.' : `\n${failed} kiểm tra KHÔNG đạt, xem lại migration/RLS.`);
process.exit(failed === 0 ? 0 : 1);
