export type PhonicsWord = {
  id: string;
  word: string;
  phonemes: string[];
  meaningVi: string;
  emoji: string;
  rime: string;
};

export type PhonicsDeck = {
  id: string;
  title: string;
  subtitle: string;
  focus: string;
  words: PhonicsWord[];
};

const w = (word: string, phonemes: string[], meaningVi: string, emoji: string, rime: string): PhonicsWord => ({
  id: `ph-${word}`,
  word,
  phonemes,
  meaningVi,
  emoji,
  rime,
});

export const PHONICS_DECKS: PhonicsDeck[] = [
  {
    id: 'at',
    title: '-at',
    subtitle: 'Họ vần -at',
    focus: 'at',
    words: [
      w('cat', ['c', 'a', 't'], 'con mèo', '🐱', 'at'),
      w('hat', ['h', 'a', 't'], 'cái mũ', '🎩', 'at'),
      w('bat', ['b', 'a', 't'], 'con dơi', '🦇', 'at'),
      w('mat', ['m', 'a', 't'], 'tấm thảm', '🧺', 'at'),
      w('rat', ['r', 'a', 't'], 'con chuột', '🐀', 'at'),
    ],
  },
  {
    id: 'an',
    title: '-an',
    subtitle: 'Họ vần -an',
    focus: 'an',
    words: [
      w('can', ['c', 'a', 'n'], 'cái lon', '🥫', 'an'),
      w('fan', ['f', 'a', 'n'], 'cái quạt', '🪭', 'an'),
      w('man', ['m', 'a', 'n'], 'người đàn ông', '👨', 'an'),
      w('pan', ['p', 'a', 'n'], 'cái chảo', '🍳', 'an'),
      w('van', ['v', 'a', 'n'], 'xe tải nhỏ', '🚐', 'an'),
    ],
  },
  {
    id: 'ig-op',
    title: '-ig/-op',
    subtitle: 'Họ vần -ig và -op',
    focus: 'ig / op',
    words: [
      w('big', ['b', 'i', 'g'], 'to', '🐘', 'ig'),
      w('pig', ['p', 'i', 'g'], 'con lợn', '🐷', 'ig'),
      w('dig', ['d', 'i', 'g'], 'đào', '⛏️', 'ig'),
      w('hop', ['h', 'o', 'p'], 'nhảy lò cò', '🐰', 'op'),
      w('top', ['t', 'o', 'p'], 'đỉnh, trên cùng', '🔝', 'op'),
    ],
  },
  {
    id: 'un-ug',
    title: '-un/-ug',
    subtitle: 'Họ vần -un và -ug',
    focus: 'un / ug',
    words: [
      w('sun', ['s', 'u', 'n'], 'mặt trời', '☀️', 'un'),
      w('run', ['r', 'u', 'n'], 'chạy', '🏃', 'un'),
      w('fun', ['f', 'u', 'n'], 'vui', '🎉', 'un'),
      w('bug', ['b', 'u', 'g'], 'con bọ', '🐛', 'ug'),
      w('hug', ['h', 'u', 'g'], 'ôm', '🤗', 'ug'),
    ],
  },
  {
    id: 'digraphs',
    title: 'sh/ch/th',
    subtitle: 'Cặp chữ sh, ch, th',
    focus: 'sh / ch / th',
    words: [
      w('ship', ['sh', 'i', 'p'], 'con tàu', '🚢', 'ip'),
      w('fish', ['f', 'i', 'sh'], 'con cá', '🐟', 'ish'),
      w('chair', ['ch', 'air'], 'cái ghế', '🪑', 'air'),
      w('cheese', ['ch', 'ee', 's', 'e'], 'phô mai', '🧀', 'eese'),
      w('three', ['th', 'r', 'ee'], 'số ba', '3️⃣', 'ee'),
    ],
  },
];

export function blendPhonemes(phonemes: readonly string[]): string {
  return phonemes.join('');
}
