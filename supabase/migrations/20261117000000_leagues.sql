-- =====================================================================
-- Giải đấu tuần (Đồng -> Bạc -> Vàng -> Kim cương)
-- TỰ ĐỘNG HOÀN TOÀN, không cần cron, không cần bạn thao tác mỗi tuần:
--   * Tuần chạy thứ Hai 00:00 -> Chủ nhật 23:59 giờ Việt Nam (Asia/Ho_Chi_Minh).
--   * Ai kiếm XP đầu tiên trong tuần thì tự được xếp vào một nhóm ~30 người cùng hạng.
--   * Sang tuần mới, ngay lần đầu có người gọi RPC, kết quả tuần trước của nhóm đó được chốt (lười, một lần duy nhất).
-- Cách chạy: Supabase Dashboard -> SQL Editor -> dán toàn bộ file -> Run (sau các migration cũ).
-- =====================================================================

-- Thứ Hai đầu tuần (giờ Việt Nam) của một thời điểm
create or replace function public.league_week(p_ts timestamptz default now())
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('week', p_ts at time zone 'Asia/Ho_Chi_Minh')::date
$$;

create table if not exists public.league_members (
  week date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  tier smallint not null check (tier between 0 and 3),
  cohort integer not null check (cohort >= 1),
  xp integer not null default 0 check (xp between 0 and 1000000),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (week, user_id)
);
create index if not exists league_members_cohort_idx on public.league_members (week, tier, cohort, xp desc);

create table if not exists public.league_results (
  week date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  tier_before smallint not null,
  tier_after smallint not null,
  rank integer not null,
  cohort_size integer not null,
  primary key (week, user_id)
);
create index if not exists league_results_user_idx on public.league_results (user_id, week desc);

-- Tổng XP đã tính mỗi ngày (chống gian lận: tối đa 3.000 XP/ngày vào giải đấu)
create table if not exists public.league_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  xp integer not null default 0,
  primary key (user_id, day)
);

alter table public.league_members enable row level security;
alter table public.league_results enable row level security;
alter table public.league_daily enable row level security;
-- Cố ý KHÔNG có policy: client không truy cập trực tiếp, chỉ qua các RPC bên dưới.
revoke all on public.league_members, public.league_results, public.league_daily from anon, authenticated;

-- ---------------------------------------------------------------------
-- Chốt kết quả một nhóm của một tuần (idempotent, chạy đúng một lần nhờ khoá và kiểm tra)
-- Lên hạng: top min(7, ceil(size/4)) (hạng cao nhất không lên). Xuống hạng: 5 người cuối nếu nhóm >= 15 (hạng Đồng không xuống).
-- ---------------------------------------------------------------------
create or replace function public.league_settle_cohort(p_week date, p_tier smallint, p_cohort integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_size integer;
  v_promote integer;
  v_demote integer;
begin
  perform pg_advisory_xact_lock(hashtext('league_settle:' || p_week || ':' || p_tier || ':' || p_cohort));

  if exists (
    select 1 from public.league_results r
    join public.league_members m on m.week = r.week and m.user_id = r.user_id
    where m.week = p_week and m.tier = p_tier and m.cohort = p_cohort
  ) then
    return;
  end if;

  select count(*) into v_size from public.league_members where week = p_week and tier = p_tier and cohort = p_cohort;
  if v_size = 0 then return; end if;
  v_promote := least(7, greatest(1, ceil(v_size / 4.0)::integer));
  v_demote := case when v_size >= 15 then 5 else 0 end;

  insert into public.league_results (week, user_id, tier_before, tier_after, rank, cohort_size)
  select p_week, r.user_id, p_tier,
         case
           when r.rk <= v_promote and p_tier < 3 then p_tier + 1
           when r.rk > v_size - v_demote and p_tier > 0 then p_tier - 1
           else p_tier
         end,
         r.rk, v_size
  from (
    select m.user_id, row_number() over (order by m.xp desc, m.joined_at asc)::integer as rk
    from public.league_members m
    where m.week = p_week and m.tier = p_tier and m.cohort = p_cohort
  ) r
  on conflict (week, user_id) do nothing;
end;
$$;
revoke all on function public.league_settle_cohort(date, smallint, integer) from public, anon, authenticated;

-- Hạng hiện tại của một người: chốt tuần gần nhất chưa chốt của họ rồi đọc kết quả mới nhất
create or replace function public.league_current_tier(p_uid uuid, p_week date)
returns smallint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last public.league_members;
  v_tier smallint;
begin
  select * into v_last from public.league_members where user_id = p_uid and week < p_week order by week desc limit 1;
  if v_last.user_id is not null then
    perform public.league_settle_cohort(v_last.week, v_last.tier, v_last.cohort);
  end if;
  select tier_after into v_tier from public.league_results where user_id = p_uid and week < p_week order by week desc limit 1;
  return coalesce(v_tier, 0);
end;
$$;
revoke all on function public.league_current_tier(uuid, date) from public, anon, authenticated;

-- Vào nhóm của tuần: nhóm đầu tiên cùng hạng còn chỗ (< 30 người), không có thì mở nhóm mới
create or replace function public.league_ensure_member(p_uid uuid, p_week date)
returns public.league_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.league_members;
  v_tier smallint;
  v_cohort integer;
begin
  select * into v_row from public.league_members where week = p_week and user_id = p_uid;
  if v_row.user_id is not null then return v_row; end if;

  v_tier := public.league_current_tier(p_uid, p_week);
  perform pg_advisory_xact_lock(hashtext('league_assign:' || p_week || ':' || v_tier));

  select c.cohort into v_cohort
  from (
    select cohort, count(*) as n from public.league_members where week = p_week and tier = v_tier group by cohort
  ) c
  where c.n < 30
  order by c.cohort
  limit 1;
  if v_cohort is null then
    select coalesce(max(cohort), 0) + 1 into v_cohort from public.league_members where week = p_week and tier = v_tier;
  end if;

  insert into public.league_members (week, user_id, tier, cohort) values (p_week, p_uid, v_tier, v_cohort)
  on conflict (week, user_id) do nothing;
  select * into v_row from public.league_members where week = p_week and user_id = p_uid;
  return v_row;
end;
$$;
revoke all on function public.league_ensure_member(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Cộng XP vào giải đấu (client gộp theo lô: tối đa 500 XP mỗi lần, 3.000 XP mỗi ngày, cách nhau >= 2 giây)
-- ---------------------------------------------------------------------
create or replace function public.add_league_xp(p_xp integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_week date := public.league_week();
  v_day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_today integer;
  v_add integer;
  v_row public.league_members;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_xp is null or p_xp < 1 or p_xp > 500 then
    raise exception 'invalid_xp' using errcode = '22023';
  end if;

  select * into v_row from public.league_members where week = v_week and user_id = v_uid;
  if v_row.user_id is not null and v_row.updated_at > now() - interval '2 seconds' then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  insert into public.league_daily (user_id, day, xp) values (v_uid, v_day, 0) on conflict do nothing;
  select xp into v_today from public.league_daily where user_id = v_uid and day = v_day for update;
  v_add := least(p_xp, 3000 - v_today);
  if v_add <= 0 then
    return jsonb_build_object('added', 0, 'capped', true);
  end if;
  update public.league_daily set xp = xp + v_add where user_id = v_uid and day = v_day;

  v_row := public.league_ensure_member(v_uid, v_week);
  update public.league_members set xp = least(xp + v_add, 1000000), updated_at = now()
  where week = v_week and user_id = v_uid;

  return jsonb_build_object('added', v_add, 'capped', v_add < p_xp);
end;
$$;

-- ---------------------------------------------------------------------
-- Bảng xếp hạng nhóm của tôi + kết quả tuần trước (để hiện "Bạn đã lên hạng!")
-- ---------------------------------------------------------------------
create or replace function public.get_my_league()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_week date := public.league_week();
  v_row public.league_members;
  v_tier smallint;
  v_size integer := 0;
  v_standings jsonb := '[]'::jsonb;
  v_me jsonb := null;
  v_last jsonb := null;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_row from public.league_members where week = v_week and user_id = v_uid;
  if v_row.user_id is null then
    v_tier := public.league_current_tier(v_uid, v_week);
  else
    v_tier := v_row.tier;
    select count(*) into v_size from public.league_members where week = v_week and tier = v_row.tier and cohort = v_row.cohort;
    select coalesce(jsonb_agg(jsonb_build_object('rank', s.rk, 'display_name', s.display_name, 'xp', s.xp, 'is_me', s.is_me) order by s.rk), '[]'::jsonb)
    into v_standings
    from (
      select row_number() over (order by m.xp desc, m.joined_at asc)::integer as rk, p.display_name, m.xp, (m.user_id = v_uid) as is_me
      from public.league_members m
      join public.profiles p on p.id = m.user_id
      where m.week = v_week and m.tier = v_row.tier and m.cohort = v_row.cohort
    ) s;
    select e from jsonb_array_elements(v_standings) e where (e ->> 'is_me')::boolean limit 1 into v_me;
  end if;

  select jsonb_build_object('week', r.week, 'tier_before', r.tier_before, 'tier_after', r.tier_after, 'rank', r.rank, 'size', r.cohort_size)
  into v_last
  from public.league_results r
  where r.user_id = v_uid and r.week < v_week
  order by r.week desc
  limit 1;

  return jsonb_build_object(
    'week', v_week,
    'ends_at', ((v_week + 7)::timestamp at time zone 'Asia/Ho_Chi_Minh'),
    'tier', v_tier,
    'joined', v_row.user_id is not null,
    'size', v_size,
    'promote', least(7, greatest(1, ceil(greatest(v_size, 1) / 4.0)::integer)),
    'demote', case when v_size >= 15 then 5 else 0 end,
    'me', v_me,
    'standings', v_standings,
    'last_result', v_last
  );
end;
$$;

-- Chỉ người đã đăng nhập gọi được hai RPC công khai (thu hồi cả quyền mặc định của PUBLIC và anon)
revoke all on function public.add_league_xp(integer) from public, anon;
revoke all on function public.get_my_league() from public, anon;
grant execute on function public.league_week(timestamptz) to authenticated;
grant execute on function public.add_league_xp(integer) to authenticated;
grant execute on function public.get_my_league() to authenticated;
