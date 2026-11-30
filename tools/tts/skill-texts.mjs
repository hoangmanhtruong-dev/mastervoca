// Xuất danh sách câu/từ cần tạo âm thanh cho trang Kỹ năng -> tools/tts/.cache/skill-texts.json
//   node tools/tts/skill-texts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SENTENCES = 200;

const server = await createServer({ configFile: false, root, logLevel: 'error', server: { middlewareMode: true, hmr: false }, resolve: { alias: { '@': path.join(root, 'src') } } });
try {
  const { VOCABULARY_TOPICS } = await server.ssrLoadModule('/src/data/vocabData.ts');
  const { LESSONS } = await server.ssrLoadModule('/src/lib/skills/content.ts');
  const { pickSentences, gapOf } = await server.ssrLoadModule('/src/lib/skills/dictation.ts');

  // Kho câu cố định cho nghe chép, điền từ, shadowing: mức B1, câu nào cũng đục được chỗ trống
  const words = VOCABULARY_TOPICS.flatMap((t) => t.words);
  const sentences = pickSentences(words, 10_000, 'skills-audio-v1', '3.5-5.0').filter((x) => gapOf(x)).slice(0, SENTENCES).map((x) => x.sentence);

  // Mọi thứ bài phát âm có thể đọc: ví dụ, cặp từ, từ/câu cần xếp nhóm
  const lesson = new Set();
  for (const l of LESSONS) {
    for (const ex of l.examples ?? []) for (const w of ex.words) lesson.add(w);
    if (l.quiz?.kind === 'pairs') for (const pair of l.quiz.pairs) for (const w of pair) lesson.add(w);
    if (l.quiz?.kind === 'classify') for (const [w] of l.quiz.words) lesson.add(w);
  }

  const out = path.join(root, 'tools/tts/.cache/skill-texts.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ sentences, lesson: [...lesson] }, null, 1));
  console.log(`${sentences.length} câu, ${lesson.size} mục phát âm -> ${path.relative(root, out)}`);
} finally {
  await server.close();
}
