// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { Mascot, type MascotMood } from '@/components/widgets/Mascot';

afterEach(() => {
  cleanup();
});

const MOODS: MascotMood[] = ['happy', 'cheer', 'wave', 'sleep', 'sad'];

describe('Mascot component', () => {
  it('render mặc định: mood="happy", size=96, alt rỗng, aria-hidden, draggable=false, select-none', () => {
    const { container } = render(<Mascot />);
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('/mascot/mo-happy.svg');
    expect(img?.getAttribute('width')).toBe('96');
    expect(img?.getAttribute('height')).toBe('96');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('aria-hidden')).toBe('true');
    expect(img?.getAttribute('draggable')).toBe('false');
    expect(img?.className).toContain('select-none');
  });

  it('đường dẫn ảnh đúng với từng mood', () => {
    for (const mood of MOODS) {
      const { container } = render(<Mascot mood={mood} />);
      const img = container.querySelector('img');
      expect(img?.getAttribute('src')).toBe(`/mascot/mo-${mood}.svg`);
      cleanup();
    }
  });

  it('thay đổi kích thước qua prop size', () => {
    const { container } = render(<Mascot size={128} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('width')).toBe('128');
    expect(img?.getAttribute('height')).toBe('128');
  });

  it('kết hợp className bổ sung và select-none', () => {
    const { container } = render(<Mascot className="shadow-lg hover:scale-105" />);
    const img = container.querySelector('img');
    expect(img?.className).toContain('select-none');
    expect(img?.className).toContain('shadow-lg');
    expect(img?.className).toContain('hover:scale-105');
  });

  it('có label thì có alt đó và không có aria-hidden', () => {
    const { container } = render(<Mascot mood="cheer" label="Linh vật Mo ăn mừng" />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('Linh vật Mo ăn mừng');
    expect(img?.getAttribute('aria-hidden')).toBeNull();
  });

  it('không có label thì có alt rỗng và aria-hidden="true"', () => {
    const { container } = render(<Mascot mood="sad" />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Mascot SVG files', () => {
  const mascotDir = path.join(process.cwd(), 'public/mascot');

  for (const mood of MOODS) {
    const fileName = `mo-${mood}.svg`;

    it(`kiểm tra file ${fileName} tồn tại và tuân thủ ràng buộc kỹ thuật`, () => {
      const filePath = path.join(mascotDir, fileName);
      expect(fs.existsSync(filePath), `File ${fileName} phải tồn tại`).toBe(true);

      const content = fs.readFileSync(filePath, 'utf8');
      const stat = fs.statSync(filePath);

      // Kích thước <= 8192 byte
      expect(stat.size).toBeLessThanOrEqual(8192);
      expect(Buffer.byteLength(content, 'utf8')).toBeLessThanOrEqual(8192);

      // viewBox chuẩn vuông 0 0 256 256
      expect(content).toContain('viewBox="0 0 256 256"');

      // Không chứa các thẻ bị cấm
      expect(content).not.toContain('<text');
      expect(content).not.toContain('<filter');
      expect(content).not.toContain('<mask');
      expect(content).not.toContain('<clipPath');
      expect(content).not.toContain('<image');
      expect(content).not.toContain('<script');

      // Mọi id="..." bắt đầu bằng mo- và tên mood tương ứng
      const idMatches = Array.from(content.matchAll(/id="([^"]+)"/g)).map((m) => m[1]);
      expect(idMatches.length).toBeGreaterThan(0);
      for (const id of idMatches) {
        expect(id.startsWith(`mo-${mood}-`), `id "${id}" phải bắt đầu bằng "mo-${mood}-"`).toBe(true);
      }
    });
  }
});
