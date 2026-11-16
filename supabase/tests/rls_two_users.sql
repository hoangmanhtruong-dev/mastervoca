-- =====================================================================
-- Kiểm tra quyền truy cập (RLS) bằng HAI người dùng giả lập.
-- Cách chạy: Supabase Dashboard -> SQL Editor -> dán toàn bộ file -> Run.
-- KHÔNG làm thay đổi dữ liệu thật: cuối bài cố ý báo lỗi "KẾT QUẢ: ..." để
-- Postgres huỷ (rollback) mọi thứ đã tạo, kể cả 2 người dùng thử.
-- Đọc dòng lỗi màu đỏ: "KẾT QUẢ: x/y ĐẠT" và danh sách mục TRƯỢT (nếu có).
-- =====================================================================
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  n integer;
  ok integer := 0;
  total integer := 0;
  failed text := '';
  r jsonb;

begin
  -- 1. Tạo 2 người dùng thử (trigger tự tạo hồ sơ)
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  values
    (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a-' || a || '@test.invalid', '', now(), now(), now(), '{}', '{}'),
    (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b-' || b || '@test.invalid', '', now(), now(), now(), '{}', '{}');

  -- 2. Đóng vai A: ghi dữ liệu của mình
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  insert into public.user_stats (user_id, xp) values (a, 100);
  insert into public.word_progress (user_id, word_id, box) values (a, 'w1', 1);
  insert into public.daily_history (user_id, day, words) values (a, current_date, 3);
  insert into public.custom_topics (user_id, topic_id, data) values (a, 't1', '{"name":"A"}');

  total := total + 1;
  select count(*) into n from public.word_progress;
  if n = 1 then ok := ok + 1; else failed := failed || ' | A không đọc được dữ liệu của chính mình'; end if;

  -- 3. Đóng vai B: thử đọc / sửa / xoá / giả mạo dữ liệu của A
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  total := total + 1;
  select (select count(*) from public.user_stats where user_id = a)
       + (select count(*) from public.word_progress where user_id = a)
       + (select count(*) from public.daily_history where user_id = a)
       + (select count(*) from public.custom_topics where user_id = a) into n;
  if n = 0 then ok := ok + 1; else failed := failed || ' | B ĐỌC ĐƯỢC dữ liệu tiến độ của A'; end if;

  total := total + 1;
  update public.word_progress set box = 5, updated_at = now() + interval '1 minute' where user_id = a;
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; else failed := failed || ' | B SỬA ĐƯỢC word_progress của A'; end if;

  total := total + 1;
  delete from public.user_stats where user_id = a;
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; else failed := failed || ' | B XOÁ ĐƯỢC user_stats của A'; end if;

  total := total + 1;
  begin
    insert into public.word_progress (user_id, word_id) values (a, 'fake');
    failed := failed || ' | B GHI ĐƯỢC dữ liệu đứng tên A';
  exception when insufficient_privilege or check_violation then
    ok := ok + 1;
  end;

  total := total + 1;
  select count(*) into n from public.profiles where id = a;
  if n = 0 then ok := ok + 1; else failed := failed || ' | B đọc được hồ sơ của A'; end if;

  total := total + 1;
  begin
    update public.profiles set display_name = 'Hacked 0001' where id = b;
    failed := failed || ' | B tự sửa trực tiếp bảng profiles được (phải qua RPC)';
  exception when insufficient_privilege then
    ok := ok + 1;
  end;

  total := total + 1;
  begin
    perform 1 from public.scores limit 1;
    failed := failed || ' | B đọc trực tiếp bảng scores được';
  exception when insufficient_privilege then
    ok := ok + 1;
  end;

  total := total + 1;
  begin
    perform public.submit_score('endless', 999999);
    failed := failed || ' | submit_score nhận điểm vượt trần';
  exception when others then
    if sqlerrm like '%invalid_score%' then ok := ok + 1; else failed := failed || ' | submit_score vượt trần báo lỗi lạ: ' || sqlerrm; end if;
  end;

  total := total + 1;
  begin
    perform public.submit_score('endless', 100);
    perform public.submit_score('endless', 200);
    failed := failed || ' | submit_score không chặn gửi dồn dập';
  exception when others then
    if sqlerrm like '%rate_limited%' then ok := ok + 1; else failed := failed || ' | submit_score gửi dồn báo lỗi lạ: ' || sqlerrm; end if;
  end;

  total := total + 1;
  begin
    perform public.submit_score('hack-game', 1);
    failed := failed || ' | submit_score nhận game lạ';
  exception when others then
    if sqlerrm like '%unknown_game%' then ok := ok + 1; else failed := failed || ' | game lạ báo lỗi lạ: ' || sqlerrm; end if;
  end;

  total := total + 1;
  select to_jsonb(p) into r from public.get_my_profile() p limit 1;
  if r is null or (r ->> 'id') is null or (r ->> 'id')::uuid = b then ok := ok + 1; else failed := failed || ' | get_my_profile trả hồ sơ người khác'; end if;

  -- 4. Vai khách (anon): không đọc được gì ngoài bảng xếp hạng
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  total := total + 1;
  begin
    perform 1 from public.word_progress limit 1;
    failed := failed || ' | khách đọc được word_progress';
  exception when insufficient_privilege then
    ok := ok + 1;
  end;

  -- 5. Trở lại quyền quản trị: dữ liệu của A phải còn nguyên
  execute 'reset role';
  total := total + 1;
  select box into n from public.word_progress where user_id = a and word_id = 'w1';
  if n = 1 then ok := ok + 1; else failed := failed || ' | dữ liệu của A đã bị thay đổi (box=' || coalesce(n::text, 'null') || ')'; end if;

  total := total + 1;
  select count(*) into n from public.user_stats where user_id = a;
  if n = 1 then ok := ok + 1; else failed := failed || ' | user_stats của A bị mất'; end if;

  -- 6. Báo kết quả và huỷ toàn bộ thay đổi
  raise exception 'KẾT QUẢ: %/% ĐẠT%', ok, total,
    case when failed = '' then ' — không có lỗ hổng.' else ' — TRƯỢT:' || failed end;
end;
$$;
