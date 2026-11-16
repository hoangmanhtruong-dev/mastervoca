-- Tên hiển thị TỰ SINH thay cho tên nhập tự do (bảng xếp hạng công khai, nhiều quốc gia, có thể có trẻ em).
-- Tên có dạng "Swift Fox 4821": một tính từ + một con vật chọn từ danh sách có sẵn + 4 chữ số.
-- Lợi ích: không phải lọc từ tục đa ngôn ngữ, không lộ thông tin cá nhân, không thể mạo danh.
--
-- Danh sách dưới đây PHẢI khớp với src/lib/displayNames.ts (test test/displayNames.test.ts kiểm tra tự động).
-- Chạy sau 20261113000000_init.sql; chạy lại nhiều lần vẫn an toàn.

create or replace function public.display_name_adjectives()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'Swift', 'Brave', 'Calm', 'Clever', 'Happy', 'Lucky', 'Mighty', 'Quick', 'Quiet', 'Bold', 'Bright',
    'Cosmic', 'Eager', 'Fuzzy', 'Gentle', 'Jolly', 'Keen', 'Noble', 'Proud', 'Sunny', 'Witty', 'Zesty'
  ]
$$;

create or replace function public.display_name_animals()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'Fox', 'Owl', 'Panda', 'Otter', 'Tiger', 'Koala', 'Falcon', 'Heron', 'Lynx', 'Gecko',
    'Parrot', 'Dolphin', 'Rabbit', 'Badger', 'Beaver', 'Whale', 'Eagle', 'Llama', 'Puffin', 'Raven'
  ]
$$;

-- Sinh tên; tham số null = chọn ngẫu nhiên. Tính từ + con vật + 4 chữ số tối đa 6 + 1 + 7 + 1 + 4 = 19 ký tự.
create or replace function public.generate_display_name(p_adjective text default null, p_animal text default null)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_adjs text[] := public.display_name_adjectives();
  v_animals text[] := public.display_name_animals();
begin
  return coalesce(p_adjective, v_adjs[1 + floor(random() * array_length(v_adjs, 1))::int])
    || ' '
    || coalesce(p_animal, v_animals[1 + floor(random() * array_length(v_animals, 1))::int])
    || ' '
    || lpad((floor(random() * 10000))::int::text, 4, '0');
end;
$$;

-- Hồ sơ mới: tên tự sinh, thử lại nếu trùng
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.profiles where id = new.id) then
    return new;
  end if;
  loop
    begin
      insert into public.profiles (id, display_name) values (new.id, public.generate_display_name());
      exit;
    exception when unique_violation then
      if exists (select 1 from public.profiles where id = new.id) then
        exit;
      end if;
    end;
  end loop;
  return new;
end;
$$;

-- Bỏ cơ chế tên nhập tự do
drop function if exists public.set_display_name(text);
drop function if exists public.is_display_name_allowed(text);

-- Đổi tên: truyền cả hai (chọn từ danh sách) hoặc không truyền gì (ngẫu nhiên). Trả về tên mới.
create or replace function public.set_display_name(p_adjective text default null, p_animal text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_try integer := 0;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_adjective is not null and not (p_adjective = any (public.display_name_adjectives())) then
    raise exception 'name_not_allowed' using errcode = '22023';
  end if;
  if p_animal is not null and not (p_animal = any (public.display_name_animals())) then
    raise exception 'name_not_allowed' using errcode = '22023';
  end if;

  loop
    v_try := v_try + 1;
    begin
      update public.profiles
         set display_name = public.generate_display_name(p_adjective, p_animal), updated_at = now()
       where id = auth.uid()
       returning display_name into v_name;
      return v_name;
    exception when unique_violation then
      if v_try >= 20 then
        raise exception 'name_taken' using errcode = '23505';
      end if;
    end;
  end loop;
end;
$$;

revoke execute on function public.set_display_name(text, text) from public, anon;
grant execute on function public.set_display_name(text, text) to authenticated;
revoke execute on function public.generate_display_name(text, text) from public, anon, authenticated;
