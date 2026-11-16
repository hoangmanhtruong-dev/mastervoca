-- Thêm bảng xếp hạng cho "Đánh trùm cuối tuần" (game 'weekly-boss', điểm = tổng sát thương một trận).
-- Chạy sau 20261113000100_generated_display_names.sql; chạy lại nhiều lần vẫn an toàn.

alter table public.scores drop constraint if exists scores_game_check;
alter table public.scores add constraint scores_game_check check (game in ('endless', 'weekly-boss'));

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

  -- Trần điểm hợp lý theo từng game (chống gửi số vô lý). Trùm: tối đa 1000 máu + hồi máu, nên trần thấp hơn nhiều.
  v_cap := case p_game when 'endless' then 500000 when 'weekly-boss' then 5000 else null end;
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

revoke execute on function public.submit_score(text, integer) from public, anon;
grant execute on function public.submit_score(text, integer) to authenticated;
