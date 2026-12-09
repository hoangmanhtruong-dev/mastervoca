import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(n) ? [p] : [];
  });

// Mọi game phải đọc KÝ TỰ gõ ra (e.key), không đọc VỊ TRÍ phím (e.code): nếu không bàn phím AZERTY/QWERTZ/Dvorak sẽ sai.
describe('bàn phím nhiều bố cục', () => {
  const gameFiles = [...walk('src/components').filter((f) => /Arena|Game/.test(f)), ...walk('src/games')];

  it('có file game để kiểm tra', () => {
    expect(gameFiles.length).toBeGreaterThan(3);
  });

  it('không game nào dựa vào e.code hoặc keyCode để xác định chữ', () => {
    const offenders = gameFiles.filter((f) => {
      const src = readFileSync(f, 'utf8');
      return /\be\.code\b|\.code\s*===|\bevent\.code\b|e\.which\b/.test(src);
    });
    expect(offenders).toEqual([]);
  });

  it('các arena gõ chữ đều xử lý bộ gõ (IME)', () => {
    for (const f of ['src/components/games/falling/FallingWordsArena.tsx', 'src/components/games/classic/TypingLauncherArena.tsx']) {
      expect(readFileSync(f, 'utf8'), f).toContain('isImeKey');
    }
  });
});
