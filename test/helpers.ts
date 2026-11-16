import { Topic, UserStats, VocabWord } from '@/types/vocab';

export const makeWord = (id: string, word = id, extra: Partial<VocabWord> = {}): VocabWord => ({
  id,
  word,
  ipa: `/${word}/`,
  vietnamese: `nghĩa ${word}`,
  partOfSpeech: 'noun',
  example: `This is ${word}.`,
  exampleVi: `Đây là ${word}.`,
  band: '0-3.0',
  topicId: 't1',
  topicName: 'T1',
  ...extra,
});

export const makeTopic = (id: string, band: Topic['band'], words: VocabWord[] = []): Topic => ({
  id,
  band,
  title: id,
  titleVi: id,
  description: '',
  icon: 'Users',
  words,
});

export const emptyStats = (extra: Partial<UserStats> = {}): UserStats => ({
  xp: 0,
  streak: 1,
  lastActiveDate: '2026-03-10',
  completedWordIds: [],
  mistypedWordIds: [],
  highestCombo: 0,
  soundEnabled: true,
  ...extra,
});
