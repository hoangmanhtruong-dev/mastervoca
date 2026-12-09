// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  buildChallengeCaption,
  buildChallengeUrl,
  CHALLENGE_GAME_META,
  decodeChallenge,
  decodeChallengeFromUrl,
  encodeChallenge,
  type ChallengeGame,
  type ChallengePayloadV1,
} from '@/lib/viral/challengeLink';
import { drawQrToCanvas, generateQrMatrix } from '@/lib/viral/qrCanvas';
import { ChallengeLandingModal } from '@/components/viral/ChallengeLandingModal';

afterEach(() => {
  cleanup();
});

const SAMPLE_PAYLOAD: ChallengePayloadV1 = {
  v: 1,
  g: 'wb',
  n: 'Bé Bông',
  a: '🦊',
  s: 4250,
  m: 'sát thương',
  ag: 1,
  b: 'boss-dragon',
  k: '2026-W50',
};

describe('challengeLink — encode/decode & anti-tamper', () => {
  it('round-trips valid payloads for all 4 game types including Unicode & optional fields', () => {
    const games: ChallengeGame[] = ['wb', 'wd', 'en', 'lr'];
    for (const g of games) {
      const payload: ChallengePayloadV1 = {
        v: 1,
        g,
        n: 'Minh Anh 2k18',
        a: '🐯',
        s: g === 'wd' ? 3 : 12800,
        m: g === 'wd' ? '3/6 lượt' : CHALLENGE_GAME_META[g].defaultMetric,
        ag: 2,
        b: g === 'wb' ? 'boss-owl' : undefined,
        k: '2026-12-09',
        eg: g === 'wd' ? '⬛🟨⬛⬛🟩\n🟩🟩🟩🟩🟩' : undefined,
      };
      const token = encodeChallenge(payload);
      expect(token).toMatch(/^[A-Za-z0-9\-_]+\.[0-9a-z]{6}$/);

      const decoded = decodeChallenge(token);
      expect(decoded).toEqual(payload);
    }
  });

  it('sanitizes HTML tags, control characters, pipes, and enforces 16-char max name', () => {
    const token = encodeChallenge({
      ...SAMPLE_PAYLOAD,
      n: '<b>Bé\u0007 Sóc|Siêu Nhân Đẳng Cấp</b>',
    });
    const decoded = decodeChallenge(token);
    expect(decoded).not.toBeNull();
    expect(decoded!.n).not.toContain('<');
    expect(decoded!.n).not.toContain('>');
    expect(decoded!.n).not.toContain('|');
    expect(decoded!.n).not.toContain('\u0007');
    expect(decoded!.n.length).toBeLessThanOrEqual(16);
  });

  it('rejects out-of-bounds scores, invalid games, and invalid age groups on encode', () => {
    expect(() => encodeChallenge({ ...SAMPLE_PAYLOAD, s: -1 })).toThrow();
    expect(() => encodeChallenge({ ...SAMPLE_PAYLOAD, s: 1_000_000 })).toThrow();
    expect(() => encodeChallenge({ ...SAMPLE_PAYLOAD, s: Number.NaN })).toThrow();
    expect(() =>
      encodeChallenge({ ...SAMPLE_PAYLOAD, g: 'hack' as unknown as ChallengeGame })
    ).toThrow();
    expect(() =>
      encodeChallenge({ ...SAMPLE_PAYLOAD, ag: 5 as unknown as 0 | 1 | 2 })
    ).toThrow();
  });

  it('rejects tampered payloads, altered signatures, and malformed tokens', () => {
    const token = encodeChallenge(SAMPLE_PAYLOAD);
    const [body, sig] = token.split('.');

    // Tamper 1 character in the body
    const flippedBody = (body[0] === 'A' ? 'B' : 'A') + body.slice(1);
    expect(decodeChallenge(`${flippedBody}.${sig}`)).toBeNull();

    // Tamper 1 character in the signature
    const flippedSig = (sig[0] === '0' ? '1' : '0') + sig.slice(1);
    expect(decodeChallenge(`${body}.${flippedSig}`)).toBeNull();

    // Missing signature / empty / garbage
    expect(decodeChallenge(body)).toBeNull();
    expect(decodeChallenge('')).toBeNull();
    expect(decodeChallenge(null)).toBeNull();
    expect(decodeChallenge('not.valid.token')).toBeNull();
    expect(decodeChallenge('!!!.123456')).toBeNull();
  });

  it('parses challenge tokens from URL search and hash formats', () => {
    const token = encodeChallenge(SAMPLE_PAYLOAD);

    expect(decodeChallengeFromUrl(`?c=${token}&utm_source=zalo`, '')).toEqual(SAMPLE_PAYLOAD);
    expect(decodeChallengeFromUrl('', `#c=${token}`)).toEqual(SAMPLE_PAYLOAD);
    expect(decodeChallengeFromUrl('', `#?c=${token}`)).toEqual(SAMPLE_PAYLOAD);
    expect(decodeChallengeFromUrl('', `#/play?c=${token}`)).toEqual(SAMPLE_PAYLOAD);
    expect(decodeChallengeFromUrl('?foo=bar', '#nothing')).toBeNull();
    expect(decodeChallengeFromUrl('?c=tampered.abcdef', '')).toBeNull();
  });

  it('builds valid challenge URLs and share captions', () => {
    const url = buildChallengeUrl(SAMPLE_PAYLOAD, 'https://mastervoca.vn/', 'zalo_share');
    expect(url.startsWith('https://mastervoca.vn/?c=')).toBe(true);
    expect(url).toContain('utm_source=zalo_share');

    const parsed = new URL(url);
    expect(decodeChallengeFromUrl(parsed.search, parsed.hash)).toEqual(SAMPLE_PAYLOAD);

    const caption = buildChallengeCaption(SAMPLE_PAYLOAD, url);
    expect(caption).toContain('Bé Bông');
    expect(caption).toContain('4,250');
    expect(caption).toContain('Trùm Cuối Tuần');
    expect(caption).toContain(url);
  });
});

describe('qrCanvas — offline QR matrix & canvas renderer', () => {
  function assertFinderPattern(modules: boolean[][], top: number, left: number) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const dist = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        const expectedDark = dist === 0 || dist === 1 || dist === 3;
        expect(modules[top + r][left + c]).toBe(expectedDark);
      }
    }
  }

  it('generates valid QR matrices (V2–V6) with finder patterns, timing patterns, and data modules', () => {
    const shortMatrix = generateQrMatrix('https://mastervoca.vn');
    expect(shortMatrix.version).toBe(2);
    expect(shortMatrix.size).toBe(25);

    const challengeUrl = buildChallengeUrl(SAMPLE_PAYLOAD, 'https://mastervoca.vn');
    const matrix = generateQrMatrix(challengeUrl);
    expect(matrix.version).toBeGreaterThanOrEqual(2);
    expect(matrix.version).toBeLessThanOrEqual(6);
    expect(matrix.size).toBe(17 + 4 * matrix.version);
    expect(matrix.modules.length).toBe(matrix.size);
    expect(matrix.modules[0].length).toBe(matrix.size);

    // 3 corner 7x7 finder patterns
    assertFinderPattern(matrix.modules, 0, 0);
    assertFinderPattern(matrix.modules, 0, matrix.size - 7);
    assertFinderPattern(matrix.modules, matrix.size - 7, 0);

    // Timing patterns along row 6 and col 6
    for (let i = 8; i < matrix.size - 8; i++) {
      expect(matrix.modules[6][i]).toBe(i % 2 === 0);
      expect(matrix.modules[i][6]).toBe(i % 2 === 0);
    }

    // Fixed dark module at (size - 8, 8)
    expect(matrix.modules[matrix.size - 8][8]).toBe(true);

    // Non-empty balanced dark/light modules
    const darkCount = matrix.modules.flat().filter(Boolean).length;
    expect(darkCount).toBeGreaterThan(100);
    expect(darkCount).toBeLessThan(matrix.size * matrix.size - 100);
  });

  it('draws background quiet zone and dark modules onto CanvasRenderingContext2D', () => {
    const fillRect = vi.fn();
    const save = vi.fn();
    const restore = vi.fn();
    const mockCtx = {
      fillStyle: '',
      fillRect,
      save,
      restore,
    } as unknown as CanvasRenderingContext2D;

    const matrix = drawQrToCanvas(mockCtx, 'https://mastervoca.vn/?c=test', 10, 20, 200);
    expect(save).toHaveBeenCalledTimes(1);
    expect(restore).toHaveBeenCalledTimes(1);

    // First call is full background rectangle (includes quiet zone)
    expect(fillRect).toHaveBeenNthCalledWith(1, 10, 20, 200, 200);

    // Every subsequent dark module stays strictly inside the quiet zone inset
    const cell = 200 / (matrix.size + 4);
    const minX = 10 + 2 * cell - 0.01;
    const minY = 20 + 2 * cell - 0.01;
    const darkCalls = fillRect.mock.calls.slice(1);
    expect(darkCalls.length).toBeGreaterThan(50);
    for (const [px, py] of darkCalls) {
      expect(px).toBeGreaterThanOrEqual(minX);
      expect(py).toBeGreaterThanOrEqual(minY);
    }
  });
});

describe('ChallengeLandingModal — render & interactions', () => {
  it('renders challenger info, optional Wordle grid, default nickname, and fires accept/explore callbacks', () => {
    const onAccept = vi.fn();
    const onExplore = vi.fn();
    const wordleChallenge: ChallengePayloadV1 = {
      v: 1,
      g: 'wd',
      n: 'Bé Na',
      a: '🐼',
      s: 3,
      m: '3/6 lượt',
      ag: 1,
      k: '2026-12-09',
      eg: '⬛🟨⬛⬛🟩\n🟩🟩🟩🟩🟩',
    };

    render(
      React.createElement(ChallengeLandingModal, {
        challenge: wordleChallenge,
        onAccept,
        onExplore,
      })
    );

    expect(screen.getByTestId('challenger-avatar').textContent).toBe('🐼');
    expect(screen.getByTestId('challenger-name').textContent).toBe('Bé Na');
    expect(screen.getByTestId('challenger-score').textContent).toBe('3');
    expect(screen.getByTestId('challenger-metric').textContent).toBe('3/6 lượt');
    expect(screen.getByTestId('challenge-game-badge').textContent).toContain('Đoán Từ Wordle');
    expect(screen.getByTestId('challenger-wordle-grid').textContent).toContain('🟩🟩🟩🟩🟩');

    const input = screen.getByTestId('challenge-nickname-input') as HTMLInputElement;
    expect(input.value).toBe('Bé của bạn');

    fireEvent.change(input, { target: { value: 'Bé Bin' } });
    fireEvent.click(screen.getByTestId('challenge-accept-btn'));

    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onAccept).toHaveBeenCalledWith('Bé Bin', wordleChallenge);

    fireEvent.click(screen.getByTestId('challenge-explore-btn'));
    expect(onExplore).toHaveBeenCalledTimes(1);
  });
});
