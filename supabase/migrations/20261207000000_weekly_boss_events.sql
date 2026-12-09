-- =====================================================================
-- MasterVoca v3.0.6 — Sự kiện Trùm cuối tuần thật trên Supabase (Đợt 3 + 4)
-- Chạy lại nhiều lần hoàn toàn an toàn (idempotent).
--
-- Quy chuẩn đã hòa giải:
--   * Tuần ISO: Thứ 2 00:00 -> Chủ nhật 23:59 (Asia/Ho_Chi_Minh, UTC+7)
--   * 32 shards cộng đồng tất định: (abs(hashtext(run_id::text)) % 32)::smallint
--   * Trần đóng góp cộng đồng: 5 trận hoàn thành/ngày/user (giờ VN)
--   * Chấm điểm server từ deck[i].acceptedAnswers + hint_indices + near_miss + timed_out
--   * Strict Lock Ordering (1->7):
--       (1) pg_advisory_xact_lock -> (2) boss_runs FOR UPDATE -> (3) boss_answers
--       -> (4) boss_reward_receipts -> (5) boss_community_contributions
--       -> (6) boss_community_shards -> (7) boss_weekly_leaderboard
--   * lock_timeout = '3s', statement_timeout = '8s'
--   * Trả JSONB status cho lỗi nghiệp vụ phục hồi được (tránh rollback event_expired)
-- =====================================================================

-- =====================================================================
-- 1. Hàm thời gian (Asia/Ho_Chi_Minh) & chuẩn hóa đáp án
-- =====================================================================
create or replace function public.boss_week_key(p_ts timestamptz default now())
returns text
language sql
stable
set search_path = ''
as $$
  select to_char(p_ts at time zone 'Asia/Ho_Chi_Minh', 'IYYY"-W"IW')
$$;

create or replace function public.boss_prev_week_key(p_ts timestamptz default now())
returns text
language sql
stable
set search_path = ''
as $$
  select to_char((p_ts at time zone 'Asia/Ho_Chi_Minh') - interval '7 days', 'IYYY"-W"IW')
$$;

create or replace function public.boss_week_start(p_ts timestamptz default now())
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select date_trunc('week', p_ts at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
$$;

create or replace function public.boss_week_end(p_ts timestamptz default now())
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (date_trunc('week', p_ts at time zone 'Asia/Ho_Chi_Minh') + interval '7 days') at time zone 'Asia/Ho_Chi_Minh'
$$;

create or replace function public.boss_local_day(p_ts timestamptz default now())
returns date
language sql
stable
set search_path = ''
as $$
  select (p_ts at time zone 'Asia/Ho_Chi_Minh')::date
$$;

-- Khớp 100% normalizeBossInput phía client: NFKC -> thay ’/`/–/— -> lower/trim -> bỏ dấu câu 2 đầu -> gộp khoảng trắng
create or replace function public.boss_normalize_answer(p_raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    regexp_replace(
      lower(btrim(translate(normalize(coalesce(p_raw, ''), NFKC), E'\u2019`\u2013\u2014', '''''--'))),
      '^[.,!?;:"''()]+|[.,!?;:"''()]+$', '', 'g'
    ),
    '\s+', ' ', 'g'
  )
$$;

-- =====================================================================
-- 2. Lược đồ 7 bảng
-- =====================================================================
create table if not exists public.boss_events (
  week_key text primary key check (week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  boss_code text not null default 'ash-dragon' check (char_length(boss_code) between 2 and 40),
  boss_name text not null default 'Rồng Tro Tàn' check (char_length(boss_name) between 2 and 80),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  community_target integer not null default 1000 check (community_target between 100 and 1000000),
  daily_energy_cap smallint not null default 5 check (daily_energy_cap between 1 and 50),
  question_count smallint not null default 8 check (question_count between 3 and 20),
  status text not null default 'active' check (status in ('scheduled', 'active', 'closed')),
  created_at timestamptz not null default now()
);

-- 32 shards cộng đồng (0..31) chống hot-row contention
create table if not exists public.boss_community_shards (
  week_key text not null references public.boss_events (week_key) on delete cascade,
  shard_id smallint not null check (shard_id between 0 and 31),
  energy integer not null default 0 check (energy >= 0),
  updated_at timestamptz not null default now(),
  primary key (week_key, shard_id)
);

create table if not exists public.boss_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_key text not null references public.boss_events (week_key) on delete restrict,
  run_type text not null default 'rank' check (run_type in ('rank')),
  age_group smallint not null default 2 check (age_group = 2),
  status text not null default 'active' check (status in ('active', 'completed', 'expired', 'abandoned')),
  version integer not null default 1 check (version >= 1),
  deck jsonb not null check (
    jsonb_typeof(deck) = 'array'
    and jsonb_array_length(deck) between 3 and 20
    and pg_column_size(deck) < 65536
  ),
  hint_indices smallint[] not null default '{}',
  total_questions smallint not null check (total_questions between 3 and 20),
  current_index smallint not null default 0 check (current_index >= 0 and current_index <= total_questions),
  score integer not null default 0 check (score between 0 and 2000),
  correct_count smallint not null default 0 check (correct_count >= 0 and correct_count <= total_questions),
  hint_count smallint not null default 0 check (hint_count >= 0 and hint_count <= total_questions),
  won boolean not null default false,
  client_device_id text check (client_device_id is null or char_length(client_device_id) <= 80),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);

create unique index if not exists boss_runs_one_active_per_user_week_idx
  on public.boss_runs (user_id, week_key) where (status = 'active');
create index if not exists boss_runs_user_week_started_idx
  on public.boss_runs (user_id, week_key, started_at desc);

create table if not exists public.boss_answers (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.boss_runs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  question_index smallint not null check (question_index >= 0 and question_index < 20),
  word_id text not null check (char_length(word_id) between 1 and 64),
  submitted_value text not null check (char_length(submitted_value) <= 200),
  is_correct boolean not null,
  grade text not null check (grade in ('self', 'assisted', 'wrong')),
  used_hint boolean not null default false,
  used_near_miss boolean not null default false,
  used_alt_reading boolean not null default false,
  timed_out boolean not null default false,
  points_awarded smallint not null check (points_awarded in (0, 50, 100)),
  client_answer_id uuid,
  answered_at timestamptz not null default now(),
  constraint boss_answers_run_question_unique unique (run_id, question_index)
);

create index if not exists boss_answers_run_idx
  on public.boss_answers (run_id, question_index asc);
create index if not exists boss_answers_user_time_idx
  on public.boss_answers (user_id, answered_at desc);
create unique index if not exists boss_answers_run_client_answer_uidx
  on public.boss_answers (run_id, client_answer_id) where (client_answer_id is not null);

create table if not exists public.boss_reward_receipts (
  run_id uuid primary key references public.boss_runs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  week_key text not null references public.boss_events (week_key) on delete restrict,
  receipt_code text not null unique check (char_length(receipt_code) between 6 and 32),
  crystals_awarded integer not null check (crystals_awarded in (20, 80)),
  xp_awarded integer not null check (xp_awarded between 0 and 500),
  won boolean not null,
  claimed_at timestamptz not null default now()
);

create table if not exists public.boss_community_contributions (
  run_id uuid primary key references public.boss_runs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  week_key text not null references public.boss_events (week_key) on delete restrict,
  local_day date not null,
  energy_added smallint not null check (energy_added in (0, 1)),
  capped boolean not null default false,
  shard_id smallint check (shard_id is null or shard_id between 0 and 31),
  created_at timestamptz not null default now()
);

create index if not exists boss_comm_contrib_user_day_idx
  on public.boss_community_contributions (user_id, local_day) where (energy_added > 0);
create index if not exists boss_comm_contrib_user_week_idx
  on public.boss_community_contributions (user_id, week_key) where (energy_added > 0);

create table if not exists public.boss_weekly_leaderboard (
  week_key text not null references public.boss_events (week_key) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  best_score integer not null check (best_score between 0 and 2000),
  best_run_id uuid references public.boss_runs (id) on delete set null,
  attempts_count integer not null default 1 check (attempts_count >= 1),
  achieved_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (week_key, user_id)
);

create index if not exists boss_weekly_leaderboard_rank_idx
  on public.boss_weekly_leaderboard (week_key, best_score desc, achieved_at asc);

-- =====================================================================
-- 3. RLS & REVOKE trực tiếp (mọi truy cập phải đi qua RPC SECURITY DEFINER)
-- =====================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'boss_events',
    'boss_community_shards',
    'boss_runs',
    'boss_answers',
    'boss_reward_receipts',
    'boss_community_contributions',
    'boss_weekly_leaderboard'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end;
$$;

-- =====================================================================
-- 4. Khởi tạo sự kiện tuần hiện tại & 32 shard (lazy, không cần cron)
-- =====================================================================
create or replace function public.boss_ensure_current_event(p_ts timestamptz default now())
returns public.boss_events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week text := public.boss_week_key(p_ts);
  v_start timestamptz := public.boss_week_start(p_ts);
  v_end timestamptz := public.boss_week_end(p_ts);
  v_event public.boss_events;
begin
  select * into v_event from public.boss_events where week_key = v_week;
  if v_event.week_key is not null then
    return v_event;
  end if;

  -- (1) Khóa tư vấn khi khởi tạo tuần mới
  perform pg_advisory_xact_lock(hashtext('boss_ensure_event:' || v_week));

  insert into public.boss_events (week_key, starts_at, ends_at, status)
  values (v_week, v_start, v_end, 'active')
  on conflict (week_key) do nothing;

  insert into public.boss_community_shards (week_key, shard_id, energy)
  select v_week, g::smallint, 0
  from generate_series(0, 31) as g
  on conflict (week_key, shard_id) do nothing;

  update public.boss_events
  set status = 'closed'
  where ends_at <= v_start and status <> 'closed';

  select * into v_event from public.boss_events where week_key = v_week;
  return v_event;
end;
$$;

revoke all on function public.boss_ensure_current_event(timestamptz) from public, anon, authenticated;

-- =====================================================================
-- 5. Các RPC SECURITY DEFINER (Strict Lock Ordering + Timeout)
-- =====================================================================

-- 5.1. get_weekly_boss_state() — anon & authenticated
create or replace function public.get_weekly_boss_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_today date := public.boss_local_day(v_now);
  v_event public.boss_events;
  v_comm_total integer := 0;
  v_active_run public.boss_runs;
  v_active_answers jsonb := '[]'::jsonb;
  v_active_json jsonb := null;
  v_recent_runs jsonb := '[]'::jsonb;
  v_my_best integer := 0;
  v_my_attempts integer := 0;
  v_my_rank bigint := null;
  v_today_contrib integer := 0;
  v_week_contrib integer := 0;
  v_me jsonb := null;
begin
  set local lock_timeout = '3s';
  set local statement_timeout = '8s';

  v_event := public.boss_ensure_current_event(v_now);

  select coalesce(sum(energy), 0)::integer
  into v_comm_total
  from public.boss_community_shards
  where week_key = v_event.week_key;

  if v_uid is not null then
    -- Tự hết hạn các phiên active thuộc tuần trước
    update public.boss_runs
    set status = 'expired',
        version = version + 1,
        updated_at = v_now,
        finished_at = v_now
    where user_id = v_uid
      and status = 'active'
      and week_key <> v_event.week_key;

    -- Phiên active tuần hiện tại (nếu có)
    select * into v_active_run
    from public.boss_runs
    where user_id = v_uid
      and week_key = v_event.week_key
      and status = 'active'
    limit 1;

    if v_active_run.id is not null then
      select coalesce(jsonb_agg(to_jsonb(a) order by a.question_index asc), '[]'::jsonb)
      into v_active_answers
      from public.boss_answers a
      where a.run_id = v_active_run.id;

      v_active_json := jsonb_build_object(
        'id', v_active_run.id,
        'week_key', v_active_run.week_key,
        'run_type', v_active_run.run_type,
        'age_group', v_active_run.age_group,
        'status', v_active_run.status,
        'version', v_active_run.version,
        'deck', v_active_run.deck,
        'hint_indices', to_jsonb(v_active_run.hint_indices),
        'total_questions', v_active_run.total_questions,
        'current_index', v_active_run.current_index,
        'score', v_active_run.score,
        'correct_count', v_active_run.correct_count,
        'hint_count', v_active_run.hint_count,
        'won', v_active_run.won,
        'started_at', v_active_run.started_at,
        'updated_at', v_active_run.updated_at,
        'answers', v_active_answers
      );
    end if;

    -- 10 trận gần nhất (kèm trạng thái biên nhận thưởng)
    select coalesce(jsonb_agg(sub.run_obj order by sub.started_at desc), '[]'::jsonb)
    into v_recent_runs
    from (
      select
        r.started_at,
        jsonb_build_object(
          'id', r.id,
          'week_key', r.week_key,
          'status', r.status,
          'score', r.score,
          'correct_count', r.correct_count,
          'total_questions', r.total_questions,
          'won', r.won,
          'started_at', r.started_at,
          'finished_at', r.finished_at,
          'reward_claimed', (rc.run_id is not null),
          'receipt_code', rc.receipt_code,
          'crystals_awarded', rc.crystals_awarded
        ) as run_obj
      from public.boss_runs r
      left join public.boss_reward_receipts rc on rc.run_id = r.id
      where r.user_id = v_uid
        and r.status <> 'active'
      order by r.started_at desc
      limit 10
    ) sub;

    -- Điểm & hạng cá nhân tuần này (đồng hạng bằng rank())
    select r.best_score, r.attempts_count, r.rk
    into v_my_best, v_my_attempts, v_my_rank
    from (
      select
        lb.user_id,
        lb.best_score,
        lb.attempts_count,
        rank() over (order by lb.best_score desc) as rk
      from public.boss_weekly_leaderboard lb
      where lb.week_key = v_event.week_key
    ) r
    where r.user_id = v_uid;

    select count(*)::integer
    into v_today_contrib
    from public.boss_community_contributions
    where user_id = v_uid
      and local_day = v_today
      and energy_added > 0;

    select count(*)::integer
    into v_week_contrib
    from public.boss_community_contributions
    where user_id = v_uid
      and week_key = v_event.week_key
      and energy_added > 0;

    v_me := jsonb_build_object(
      'user_id', v_uid,
      'best_score', coalesce(v_my_best, 0),
      'attempts_count', coalesce(v_my_attempts, 0),
      'rank', v_my_rank,
      'today_contributions', v_today_contrib,
      'daily_energy_cap', v_event.daily_energy_cap,
      'week_contributions', v_week_contrib,
      'active_run', v_active_json,
      'recent_runs', v_recent_runs
    );
  end if;

  return jsonb_build_object(
    'server_now', v_now,
    'timezone', 'Asia/Ho_Chi_Minh',
    'event', jsonb_build_object(
      'week_key', v_event.week_key,
      'boss_code', v_event.boss_code,
      'boss_name', v_event.boss_name,
      'starts_at', v_event.starts_at,
      'ends_at', v_event.ends_at,
      'community_target', v_event.community_target,
      'daily_energy_cap', v_event.daily_energy_cap,
      'question_count', v_event.question_count,
      'status', v_event.status
    ),
    'community', jsonb_build_object(
      'week_key', v_event.week_key,
      'total_energy', v_comm_total,
      'target', v_event.community_target
    ),
    'me', v_me
  );
end;
$$;

-- 5.2. start_boss_run(p_deck, p_age_group, p_device_id) — authenticated
create or replace function public.start_boss_run(
  p_deck jsonb,
  p_age_group smallint default 2,
  p_device_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_event public.boss_events;
  v_run public.boss_runs;
  v_answers jsonb := '[]'::jsonb;
  v_len integer;
  v_idx integer;
  v_item jsonb;
  v_last_started timestamptz;
begin
  set local lock_timeout = '3s';
  set local statement_timeout = '8s';

  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_age_group is distinct from 2 then
    raise exception 'invalid_age_group' using errcode = '22023';
  end if;

  if p_device_id is not null and char_length(p_device_id) > 80 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  v_event := public.boss_ensure_current_event(v_now);

  -- (1) Strict Lock Ordering: khóa tư vấn theo (user, week) trước khi đọc/ghi boss_runs
  perform pg_advisory_xact_lock(hashtext('boss_start:' || v_uid::text || ':' || v_event.week_key));

  -- Hết hạn phiên active thuộc tuần trước nếu còn tồn đọng
  update public.boss_runs
  set status = 'expired',
      version = version + 1,
      updated_at = v_now,
      finished_at = v_now
  where user_id = v_uid
    and status = 'active'
    and week_key <> v_event.week_key;

  -- (2) Kiểm tra phiên active hiện tại (partial unique index đảm bảo tối đa 1 dòng)
  select * into v_run
  from public.boss_runs
  where user_id = v_uid
    and week_key = v_event.week_key
    and status = 'active'
  for update;

  if v_run.id is not null then
    select coalesce(jsonb_agg(to_jsonb(a) order by a.question_index asc), '[]'::jsonb)
    into v_answers
    from public.boss_answers a
    where a.run_id = v_run.id;

    return jsonb_build_object(
      'status', 'ok',
      'resumed', true,
      'server_now', v_now,
      'run', jsonb_build_object(
        'id', v_run.id,
        'week_key', v_run.week_key,
        'run_type', v_run.run_type,
        'age_group', v_run.age_group,
        'status', v_run.status,
        'version', v_run.version,
        'deck', v_run.deck,
        'hint_indices', to_jsonb(v_run.hint_indices),
        'total_questions', v_run.total_questions,
        'current_index', v_run.current_index,
        'score', v_run.score,
        'correct_count', v_run.correct_count,
        'hint_count', v_run.hint_count,
        'won', v_run.won,
        'started_at', v_run.started_at,
        'updated_at', v_run.updated_at,
        'answers', v_answers
      )
    );
  end if;

  -- Rate limit: tối đa 1 trận mới / 5 giây / user
  select max(started_at) into v_last_started
  from public.boss_runs
  where user_id = v_uid;

  if v_last_started is not null and v_last_started > v_now - interval '5 seconds' then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  -- Kiểm tra cấu trúc deck
  if p_deck is null
     or jsonb_typeof(p_deck) <> 'array'
     or pg_column_size(p_deck) >= 65536 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  v_len := jsonb_array_length(p_deck);
  if v_len <> v_event.question_count or v_len < 3 or v_len > 20 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  for v_idx in 0 .. (v_len - 1) loop
    v_item := p_deck -> v_idx;
    if v_item is null or jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;
    if coalesce(char_length(v_item ->> 'wordId'), 0) not between 1 and 64
       or coalesce(char_length(v_item ->> 'word'), 0) not between 1 and 120
       or public.boss_normalize_answer(v_item ->> 'word') = ''
       or coalesce(char_length(v_item ->> 'meaning'), 0) not between 1 and 300 then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;
    if v_item ? 'acceptedAnswers' then
      if jsonb_typeof(v_item -> 'acceptedAnswers') <> 'array'
         or jsonb_array_length(v_item -> 'acceptedAnswers') > 12 then
        raise exception 'invalid_payload' using errcode = '22023';
      end if;
    end if;
  end loop;

  insert into public.boss_runs (
    user_id,
    week_key,
    run_type,
    age_group,
    status,
    version,
    deck,
    total_questions,
    client_device_id,
    started_at,
    updated_at
  ) values (
    v_uid,
    v_event.week_key,
    'rank',
    2,
    'active',
    1,
    p_deck,
    v_len::smallint,
    p_device_id,
    v_now,
    v_now
  )
  returning * into v_run;

  return jsonb_build_object(
    'status', 'ok',
    'resumed', false,
    'server_now', v_now,
    'run', jsonb_build_object(
      'id', v_run.id,
      'week_key', v_run.week_key,
      'run_type', v_run.run_type,
      'age_group', v_run.age_group,
      'status', v_run.status,
      'version', v_run.version,
      'deck', v_run.deck,
      'hint_indices', to_jsonb(v_run.hint_indices),
      'total_questions', v_run.total_questions,
      'current_index', v_run.current_index,
      'score', v_run.score,
      'correct_count', v_run.correct_count,
      'hint_count', v_run.hint_count,
      'won', v_run.won,
      'started_at', v_run.started_at,
      'updated_at', v_run.updated_at,
      'answers', '[]'::jsonb
    )
  );
end;
$$;

-- 5.3. mark_boss_hint(p_run_id, p_question_index) — authenticated
create or replace function public.mark_boss_hint(
  p_run_id uuid,
  p_question_index smallint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_current_week text := public.boss_week_key(v_now);
  v_run public.boss_runs;
  v_hints smallint[];
  v_version integer;
begin
  set local lock_timeout = '3s';
  set local statement_timeout = '8s';

  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- (2) Khóa boss_runs
  select * into v_run
  from public.boss_runs
  where id = p_run_id and user_id = v_uid
  for update;

  if v_run.id is null then
    raise exception 'run_not_found' using errcode = 'P0002';
  end if;

  if v_run.week_key <> v_current_week then
    if v_run.status = 'active' then
      update public.boss_runs
      set status = 'expired',
          version = version + 1,
          updated_at = v_now,
          finished_at = v_now
      where id = v_run.id;
    end if;
    return jsonb_build_object(
      'status', 'event_expired',
      'allow_personal_finish', true,
      'current_week_key', v_current_week,
      'hint_indices', to_jsonb(v_run.hint_indices),
      'server_now', v_now
    );
  end if;

  if v_run.status <> 'active' then
    return jsonb_build_object(
      'status', 'already_finished',
      'hint_indices', to_jsonb(v_run.hint_indices),
      'run_version', v_run.version,
      'server_now', v_now
    );
  end if;

  if p_question_index is null or p_question_index < 0 or p_question_index >= v_run.total_questions then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  if p_question_index = any(v_run.hint_indices) then
    v_hints := v_run.hint_indices;
    v_version := v_run.version;
  else
    v_hints := array_append(v_run.hint_indices, p_question_index);
    v_version := v_run.version + 1;
    update public.boss_runs
    set hint_indices = v_hints,
        version = v_version,
        updated_at = v_now
    where id = v_run.id;
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'hint_indices', to_jsonb(v_hints),
    'run_version', v_version,
    'server_now', v_now
  );
end;
$$;

-- 5.4. submit_boss_answer(...) — authenticated
create or replace function public.submit_boss_answer(
  p_run_id uuid,
  p_expected_index smallint,
  p_word_id text,
  p_submitted_value text,
  p_used_hint boolean default false,
  p_used_near_miss boolean default false,
  p_used_alt_reading boolean default false,
  p_timed_out boolean default false,
  p_client_answer_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_current_week text := public.boss_week_key(v_now);
  v_run public.boss_runs;
  v_existing public.boss_answers;
  v_all_answers jsonb;
  v_item jsonb;
  v_cleaned text;
  v_hint_effective boolean;
  v_assisted boolean;
  v_is_correct boolean;
  v_grade text;
  v_points smallint;
  v_new_index smallint;
  v_new_version integer;
  v_new_score integer;
begin
  set local lock_timeout = '3s';
  set local statement_timeout = '8s';

  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Rate limit: tối đa 15 câu / 10 giây / user
  if (
    select count(*)
    from public.boss_answers
    where user_id = v_uid
      and answered_at > v_now - interval '10 seconds'
  ) >= 15 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  -- (2) Khóa dòng boss_runs
  select * into v_run
  from public.boss_runs
  where id = p_run_id and user_id = v_uid
  for update;

  if v_run.id is null then
    raise exception 'run_not_found' using errcode = 'P0002';
  end if;

  -- Kiểm tra ranh giới tuần ISO (TRẢ JSONB để UPDATE status='expired' không bị rollback!)
  if v_run.week_key <> v_current_week then
    if v_run.status = 'active' then
      update public.boss_runs
      set status = 'expired',
          version = version + 1,
          updated_at = v_now,
          finished_at = v_now
      where id = v_run.id;
    end if;
    return jsonb_build_object(
      'status', 'event_expired',
      'allow_personal_finish', true,
      'current_week_key', v_current_week,
      'server_now', v_now
    );
  end if;

  if v_run.status = 'completed' then
    return jsonb_build_object(
      'status', 'already_finished',
      'server_index', v_run.current_index,
      'run_version', v_run.version,
      'running_score', v_run.score,
      'ready_to_finish', false,
      'server_now', v_now
    );
  elsif v_run.status = 'expired' then
    return jsonb_build_object(
      'status', 'event_expired',
      'allow_personal_finish', true,
      'current_week_key', v_current_week,
      'server_now', v_now
    );
  elsif v_run.status <> 'active' then
    raise exception 'run_not_active' using errcode = 'P0001';
  end if;

  -- Kiểm tra replay theo client_answer_id trước
  if p_client_answer_id is not null then
    select * into v_existing
    from public.boss_answers
    where run_id = v_run.id and client_answer_id = p_client_answer_id
    limit 1;

    if v_existing.id is not null then
      return jsonb_build_object(
        'status', 'already_answered',
        'grade', v_existing.grade,
        'points_awarded', v_existing.points_awarded,
        'is_correct', v_existing.is_correct,
        'server_index', v_run.current_index,
        'run_version', v_run.version,
        'running_score', v_run.score,
        'ready_to_finish', (v_run.current_index >= v_run.total_questions),
        'answer', to_jsonb(v_existing),
        'server_now', v_now
      );
    end if;
  end if;

  if p_expected_index is null or p_expected_index < 0 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  -- Idempotent replay / already_answered / stale_state
  if p_expected_index < v_run.current_index then
    select * into v_existing
    from public.boss_answers
    where run_id = v_run.id and question_index = p_expected_index;

    return jsonb_build_object(
      'status', 'already_answered',
      'grade', v_existing.grade,
      'points_awarded', v_existing.points_awarded,
      'is_correct', v_existing.is_correct,
      'server_index', v_run.current_index,
      'run_version', v_run.version,
      'running_score', v_run.score,
      'ready_to_finish', (v_run.current_index >= v_run.total_questions),
      'answer', to_jsonb(v_existing),
      'server_now', v_now
    );
  elsif p_expected_index <> v_run.current_index or v_run.current_index >= v_run.total_questions then
    select coalesce(jsonb_agg(to_jsonb(a) order by a.question_index asc), '[]'::jsonb)
    into v_all_answers
    from public.boss_answers a
    where a.run_id = v_run.id;

    return jsonb_build_object(
      'status', 'stale_state',
      'server_index', v_run.current_index,
      'run_version', v_run.version,
      'running_score', v_run.score,
      'ready_to_finish', (v_run.current_index >= v_run.total_questions),
      'answers', v_all_answers,
      'server_now', v_now
    );
  end if;

  -- Đối chiếu wordId và payload câu hiện tại từ deck đã khóa trên server
  v_item := v_run.deck -> v_run.current_index::integer;
  if v_item is null
     or p_word_id is null
     or p_word_id <> (v_item ->> 'wordId')
     or p_submitted_value is null
     or char_length(p_submitted_value) > 200 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  -- Chấm điểm khớp 100% Đợt 2 (acceptedAnswers + hint_indices + near_miss + timed_out)
  v_cleaned := public.boss_normalize_answer(p_submitted_value);
  v_hint_effective := coalesce(p_used_hint, false)
    or (v_run.current_index = any(v_run.hint_indices));
  v_assisted := v_hint_effective or coalesce(p_used_near_miss, false);

  if coalesce(p_timed_out, false) then
    v_is_correct := false;
  else
    v_is_correct := (v_cleaned <> '') and (
      v_cleaned = public.boss_normalize_answer(v_item ->> 'word')
      or (
        jsonb_typeof(v_item -> 'acceptedAnswers') = 'array'
        and exists (
          select 1
          from jsonb_array_elements_text(v_item -> 'acceptedAnswers') as acc(val)
          where public.boss_normalize_answer(acc.val) = v_cleaned
        )
      )
    );
  end if;

  v_grade := case
    when not v_is_correct then 'wrong'
    when v_assisted then 'assisted'
    else 'self'
  end;
  v_points := case v_grade
    when 'self' then 100
    when 'assisted' then 50
    else 0
  end;

  -- (3) Ghi boss_answers (ON CONFLICT DO NOTHING bảo vệ 2 lớp)
  insert into public.boss_answers (
    run_id,
    user_id,
    question_index,
    word_id,
    submitted_value,
    is_correct,
    grade,
    used_hint,
    used_near_miss,
    used_alt_reading,
    timed_out,
    points_awarded,
    client_answer_id,
    answered_at
  ) values (
    v_run.id,
    v_uid,
    v_run.current_index,
    p_word_id,
    p_submitted_value,
    v_is_correct,
    v_grade,
    v_hint_effective,
    coalesce(p_used_near_miss, false),
    coalesce(p_used_alt_reading, false),
    coalesce(p_timed_out, false),
    v_points,
    p_client_answer_id,
    v_now
  )
  on conflict (run_id, question_index) do nothing;

  if not found then
    select * into v_existing
    from public.boss_answers
    where run_id = v_run.id and question_index = v_run.current_index;

    return jsonb_build_object(
      'status', 'already_answered',
      'grade', v_existing.grade,
      'points_awarded', v_existing.points_awarded,
      'is_correct', v_existing.is_correct,
      'server_index', v_run.current_index,
      'run_version', v_run.version,
      'running_score', v_run.score,
      'ready_to_finish', (v_run.current_index >= v_run.total_questions),
      'answer', to_jsonb(v_existing),
      'server_now', v_now
    );
  end if;

  v_new_index := v_run.current_index + 1;
  v_new_version := v_run.version + 1;
  v_new_score := v_run.score + v_points;

  update public.boss_runs
  set current_index = v_new_index,
      version = v_new_version,
      score = v_new_score,
      correct_count = correct_count + (case when v_is_correct then 1 else 0 end),
      hint_count = hint_count + (case when v_hint_effective then 1 else 0 end),
      updated_at = v_now
  where id = v_run.id;

  return jsonb_build_object(
    'status', 'ok',
    'grade', v_grade,
    'points_awarded', v_points,
    'is_correct', v_is_correct,
    'used_hint', v_hint_effective,
    'used_near_miss', coalesce(p_used_near_miss, false),
    'used_alt_reading', coalesce(p_used_alt_reading, false),
    'timed_out', coalesce(p_timed_out, false),
    'server_index', v_new_index,
    'run_version', v_new_version,
    'running_score', v_new_score,
    'ready_to_finish', (v_new_index >= v_run.total_questions),
    'server_now', v_now
  );
end;
$$;

-- 5.5. finish_boss_run(p_run_id) — authenticated
-- Strict Lock Ordering: (1) advisory_xact_lock -> (2) boss_runs -> (3) boss_answers -> (5) contributions -> (6) shards -> (7) leaderboard
create or replace function public.finish_boss_run(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_today date := public.boss_local_day(v_now);
  v_current_week text := public.boss_week_key(v_now);
  v_run public.boss_runs;
  v_event public.boss_events;
  v_answer_count integer := 0;
  v_score integer := 0;
  v_correct_count smallint := 0;
  v_hint_count smallint := 0;
  v_won boolean := false;
  v_today_count integer := 0;
  v_shard smallint := null;
  v_contrib_status text := 'already_contributed';
  v_energy_added smallint := 0;
  v_capped boolean := false;
  v_existing_contrib public.boss_community_contributions;
  v_prev_best integer := null;
  v_best_score integer := 0;
  v_new_personal_best boolean := false;
  v_rank bigint := null;
  v_comm_total integer := 0;
begin
  set local lock_timeout = '3s';
  set local statement_timeout = '8s';

  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- (1) Khóa tư vấn theo (user, ngày VN) NGAY ĐẦU transaction để không bao giờ khóa ngược tầng
  perform pg_advisory_xact_lock(hashtext('boss_energy:' || v_uid::text || ':' || v_today::text));

  -- (2) Khóa boss_runs
  select * into v_run
  from public.boss_runs
  where id = p_run_id and user_id = v_uid
  for update;

  if v_run.id is null then
    raise exception 'run_not_found' using errcode = 'P0002';
  end if;

  -- Nếu đã chốt trước đó -> trả already_finished (idempotent)
  if v_run.status = 'completed' then
    select * into v_existing_contrib
    from public.boss_community_contributions
    where run_id = v_run.id;

    select r.best_score, r.rk
    into v_best_score, v_rank
    from (
      select
        lb.user_id,
        lb.best_score,
        rank() over (order by lb.best_score desc) as rk
      from public.boss_weekly_leaderboard lb
      where lb.week_key = v_run.week_key
    ) r
    where r.user_id = v_uid;

    select coalesce(sum(energy), 0)::integer
    into v_comm_total
    from public.boss_community_shards
    where week_key = v_run.week_key;

    return jsonb_build_object(
      'status', 'already_finished',
      'score', v_run.score,
      'won', v_run.won,
      'new_personal_best', false,
      'best_score', coalesce(v_best_score, v_run.score),
      'rank', v_rank,
      'contribution_status', case
        when v_existing_contrib.run_id is null then 'already_contributed'
        when v_existing_contrib.capped then 'daily_contribution_cap'
        else 'already_contributed'
      end,
      'community_energy_added', 0,
      'community_capped', coalesce(v_existing_contrib.capped, false),
      'community_total', v_comm_total,
      'run_version', v_run.version,
      'server_now', v_now
    );
  end if;

  -- Kiểm tra ranh giới tuần ISO (trả JSONB để không rollback status = 'expired')
  if v_run.week_key <> v_current_week then
    if v_run.status = 'active' then
      update public.boss_runs
      set status = 'expired',
          version = version + 1,
          updated_at = v_now,
          finished_at = v_now
      where id = v_run.id;
    end if;
    return jsonb_build_object(
      'status', 'event_expired',
      'allow_personal_finish', true,
      'current_week_key', v_current_week,
      'server_now', v_now
    );
  end if;

  if v_run.status <> 'active' then
    raise exception 'run_not_active' using errcode = 'P0001';
  end if;

  -- (3) Tổng hợp điểm thật từ boss_answers (không bao giờ tin tổng điểm từ client)
  select
    count(*)::integer,
    coalesce(sum(points_awarded), 0)::integer,
    count(*) filter (where is_correct)::smallint,
    count(*) filter (where used_hint)::smallint
  into v_answer_count, v_score, v_correct_count, v_hint_count
  from public.boss_answers
  where run_id = v_run.id;

  if v_answer_count < v_run.total_questions then
    raise exception 'run_incomplete' using errcode = 'P0001';
  end if;

  v_won := v_correct_count >= ((v_run.total_questions + 1) / 2);

  update public.boss_runs
  set status = 'completed',
      version = version + 1,
      score = v_score,
      correct_count = v_correct_count,
      hint_count = v_hint_count,
      won = v_won,
      updated_at = v_now,
      finished_at = v_now
  where id = v_run.id
  returning * into v_run;

  select * into v_event from public.boss_events where week_key = v_run.week_key;

  -- (5) Sổ cái cộng đồng (trần 5 trận/ngày theo boss_events.daily_energy_cap, giờ VN)
  select count(*)::integer
  into v_today_count
  from public.boss_community_contributions
  where user_id = v_uid
    and local_day = v_today
    and energy_added > 0;

  if v_today_count < coalesce(v_event.daily_energy_cap, 5) then
    v_shard := (abs(hashtext(v_run.id::text)::bigint) % 32)::smallint;

    insert into public.boss_community_contributions (
      run_id, user_id, week_key, local_day, energy_added, capped, shard_id, created_at
    ) values (
      v_run.id, v_uid, v_run.week_key, v_today, 1, false, v_shard, v_now
    )
    on conflict (run_id) do nothing;

    if found then
      -- (6) Chỉ cộng đúng 1 trong 32 shard khi sổ cái thực sự chèn mới
      insert into public.boss_community_shards (week_key, shard_id, energy, updated_at)
      values (v_run.week_key, v_shard, 1, v_now)
      on conflict (week_key, shard_id) do update
      set energy = public.boss_community_shards.energy + 1,
          updated_at = v_now;

      v_contrib_status := 'contributed';
      v_energy_added := 1;
      v_capped := false;
    else
      v_contrib_status := 'already_contributed';
      v_energy_added := 0;
      v_capped := false;
    end if;
  else
    insert into public.boss_community_contributions (
      run_id, user_id, week_key, local_day, energy_added, capped, shard_id, created_at
    ) values (
      v_run.id, v_uid, v_run.week_key, v_today, 0, true, null, v_now
    )
    on conflict (run_id) do nothing;

    v_contrib_status := 'daily_contribution_cap';
    v_energy_added := 0;
    v_capped := true;
  end if;

  -- (7) Cập nhật BXH tuần (sau cộng đồng, đúng thứ tự khóa 1 -> 2 -> 3 -> 5 -> 6 -> 7)
  select best_score into v_prev_best
  from public.boss_weekly_leaderboard
  where week_key = v_run.week_key and user_id = v_uid;

  insert into public.boss_weekly_leaderboard (
    week_key, user_id, best_score, best_run_id, attempts_count, achieved_at, updated_at
  ) values (
    v_run.week_key, v_uid, v_score, v_run.id, 1, v_now, v_now
  )
  on conflict (week_key, user_id) do update
  set attempts_count = public.boss_weekly_leaderboard.attempts_count + 1,
      best_score = greatest(public.boss_weekly_leaderboard.best_score, excluded.best_score),
      best_run_id = case
        when excluded.best_score > public.boss_weekly_leaderboard.best_score then excluded.best_run_id
        else public.boss_weekly_leaderboard.best_run_id
      end,
      achieved_at = case
        when excluded.best_score > public.boss_weekly_leaderboard.best_score then v_now
        else public.boss_weekly_leaderboard.achieved_at
      end,
      updated_at = v_now;

  v_new_personal_best := (v_prev_best is null or v_score > v_prev_best);
  v_best_score := greatest(coalesce(v_prev_best, 0), v_score);

  select r.rk into v_rank
  from (
    select
      lb.user_id,
      rank() over (order by lb.best_score desc) as rk
    from public.boss_weekly_leaderboard lb
    where lb.week_key = v_run.week_key
  ) r
  where r.user_id = v_uid;

  -- Tổng 32 shards để client phát Broadcast energy_pulse (coalesce 10s)
  select coalesce(sum(energy), 0)::integer
  into v_comm_total
  from public.boss_community_shards
  where week_key = v_run.week_key;

  return jsonb_build_object(
    'status', 'ok',
    'score', v_score,
    'won', v_won,
    'new_personal_best', v_new_personal_best,
    'best_score', v_best_score,
    'rank', v_rank,
    'contribution_status', v_contrib_status,
    'community_energy_added', v_energy_added,
    'community_capped', v_capped,
    'community_total', v_comm_total,
    'run_version', v_run.version,
    'server_now', v_now
  );
end;
$$;

-- 5.6. claim_boss_reward(p_run_id) — authenticated
create or replace function public.claim_boss_reward(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_run public.boss_runs;
  v_receipt public.boss_reward_receipts;
  v_crystals integer;
  v_xp integer;
  v_code text;
begin
  set local lock_timeout = '3s';
  set local statement_timeout = '8s';

  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Fast-path đọc biên nhận nếu đã nhận trước đó
  select * into v_receipt
  from public.boss_reward_receipts
  where run_id = p_run_id and user_id = v_uid;

  if v_receipt.run_id is not null then
    return jsonb_build_object(
      'status', 'reward_already_claimed',
      'already_claimed', true,
      'receipt', to_jsonb(v_receipt),
      'server_now', v_now
    );
  end if;

  -- (2) Khóa boss_runs
  select * into v_run
  from public.boss_runs
  where id = p_run_id and user_id = v_uid
  for update;

  if v_run.id is null then
    raise exception 'run_not_found' using errcode = 'P0002';
  end if;

  if v_run.status <> 'completed' then
    raise exception 'run_not_completed' using errcode = 'P0001';
  end if;

  v_crystals := case when v_run.won then 80 else 20 end;
  v_xp := v_crystals;
  v_code := 'WB-' || upper(substr(replace(v_run.id::text, '-', ''), 1, 12));

  -- (4) Ghi biên nhận idempotent
  insert into public.boss_reward_receipts (
    run_id, user_id, week_key, receipt_code, crystals_awarded, xp_awarded, won, claimed_at
  ) values (
    v_run.id, v_uid, v_run.week_key, v_code, v_crystals, v_xp, v_run.won, v_now
  )
  on conflict (run_id) do nothing
  returning * into v_receipt;

  if not found then
    select * into v_receipt
    from public.boss_reward_receipts
    where run_id = v_run.id;

    return jsonb_build_object(
      'status', 'reward_already_claimed',
      'already_claimed', true,
      'receipt', to_jsonb(v_receipt),
      'server_now', v_now
    );
  end if;

  -- Chỉ cộng XP vào user_stats khi thực sự chèn mới biên nhận (tương thích trigger sync_merge_stats)
  insert into public.user_stats (user_id, xp, updated_at)
  values (v_uid, v_xp, v_now)
  on conflict (user_id) do update
  set xp = public.user_stats.xp + excluded.xp,
      updated_at = greatest(public.user_stats.updated_at + interval '1 millisecond', v_now);

  return jsonb_build_object(
    'status', 'ok',
    'already_claimed', false,
    'receipt', to_jsonb(v_receipt),
    'server_now', v_now
  );
end;
$$;

-- 5.7. get_weekly_boss_leaderboard(p_week_key, p_limit, p_offset) — anon & authenticated
create or replace function public.get_weekly_boss_leaderboard(
  p_week_key text default 'current',
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_uid uuid := auth.uid();
  v_current_week text := public.boss_week_key(v_now);
  v_target_week text;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer := 0;
  v_entries jsonb := '[]'::jsonb;
  v_me jsonb := null;
begin
  set local lock_timeout = '3s';
  set local statement_timeout = '8s';

  if p_week_key is null or p_week_key = '' or p_week_key = 'current' then
    v_target_week := v_current_week;
  elsif p_week_key = 'previous' then
    v_target_week := public.boss_prev_week_key(v_now);
  elsif p_week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$' then
    v_target_week := p_week_key;
  else
    raise exception 'invalid_week_key' using errcode = '22023';
  end if;

  select count(*)::integer
  into v_total
  from public.boss_weekly_leaderboard
  where week_key = v_target_week;

  select coalesce(jsonb_agg(sub.entry order by sub.best_score desc, sub.achieved_at asc, sub.user_id asc), '[]'::jsonb)
  into v_entries
  from (
    select
      lb.best_score,
      lb.achieved_at,
      lb.user_id,
      jsonb_build_object(
        'rank', rank() over (order by lb.best_score desc),
        'user_id', lb.user_id,
        'display_name', coalesce(p.display_name, 'Người chơi'),
        'best_score', lb.best_score,
        'attempts_count', lb.attempts_count,
        'achieved_at', lb.achieved_at,
        'is_me', (v_uid is not null and lb.user_id = v_uid)
      ) as entry
    from public.boss_weekly_leaderboard lb
    left join public.profiles p on p.id = lb.user_id
    where lb.week_key = v_target_week
    order by lb.best_score desc, lb.achieved_at asc, lb.user_id asc
    limit v_limit
    offset v_offset
  ) sub;

  if v_uid is not null then
    select jsonb_build_object(
      'rank', r.rk,
      'user_id', r.user_id,
      'display_name', coalesce(p.display_name, 'Bạn'),
      'best_score', r.best_score,
      'attempts_count', r.attempts_count,
      'achieved_at', r.achieved_at,
      'is_me', true
    )
    into v_me
    from (
      select
        lb.user_id,
        lb.best_score,
        lb.attempts_count,
        lb.achieved_at,
        rank() over (order by lb.best_score desc) as rk
      from public.boss_weekly_leaderboard lb
      where lb.week_key = v_target_week
    ) r
    left join public.profiles p on p.id = r.user_id
    where r.user_id = v_uid;
  end if;

  return jsonb_build_object(
    'week_key', v_target_week,
    'is_current_week', (v_target_week = v_current_week),
    'server_now', v_now,
    'total_players', v_total,
    'entries', v_entries,
    'me', v_me
  );
end;
$$;

-- =====================================================================
-- 6. Quyền thực thi RPC: mặc định chặn, chỉ mở đúng vai trò cần thiết
-- =====================================================================
revoke all on function public.get_weekly_boss_state() from public;
grant execute on function public.get_weekly_boss_state() to anon, authenticated;

revoke all on function public.start_boss_run(jsonb, smallint, text) from public, anon;
grant execute on function public.start_boss_run(jsonb, smallint, text) to authenticated;

revoke all on function public.mark_boss_hint(uuid, smallint) from public, anon;
grant execute on function public.mark_boss_hint(uuid, smallint) to authenticated;

revoke all on function public.submit_boss_answer(uuid, smallint, text, text, boolean, boolean, boolean, boolean, uuid) from public, anon;
grant execute on function public.submit_boss_answer(uuid, smallint, text, text, boolean, boolean, boolean, boolean, uuid) to authenticated;

revoke all on function public.finish_boss_run(uuid) from public, anon;
grant execute on function public.finish_boss_run(uuid) to authenticated;

revoke all on function public.claim_boss_reward(uuid) from public, anon;
grant execute on function public.claim_boss_reward(uuid) to authenticated;

revoke all on function public.get_weekly_boss_leaderboard(text, integer, integer) from public;
grant execute on function public.get_weekly_boss_leaderboard(text, integer, integer) to anon, authenticated;
