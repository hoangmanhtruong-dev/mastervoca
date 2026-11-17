// Tạo thẻ việc cho agy kiểm duyệt một lô chủ đề của bộ luyện thi.
//   node tools/data/review-card.mjs <exam> <đợt> <số thẻ> <slug1,slug2,...>
//   ví dụ: node tools/data/review-card.mjs toeic 02 081 correspondence,meetings-1,meetings-2
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createJiti } from 'jiti';
import { ROOT } from './lib.mjs';

const [exam, batch, cardNo, slugArg] = process.argv.slice(2);
if (!exam || !batch || !cardNo || !slugArg) {
  console.error('Cách dùng: node tools/data/review-card.mjs <exam> <đợt> <số thẻ> <slug1,slug2,...>');
  process.exit(1);
}
const slugs = slugArg.split(',');
const jiti = createJiti(import.meta.url, { alias: { '@': join(ROOT, 'src') } });
const { EXAM_TOPICS } = await jiti.import(join(ROOT, 'src', 'data', 'exam', 'index.ts'));
const topics = slugs.map((s) => {
  const t = EXAM_TOPICS.find((x) => x.id === `exam-${exam}-${s}`);
  if (!t) throw new Error(`Không có chủ đề exam-${exam}-${s}`);
  return t;
});
const total = topics.reduce((n, t) => n + t.words.length, 0);
const EXAM = { toeic: 'TOEIC (công sở, kinh doanh, đời sống)', ielts: 'IELTS (học thuật)', vstep: 'VSTEP (B1–C1, đời sống và học thuật)', it: 'Công nghệ thông tin (từ vựng chuyên ngành IT)', email: 'Email công việc (từ và mẫu câu viết email)', finance: 'Tài chính (ngân hàng, kế toán, đầu tư, thuế)' }[exam];
const file = `docs/reviews/${exam}-${batch}.md`;

const card = `---
files:
  - ${file}
model: gemini-3.8-flash-high
---
# Kiểm duyệt bộ từ ${exam.toUpperCase()}, đợt ${batch} (${total} từ)

## Bối cảnh
MasterVoca là app học từ vựng tiếng Anh cho người Việt (2–20 tuổi và phụ huynh). Claude đã soạn bộ luyện thi ${EXAM} trong \`src/data/exam/${exam}.ts\`. Bạn là người kiểm duyệt nội dung: chỉ ĐỌC dữ liệu và VIẾT báo cáo, KHÔNG sửa file dữ liệu.

Mỗi phần tử trong \`lines\` có 8 phần, ngăn bởi \`|\`:
\`word | ipa | loại từ | nghĩa tiếng Việt | cụm từ (collocation) | câu ví dụ | dịch câu ví dụ | định nghĩa tiếng Anh\`

## Việc cần làm
Đọc ${topics.length} chủ đề: ${slugs.map((s) => `\`${s}\``).join(', ')} (${total} từ). Với TỪNG từ, kiểm:
1. **Nghĩa tiếng Việt** đúng, tự nhiên, đúng nghĩa thường gặp trong ngữ cảnh ${exam.toUpperCase()}.
2. **Loại từ** khớp cách dùng trong câu ví dụ.
3. **IPA**: app theo quy ước phiên âm UK của Cambridge Dictionary, CÓ ghi âm r nối cuối từ (ví dụ \`/ˈsteɪ.plər/\`, \`/drɔːr/\`) và dùng \`əʊ\`. KHÔNG báo lỗi về các điểm này. Chỉ báo IPA khi CHẮC CHẮN sai âm hoặc sai trọng âm theo Cambridge Dictionary; nếu chỉ đoán theo trí nhớ thì KHÔNG báo.
4. **Cụm từ** là cụm tự nhiên người bản xứ hay dùng.
5. **Câu ví dụ** đúng ngữ pháp, tự nhiên, có chứa từ (hoặc dạng biến đổi), phù hợp mọi lứa tuổi.
6. **Bản dịch** sát nghĩa câu ví dụ, tiếng Việt tự nhiên.
7. **Định nghĩa tiếng Anh** đúng, dễ hiểu.

Trước khi báo một lỗi, chép NGUYÊN VĂN phần bị lỗi vào cột "Hiện tại". Nếu không chép được nguyên văn từ file thì không báo.

Ghi kết quả vào \`${file}\` theo đúng mẫu:

\`\`\`
# Kiểm duyệt ${exam.toUpperCase()} đợt ${batch}

Tổng: ${total} từ · Đạt: N · Cần sửa: M

## Cần sửa
| Chủ đề | Từ | Phần | Hiện tại (nguyên văn) | Vấn đề | Đề xuất (viết sẵn nội dung thay thế) |
|---|---|---|---|---|---|

## Đạt
${slugs.map((s) => `${s}: ...`).join('\n')}
\`\`\`

Chỉ báo lỗi THẬT (sai nghĩa, sai IPA, câu không tự nhiên, dịch sai, nội dung không phù hợp trẻ em). Không báo góp ý văn phong. Nếu không chắc, ghi "Không chắc" trong cột Vấn đề.

## Ràng buộc riêng của thẻ này
- Không sửa \`src/data/exam/${exam}.ts\` hay bất kỳ file nào khác, chỉ tạo \`${file}\`.
- Không chạy lệnh shell.

## Tiêu chí xong
- File \`${file}\` có đủ ${total} từ (mỗi từ nằm ở "Cần sửa" hoặc "Đạt").
`;
const out = join(ROOT, 'docs', 'tasks', `${cardNo}-review-${exam}-${batch}.md`);
writeFileSync(out, card, 'utf8');
console.log(`Đã tạo ${out} (${topics.length} chủ đề, ${total} từ)`);
