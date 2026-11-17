-- =====================================================================
-- Kiểm tra giải đấu tuần bằng 40 người dùng giả lập.
-- Cách chạy: Supabase Dashboard -> SQL Editor -> dán toàn bộ file -> Run (sau migration 20261117000000_leagues.sql).
-- KHÔNG làm thay đổi dữ liệu thật: cuối bài cố ý báo lỗi "KẾT QUẢ: ..." để Postgres huỷ (rollback) mọi thứ.
-- Đọc dòng lỗi màu đỏ: "KẾT QUẢ: x/y ĐẠT" và danh sách mục TRƯỢT (nếu có).
-- =====================================================================
do $$
declare
  u uuid[] := array(select gen_random_uuid() from generate_series(1, 40));
  i integer;
  ok integer := 0;
  total integer := 0;
  failed text := '';
  r jsonb;
  n integer;
  wk date := public.league_week();
  prev date := public.league_week() - 7;
begin
  -- 1. Tạo 40 người dùng thử
  for i in 1..40 loop
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (u[i], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'lg-' || i || '-' || u[i] || '@test.invalid', '', now(), now(), now(), '{}', '{}');
  end loop;

  -- 2. Chưa gọi gì: chưa vào nhóm
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u[1], 'role', 'authenticated')::text, true);
  total := total + 1;
  r := public.get_my_league();
  if (r ->> 'joined')::boolean = false and (r ->> 'tier')::int = 0 then ok := ok + 1; else failed := failed || ' | người mới đã vào nhóm hoặc sai hạng'; end if;

  -- 3. XP không hợp lệ bị từ chối
  total := total + 1;
  begin
    perform public.add_league_xp(0);
    failed := failed || ' | xp = 0 không bị từ chối';
  exception when others then ok := ok + 1; end;
  total := total + 1;
  begin
    perform public.add_league_xp(501);
    failed := failed || ' | xp = 501 không bị từ chối';
  exception when others then ok := ok + 1; end;

  -- 4. Cộng XP: vào nhóm, gọi lại quá nhanh bị chặn
  total := total + 1;
  r := public.add_league_xp(100);
  if (r ->> 'added')::int = 100 then ok := ok + 1; else failed := failed || ' | cộng 100 XP không ra 100'; end if;
  total := total + 1;
  begin
    perform public.add_league_xp(10);
    failed := failed || ' | gọi liên tiếp không bị chặn tần suất';
  exception when others then ok := ok + 1; end;

  -- 5. Chưa đăng nhập không dùng được
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  total := total + 1;
  begin
    perform public.get_my_league();
    failed := failed || ' | khách xem được giải đấu';
  exception when others then ok := ok + 1; end;

  -- 6. Client không đọc thẳng được bảng
  perform set_config('request.jwt.claims', json_build_object('sub', u[2], 'role', 'authenticated')::text, true);
  total := total + 1;
  begin
    select count(*) into n from public.league_members;
    failed := failed || ' | client đọc thẳng được league_members';
  exception when others then ok := ok + 1; end;

  -- 7. Dựng tuần trước (với quyền cao) cho 40 người, rồi chốt bằng cách gọi get_my_league
  execute 'reset role';
  delete from public.league_members;
  for i in 1..40 loop
    insert into public.league_members (week, user_id, tier, cohort, xp, joined_at)
    values (prev, u[i], 1, case when i <= 30 then 1 else 2 end, (41 - i) * 10, now() - interval '8 days' + (i || ' seconds')::interval);
  end loop;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u[1], 'role', 'authenticated')::text, true);
  r := public.get_my_league();
  -- nhóm 1 có 30 người: lên hạng = min(7, ceil(30/4)) = 7; xuống hạng = 5 người cuối (hạng 26..30)
  total := total + 1;
  if (r -> 'last_result' ->> 'tier_after')::int = 2 and (r -> 'last_result' ->> 'rank')::int = 1 then ok := ok + 1; else failed := failed || ' | hạng 1 không lên hạng'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u[7], 'role', 'authenticated')::text, true);
  r := public.get_my_league();
  total := total + 1;
  if (r -> 'last_result' ->> 'tier_after')::int = 2 then ok := ok + 1; else failed := failed || ' | hạng 7 không lên hạng'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u[8], 'role', 'authenticated')::text, true);
  r := public.get_my_league();
  total := total + 1;
  if (r -> 'last_result' ->> 'tier_after')::int = 1 then ok := ok + 1; else failed := failed || ' | hạng 8 bị đổi hạng'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u[30], 'role', 'authenticated')::text, true);
  r := public.get_my_league();
  total := total + 1;
  if (r -> 'last_result' ->> 'tier_after')::int = 0 then ok := ok + 1; else failed := failed || ' | hạng 30 không xuống hạng'; end if;

  -- 8. Chốt chỉ một lần: gọi lại không đổi kết quả
  total := total + 1;
  execute 'reset role';
  select count(*) into n from public.league_results where week = prev;
  if n = 30 then ok := ok + 1; else failed := failed || ' | kết quả nhóm 1 không đúng 30 dòng (có ' || n || ')'; end if;

  -- 9. Nhóm nhỏ (10 người, nhóm 2): không ai xuống hạng, lên hạng = ceil(10/4) = 3
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u[40], 'role', 'authenticated')::text, true);
  r := public.get_my_league();
  total := total + 1;
  if (r -> 'last_result' ->> 'tier_after')::int = 1 and (r -> 'last_result' ->> 'size')::int = 10 then ok := ok + 1; else failed := failed || ' | nhóm nhỏ xuống hạng sai'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u[31], 'role', 'authenticated')::text, true);
  r := public.get_my_league();
  total := total + 1;
  if (r -> 'last_result' ->> 'tier_after')::int = 2 and (r -> 'last_result' ->> 'rank')::int = 1 then ok := ok + 1; else failed := failed || ' | nhóm nhỏ: hạng 1 không lên hạng'; end if;

  -- 10. Tuần này: người lên hạng được xếp vào nhóm Vàng, người ở lại vào nhóm Bạc
  perform set_config('request.jwt.claims', json_build_object('sub', u[1], 'role', 'authenticated')::text, true);
  perform public.add_league_xp(50);
  perform set_config('request.jwt.claims', json_build_object('sub', u[8], 'role', 'authenticated')::text, true);
  perform public.add_league_xp(50);
  execute 'reset role';
  total := total + 1;
  select (select tier from public.league_members where week = wk and user_id = u[1]) * 10
       + (select tier from public.league_members where week = wk and user_id = u[8]) into n;
  if n = 21 then ok := ok + 1; else failed := failed || ' | xếp nhóm tuần mới sai hạng (' || n || ')'; end if;

  -- 11. Trần 3.000 XP mỗi ngày
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u[2], 'role', 'authenticated')::text, true);
  perform public.add_league_xp(500);
  execute 'reset role';
  update public.league_members set updated_at = now() - interval '1 minute' where user_id = u[2] and week = wk;
  update public.league_daily set xp = 2900 where user_id = u[2];
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u[2], 'role', 'authenticated')::text, true);
  r := public.add_league_xp(500);
  total := total + 1;
  if (r ->> 'added')::int = 100 and (r ->> 'capped')::boolean then ok := ok + 1; else failed := failed || ' | trần XP ngày không hoạt động'; end if;

  raise exception 'KẾT QUẢ: %/% ĐẠT%', ok, total, case when failed = '' then '' else ' | TRƯỢT:' || failed end;
end $$;
