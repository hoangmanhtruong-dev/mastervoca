// =====================================================================
// Staging Load Test cho Trùm Cuối Tuần (Đợt 3 & 4 — Mục 5.3)
//
// Cách chạy:
//   SUPABASE_SERVICE_ROLE_KEY=... node tools/load-test-boss.mjs
//   (Tự đọc NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY từ .env.local
//    nếu không truyền qua biến môi trường SUPABASE_URL / SUPABASE_ANON_KEY.)
//
// Tùy chọn:
//   --users=50        Số user đồng thời cho Bài A (mặc định: 50)
//   --burst=10        Số request song song cho Bài B (mặc định: 10)
//   --keep-users      Không xóa user thử sau khi chạy xong
//
// Bài A: 50 user gọi Promise.all(finish_boss_run) đồng thời
//   -> deadlock_count === 0, SUM(32 shards) === COUNT(contributions), p95 < 250ms
// Bài B: 1 user bắn đồng thời 10 start_boss_run & 10 submit_boss_answer
//   -> đúng 1 dòng trong DB, không lộ lỗi 23505 / 40P01
// =====================================================================

import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envUrl = new URL('../.env.local', import.meta.url);
  if (!existsSync(envUrl)) return {};
  return Object.fromEntries(
    readFileSync(envUrl, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith('#') && l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
  );
}

function parseArgInt(name, fallback) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  if (!hit) return fallback;
  const n = Number.parseInt(hit.slice(prefix.length), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

const envLocal = loadEnvLocal();
const SUPABASE_URL = process.env.SUPABASE_URL || envLocal.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || envLocal.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || envLocal.SUPABASE_SERVICE_ROLE_KEY;

const CONCURRENT_USERS = parseArgInt('users', 50);
const BURST_REQUESTS = parseArgInt('burst', 10);
const KEEP_USERS = process.argv.includes('--keep-users');

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error(
    'Thiếu cấu hình môi trường. Cần: SUPABASE_URL (hoặc NEXT_PUBLIC_SUPABASE_URL), ' +
      'SUPABASE_ANON_KEY (hoặc NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) và SUPABASE_SERVICE_ROLE_KEY.'
  );
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const SAMPLE_DECK = [
  { wordId: 'lt-w0', word: 'anchor', meaning: 'mỏ neo', acceptedAnswers: ['anchor'] },
  { wordId: 'lt-w1', word: 'color', meaning: 'màu sắc', acceptedAnswers: ['color', 'colour'] },
  { wordId: 'lt-w2', word: 'lantern', meaning: 'đèn lồng', acceptedAnswers: ['lantern'] },
  { wordId: 'lt-w3', word: 'compass', meaning: 'la bàn', acceptedAnswers: ['compass'] },
  { wordId: 'lt-w4', word: 'voyage', meaning: 'chuyến hải trình', acceptedAnswers: ['voyage'] },
  { wordId: 'lt-w5', word: 'harbor', meaning: 'bến cảng', acceptedAnswers: ['harbor', 'harbour'] },
  { wordId: 'lt-w6', word: 'shelter', meaning: 'nơi trú ẩn', acceptedAnswers: ['shelter'] },
  { wordId: 'lt-w7', word: 'beacon', meaning: 'ngọn hải đăng', acceptedAnswers: ['beacon'] },
];

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function isPgCode(error, code) {
  if (!error) return false;
  return error.code === code || String(error.message || '').includes(code);
}

async function createEphemeralUser(tag) {
  const email = `loadtest-boss-${tag}-${randomUUID().slice(0, 8)}@test.invalid`;
  const password = `Lt!${randomUUID()}9`;
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createErr || !created?.user) {
    throw new Error(`Không tạo được user thử (${email}): ${createErr?.message || 'unknown'}`);
  }

  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password });
  if (signInErr) {
    throw new Error(`Không đăng nhập được user thử (${email}): ${signInErr.message}`);
  }

  return { id: created.user.id, email, client };
}

async function cleanupUsers(userIds) {
  if (KEEP_USERS || userIds.length === 0) return;

  // Hoàn trả đúng số energy các user thử đã cộng vào 32 shard để staging giữ cân bằng tuyệt đối
  const { data: contribs } = await admin
    .from('boss_community_contributions')
    .select('week_key, shard_id, energy_added')
    .in('user_id', userIds)
    .gt('energy_added', 0);

  if (Array.isArray(contribs) && contribs.length > 0) {
    const byKey = new Map();
    for (const row of contribs) {
      if (row.shard_id === null || row.shard_id === undefined) continue;
      const k = `${row.week_key}::${row.shard_id}`;
      byKey.set(k, (byKey.get(k) || 0) + Number(row.energy_added || 0));
    }
    for (const [k, delta] of byKey.entries()) {
      const [weekKey, shardStr] = k.split('::');
      const shardId = Number(shardStr);
      const { data: cur } = await admin
        .from('boss_community_shards')
        .select('energy')
        .eq('week_key', weekKey)
        .eq('shard_id', shardId)
        .maybeSingle();
      if (cur) {
        await admin
          .from('boss_community_shards')
          .update({ energy: Math.max(0, Number(cur.energy) - delta) })
          .eq('week_key', weekKey)
          .eq('shard_id', shardId);
      }
    }
  }

  await Promise.allSettled(userIds.map((id) => admin.auth.admin.deleteUser(id)));
}

let failedChecks = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failedChecks += 1;
}

async function runTestA(createdUserIds) {
  console.log(`\n=== BÀI A: ${CONCURRENT_USERS} user gọi finish_boss_run đồng thời ===`);

  const users = [];
  // Tạo user theo lô 10 để tránh nghẽn Auth Admin API
  for (let i = 0; i < CONCURRENT_USERS; i += 10) {
    const batch = [];
    for (let j = i; j < Math.min(i + 10, CONCURRENT_USERS); j += 1) {
      batch.push(createEphemeralUser(`a-${j}`));
    }
    const done = await Promise.all(batch);
    for (const u of done) {
      users.push(u);
      createdUserIds.push(u.id);
    }
  }

  // Mỗi user bắt đầu 1 trận và trả lời đủ 8 câu
  let weekKey = null;
  const prepared = [];
  for (let i = 0; i < users.length; i += 10) {
    const batch = users.slice(i, i + 10).map(async (u, offset) => {
      const { data: startData, error: startErr } = await u.client.rpc('start_boss_run', {
        p_deck: SAMPLE_DECK,
        p_age_group: 2,
        p_device_id: `lt-a-${i + offset}`,
      });
      if (startErr || startData?.status !== 'ok') {
        throw new Error(`start_boss_run lỗi cho ${u.email}: ${startErr?.message || JSON.stringify(startData)}`);
      }
      const runId = startData.run.id;
      weekKey = weekKey || startData.run.week_key;
      for (let q = 0; q < SAMPLE_DECK.length; q += 1) {
        const item = SAMPLE_DECK[q];
        const { data: ansData, error: ansErr } = await u.client.rpc('submit_boss_answer', {
          p_run_id: runId,
          p_expected_index: q,
          p_word_id: item.wordId,
          p_submitted_value: item.word,
          p_used_hint: false,
          p_used_near_miss: false,
          p_used_alt_reading: false,
          p_timed_out: false,
          p_client_answer_id: randomUUID(),
        });
        if (ansErr || ansData?.status !== 'ok') {
          throw new Error(`submit_boss_answer(${q}) lỗi: ${ansErr?.message || JSON.stringify(ansData)}`);
        }
      }
      return { user: u, runId };
    });
    prepared.push(...(await Promise.all(batch)));
  }

  // Bắn đồng thời finish_boss_run cho toàn bộ N user
  const results = await Promise.all(
    prepared.map(async ({ user, runId }) => {
      const t0 = performance.now();
      const { data, error } = await user.client.rpc('finish_boss_run', { p_run_id: runId });
      const ms = performance.now() - t0;
      return { userId: user.id, runId, data, error, ms };
    })
  );

  const latencies = results.map((r) => r.ms);
  const p50 = percentile(latencies, 50);
  const p95 = percentile(latencies, 95);
  const maxMs = Math.max(...latencies);
  const deadlocks = results.filter((r) => isPgCode(r.error, '40P01')).length;
  const errors = results.filter((r) => r.error || r.data?.status !== 'ok');

  // Kiểm chứng bất biến DB: SUM(32 shards) === COUNT(contributions WHERE energy_added > 0)
  const { data: shards, error: shardErr } = await admin
    .from('boss_community_shards')
    .select('energy')
    .eq('week_key', weekKey);
  if (shardErr) throw new Error(`Không đọc được boss_community_shards: ${shardErr.message}`);

  const { count: contribCount, error: contribErr } = await admin
    .from('boss_community_contributions')
    .select('*', { count: 'exact', head: true })
    .eq('week_key', weekKey)
    .gt('energy_added', 0);
  if (contribErr) throw new Error(`Không đọc được boss_community_contributions: ${contribErr.message}`);

  const shardSum = (shards || []).reduce((acc, s) => acc + Number(s.energy || 0), 0);

  check('Bài A: deadlock_count === 0', deadlocks === 0, `deadlocks=${deadlocks}`);
  check(
    `Bài A: tất cả ${CONCURRENT_USERS} lệnh finish_boss_run trả status='ok'`,
    errors.length === 0,
    `ok=${results.length - errors.length}/${results.length}`
  );
  check(
    'Bài A: SUM(32 shards) === COUNT(contributions)',
    shardSum === contribCount,
    `shards=${shardSum}, contributions=${contribCount}`
  );
  check(
    'Bài A: độ trễ p95 < 250ms',
    p95 < 250,
    `p50=${p50.toFixed(1)}ms, p95=${p95.toFixed(1)}ms, max=${maxMs.toFixed(1)}ms`
  );
}

async function runTestB(createdUserIds) {
  console.log(`\n=== BÀI B: 1 user bắn đồng thời ${BURST_REQUESTS} start_boss_run & ${BURST_REQUESTS} submit_boss_answer ===`);

  const user = await createEphemeralUser('b-burst');
  createdUserIds.push(user.id);

  // 1. 10 lệnh start_boss_run song song
  const startResults = await Promise.all(
    Array.from({ length: BURST_REQUESTS }, (_, idx) =>
      user.client.rpc('start_boss_run', {
        p_deck: SAMPLE_DECK,
        p_age_group: 2,
        p_device_id: `lt-b-${idx}`,
      })
    )
  );

  const startForbiddenErrs = startResults.filter(
    (r) => isPgCode(r.error, '23505') || isPgCode(r.error, '40P01')
  );
  const startOk = startResults.filter((r) => !r.error && r.data?.status === 'ok');
  const uniqueRunIds = new Set(startOk.map((r) => r.data?.run?.id).filter(Boolean));
  const runId = [...uniqueRunIds][0];

  const { count: runRowCount, error: runCountErr } = await admin
    .from('boss_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('status', 'active');
  if (runCountErr) throw new Error(`Không đếm được boss_runs: ${runCountErr.message}`);

  check(
    'Bài B1: không lộ lỗi 23505/40P01 khi bắn song song start_boss_run',
    startForbiddenErrs.length === 0,
    `forbidden=${startForbiddenErrs.length}`
  );
  check(
    `Bài B1: cả ${BURST_REQUESTS} request trả cùng 1 run_id và DB có đúng 1 dòng active`,
    startOk.length === BURST_REQUESTS && uniqueRunIds.size === 1 && runRowCount === 1,
    `ok=${startOk.length}/${BURST_REQUESTS}, uniqueRunIds=${uniqueRunIds.size}, dbRows=${runRowCount}`
  );

  if (!runId) {
    throw new Error('Không lấy được run_id ở Bài B1, dừng Bài B2.');
  }

  // 2. 10 lệnh submit_boss_answer song song cho cùng câu 0
  const sharedClientAnswerId = randomUUID();
  const ansResults = await Promise.all(
    Array.from({ length: BURST_REQUESTS }, () =>
      user.client.rpc('submit_boss_answer', {
        p_run_id: runId,
        p_expected_index: 0,
        p_word_id: SAMPLE_DECK[0].wordId,
        p_submitted_value: SAMPLE_DECK[0].word,
        p_used_hint: false,
        p_used_near_miss: false,
        p_used_alt_reading: false,
        p_timed_out: false,
        p_client_answer_id: sharedClientAnswerId,
      })
    )
  );

  const ansForbiddenErrs = ansResults.filter(
    (r) => isPgCode(r.error, '23505') || isPgCode(r.error, '40P01')
  );
  const okCount = ansResults.filter((r) => !r.error && r.data?.status === 'ok').length;
  const alreadyCount = ansResults.filter((r) => !r.error && r.data?.status === 'already_answered').length;

  const { count: ansRowCount, error: ansCountErr } = await admin
    .from('boss_answers')
    .select('*', { count: 'exact', head: true })
    .eq('run_id', runId)
    .eq('question_index', 0);
  if (ansCountErr) throw new Error(`Không đếm được boss_answers: ${ansCountErr.message}`);

  check(
    'Bài B2: không lộ lỗi 23505/40P01 khi bắn song song submit_boss_answer',
    ansForbiddenErrs.length === 0,
    `forbidden=${ansForbiddenErrs.length}`
  );
  check(
    `Bài B2: đúng 1 'ok' + ${BURST_REQUESTS - 1} 'already_answered' và DB có đúng 1 dòng boss_answers`,
    okCount === 1 && alreadyCount === BURST_REQUESTS - 1 && ansRowCount === 1,
    `ok=${okCount}, already_answered=${alreadyCount}, dbRows=${ansRowCount}`
  );
}

const createdUserIds = [];
try {
  await runTestA(createdUserIds);
  await runTestB(createdUserIds);
} finally {
  await cleanupUsers(createdUserIds);
}

console.log(
  failedChecks === 0
    ? '\nTất cả kiểm thử tải Đợt 4 đều ĐẠT.'
    : `\n${failedChecks} kiểm thử tải KHÔNG đạt.`
);
process.exit(failedChecks === 0 ? 0 : 1);
