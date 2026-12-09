// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { RootTreeEntry, VocabWord, WordEnrichment } from '@/types/vocab';
import { clearVocabLoaderCache } from '@/lib/learning/vocabLoader';
import { MemoryStrengthBar } from '@/components/study/MemoryStrengthBar';
import { SrsDistributionChart } from '@/components/study/SrsDistributionChart';
import { WordWebModal } from '@/components/study/WordWebModal';
import { SentenceBuilder } from '@/components/study/SentenceBuilder';
import { RootTreeExplorer } from '@/components/study/RootTreeExplorer';
import { ReverseRecallArena } from '@/components/study/ReverseRecallArena';
import { soundService } from '@/services/soundService';
import { StorageService } from '@/services/storageService';
import { emptyStats, makeWord } from './helpers';

vi.mock('@/services/soundService', () => ({
  soundService: {
    speakWord: vi.fn(),
    playErrorSound: vi.fn(),
    setSoundEnabled: vi.fn(),
  },
}));

const TODAY = '2026-03-10';

const SAMPLE_WORDS: VocabWord[] = [
  makeWord('w-tele', 'telephone', {
    vietnamese: 'điện thoại',
    ipa: '/ˈtel.ɪ.foʊn/',
    example: 'I call my mom on the telephone.',
    exampleVi: 'Tôi gọi cho mẹ bằng điện thoại.',
    topicId: 'tech',
    topicName: 'Công nghệ',
    band: '0-3.0',
  }),
  makeWord('w-tv', 'television', {
    vietnamese: 'ti vi',
    ipa: '/ˈtel.ɪ.vɪʒ.ən/',
    example: 'We watch television at night.',
    exampleVi: 'Chúng tôi xem ti vi vào buổi tối.',
    topicId: 'tech',
    topicName: 'Công nghệ',
    band: '0-3.0',
  }),
  makeWord('w-port', 'airport', {
    vietnamese: 'sân bay',
    ipa: '/ˈeə.pɔːrt/',
    example: 'The plane lands at the airport.',
    exampleVi: 'Máy bay hạ cánh ở sân bay.',
    topicId: 'travel',
    topicName: 'Du lịch',
    band: '0-3.0',
  }),
  makeWord('w-happy', 'happy', {
    vietnamese: 'vui vẻ',
    ipa: '/ˈhæp.i/',
    example: 'She is very happy today.',
    exampleVi: 'Hôm nay cô ấy rất vui vẻ.',
    topicId: 'feelings',
    topicName: 'Cảm xúc',
    band: '0-3.0',
  }),
  makeWord('w-sad', 'sad', {
    vietnamese: 'buồn bã',
    ipa: '/sæd/',
    example: 'He feels sad when it rains.',
    exampleVi: 'Cậu ấy thấy buồn khi trời mưa.',
    topicId: 'feelings',
    topicName: 'Cảm xúc',
    band: '0-3.0',
  }),
];

const MOCK_ENRICHMENT: Record<string, WordEnrichment> = {
  'w-tele': {
    wordId: 'w-tele',
    visualCue: { emoji: '☎️', palette: 'blue' },
    sentenceBuilder: {
      sentence: 'I call mom on the telephone.',
      vi: 'Tôi gọi cho mẹ bằng điện thoại.',
      chunks: ['I', 'call', 'mom', 'on', 'the', 'telephone'],
      distractorChunks: ['banana'],
    },
    wordWeb: {
      synonyms: ['phone'],
      antonyms: ['w-sad'],
      wordFamily: [{ word: 'telephonic', pos: 'adjective', vi: 'thuộc điện thoại' }],
      collocations: ['answer the telephone'],
      relatedIds: ['w-tv', 'w-port'],
    },
    mnemonic: {
      soundBridge: 'Te-le-phôn nghe như "tê lê phôn" — gọi điện thoại từ xa.',
      visualStory: '☎️ Hình ảnh chiếc điện thoại reo vang khắp nhà.',
    },
    etymology: {
      root: 'tele',
      origin: 'Greek',
      rootMeaning: 'xa',
      breakdown: 'tele (xa) + phone (âm thanh) → điện thoại',
    },
  },
  'w-tv': {
    wordId: 'w-tv',
    visualCue: { emoji: '📺', palette: 'indigo' },
    sentenceBuilder: {
      sentence: 'We watch television at night.',
      vi: 'Chúng tôi xem ti vi vào buổi tối.',
      chunks: ['We', 'watch', 'television', 'at', 'night'],
      distractorChunks: ['apple'],
    },
    wordWeb: {
      relatedIds: ['w-tele'],
    },
    mnemonic: {
      soundBridge: 'Te-le-vi-sần → nhìn thấy hình ảnh từ xa trên màn hình.',
      visualStory: '📺 Cả nhà quây quần xem ti vi.',
    },
    etymology: {
      root: 'tele',
      origin: 'Greek',
      rootMeaning: 'xa',
      breakdown: 'tele (xa) + vision (tầm nhìn) → truyền hình / ti vi',
    },
  },
  'w-port': {
    wordId: 'w-port',
    visualCue: { emoji: '✈️', palette: 'sky' },
    sentenceBuilder: {
      sentence: 'The plane lands at the airport.',
      vi: 'Máy bay hạ cánh ở sân bay.',
      chunks: ['The', 'plane', 'lands', 'at', 'the', 'airport'],
    },
    wordWeb: {
      relatedIds: ['w-tele'],
    },
    mnemonic: {
      soundBridge: 'E-pót → cảng (port) trên không (air) là sân bay.',
      visualStory: '✈️ Máy bay cất cánh ở sân bay rộng lớn.',
    },
    etymology: {
      root: 'port',
      origin: 'Latin',
      rootMeaning: 'cảng, vận chuyển',
      breakdown: 'air (không khí) + port (cảng) → sân bay',
    },
  },
};

const MOCK_ROOTS: RootTreeEntry[] = [
  {
    id: 'tele',
    root: 'tele',
    origin: 'Greek',
    meaningVi: 'xa, từ xa',
    description: 'Gốc Hy Lạp "tele" mang nghĩa khoảng cách xa, dùng trong các thiết bị truyền tin.',
    wordIds: ['w-tele', 'w-tv'],
  },
  {
    id: 'port',
    root: 'port',
    origin: 'Latin',
    meaningVi: 'mang, vận chuyển, cảng',
    description: 'Gốc Latin "port" nói về di chuyển, chuyên chở người và hàng hóa.',
    wordIds: ['w-port'],
  },
  {
    id: 'hap',
    root: 'hap',
    origin: 'Old English',
    meaningVi: 'may mắn, niềm vui',
    description: 'Gốc tiếng Anh cổ "hap" gắn với sự may mắn và hạnh phúc.',
    wordIds: ['w-happy'],
  },
];

beforeEach(() => {
  localStorage.clear();
  clearVocabLoaderCache();
  vi.clearAllMocks();

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('enrichment-band-0.json') || url.includes('enrichment-band-35.json')) {
        return { ok: true, status: 200, json: async () => MOCK_ENRICHMENT } as Response;
      }
      if (url.includes('roots-index.json')) {
        return { ok: true, status: 200, json: async () => MOCK_ROOTS } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('1. MemoryStrengthBar', () => {
  it('hiển thị đúng 3 ngưỡng màu Đỏ (<0.6), Vàng (0.6–0.8), Xanh lá (>=0.8) và chế độ compact', () => {
    const { rerender } = render(<MemoryStrengthBar retentionScore={0.42} />);
    expect(screen.getByTestId('memory-strength-bar').dataset.tone).toBe('forgot');
    expect(screen.getByText('Sắp quên / Quên')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('42');

    rerender(<MemoryStrengthBar retentionScore={0.72} />);
    expect(screen.getByTestId('memory-strength-bar').dataset.tone).toBe('fading');
    expect(screen.getByText('Đang nhớ')).toBeTruthy();

    rerender(<MemoryStrengthBar retentionScore={0.91} />);
    expect(screen.getByTestId('memory-strength-bar').dataset.tone).toBe('strong');
    expect(screen.getByText('Nhớ sâu')).toBeTruthy();

    rerender(
      <MemoryStrengthBar
        compact
        today={TODAY}
        srsEntry={{ box: 4, due: '2026-03-24', last: TODAY, seen: 5, wrong: 0 }}
      />
    );
    expect(screen.getByTestId('memory-strength-bar').dataset.tone).toBe('strong');
    expect(screen.getByText(/Nhớ sâu/)).toBeTruthy();
  });
});

describe('2. SrsDistributionChart', () => {
  it('phân bổ đúng 4 cột SRS và gọi onSelectBucket khi bấm vào từng cột', () => {
    const onSelectBucket = vi.fn();
    const stats = emptyStats({
      srs: {
        'w-tele': { box: 1, due: TODAY, last: TODAY, seen: 1, wrong: 0 },
        'w-tv': { box: 2, due: '2026-03-13', last: TODAY, seen: 2, wrong: 0 },
        'w-port': { box: 4, due: '2026-03-24', last: TODAY, seen: 6, wrong: 0 },
      },
    });

    render(
      <SrsDistributionChart
        words={SAMPLE_WORDS}
        stats={stats}
        today={TODAY}
        onSelectBucket={onSelectBucket}
      />
    );

    expect(screen.getByTestId('srs-bucket-unseen').textContent).toContain('2');
    expect(screen.getByTestId('srs-bucket-new').textContent).toContain('1');
    expect(screen.getByTestId('srs-bucket-learning').textContent).toContain('1');
    expect(screen.getByTestId('srs-bucket-mastered').textContent).toContain('1');

    fireEvent.click(screen.getByTestId('srs-bucket-learning'));
    fireEvent.click(screen.getByTestId('srs-bucket-mastered'));

    expect(onSelectBucket).toHaveBeenNthCalledWith(1, 'learning');
    expect(onSelectBucket).toHaveBeenNthCalledWith(2, 'mastered');
  });
});

describe('3. WordWebModal', () => {
  it('vẽ sơ đồ SVG vệ tinh, bấm node phát âm + hiện nghĩa nhanh và cho phép Đặt làm tâm', async () => {
    const onClose = vi.fn();
    const onSelectWord = vi.fn();

    render(
      <WordWebModal
        word={SAMPLE_WORDS[0]}
        allWords={SAMPLE_WORDS}
        onClose={onClose}
        onSelectWord={onSelectWord}
      />
    );

    const tvNode = await waitFor(() => screen.getByTestId('word-web-node-television'));
    fireEvent.click(tvNode);

    expect(soundService.speakWord).toHaveBeenCalledWith('television');
    expect(screen.getByTestId('word-web-detail-card').textContent).toContain('ti vi');

    fireEvent.click(screen.getByTestId('word-web-make-center'));
    expect(onSelectWord).toHaveBeenCalledWith(SAMPLE_WORDS[1]);
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toContain('television');
  });
});

describe('4. SentenceBuilder', () => {
  it('hỗ trợ bật/tắt mảnh nhiễu, kiểm tra sai/đúng, đọc câu khi đúng và gọi callback hoàn thành', async () => {
    const onWordResult = vi.fn();
    const onComplete = vi.fn();
    const onClose = vi.fn();

    render(
      <SentenceBuilder
        words={[SAMPLE_WORDS[0]]}
        onWordResult={onWordResult}
        onComplete={onComplete}
        onClose={onClose}
      />
    );

    // Chờ enrichment tải xong để nút mảnh nhiễu xuất hiện
    const distractorToggle = await waitFor(() =>
      screen.getByTestId('sentence-builder-distractor-toggle')
    );
    expect(distractorToggle.textContent).toContain('Tắt');

    fireEvent.click(distractorToggle);
    expect(distractorToggle.textContent).toContain('Bật');
    expect(screen.getByRole('button', { name: 'banana' })).toBeTruthy();

    // Tắt lại mảnh nhiễu để ghép câu chuẩn
    fireEvent.click(distractorToggle);
    expect(screen.queryByRole('button', { name: 'banana' })).toBeNull();

    // Thử ghép sai trước (chọn 1 mảnh cuối)
    fireEvent.click(screen.getByRole('button', { name: 'telephone' }));
    fireEvent.click(screen.getByTestId('sentence-builder-check'));
    expect(screen.getByTestId('tray-chip-0').dataset.chipStatus).toBe('wrong');
    expect(soundService.playErrorSound).toHaveBeenCalledTimes(1);
    expect(onWordResult).toHaveBeenCalledWith('w-tele', false);

    // Xếp lại đúng thứ tự: I call mom on the telephone
    fireEvent.click(screen.getByRole('button', { name: 'Xếp lại' }));
    for (const chunk of ['I', 'call', 'mom', 'on', 'the', 'telephone']) {
      fireEvent.click(screen.getByRole('button', { name: chunk }));
    }

    fireEvent.click(screen.getByTestId('sentence-builder-check'));
    expect(screen.getByTestId('tray-chip-0').dataset.chipStatus).toBe('correct');
    expect(soundService.speakWord).toHaveBeenCalledWith('I call mom on the telephone.');

    fireEvent.click(screen.getByTestId('sentence-builder-next'));
    expect(onComplete).toHaveBeenCalledWith({ correct: 0, total: 1 });
    expect(screen.getByTestId('sentence-builder-summary')).toBeTruthy();
  });
});

describe('5. RootTreeExplorer', () => {
  it('lọc gốc từ theo nguồn gốc & từ khóa, hiển thị cây rễ–thân–cành và gọi onPracticeWords', async () => {
    const onPracticeWords = vi.fn();
    const stats = emptyStats({ completedWordIds: ['w-tele'] });

    render(
      <RootTreeExplorer
        allWords={SAMPLE_WORDS}
        stats={stats}
        onPracticeWords={onPracticeWords}
      />
    );

    await waitFor(() => expect(screen.getByTestId('root-item-tele')).toBeTruthy());

    // Lọc nguồn gốc Latin -> chỉ còn port
    fireEvent.click(screen.getByTestId('root-origin-Latin'));
    expect(screen.queryByTestId('root-item-tele')).toBeNull();
    expect(screen.getByTestId('root-item-port')).toBeTruthy();
    expect(screen.getByTestId('root-branch-word-w-port').textContent).toContain('airport');

    // Quay về Tất cả và tìm theo từ khóa "tele"
    fireEvent.click(screen.getByTestId('root-origin-all'));
    fireEvent.change(screen.getByTestId('root-search-input'), { target: { value: 'tele' } });
    fireEvent.click(screen.getByTestId('root-item-tele'));

    const teleBranch = screen.getByTestId('root-branch-word-w-tele');
    const tvBranch = screen.getByTestId('root-branch-word-w-tv');
    expect(teleBranch.textContent).toContain('Đã thuộc');
    expect(tvBranch.textContent).toContain('Chưa học');
    expect(teleBranch.textContent).toContain('tele (xa) + phone');

    fireEvent.click(screen.getByTestId('root-practice-btn'));
    expect(onPracticeWords).toHaveBeenCalledWith(
      [SAMPLE_WORDS[0], SAMPLE_WORDS[1]],
      'Gốc từ: tele'
    );
  });
});

describe('6. ReverseRecallArena', () => {
  it('ẩn hoàn toàn từ tiếng Anh khi truy hồi, cho mở gợi ý cầu âm thanh và ghi SRS 3 mức', async () => {
    const onStatsUpdate = vi.fn();
    const onClose = vi.fn();
    const recordSpy = vi.spyOn(StorageService, 'recordBossWordOutcome');

    render(
      <ReverseRecallArena
        words={[SAMPLE_WORDS[0]]}
        stats={emptyStats()}
        onStatsUpdate={onStatsUpdate}
        onClose={onClose}
      />
    );

    // Chờ enrichment để hiện emoji ☎️
    await waitFor(() =>
      expect(screen.getByTestId('reverse-recall-emoji').textContent).toContain('☎️')
    );

    // Từ tiếng Anh phải bị ẩn hoàn toàn trong câu cloze & màn hình truy hồi
    expect(screen.getByTestId('reverse-recall-meaning').textContent).toContain('điện thoại');
    expect(screen.getByTestId('reverse-recall-cloze').textContent).toContain('___');
    expect(screen.getByTestId('reverse-recall-cloze').textContent).not.toMatch(/telephone/i);

    // Mở gợi ý cầu âm thanh
    fireEvent.click(screen.getByTestId('reverse-recall-hint-toggle'));
    expect(screen.getByTestId('reverse-recall-hint-box').textContent).toContain('tê lê phôn');

    // Gõ từ tiếng Anh và kiểm tra
    fireEvent.change(screen.getByTestId('reverse-recall-input'), {
      target: { value: 'telephone' },
    });
    fireEvent.click(screen.getByTestId('reverse-recall-submit'));

    expect(screen.getByTestId('reverse-recall-result').textContent).toContain('Truy hồi chính xác!');
    expect(soundService.speakWord).toHaveBeenCalledWith('telephone');

    // Chọn mức tự tin "Nhớ ngay" -> ghi SRS với grade 'self'
    fireEvent.click(screen.getByTestId('rate-self'));
    expect(recordSpy).toHaveBeenCalledWith('w-tele', 'self');
    expect(onStatsUpdate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('reverse-recall-summary')).toBeTruthy();

    recordSpy.mockRestore();
  });
});
