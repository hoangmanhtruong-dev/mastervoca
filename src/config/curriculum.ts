import { VOCABULARY_TOPICS } from '@/data/vocabData';
import type { SeoTopic } from '@/lib/seo/catalog';
import type { CurriculumTag, LevelBand } from '@/types/vocab';

export interface CurriculumFaq {
  q: string;
  a: string;
}

export interface CurriculumHubMeta {
  slug: string;
  tag: CurriculumTag;
  band: LevelBand;
  group: 'sgk' | 'cambridge';
  badge: string;
  shortTitle: string;
  seoTitle: string;
  description: string;
  ageRange: string;
  minAge: number;
  maxAge: number;
  highlights: string[];
  faqs: CurriculumFaq[];
}

export const CURRICULUM_HUBS: CurriculumHubMeta[] = [
  {
    slug: 'tieng-anh-lop-1',
    tag: 'sgk-1',
    band: '0-3.0',
    group: 'sgk',
    badge: 'SGK Lớp 1',
    shortTitle: 'Tiếng Anh Lớp 1',
    seoTitle: 'Từ vựng Tiếng Anh Lớp 1 (SGK Global Success & Smart Start)',
    description:
      'Tổng hợp từ vựng tiếng Anh lớp 1 bám sát sách giáo khoa Global Success (Kết nối tri thức) và i-Learn Smart Start. Bé làm quen chữ cái, số đếm, màu sắc, gia đình, đồ vật quen thuộc với phát âm chuẩn Anh-Mỹ và 19 trò chơi phản xạ.',
    ageRange: '6–7 tuổi (Học sinh Lớp 1)',
    minAge: 6,
    maxAge: 7,
    highlights: [
      'Bám sát chủ điểm SGK Global Success & i-Learn Smart Start Lớp 1 (chào hỏi, màu sắc, số đếm, đồ dùng, động vật, gia đình).',
      'Mỗi từ đi kèm phiên âm IPA, nghĩa tiếng Việt ngắn gọn, câu ví dụ gần gũi và nút nghe phát âm chuẩn.',
      'Chế độ Bé học & 19 mini-game ghép hình, nghe chọn từ giúp bé mới vào lớp 1 hứng thú mà không áp lực chép phạt.',
    ],
    faqs: [
      {
        q: 'Bé mới vào lớp 1 chưa biết đọc viết tiếng Anh có học được bộ từ vựng này không?',
        a: 'Hoàn toàn được. Bộ từ vựng Tiếng Anh Lớp 1 trên MasterVoca thiết kế ưu tiên nghe – nhìn – lặp lại với hình ảnh minh họa, phiên âm chuẩn và trò chơi nhận diện âm thanh trước khi bé tập đánh vần.',
      },
      {
        q: 'Từ vựng Tiếng Anh Lớp 1 có bám sát sách Global Success và Smart Start không?',
        a: 'Có. Các chủ đề được chọn lọc bao phủ những nhóm từ cốt lõi nhất của cả hai bộ sách giáo khoa phổ biến là Global Success và i-Learn Smart Start như chào hỏi, số đếm 1–10, màu sắc, lớp học, gia đình và vật nuôi.',
      },
      {
        q: 'Mỗi ngày phụ huynh nên cho bé lớp 1 học bao nhiêu từ là hợp lý?',
        a: 'Với bé 6–7 tuổi, phụ huynh chỉ nên cho bé học 5–7 từ mới mỗi ngày trong khoảng 10–15 phút, kết hợp ôn lại các từ hôm trước bằng flashcard hoặc trò chơi nối từ để hình thành thói quen nhẹ nhàng.',
      },
    ],
  },
  {
    slug: 'tieng-anh-lop-2',
    tag: 'sgk-2',
    band: '0-3.0',
    group: 'sgk',
    badge: 'SGK Lớp 2',
    shortTitle: 'Tiếng Anh Lớp 2',
    seoTitle: 'Từ vựng Tiếng Anh Lớp 2 (SGK Global Success & Smart Start)',
    description:
      'Kho từ vựng tiếng Anh lớp 2 bám sát chương trình SGK Global Success & i-Learn Smart Start: quần áo, đồ ăn, bộ phận cơ thể, thời tiết, hoạt động hằng ngày và nơi chốn quanh em. Có phát âm chuẩn, ví dụ song ngữ và trò chơi ôn tập SRS.',
    ageRange: '7–8 tuổi (Học sinh Lớp 2)',
    minAge: 7,
    maxAge: 8,
    highlights: [
      'Mở rộng vốn từ Lớp 2 theo SGK Global Success & Smart Start: đồ ăn thức uống, trang phục, đồ chơi, phương tiện và hoạt động thường ngày.',
      'Luyện nhận diện mặt chữ và ghép câu ngắn qua ví dụ song ngữ trực quan, dễ đọc theo.',
      'Hệ thống lặp lại ngắt quãng SRS tự động nhắc ôn đúng lúc trước khi bé quên từ.',
    ],
    faqs: [
      {
        q: 'Từ vựng Tiếng Anh Lớp 2 khác gì so với Lớp 1?',
        a: 'Ở Lớp 2, bé chuyển từ nhận diện danh từ đơn lẻ sang mở rộng động từ hành động, tính từ mô tả đơn giản, đồ ăn, trang phục và các mẫu câu giao tiếp ngắn hằng ngày theo chuẩn SGK.',
      },
      {
        q: 'Làm sao giúp bé lớp 2 nhớ mặt chữ tiếng Anh mà không bị nhầm với tiếng Việt?',
        a: 'Phụ huynh hãy cho bé nghe phát âm chuẩn trước, sau đó dùng các trò chơi gõ chữ và ghép thẻ trên MasterVoca để bé liên kết âm thanh với mặt chữ tự nhiên, tránh đọc kiểu Việt hóa.',
      },
      {
        q: 'Bé có thể học miễn phí bộ từ vựng Tiếng Anh Lớp 2 trên máy tính không?',
        a: 'Có. Phụ huynh và bé có thể xem toàn bộ danh sách từ, nghe phát âm trực tiếp trên web hoặc mở ứng dụng MasterVoca miễn phí trên trình duyệt và Microsoft Store Windows.',
      },
    ],
  },
  {
    slug: 'tieng-anh-lop-3',
    tag: 'sgk-3',
    band: '3.5-5.0',
    group: 'sgk',
    badge: 'SGK Lớp 3',
    shortTitle: 'Tiếng Anh Lớp 3',
    seoTitle: 'Từ vựng Tiếng Anh Lớp 3 (SGK Global Success)',
    description:
      'Trọn bộ từ vựng tiếng Anh lớp 3 theo chương trình bắt buộc SGK Global Success: giới thiệu bản thân, trường học, môn học, sở thích, thời gian biểu, phòng trong nhà và hoạt động ngoài trời. Đầy đủ IPA, phát âm chuẩn và luyện tập tương tác.',
    ageRange: '8–9 tuổi (Học sinh Lớp 3)',
    minAge: 8,
    maxAge: 9,
    highlights: [
      'Bám sát chương trình Tiếng Anh bắt buộc Lớp 3 (SGK Global Success) từ học kỳ 1 đến học kỳ 2.',
      'Tích hợp câu ví dụ đúng ngữ cảnh giao tiếp giúp bé vận dụng tốt cả 4 kỹ năng Nghe – Nói – Đọc – Viết.',
      'Phù hợp ôn kiểm tra giữa kỳ, cuối kỳ và làm nền tảng hướng tới chứng chỉ Cambridge A1 Movers.',
    ],
    faqs: [
      {
        q: 'Tại sao Tiếng Anh Lớp 3 là cột mốc quan trọng với học sinh tiểu học?',
        a: 'Theo chương trình GDPT mới, Lớp 3 là năm đầu tiên Tiếng Anh trở thành môn học bắt buộc với hệ thống bài kiểm tra định kỳ. Nắm chắc từ vựng theo từng chủ điểm giúp bé tự tin nghe hiểu và viết câu ngay từ đầu.',
      },
      {
        q: 'Bộ từ vựng Lớp 3 trên MasterVoca có hỗ trợ luyện viết chính tả (spelling) không?',
        a: 'Có. Ngoài danh sách từ có IPA và ví dụ, khi mở app MasterVoca bé được luyện gõ từ, nghe chọn đáp án và chơi các trò phản xạ đánh vần giúp ghi nhớ chính tả chính xác.',
      },
      {
        q: 'Bé học lớp 3 mất gốc từ lớp 1–2 nên bắt đầu từ đâu?',
        a: 'Phụ huynh có thể cho bé ôn nhanh 1–2 tuần các chủ đề nền tảng Band 0–3.0 (Lớp 1–2), sau đó học song song các chủ đề Lớp 3 mỗi ngày 8–10 từ kèm ôn tập SRS.',
      },
    ],
  },
  {
    slug: 'tieng-anh-lop-4',
    tag: 'sgk-4',
    band: '3.5-5.0',
    group: 'sgk',
    badge: 'SGK Lớp 4',
    shortTitle: 'Tiếng Anh Lớp 4',
    seoTitle: 'Từ vựng Tiếng Anh Lớp 4 (SGK Global Success)',
    description:
      'Danh sách từ vựng tiếng Anh lớp 4 theo SGK Global Success: quốc gia, ngày tháng, thói quen hằng ngày, môn học, nghề nghiệp, thời tiết, địa điểm và kỳ nghỉ. Học nhanh với phiên âm IPA, ví dụ song ngữ, mẹo nhớ và 19 game tiếng Anh.',
    ageRange: '9–10 tuổi (Học sinh Lớp 4)',
    minAge: 9,
    maxAge: 10,
    highlights: [
      'Bao phủ các chủ điểm trọng tâm Lớp 4 Global Success: thời gian, lịch trình, nghề nghiệp, địa lý, thời tiết và mua sắm.',
      'Có cụm từ đi kèm (collocations), câu ví dụ thực tế và giải nghĩa dễ hiểu cho học sinh tiểu học.',
      'Tăng phản xạ đọc – gõ tiếng Anh và chuẩn bị vững vàng cho các kỳ thi IOE, Cambridge Movers/Flyers.',
    ],
    faqs: [
      {
        q: 'Học sinh Lớp 4 cần nắm khoảng bao nhiêu từ vựng tiếng Anh?',
        a: 'Trong năm học Lớp 4, học sinh thường cần thành thạo khoảng 250–350 từ và cụm từ cốt lõi xoay quanh đời sống, trường học, thời gian, thời tiết và hoạt động cuối tuần để làm tốt bài thi trên lớp.',
      },
      {
        q: 'Làm sao để bé lớp 4 không bị quên từ sau mỗi bài kiểm tra?',
        a: 'Thay vì học dồn trước ngày thi, bé nên ôn 10 phút mỗi ngày với thuật toán lặp lại ngắt quãng SRS trên MasterVoca. Những từ bé hay sai sẽ tự động xuất hiện lại thường xuyên hơn cho đến khi nhớ chắc.',
      },
      {
        q: 'Từ vựng Lớp 4 có dùng để ôn thi IOE cấp trường được không?',
        a: 'Rất phù hợp. Kho từ Lớp 4 kết hợp luyện nghe phát âm và gõ chính tả nhanh giúp bé cải thiện rõ rệt tốc độ đọc hiểu và điền từ trong các vòng thi IOE tiểu học.',
      },
    ],
  },
  {
    slug: 'tieng-anh-lop-5',
    tag: 'sgk-5',
    band: '3.5-5.0',
    group: 'sgk',
    badge: 'SGK Lớp 5',
    shortTitle: 'Tiếng Anh Lớp 5',
    seoTitle: 'Từ vựng Tiếng Anh Lớp 5 (SGK Global Success)',
    description:
      'Tổng hợp từ vựng tiếng Anh lớp 5 bám sát SGK Global Success: sức khỏe, an toàn, thiên nhiên, công nghệ, du lịch, lễ hội, cảm xúc và kỹ năng học tập. Hành trang vững chắc cho kỳ thi chuyển cấp vào lớp 6 và Cambridge A2 Flyers.',
    ageRange: '10–11 tuổi (Học sinh Lớp 5)',
    minAge: 10,
    maxAge: 11,
    highlights: [
      'Tổng hợp chủ điểm nâng cao Lớp 5 Global Success: sức khỏe, khoa học, thiên nhiên, du lịch, lễ hội và giao tiếp mở rộng.',
      'Hỗ trợ học theo gốc từ, gia đình từ và câu ví dụ song ngữ giúp bé nhớ hệ thống, sẵn sàng chuyển cấp lên THCS.',
      'Phù hợp song hành ôn thi vào lớp 6 chất lượng cao và chứng chỉ Cambridge A2 Flyers.',
    ],
    faqs: [
      {
        q: 'Bộ từ vựng Tiếng Anh Lớp 5 có đủ để chuẩn bị thi chuyển cấp vào lớp 6 không?',
        a: 'Bộ từ vựng Lớp 5 cung cấp nền tảng từ vựng học thuật và đời sống cốt lõi ở bậc cuối tiểu học. Khi kết hợp học hết các chủ đề Band 3.5–5.0 và luyện câu ví dụ, bé sẽ có vốn từ rất vững cho đề thi vào lớp 6.',
      },
      {
        q: 'Bé lớp 5 nên học từ vựng theo chủ đề hay theo danh sách A–Z?',
        a: 'Học theo chủ đề luôn hiệu quả hơn nhiều so với học theo bảng chữ cái A–Z vì não bộ ghi nhớ từ theo ngữ cảnh và mạng lưới liên kết. MasterVoca nhóm từ theo từng chủ đề gắn với câu chuyện và trò chơi.',
      },
      {
        q: 'Có thể tra cứu chi tiết từng từ để xem họ từ và mẹo nhớ không?',
        a: 'Có. Mỗi từ vựng trên trang đều liên kết trực tiếp tới trang từ điển chi tiết trên MasterVoca, nơi bé xem được phiên âm IPA, nghĩa Anh-Việt, câu ví dụ, từ liên quan và mẹo ghi nhớ.',
      },
    ],
  },
  {
    slug: 'cambridge-starters',
    tag: 'starters',
    band: '0-3.0',
    group: 'cambridge',
    badge: 'Cambridge Pre-A1',
    shortTitle: 'Cambridge Starters',
    seoTitle: 'Từ vựng Cambridge Pre-A1 Starters cho bé 5–7 tuổi',
    description:
      'Lộ trình từ vựng chuẩn Cambridge Pre-A1 Starters cho bé 5–7 tuổi: động vật, màu sắc, gia đình, cơ thể, đồ ăn, nhà cửa, trường học và đồ chơi. Có phát âm chuẩn, hình ảnh trực quan và 19 trò chơi luyện phản xạ thi 15 khiên.',
    ageRange: '5–7 tuổi (Chuẩn Pre-A1 Starters)',
    minAge: 5,
    maxAge: 7,
    highlights: [
      'Bao phủ nhóm chủ đề cốt lõi trong danh sách từ vựng chính thức của kỳ thi Cambridge Pre-A1 Starters.',
      'Luyện nghe – nhận diện hình ảnh và đánh vần các từ ngắn đúng chuẩn định dạng đề thi Listening & Reading/Writing Starters.',
      'Thiết kế thân thiện với trẻ 5–7 tuổi: học qua trò chơi, tích sao và nghe phát âm chuẩn không gây áp lực thi cử.',
    ],
    faqs: [
      {
        q: 'Kỳ thi Cambridge Pre-A1 Starters yêu cầu khoảng bao nhiêu từ vựng?',
        a: 'Danh sách từ vựng chính thức của Cambridge Pre-A1 Starters có khoảng 350–400 từ cơ bản thuộc các chủ đề quen thuộc như gia đình, động vật, màu sắc, thức ăn, lớp học và cơ thể. Nắm chắc nhóm từ này giúp bé tự tin đạt 13–15 khiên.',
      },
      {
        q: 'Bé 5–6 tuổi chưa biết đọc tiếng Việt thành thạo có luyện Starters được không?',
        a: 'Được. Giai đoạn đầu phụ huynh cho bé nghe phát âm và chơi trò chọn hình theo âm thanh để làm quen ngữ âm và nghĩa từ; khi bé vào lớp 1 sẽ kết hợp tập đánh vần và ghép chữ.',
      },
      {
        q: 'Luyện từ vựng Starters trên MasterVoca giúp ích gì cho phần thi Speaking & Listening?',
        a: 'Bé được nghe giọng đọc chuẩn và nhắc lại hằng ngày theo từng chủ đề tranh quen thuộc của đề Starters (phòng khách, công viên, nông trại, lớp học), nhờ đó phản xạ nghe và trả lời giám khảo tự nhiên hơn.',
      },
    ],
  },
  {
    slug: 'cambridge-movers',
    tag: 'movers',
    band: '3.5-5.0',
    group: 'cambridge',
    badge: 'Cambridge A1',
    shortTitle: 'Cambridge Movers',
    seoTitle: 'Từ vựng Cambridge A1 Movers cho học sinh 7–9 tuổi',
    description:
      'Kho từ vựng luyện thi Cambridge A1 Movers cho học sinh 7–9 tuổi theo đúng khung CEFR A1: sức khỏe, thời tiết, địa điểm trong thành phố, thói quen hằng ngày, động vật hoang dã, tính từ miêu tả và động từ thông dụng.',
    ageRange: '7–9 tuổi (Chuẩn A1 Movers)',
    minAge: 7,
    maxAge: 9,
    highlights: [
      'Bám sát nhóm chủ đề mở rộng từ Starters lên A1 Movers: sức khỏe, thời tiết, thế giới quanh ta, công việc và giải trí.',
      'Chú trọng động từ, tính từ miêu tả và câu ví dụ ngắn giúp bé làm tốt phần đọc điền từ và kể chuyện theo tranh.',
      'Kết hợp luyện chính tả, nghe phản xạ và ôn tập ngắt quãng SRS để chinh phục 15 khiên Movers.',
    ],
    faqs: [
      {
        q: 'Cambridge A1 Movers khó hơn Pre-A1 Starters ở điểm nào về từ vựng?',
        a: 'Ngoài toàn bộ vốn từ Starters, cấp độ A1 Movers bổ sung thêm khoảng 300–400 từ mới gồm nhiều tính từ so sánh, động từ ở thì quá khứ đơn giản, từ chỉ sức khỏe, thời tiết và địa điểm công cộng.',
      },
      {
        q: 'Học sinh lớp 3–4 cần ôn bao lâu để thi đạt điểm cao Cambridge Movers?',
        a: 'Nếu bé đã có nền tảng Starters, việc duy trì học 10–15 phút mỗi ngày với 8–10 từ mới và ôn SRS trong khoảng 3–4 tháng sẽ giúp bé nắm vững toàn bộ vốn từ Movers một cách nhẹ nhàng.',
      },
      {
        q: 'Phụ huynh có thể theo dõi những từ bé hay nhầm khi ôn Movers không?',
        a: 'Có. Trong ứng dụng MasterVoca, các từ bé chọn sai hoặc gõ nhầm chính tả được tự động đưa vào sổ ôn tập và nhắc lại qua các mini-game cho đến khi bé thành thạo.',
      },
    ],
  },
  {
    slug: 'cambridge-flyers',
    tag: 'flyers',
    band: '3.5-5.0',
    group: 'cambridge',
    badge: 'Cambridge A2',
    shortTitle: 'Cambridge Flyers',
    seoTitle: 'Từ vựng Cambridge A2 Flyers cho học sinh 9–11 tuổi',
    description:
      'Tổng hợp từ vựng Cambridge A2 Flyers cho học sinh 9–11 tuổi (tương đương CEFR A2): khoa học, không gian, nghề nghiệp, môi trường, vật liệu, du lịch, lễ hội và diễn đạt cảm xúc. Có IPA, ví dụ song ngữ và trò chơi ôn tập.',
    ageRange: '9–11 tuổi (Chuẩn A2 Flyers)',
    minAge: 9,
    maxAge: 11,
    highlights: [
      'Phủ rộng các chủ điểm học thuật và đời sống của Cambridge A2 Flyers: môi trường, vũ trụ, nghề nghiệp, vật liệu, công nghệ và du lịch.',
      'Giúp học sinh 9–11 tuổi nắm vững từ loại, cụm từ và câu ví dụ để tự tin ở bài thi Đọc – Viết đoạn văn ngắn.',
      'Bước đệm hoàn hảo từ tiểu học lên chứng chỉ Cambridge KET (A2 Key) và kỳ thi vào lớp 6 chất lượng cao.',
    ],
    faqs: [
      {
        q: 'Trình độ từ vựng Cambridge A2 Flyers tương đương cấp độ nào?',
        a: 'Cambridge Flyers là cấp độ cao nhất trong bộ 3 chứng chỉ YLE cho thiếu nhi, tương đương bậc A2 theo khung tham chiếu châu Âu (CEFR), với tổng vốn từ tích lũy khoảng 1.000–1.200 từ (bao gồm Starters & Movers).',
      },
      {
        q: 'Làm sao giúp bé 9–11 tuổi nhớ tốt các từ dài và khó viết ở cấp độ Flyers?',
        a: 'Bé nên kết hợp nghe phát âm theo âm tiết, xem phân tích gốc từ/gia đình từ trên trang từ điển MasterVoca và luyện gõ từ qua các trò chơi phản xạ tốc độ để khắc sâu chính tả.',
      },
      {
        q: 'Học xong từ vựng Flyers có cần học lại SGK Lớp 5 không?',
        a: 'Từ vựng Cambridge A2 Flyers có độ phủ rộng hơn và bao trùm phần lớn nội dung SGK Tiếng Anh Lớp 5. Học song song giúp bé vừa đạt điểm cao trên trường vừa sở hữu chứng chỉ quốc tế uy tín.',
      },
    ],
  },
];

const CURRICULUM_HUB_BY_SLUG = new Map<string, CurriculumHubMeta>(
  CURRICULUM_HUBS.map((hub) => [hub.slug, hub] as const),
);

export function getCurriculumHubBySlug(
  slug: string,
): CurriculumHubMeta | undefined {
  return CURRICULUM_HUB_BY_SLUG.get(slug.trim().toLowerCase());
}

let cachedTopicCurriculumMap: Map<string, CurriculumTag[]> | null = null;

/**
 * Maps topicId -> CurriculumTag[] directly from VOCABULARY_TOPICS
 * so SEO pages can filter by curriculum without modifying src/lib/seo/catalog.ts.
 */
export function getTopicCurriculumMap(): Map<string, CurriculumTag[]> {
  if (!cachedTopicCurriculumMap) {
    cachedTopicCurriculumMap = new Map<string, CurriculumTag[]>();
    for (const topic of VOCABULARY_TOPICS) {
      if (topic.curriculum && topic.curriculum.length > 0) {
        cachedTopicCurriculumMap.set(topic.id, topic.curriculum);
      }
    }
  }
  return cachedTopicCurriculumMap;
}

export function getTopicsForCurriculumHub(
  allTopics: readonly SeoTopic[],
  hub: CurriculumHubMeta,
): { topics: SeoTopic[]; isFallback: boolean } {
  const curriculumMap = getTopicCurriculumMap();
  const tagged = allTopics.filter((topic) =>
    curriculumMap.get(topic.id)?.includes(hub.tag),
  );

  if (tagged.length > 0) {
    return { topics: tagged, isFallback: false };
  }

  return {
    topics: allTopics.filter((topic) => topic.band === hub.band),
    isFallback: true,
  };
}
