/**
 * Tên hiển thị trên bảng xếp hạng được TỰ SINH từ danh sách có sẵn: "Swift Fox 4821".
 * Không cho nhập tên tự do (không cần lọc từ tục đa ngôn ngữ, không lộ thông tin cá nhân).
 * Hai danh sách PHẢI khớp với supabase/migrations/20261113000100_generated_display_names.sql
 * (test/displayNames.test.ts kiểm tra tự động).
 */
export const NAME_ADJECTIVES = [
  'Swift', 'Brave', 'Calm', 'Clever', 'Happy', 'Lucky', 'Mighty', 'Quick', 'Quiet', 'Bold', 'Bright',
  'Cosmic', 'Eager', 'Fuzzy', 'Gentle', 'Jolly', 'Keen', 'Noble', 'Proud', 'Sunny', 'Witty', 'Zesty',
] as const;

export const NAME_ANIMALS = [
  'Fox', 'Owl', 'Panda', 'Otter', 'Tiger', 'Koala', 'Falcon', 'Heron', 'Lynx', 'Gecko',
  'Parrot', 'Dolphin', 'Rabbit', 'Badger', 'Beaver', 'Whale', 'Eagle', 'Llama', 'Puffin', 'Raven',
] as const;

export const isValidNameParts = (adjective: string, animal: string): boolean =>
  (NAME_ADJECTIVES as readonly string[]).includes(adjective) && (NAME_ANIMALS as readonly string[]).includes(animal);

/** Tách "Swift Fox 4821" thành [tính từ, con vật]; null nếu không đúng dạng (ví dụ tên cũ "Player123456") */
export const parseName = (name: string | undefined): [string, string] | null => {
  const m = /^(\w+) (\w+) \d{4}$/.exec(name ?? '');
  return m && isValidNameParts(m[1], m[2]) ? [m[1], m[2]] : null;
};
