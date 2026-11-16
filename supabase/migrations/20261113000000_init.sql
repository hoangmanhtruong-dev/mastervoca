-- WordShooter: lược đồ ban đầu (tài khoản, đồng bộ tiến độ, bảng xếp hạng).
-- Chạy trong Supabase Dashboard -> SQL Editor (hoặc `supabase db push`). Có thể chạy lại an toàn.
--
-- Nguyên tắc bảo mật:
--  * Mọi bảng dữ liệu người dùng bật RLS: chỉ chủ sở hữu (auth.uid()) đọc/ghi hàng của mình.
--  * `scores` KHÔNG cho client truy cập trực tiếp; chỉ ghi qua RPC submit_score, đọc qua get_leaderboard.
--  * Hàm SECURITY DEFINER đều đặt search_path rỗng và gọi đối tượng bằng tên đầy đủ.

-- =====================================================================
-- 1. Tên hiển thị
-- =====================================================================
create or replace function public.is_display_name_allowed(p_name text)
returns boolean
language sql
immutable
as $$
  select p_name is not null
    and p_name = btrim(p_name)
    and char_length(p_name) between 3 and 20
    and p_name !~ '[<>"''&\\/]'
    and p_name !~ '[[:cntrl:]]'
    -- danh sách cơ bản: chửi thề + tên dễ mạo danh. Bổ sung dần khi có báo cáo.
    and lower(p_name) !~ '(fuck|shit|bitch|cunt|nigg|pussy|dick|admin|moderator|support|wordshooter|địt|đụ má|lồn|cặc|đéo)'
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 3 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists profiles_display_name_key on public.profiles (lower(display_name));

-- Tự tạo hồ sơ khi có người dùng mới (tên tạm "Player123456", đổi được qua set_display_name)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate text;
begin
  if exists (select 1 from public.profiles where id = new.id) then
    return new;
  end if;
  loop
    candidate := 'Player' || lpad((floor(random() * 1000000))::int::text, 6, '0');
    begin
      insert into public.profiles (id, display_name) values (new.id, candidate);
      exit;
    exception when unique_violation then
      if exists (select 1 from public.profiles where id = new.id) then exit; end if;
    end;
  end loop;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
-- Không có policy insert/update/delete: client chỉ đổi tên qua RPC set_display_name.

-- =====================================================================
-- 2. Dữ liệu tiến độ (đồng bộ nhiều máy)
-- =====================================================================
create table if not exists public.user_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  xp integer not null default 0 check (xp between 0 and 100000000),
  streak integer not null default 1 check (streak between 0 and 100000),
  last_active date,
  highest_combo integer not null default 0 check (highest_combo between 0 and 1000000),
  best_endless integer not null default 0 check (best_endless between 0 and 10000000),
  settings jsonb not null default '{}'::jsonb check (pg_column_size(settings) < 8192),
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now()
);

create table if not exists public.word_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  word_id text not null check (char_length(word_id) between 1 and 64),
  box smallint not null default 0 check (box between 0 and 5),
  due date,
  wrong integer not null default 0 check (wrong between 0 and 1000000),
  seen integer not null default 0 check (seen between 0 and 1000000),
  completed boolean not null default false,
  mistyped boolean not null default false,
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now(),
  primary key (user_id, word_id)
);
create index if not exists word_progress_sync_idx on public.word_progress (user_id, synced_at);

create table if not exists public.daily_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  words integer not null default 0 check (words >= 0),
  keys integer not null default 0 check (keys >= 0),
  correct integer not null default 0 check (correct >= 0),
  xp integer not null default 0 check (xp >= 0),
  ms bigint not null default 0 check (ms >= 0),
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.custom_topics (
  user_id uuid not null references auth.users (id) on delete cascade,
  topic_id text not null check (char_length(topic_id) between 1 and 64),
  data jsonb not null check (pg_column_size(data) < 400000),
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now(),
  primary key (user_id, topic_id)
);

-- Chặn thời gian "tương lai" do client gửi và đóng dấu thời điểm máy chủ nhận (con trỏ kéo dữ liệu)
create or replace function public.sync_clamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := least(new.updated_at, now() + interval '5 minutes');
  new.synced_at := now();
  return new;
end;
$$;

-- Bản ghi cũ hơn không được ghi đè bản mới hơn (last-write-wins theo từng hàng)
create or replace function public.sync_lww()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at <= old.updated_at then
    return null;
  end if;
  return new;
end;
$$;

-- daily_history: gộp theo giá trị lớn hơn của từng trường (không bao giờ giảm)
create or replace function public.sync_merge_history()
returns trigger
language plpgsql
as $$
begin
  new.words := greatest(old.words, new.words);
  new.keys := greatest(old.keys, new.keys);
  new.correct := greatest(old.correct, new.correct);
  new.xp := greatest(old.xp, new.xp);
  new.ms := greatest(old.ms, new.ms);
  return new;
end;
$$;

-- user_stats: XP/combo/kỷ lục chỉ tăng; các trường còn lại theo bản mới hơn
create or replace function public.sync_merge_stats()
returns trigger
language plpgsql
as $$
begin
  new.xp := greatest(old.xp, new.xp);
  new.highest_combo := greatest(old.highest_combo, new.highest_combo);
  new.best_endless := greatest(old.best_endless, new.best_endless);
  if new.updated_at < old.updated_at then
    new.streak := old.streak;
    new.last_active := old.last_active;
    new.settings := old.settings;
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_a_clamp on public.user_stats;
create trigger trg_a_clamp before insert or update on public.user_stats for each row execute function public.sync_clamp();
drop trigger if exists trg_b_merge on public.user_stats;
create trigger trg_b_merge before update on public.user_stats for each row execute function public.sync_merge_stats();

drop trigger if exists trg_a_clamp on public.word_progress;
create trigger trg_a_clamp before insert or update on public.word_progress for each row execute function public.sync_clamp();
drop trigger if exists trg_b_lww on public.word_progress;
create trigger trg_b_lww before update on public.word_progress for each row execute function public.sync_lww();

drop trigger if exists trg_a_clamp on public.daily_history;
create trigger trg_a_clamp before insert or update on public.daily_history for each row execute function public.sync_clamp();
drop trigger if exists trg_b_merge on public.daily_history;
create trigger trg_b_merge before update on public.daily_history for each row execute function public.sync_merge_history();

drop trigger if exists trg_a_clamp on public.custom_topics;
create trigger trg_a_clamp before insert or update on public.custom_topics for each row execute function public.sync_clamp();
drop trigger if exists trg_b_lww on public.custom_topics;
create trigger trg_b_lww before update on public.custom_topics for each row execute function public.sync_lww();

-- RLS: chỉ chủ sở hữu
do $$
declare
  t text;
begin
  foreach t in array array['user_stats', 'word_progress', 'daily_history', 'custom_topics'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_update_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || '_delete_own', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end;
$$;

-- =====================================================================
-- 3. Bảng xếp hạng
-- =====================================================================
create table if not exists public.scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null check (game in ('endless')),
  period text not null check (period = 'all' or period ~ '^[0-9]{4}-W[0-9]{2}$'),
  score integer not null check (score between 0 and 500000),
  updated_at timestamptz not null default now(),
  primary key (user_id, game, period)
);
create index if not exists scores_rank_idx on public.scores (game, period, score desc);

alter table public.scores enable row level security;
-- Cố ý KHÔNG có policy nào: client không truy cập trực tiếp. Chỉ qua các RPC bên dưới.
revoke all on public.scores from anon, authenticated;
revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;

create or replace function public.period_key(p_period text)
returns text
language sql
stable
set search_path = ''
as $$
  select case when p_period = 'week' then to_char(now() at time zone 'utc', 'IYYY"-W"IW') else 'all' end
$$;

create or replace function public.submit_score(p_game text, p_score integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_week text := to_char(now() at time zone 'utc', 'IYYY"-W"IW');
  v_cap integer;
  v_last timestamptz;
  v_prev integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_cap := case p_game when 'endless' then 500000 else null end;
  if v_cap is null then
    raise exception 'unknown_game' using errcode = '22023';
  end if;
  if p_score is null or p_score < 0 or p_score > v_cap then
    raise exception 'invalid_score' using errcode = '22023';
  end if;

  select max(updated_at) into v_last from public.scores where user_id = v_uid and game = p_game;
  if v_last is not null and v_last > now() - interval '5 seconds' then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  select score into v_prev from public.scores where user_id = v_uid and game = p_game and period = 'all';

  insert into public.scores (user_id, game, period, score)
  values (v_uid, p_game, 'all', p_score), (v_uid, p_game, v_week, p_score)
  on conflict (user_id, game, period)
  do update set score = excluded.score, updated_at = now()
  where public.scores.score < excluded.score;

  return jsonb_build_object('new_record', v_prev is null or p_score > v_prev, 'week', v_week);
end;
$$;

create or replace function public.get_leaderboard(p_game text, p_period text default 'all', p_limit integer default 50)
returns table (rank bigint, display_name text, score integer, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select row_number() over (order by s.score desc, s.updated_at asc) as rank,
         p.display_name,
         s.score,
         (s.user_id = (select auth.uid())) as is_me
  from public.scores s
  join public.profiles p on p.id = s.user_id
  where s.game = p_game and s.period = public.period_key(p_period)
  order by s.score desc, s.updated_at asc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
$$;

create or replace function public.get_my_rank(p_game text, p_period text default 'all')
returns table (rank bigint, score integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.rank, r.score
  from (
    select s.user_id, s.score,
           row_number() over (order by s.score desc, s.updated_at asc) as rank
    from public.scores s
    where s.game = p_game and s.period = public.period_key(p_period)
  ) r
  where r.user_id = (select auth.uid())
$$;

-- =====================================================================
-- 4. Hồ sơ: đổi tên, xoá tài khoản
-- =====================================================================
create or replace function public.set_display_name(p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.is_display_name_allowed(v_name) then
    raise exception 'name_not_allowed' using errcode = '22023';
  end if;
  begin
    update public.profiles set display_name = v_name, updated_at = now() where id = auth.uid();
  exception when unique_violation then
    raise exception 'name_taken' using errcode = '23505';
  end;
end;
$$;

create or replace function public.get_my_profile()
returns table (display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name from public.profiles p where p.id = (select auth.uid())
$$;

-- Xoá toàn bộ dữ liệu của chính người gọi (các bảng con xoá theo ON DELETE CASCADE)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- =====================================================================
-- 5. Quyền thực thi hàm: mặc định chặn, chỉ mở những gì cần
-- =====================================================================
revoke execute on function public.submit_score(text, integer) from public, anon;
revoke execute on function public.set_display_name(text) from public, anon;
revoke execute on function public.get_my_profile() from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
revoke execute on function public.get_my_rank(text, text) from public, anon;
revoke execute on function public.get_leaderboard(text, text, integer) from public;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

grant execute on function public.submit_score(text, integer) to authenticated;
grant execute on function public.set_display_name(text) to authenticated;
grant execute on function public.get_my_profile() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.get_my_rank(text, text) to authenticated;
-- Bảng xếp hạng công khai: cho phép cả khách chưa đăng nhập xem
grant execute on function public.get_leaderboard(text, text, integer) to anon, authenticated;
