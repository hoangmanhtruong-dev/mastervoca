import type { LearningGoal } from '@/lib/learning/roadmap';
import type { ReminderPrefs } from '@/lib/core/reminders';

export type LevelBand = '0-3.0' | '3.5-5.0';

export type CurriculumTag =
  | 'sgk-1'
  | 'sgk-2'
  | 'sgk-3'
  | 'sgk-4'
  | 'sgk-5'
  | 'starters'
  | 'movers'
  | 'flyers';

export type TransitionSpeed = 0.5 | 2 | 4;

export type GraphicsQuality = 'auto' | 'high' | 'eco';

export interface VocabWord {
  id: string;
  word: string;
  ipa: string;
  vietnamese: string;
  partOfSpeech: 'noun' | 'verb' | 'adjective' | 'adverb' | 'phrase';
  example: string;
  exampleVi: string;
  /** Nghĩa/định nghĩa theo ngôn ngữ giao diện. `vi` lấy từ `vietnamese`; `en` từ src/data/definitionsEn.ts */
  meanings?: Partial<Record<'vi' | 'en', string>>;
  collocation?: string;
  band: LevelBand;
  topicId: string;
  topicName: string;
  hint?: string;
  /** Nhãn phân loại mở rộng cho từ vựng (VD: SGK unit, Cambridge YLE, phonics) */
  tags?: string[];
}

export interface Topic {
  id: string;
  band: LevelBand;
  title: string;
  titleVi: string;
  description: string;
  icon: string;
  words: VocabWord[];
  /** Chủ đề thuộc bộ luyện thi (không nằm trong lộ trình band) */
  exam?: 'toeic' | 'ielts' | 'vstep' | 'it' | 'email' | 'finance';
  /** Nhãn chương trình SGK Lớp 1–5 hoặc Cambridge YLE mà chủ đề này phục vụ */
  curriculum?: CurriculumTag[];
}

export interface UserStats {
  xp: number;
  streak: number;
  lastActiveDate: string;
  completedWordIds: string[];
  mistypedWordIds: string[];
  highestCombo: number;
  soundEnabled: boolean;
  /** Âm gõ phím: tắt (mặc định), êm, hoặc kiểu bàn phím cơ */
  keySound?: 'off' | 'soft' | 'clicky';
  transitionSpeed?: TransitionSpeed;
  graphicsMode?: '3d' | '2d';
  /** Mục tiêu số từ mỗi ngày (mặc định 20) */
  dailyGoal?: number;
  /** Giọng đọc: Anh-Mỹ hoặc Anh-Anh */
  voiceAccent?: 'en-US' | 'en-GB';
  /** Tốc độ đọc (0.75 / 0.9 / 1.1) */
  speechRate?: number;
  /** Tự phát âm khi mở thẻ flashcard */
  autoSpeak?: boolean;
  /** Giảm chuyển động trong toàn app */
  reduceMotion?: boolean;
  /** Chất lượng đồ hoạ game: Tự động / Cao / Tiết kiệm pin */
  graphicsQuality?: GraphicsQuality;
  /** Bé học: số lần đúng/sai theo từ, số phút chơi theo ngày, giới hạn phút mỗi ngày do phụ huynh đặt */
  kidsLearn?: KidsLearn;
  /** Ôn tập ngắt quãng theo từng từ (Leitner 5 hộp) */
  srs?: Record<string, SrsEntry>;
  /** Nhiệm vụ trong ngày */
  daily?: DailyQuest;
  /** Lịch sử theo ngày (YYYY-MM-DD) */
  history?: Record<string, DayHistory>;
  /** Điểm cao nhất chế độ Sinh tồn vô tận */
  bestEndless?: number;
  /** Lần sửa gần nhất (epoch ms), dùng cho đồng bộ đám mây */
  updatedAt?: number;
  /** Số lần sai của từng từ theo tuần ISO: { '2026-W11': { wordId: n } } (chỉ lưu cục bộ) */
  weeklyMisses?: Record<string, Record<string, number>>;
  /** Trùm cuối tuần theo tuần ISO (chỉ lưu cục bộ) */
  boss?: Record<string, BossWeek>;
  /** Bản đồ phiêu lưu: số sao (0-3) từng chặng của mỗi đảo, theo topicId (chỉ lưu cục bộ) */
  adventure?: Record<string, { stars: number[] }>;
  /** Chế độ Bé học: số sao (0-3) tốt nhất của từng hoạt động theo chủ đề (chỉ lưu cục bộ, không đồng bộ) */
  kids?: Record<string, Partial<Record<'cards' | 'listen' | 'memory' | 'balloons', number>>>;
  /** Từ đã nhận XP gõ thử ở màn học trước trong ngày (mỗi từ một lần mỗi ngày; chỉ lưu cục bộ) */
  spellXp?: { date: string; ids: string[] };
  /** Mục tiêu học và lộ trình (đồng bộ qua cài đặt đám mây) */
  goal?: LearningGoal;
  /** XP đã tiêu ở cửa hàng và khiên (tổng XP kiếm được `xp` và cấp độ không bị giảm) */
  spent?: number;
  /** Vật phẩm trang trí đã mua (id trong src/config/shop.ts) */
  owned?: string[];
  /** Vật phẩm đang dùng theo loại */
  equipped?: { accent?: string; card?: string; frame?: string; title?: string; scene?: string; music?: string };
  /** x2 XP: thời điểm (ms) hết hiệu lực, và tổng XP thưởng thêm nhờ x2 (không tính vào giải đấu tuần) */
  xpBoostUntil?: number;
  boostXp?: number;
  /** Số lần chơi mỗi trò (để trò hay chơi nổi lên ô lớn ở trang Chơi) */
  gamePlays?: Record<string, number>;
  /** Số khiên giữ chuỗi đang có */
  shields?: number;
  /** Tháng (YYYY-MM) đã nhận khiên tặng của gói Pro */
  shieldMonth?: string;
  /** Lần khiên được dùng để giữ chuỗi (hiện thông báo trong ngày đó) */
  shieldUsed?: { date: string; n: number };
  /** Nhắc ôn bằng thông báo (chỉ lưu trên máy này) */
  reminder?: ReminderPrefs;
  /** Số phiên "Ôn 3 phút" đã làm trong ngày (gói Free giới hạn 1 lần/ngày; chỉ lưu cục bộ) */
  rescue?: { date: string; n: number };
}

export interface BossWeek {
  /** Điểm trận trùm cao nhất trong tuần (sát thương + thưởng khi hạ trùm) */
  best: number;
  defeated: boolean;
}

export interface SrsEntry {
  /** 1..5 (0 = chưa học) */
  box: number;
  /** Ngày cần ôn tiếp theo (YYYY-MM-DD) */
  due: string;
  wrong: number;
  seen: number;
  /** Lần sửa gần nhất (epoch ms), dùng cho đồng bộ đám mây */
  u?: number;
  /** Ngày ôn gần nhất (YYYY-MM-DD); mục cũ chưa có thì suy ra từ `due` */
  last?: string;
}

export interface DailyQuest {
  date: string;
  kills: number;
  goal: number;
  claimed: boolean;
}

export interface DayHistory {
  words: number;
  keys: number;
  correct: number;
  xp: number;
  /** Thời gian chơi (ms) */
  ms: number;
  /** Số từ đang thực sự nhớ vào cuối ngày này (chụp lại mỗi lần lưu; chỉ lưu cục bộ) */
  remembered?: number;
}

export interface FlyingProjectile {
  id: string;
  char: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  isCorrect: boolean;
  status: 'flying' | 'hit' | 'shattered';
}

export type StudyMode = 'browse' | 'study' | 'typing-game' | 'review-notebook' | 'summary';

export interface RoundResult {
  wordsLearned: number;
  totalXp: number;
  highestCombo: number;
  accuracy: number;
  /** Chế độ Chữ rơi: hết mạng giữa chừng */
  gameOver?: boolean;
  /** Thua vì hết giờ (kèm gameOver) */
  timeUp?: boolean;
  /** Chế độ Chữ rơi: các từ đã để rơi chạm vạch */
  missedWords?: VocabWord[];
  /** Chế độ Chữ rơi: điểm số */
  score?: number;
  /** Số phím / câu đã trả lời và số đúng (để thống kê WPM, độ chính xác) */
  keys?: number;
  correctKeys?: number;
  durationMs?: number;
  /** Sinh tồn vô tận */
  endless?: boolean;
  /** Game có bảng xếp hạng: điểm được gửi lên máy chủ theo mã game này */
  rankedGame?: 'endless' | 'weekly-boss';
  /** Trùm cuối tuần: đã hạ gục trùm hay chưa */
  bossDefeated?: boolean;
  newRecord?: boolean;
  bestScore?: number;
}

/** Tiến độ chi tiết của chế độ Bé học (chỉ lưu trên máy) */
export interface KidsLearn {
  /** id từ -> số lần chọn đúng ngay (r) và số lần chọn sai (w) */
  words?: Record<string, { r: number; w: number }>;
  /** YYYY-MM-DD -> số phút đã chơi */
  minutes?: Record<string, number>;
  /** Giới hạn phút mỗi ngày (không có = không giới hạn) */
  dailyLimit?: number;
  /** Phút được phụ huynh cho chơi thêm trong ngày (YYYY-MM-DD -> phút) */
  bonus?: Record<string, number>;
}

// ============================================================================
// Pha 3: Schema mở rộng cho Dataset làm giàu sâu (Enrichment JSON + Root Tree)
// ============================================================================

export interface WordMnemonic {
  /** Câu bắc cầu âm thanh Anh-Việt dễ hình dung (VD: "ambulance" -> "em biểu lăn" xe cứu thương) */
  soundBridge: string;
  /** Cảnh hình ảnh liên tưởng ngắn gọn */
  visualStory: string;
  /** Ghi chú cá nhân người dùng tự sửa (lưu localStorage) */
  customNote?: string;
}

export type EtymologyOrigin = 'Latin' | 'Greek' | 'Old English' | 'French';

export interface WordEtymology {
  /** Gốc từ chuẩn (VD: "tele", "port", "vis/vid", "aqua", "bio", "auto") */
  root: string;
  origin: EtymologyOrigin;
  /** Nghĩa gốc bằng tiếng Việt (VD: "xa", "mang/vận chuyển", "nhìn") */
  rootMeaning: string;
  /** Giải thích ngắn cấu tạo từ (VD: tele (xa) + phone (âm thanh) -> điện thoại) */
  breakdown: string;
}

export interface WordWebLinks {
  /** ID hoặc mặt chữ các từ đồng nghĩa / gần nghĩa */
  synonyms?: string[];
  /** Từ trái nghĩa */
  antonyms?: string[];
  /** Gia đình từ (noun/verb/adj/adv liên quan) */
  wordFamily?: { word: string; pos: string; vi: string }[];
  /** Cụm từ đi kèm (collocations) chuẩn hóa thành mảng */
  collocations?: string[];
  /** 3–5 wordId gần nhất cùng chủ đề trong kho */
  relatedIds?: string[];
}

export interface WordVisualCue {
  /** Biểu tượng / emoji đại diện rõ nghĩa nhất */
  emoji: string;
  /** Đường dẫn minh họa SVG/PNG cục bộ (nếu có, VD từ public/kids/) */
  imageUrl?: string;
  /** Nhóm màu ngữ cảnh cho Dual Coding */
  palette?: string;
}

export interface SentenceBuilderItem {
  /** Câu hoàn chỉnh tự nhiên, phù hợp lứa tuổi 0–10 */
  sentence: string;
  /** Bản dịch tiếng Việt */
  vi: string;
  /** Các mảnh ghép (chunks/word chips) theo đúng thứ tự chuẩn (3–9 chips) */
  chunks: string[];
  /** 1–2 mảnh nhiễu tùy chọn cho chế độ nâng cao */
  distractorChunks?: string[];
}

export interface WordEnrichment {
  wordId: string;
  visualCue: WordVisualCue;
  sentenceBuilder: SentenceBuilderItem;
  wordWeb: WordWebLinks;
  mnemonic: WordMnemonic;
  etymology?: WordEtymology;
}

export interface RootTreeEntry {
  /** Mã định danh gốc từ (slug) */
  id: string;
  /** Tên gốc từ hiển thị (VD: "tele", "vis/vid", "port") */
  root: string;
  origin: EtymologyOrigin;
  /** Nghĩa gốc bằng tiếng Việt */
  meaningVi: string;
  /** Mô tả ngắn gọn giúp trẻ dễ hiểu cách gốc từ tạo nghĩa */
  description: string;
  /** Danh sách wordId thật có trong 2 Band chứa gốc từ này */
  wordIds: string[];
}
