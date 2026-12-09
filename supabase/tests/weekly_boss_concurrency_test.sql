-- =====================================================================
-- Kiểm thử PostgreSQL Concurrency, Idempotency & RLS cho Trùm Cuối Tuần
-- (Đợt 3 & 4 — 10 ca bắt buộc theo plan-v4-weekly-boss.md Mục 5.2)
--
-- Cách chạy: Supabase Dashboard -> SQL Editor -> dán toàn bộ file -> Run.
-- KHÔNG làm thay đổi dữ liệu thật: cuối bài cố ý báo lỗi "KẾT QUẢ: ..."
-- để PostgreSQL huỷ (rollback) mọi thay đổi, kể cả 2 người dùng thử.
-- =====================================================================
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  ok integer := 0;
  total integer := 0;
  failed text := '';

  v_deck jsonb;
  v_now timestamptz := now();
  v_curr_week text := public.boss_week_key(v_now);
  v_prev_week text := public.boss_prev_week_key(v_now);
  v_prev_start timestamptz := public.boss_week_start(v_now - interval '7 days');
  v_prev_end timestamptz := public.boss_week_end(v_now - interval '7 days');

  v_res jsonb;
  v_res2 jsonb;
  v_res3 jsonb;
  v_run_a1 uuid;
  v_run_tmp uuid;
  v_run_prev_1 uuid;
  v_run_prev_2 uuid;
  v_run_b1 uuid;
  v_run_b2 uuid;
  v_cid uuid := gen_random_uuid();

  v_comm_before integer := 0;
  v_comm_after integer := 0;
  v_comm_prev_before integer := 0;
  v_comm_prev_after integer := 0;
  v_xp_before integer := 0;
  v_xp_after integer := 0;
  v_cnt integer := 0;
  v_status text;
  v_t text;
  v_i integer;
  v_r integer;
  v_sqlstate text;
  v_errm text;
  v_denied_all boolean;
  v_lb_attempts integer := 0;
begin
  -- Tạo bộ đề mẫu 8 câu hợp lệ (có acceptedAnswers UK/US cho câu 1)
  v_deck := jsonb_build_array(
    jsonb_build_object('wordId', 'w0', 'word', 'anchor', 'meaning', 'mỏ neo', 'acceptedAnswers', jsonb_build_array('anchor')),
    jsonb_build_object('wordId', 'w1', 'word', 'color', 'meaning', 'màu sắc', 'acceptedAnswers', jsonb_build_array('color', 'colour')),
    jsonb_build_object('wordId', 'w2', 'word', 'lantern', 'meaning', 'đèn lồng', 'acceptedAnswers', jsonb_build_array('lantern')),
    jsonb_build_object('wordId', 'w3', 'word', 'compass', 'meaning', 'la bàn', 'acceptedAnswers', jsonb_build_array('compass')),
    jsonb_build_object('wordId', 'w4', 'word', 'voyage', 'meaning', 'chuyến hải trình', 'acceptedAnswers', jsonb_build_array('voyage')),
    jsonb_build_object('wordId', 'w5', 'word', 'harbor', 'meaning', 'bến cảng', 'acceptedAnswers', jsonb_build_array('harbor', 'harbour')),
    jsonb_build_object('wordId', 'w6', 'word', 'shelter', 'meaning', 'nơi trú ẩn', 'acceptedAnswers', jsonb_build_array('shelter')),
    jsonb_build_object('wordId', 'w7', 'word', 'beacon', 'meaning', 'ngọn hải đăng', 'acceptedAnswers', jsonb_build_array('beacon'))
  );

  -- 0. Tạo 2 người dùng thử (trigger tự tạo hồ sơ profiles)
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data
  ) values
    (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'boss-a-' || a || '@test.invalid', '', v_now, v_now, v_now, '{}', '{}'),
    (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'boss-b-' || b || '@test.invalid', '', v_now, v_now, v_now, '{}', '{}');

  -- Khởi tạo sự kiện tuần hiện tại và ghi nhận mốc năng lượng cộng đồng ban đầu
  perform public.boss_ensure_current_event(v_now);
  select coalesce(sum(energy), 0)::integer into v_comm_before
  from public.boss_community_shards where week_key = v_curr_week;

  -- ===================================================================
  -- CA 1: RLS cô lập 2 user A/B + anon (chặn đọc/ghi trực tiếp 7 bảng)
  -- ===================================================================
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  v_denied_all := true;
  foreach v_t in array array[
    'boss_events', 'boss_community_shards', 'boss_runs', 'boss_answers',
    'boss_reward_receipts', 'boss_community_contributions', 'boss_weekly_leaderboard'
  ] loop
    begin
      execute format('select count(*) from public.%I', v_t);
      v_denied_all := false;
    exception when insufficient_privilege then
      -- Đạt: bị chặn đọc trực tiếp
      null;
    end;
  end loop;

  total := total + 1;
  if v_denied_all then ok := ok + 1;
  else failed := failed || ' | Ca 1a: authenticated đọc trực tiếp được ít nhất 1 bảng boss_*';
  end if;

  -- Kiểm tra anon: gọi được get_weekly_boss_state & get_weekly_boss_leaderboard, bị chặn RPC ghi
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

  total := total + 1;
  v_res := public.get_weekly_boss_state();
  v_res2 := public.get_weekly_boss_leaderboard('current', 10, 0);
  if (v_res ->> 'me') is null and (v_res -> 'event' ->> 'week_key') = v_curr_week
     and (v_res2 ->> 'week_key') = v_curr_week then
    ok := ok + 1;
  else
    failed := failed || ' | Ca 1b: anon không gọi được get_weekly_boss_state / get_weekly_boss_leaderboard';
  end if;

  total := total + 1;
  begin
    perform public.start_boss_run(v_deck, 2::smallint, 'anon-dev');
    failed := failed || ' | Ca 1c: anon gọi được start_boss_run';
  exception when insufficient_privilege then
    ok := ok + 1;
  end;

  -- ===================================================================
  -- CA 2: Partial Unique Index — start_boss_run 2 lần cùng tuần -> resumed = true
  -- ===================================================================
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  v_res := public.start_boss_run(v_deck, 2::smallint, 'dev-a-1');
  v_run_a1 := (v_res -> 'run' ->> 'id')::uuid;
  v_res2 := public.start_boss_run(v_deck, 2::smallint, 'dev-a-2');

  total := total + 1;
  if (v_res ->> 'status') = 'ok' and (v_res ->> 'resumed')::boolean = false
     and (v_res2 ->> 'status') = 'ok' and (v_res2 ->> 'resumed')::boolean = true
     and (v_res2 -> 'run' ->> 'id')::uuid = v_run_a1 then
    ok := ok + 1;
  else
    failed := failed || ' | Ca 2: start_boss_run 2 lần không trả cùng run_id/resumed=true';
  end if;

  -- Kiểm tra bổ sung Ca 1: User B không chạm được run của User A
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  total := total + 1;
  begin
    perform public.submit_boss_answer(v_run_a1, 0::smallint, 'w0', 'anchor', false, false, false, false, null);
    failed := failed || ' | Ca 1d: User B nộp được câu vào run của User A';
  exception when others then
    if sqlstate = 'P0002' then ok := ok + 1;
    else failed := failed || ' | Ca 1d: User B chạm run của A báo lỗi lạ: ' || sqlstate || ' ' || sqlerrm;
    end if;
  end;

  -- Quay lại User A
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- ===================================================================
  -- CA 3: Idempotency submit_boss_answer -> already_answered, không tạo dòng 2
  -- ===================================================================
  v_res := public.submit_boss_answer(v_run_a1, 0::smallint, 'w0', '  Anchor! ', false, false, false, false, v_cid);
  v_res2 := public.submit_boss_answer(v_run_a1, 0::smallint, 'w0', 'anchor', false, false, false, false, v_cid);
  -- Nộp câu 1 bằng biến thể UK 'colour' trong acceptedAnswers
  v_res3 := public.submit_boss_answer(v_run_a1, 1::smallint, 'w1', 'Colour', false, false, false, false, null);

  execute 'reset role';
  select count(*)::integer into v_cnt from public.boss_answers where run_id = v_run_a1;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  total := total + 1;
  if (v_res ->> 'status') = 'ok' and (v_res ->> 'points_awarded')::integer = 100
     and (v_res2 ->> 'status') = 'already_answered'
     and (v_res3 ->> 'status') = 'ok' and (v_res3 ->> 'grade') = 'self' and (v_res3 ->> 'points_awarded')::integer = 100
     and v_cnt = 2 then
    ok := ok + 1;
  else
    failed := failed || ' | Ca 3: submit_boss_answer idempotency hoặc acceptedAnswers sai (cnt=' || v_cnt || ')';
  end if;

  -- ===================================================================
  -- CA 4: Bảo vệ expected_index -> stale_state khi nhảy cóc / lệch câu
  -- ===================================================================
  v_res := public.submit_boss_answer(v_run_a1, 5::smallint, 'w5', 'harbor', false, false, false, false, null);

  total := total + 1;
  if (v_res ->> 'status') = 'stale_state'
     and (v_res ->> 'server_index')::integer = 2
     and jsonb_array_length(v_res -> 'answers') = 2 then
    ok := ok + 1;
  else
    failed := failed || ' | Ca 4: expected_index nhảy cóc không trả stale_state đúng snapshot';
  end if;

  -- ===================================================================
  -- CA 5: Anti-cheat — mark_boss_hint + p_used_hint=false vẫn 50đ; word_id giả -> 22023
  -- ===================================================================
  v_res := public.mark_boss_hint(v_run_a1, 2::smallint);
  v_res2 := public.submit_boss_answer(v_run_a1, 2::smallint, 'w2', 'lantern', false, false, false, false, null);

  total := total + 1;
  if (v_res ->> 'status') = 'ok'
     and (v_res2 ->> 'status') = 'ok'
     and (v_res2 ->> 'grade') = 'assisted'
     and (v_res2 ->> 'points_awarded')::integer = 50
     and (v_res2 ->> 'used_hint')::boolean = true then
    ok := ok + 1;
  else
    failed := failed || ' | Ca 5a: mark_boss_hint bị qua mặt khi client gửi p_used_hint=false';
  end if;

  total := total + 1;
  begin
    perform public.submit_boss_answer(v_run_a1, 3::smallint, 'fake-word-id', 'compass', false, false, false, false, null);
    failed := failed || ' | Ca 5b: chấp nhận word_id giả';
  exception when others then
    if sqlstate = '22023' then ok := ok + 1;
    else failed := failed || ' | Ca 5b: word_id giả báo mã lỗi lạ: ' || sqlstate;
    end if;
  end;

  -- Hoàn thành nốt các câu 3..7 của run_a1
  for v_i in 3 .. 7 loop
    perform public.submit_boss_answer(
      v_run_a1,
      v_i::smallint,
      v_deck -> v_i ->> 'wordId',
      v_deck -> v_i ->> 'word',
      false, false, false, false, null
    );
  end loop;

  -- ===================================================================
  -- CA 7: Sharded counter & Ledger — finish_boss_run 2 lần chỉ tăng SUM(32 shards) đúng +1
  -- ===================================================================
  v_res := public.finish_boss_run(v_run_a1);
  v_res2 := public.finish_boss_run(v_run_a1);

  execute 'reset role';
  select coalesce(sum(energy), 0)::integer into v_comm_after
  from public.boss_community_shards where week_key = v_curr_week;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  total := total + 1;
  if (v_res ->> 'status') = 'ok'
     and (v_res ->> 'contribution_status') = 'contributed'
     and (v_res ->> 'community_energy_added')::integer = 1
     and (v_res ->> 'score')::integer = 750
     and (v_res ->> 'won')::boolean = true
     and (v_res2 ->> 'status') = 'already_finished'
     and (v_res2 ->> 'community_energy_added')::integer = 0
     and v_comm_after = v_comm_before + 1 then
    ok := ok + 1;
  else
    failed := failed || ' | Ca 7: finish_boss_run 2 lần làm lệch shard counter (delta=' || (v_comm_after - v_comm_before) || ')';
  end if;

  -- ===================================================================
  -- CA 6: Idempotency claim_boss_reward 3 lần -> cùng receipt_code, XP chỉ cộng 1 lần
  -- ===================================================================
  execute 'reset role';
  select coalesce((select xp from public.user_stats where user_id = a), 0) into v_xp_before;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  v_res := public.claim_boss_reward(v_run_a1);
  v_res2 := public.claim_boss_reward(v_run_a1);
  v_res3 := public.claim_boss_reward(v_run_a1);

  execute 'reset role';
  select coalesce((select xp from public.user_stats where user_id = a), 0) into v_xp_after;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  total := total + 1;
  if (v_res ->> 'status') = 'ok' and (v_res ->> 'already_claimed')::boolean = false
     and (v_res2 ->> 'status') = 'reward_already_claimed' and (v_res2 ->> 'already_claimed')::boolean = true
     and (v_res3 ->> 'status') = 'reward_already_claimed'
     and (v_res -> 'receipt' ->> 'receipt_code') = (v_res2 -> 'receipt' ->> 'receipt_code')
     and (v_res -> 'receipt' ->> 'receipt_code') = (v_res3 -> 'receipt' ->> 'receipt_code')
     and v_xp_after = v_xp_before + 80 then
    ok := ok + 1;
  else
    failed := failed || ' | Ca 6: claim_boss_reward 3 lần bị lệch receipt hoặc cộng đúp XP (xp_delta=' || (v_xp_after - v_xp_before) || ')';
  end if;

  -- ===================================================================
  -- CA 8: Trần ngày 5 trận/ngày VN -> trận thứ 6 daily_contribution_cap, vẫn cập nhật BXH
  -- ===================================================================
  for v_r in 2 .. 6 loop
    -- Lùi thời gian start/answer của User A để tách khỏi rate limit 5s/10s khi kiểm thử trần ngày
    execute 'reset role';
    update public.boss_runs set started_at = v_now - interval '2 minutes' where user_id = a;
    update public.boss_answers set answered_at = v_now - interval '2 minutes' where user_id = a;
    execute 'set local role authenticated';
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

    v_res := public.start_boss_run(v_deck, 2::smallint, 'dev-a-cap');
    v_run_tmp := (v_res -> 'run' ->> 'id')::uuid;
    for v_i in 0 .. 7 loop
      perform public.submit_boss_answer(
        v_run_tmp,
        v_i::smallint,
        v_deck -> v_i ->> 'wordId',
        v_deck -> v_i ->> 'word',
        false, false, false, false, null
      );
    end loop;
    v_res2 := public.finish_boss_run(v_run_tmp);
  end loop;

  execute 'reset role';
  select coalesce(sum(energy), 0)::integer into v_comm_after
  from public.boss_community_shards where week_key = v_curr_week;
  select attempts_count into v_lb_attempts
  from public.boss_weekly_leaderboard where week_key = v_curr_week and user_id = a;

  total := total + 1;
  if (v_res2 ->> 'status') = 'ok'
     and (v_res2 ->> 'contribution_status') = 'daily_contribution_cap'
     and (v_res2 ->> 'community_capped')::boolean = true
     and (v_res2 ->> 'community_energy_added')::integer = 0
     and v_comm_after = v_comm_before + 5
     and v_lb_attempts = 6 then
    ok := ok + 1;
  else
    failed := failed || ' | Ca 8: trần 5 trận/ngày sai (delta=' || (v_comm_after - v_comm_before) || ', attempts=' || coalesce(v_lb_attempts::text, 'null') || ')';
  end if;

  -- ===================================================================
  -- CA 9: Biên tuần ISO Asia/Ho_Chi_Minh -> event_expired (commit status='expired', không ghi BXH/shard)
  -- ===================================================================
  -- Tạo sự kiện tuần trước (nếu chưa có) & 2 phiên active của User B thuộc tuần trước
  insert into public.boss_events (week_key, starts_at, ends_at, status)
  values (v_prev_week, v_prev_start, v_prev_end, 'closed')
  on conflict (week_key) do nothing;

  insert into public.boss_community_shards (week_key, shard_id, energy)
  select v_prev_week, g::smallint, 0 from generate_series(0, 31) as g
  on conflict (week_key, shard_id) do nothing;

  select coalesce(sum(energy), 0)::integer into v_comm_prev_before
  from public.boss_community_shards where week_key = v_prev_week;

  insert into public.boss_runs (user_id, week_key, status, deck, total_questions, started_at)
  values (b, v_prev_week, 'active', v_deck, 8, v_prev_end - interval '2 minutes')
  returning id into v_run_prev_1;

  -- User B gọi submit_boss_answer trên run tuần trước -> event_expired + cập nhật status='expired'
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  v_res := public.submit_boss_answer(v_run_prev_1, 0::smallint, 'w0', 'anchor', false, false, false, false, null);

  execute 'reset role';
  select status into v_status from public.boss_runs where id = v_run_prev_1;

  -- Tạo tiếp run tuần trước thứ 2 để kiểm thử finish_boss_run
  insert into public.boss_runs (user_id, week_key, status, deck, total_questions, current_index, started_at)
  values (b, v_prev_week, 'active', v_deck, 8, 8, v_prev_end - interval '1 minute')
  returning id into v_run_prev_2;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  v_res2 := public.finish_boss_run(v_run_prev_2);

  execute 'reset role';
  select coalesce(sum(energy), 0)::integer into v_comm_prev_after
  from public.boss_community_shards where week_key = v_prev_week;
  select count(*)::integer into v_cnt
  from public.boss_weekly_leaderboard where user_id = b and week_key in (v_prev_week, v_curr_week);

  total := total + 1;
  if (v_res ->> 'status') = 'event_expired' and (v_res ->> 'allow_personal_finish')::boolean = true
     and v_status = 'expired'
     and (v_res2 ->> 'status') = 'event_expired'
     and (select status from public.boss_runs where id = v_run_prev_2) = 'expired'
     and v_comm_prev_after = v_comm_prev_before
     and v_cnt = 0 then
    ok := ok + 1;
  else
    failed := failed || ' | Ca 9: hết hạn tuần ISO không lưu expired hoặc vẫn ghi BXH/shard';
  end if;

  -- ===================================================================
  -- CA 10: Rate limit burst — 16 câu trong < 10 giây -> câu 16 ném 54000
  -- ===================================================================
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  v_res := public.start_boss_run(v_deck, 2::smallint, 'dev-b-burst-1');
  v_run_b1 := (v_res -> 'run' ->> 'id')::uuid;
  for v_i in 0 .. 7 loop
    perform public.submit_boss_answer(
      v_run_b1, v_i::smallint, v_deck -> v_i ->> 'wordId', v_deck -> v_i ->> 'word',
      false, false, false, false, null
    );
  end loop;
  perform public.finish_boss_run(v_run_b1);

  -- Chỉ lùi started_at để mở run 2 ngay lập tức, GIỮ NGUYÊN answered_at trong cửa sổ 10s
  execute 'reset role';
  update public.boss_runs set started_at = v_now - interval '1 minute' where id = v_run_b1;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  v_res := public.start_boss_run(v_deck, 2::smallint, 'dev-b-burst-2');
  v_run_b2 := (v_res -> 'run' ->> 'id')::uuid;
  -- Câu 9..15 (index 0..6): phải thành công
  for v_i in 0 .. 6 loop
    perform public.submit_boss_answer(
      v_run_b2, v_i::smallint, v_deck -> v_i ->> 'wordId', v_deck -> v_i ->> 'word',
      false, false, false, false, null
    );
  end loop;

  -- Câu thứ 16 (index 7): phải bị chặn với 54000 rate_limited
  total := total + 1;
  begin
    perform public.submit_boss_answer(
      v_run_b2, 7::smallint, v_deck -> 7 ->> 'wordId', v_deck -> 7 ->> 'word',
      false, false, false, false, null
    );
    failed := failed || ' | Ca 10: nộp 16 câu trong < 10s không bị chặn rate_limited';
  exception when others then
    v_sqlstate := sqlstate;
    v_errm := sqlerrm;
    if v_sqlstate = '54000' and v_errm like '%rate_limited%' then
      ok := ok + 1;
    else
      failed := failed || ' | Ca 10: câu 16 báo lỗi lạ: ' || v_sqlstate || ' ' || v_errm;
    end if;
  end;

  -- ===================================================================
  -- Tổng kết & cố ý rollback toàn bộ giao dịch kiểm thử
  -- ===================================================================
  execute 'reset role';
  raise exception 'KẾT QUẢ: %/% ĐẠT%', ok, total,
    case when failed = '' then ' — tất cả 10 nhóm ca kiểm thử Đợt 3–4 đều đạt.' else ' — TRƯỢT:' || failed end;
end;
$$;
