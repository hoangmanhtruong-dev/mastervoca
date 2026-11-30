/**
 * Nội dung trang Kỹ năng (bản xem trước 3.x). `ready: false` hiện là "Sắp có".
 * Âm thanh hiện dùng giọng đọc của máy; bản chính thức dùng âm thanh tạo sẵn (docs/v3/07–09).
 */

export interface ExerciseInfo {
  id: string;
  title: string;
  desc: string;
  ready: boolean;
}

export const LISTENING_EXERCISES: readonly ExerciseInfo[] = [
  { id: 'dictation', title: 'Nghe chép', desc: 'Nghe một câu rồi gõ lại. App chỉ ra từ bạn nghe sót hoặc sai.', ready: true },
  { id: 'gap', title: 'Nghe điền từ', desc: 'Nghe câu và điền từ còn thiếu.', ready: true },
  { id: 'pick', title: 'Nghe chọn từ', desc: 'Phân biệt những từ phát âm gần giống nhau.', ready: false },
  { id: 'gist', title: 'Nghe ý chính', desc: 'Nghe đoạn 30–60 giây và chọn ý chính.', ready: false },
  { id: 'speed', title: 'Nghe tốc độ tăng dần', desc: 'Một đoạn nghe ở 0,75×, 1× rồi 1,25×.', ready: false },
  { id: 'linking', title: 'Nghe nối âm', desc: '"want to" thành "wanna", "did you" thành "didja".', ready: false },
];

export interface LessonExample {
  /** Một từ, hoặc cặp từ để so sánh */
  words: string[];
  note?: string;
}

export interface Lesson {
  id: string;
  group: 'Âm' | 'Trọng âm và nhịp' | 'Ngữ điệu';
  title: string;
  ipa?: string;
  summary: string;
  ready: boolean;
  theory?: string[];
  tips?: string[];
  examples?: LessonExample[];
  /** pairs: nghe một từ trong cặp rồi chọn; classify: xếp từ vào nhóm âm */
  quiz?: { kind: 'pairs'; pairs: [string, string][] } | { kind: 'classify'; labels: string[]; words: [string, number][]; /** Câu hỏi, {w} là từ hoặc câu */ ask: string };
}

export const LESSONS: readonly Lesson[] = [
  {
    id: 'iy-ih',
    group: 'Âm',
    title: 'Nguyên âm dài và ngắn',
    ipa: '/iː/ – /ɪ/',
    summary: 'sheep hay ship? Lỗi khiến người nghe hiểu sai nghĩa.',
    ready: true,
    theory: [
      '/iː/ là âm "i" dài: kéo dài hơi, hai khoé miệng kéo sang hai bên như đang cười. Ví dụ: sheep, seat, leave.',
      '/ɪ/ là âm "i" ngắn và thả lỏng: miệng mở hơn một chút, lưỡi thấp hơn, đọc nhanh và gọn. Ví dụ: ship, sit, live.',
      'Tiếng Việt không phân biệt dài ngắn như vậy, nên người Việt hay đọc cả hai thành một. Trong tiếng Anh, đổi độ dài là đổi nghĩa.',
    ],
    tips: ['Đọc /iː/ lâu gần gấp đôi /ɪ/.', 'Đặt tay dưới cằm: /ɪ/ hạ cằm nhẹ hơn /iː/.', 'Chính tả hay gặp: ee, ea, ie thường là /iː/; i trong từ ngắn thường là /ɪ/.'],
    examples: [{ words: ['sheep', 'ship'] }, { words: ['seat', 'sit'] }, { words: ['leave', 'live'] }, { words: ['feel', 'fill'] }, { words: ['beat', 'bit'] }, { words: ['peak', 'pick'] }],
    quiz: { kind: 'pairs', pairs: [['sheep', 'ship'], ['seat', 'sit'], ['leave', 'live'], ['feel', 'fill'], ['beat', 'bit'], ['peak', 'pick'], ['heel', 'hill'], ['team', 'Tim']] },
  },
  {
    id: 'final-s',
    group: 'Âm',
    title: 'Đuôi -s, -es',
    ipa: '/s/ – /z/ – /ɪz/',
    summary: 'Ba cách đọc đuôi số nhiều và động từ ngôi thứ ba.',
    ready: true,
    theory: [
      'Đọc /s/ khi từ kết thúc bằng âm vô thanh /p/, /t/, /k/, /f/, /θ/. Ví dụ: cups, cats, books.',
      'Đọc /ɪz/ khi từ kết thúc bằng âm gió /s/, /z/, /ʃ/, /tʃ/, /dʒ/, /ʒ/. Ví dụ: buses, watches, pages.',
      'Còn lại đọc /z/: sau nguyên âm và phụ âm hữu thanh. Ví dụ: dogs, plays, calls.',
    ],
    tips: ['Quy tắc dựa vào âm cuối, không dựa vào chữ cuối: "laugh" kết thúc bằng âm /f/ nên "laughs" đọc /s/.', 'Đừng bỏ âm cuối: người nghe dựa vào nó để biết số ít hay số nhiều.'],
    examples: [{ words: ['cats', 'books', 'stops'], note: '/s/' }, { words: ['dogs', 'plays', 'bags'], note: '/z/' }, { words: ['buses', 'watches', 'boxes'], note: '/ɪz/' }],
    quiz: {
      kind: 'classify',
      labels: ['/s/', '/z/', '/ɪz/'],
      ask: 'Đuôi của "{w}" đọc thế nào?',
      words: [['maps', 0], ['laughs', 0], ['months', 0], ['pens', 1], ['days', 1], ['rooms', 1], ['dishes', 2], ['changes', 2], ['offices', 2]],
    },
  },
  {
    id: 'ipa',
    group: 'Âm',
    title: 'Bảng phiên âm IPA',
    summary: 'Đọc được ký hiệu phiên âm trong từ điển.',
    ready: true,
    theory: [
      'IPA (bảng ký hiệu ngữ âm quốc tế) ghi lại cách đọc, không phụ thuộc chính tả. Cùng chữ "a" nhưng cat là /æ/, car là /ɑː/, cake là /eɪ/.',
      'Dấu ː sau nguyên âm nghĩa là âm dài: /iː/ trong see, /uː/ trong food. Dấu ˈ đặt trước âm tiết mang trọng âm: /ˈteɪbl/.',
      'Ba nguyên âm ngắn người Việt hay nhầm: /æ/ (cat) mở miệng rộng, gần "e" bẹt; /e/ (bed) miệng hẹp hơn; /ʌ/ (cup) gần "ă", lưỡi thả lỏng ở giữa.',
    ],
    tips: ['Khi tra từ mới, đọc phiên âm trước khi nghe để luyện mắt.', 'Học thuộc khoảng 10 ký hiệu khác với chữ cái tiếng Việt là đủ để đọc hầu hết từ điển.'],
    examples: [{ words: ['cat', 'bed', 'cup'], note: '/æ/ /e/ /ʌ/' }, { words: ['car', 'cake'], note: '/ɑː/ /eɪ/' }, { words: ['food', 'foot'], note: '/uː/ /ʊ/' }],
    quiz: {
      kind: 'classify',
      labels: ['/æ/', '/e/', '/ʌ/'],
      ask: '"{w}" có nguyên âm nào?',
      words: [['bad', 0], ['map', 0], ['happy', 0], ['bed', 1], ['said', 1], ['many', 1], ['bus', 2], ['money', 2], ['love', 2]],
    },
  },
  {
    id: 'final-consonants',
    group: 'Âm',
    title: 'Âm cuối',
    ipa: '/t/ /d/ /k/ /g/',
    summary: 'Không nuốt âm cuối như khi nói tiếng Việt.',
    ready: true,
    theory: [
      'Tiếng Việt hay "nuốt" âm cuối, nên người Việt dễ đọc bad, bat, back gần như giống nhau. Trong tiếng Anh, âm cuối phân biệt nghĩa.',
      'Phụ âm cuối hữu thanh (/d/, /g/, /b/, /v/, /z/) làm nguyên âm đứng trước dài hơn: bad dài hơn bat, bag dài hơn back.',
      'Phụ âm cuối vô thanh (/t/, /k/, /p/, /f/, /s/) ngắn và dứt khoát, nguyên âm trước nó cũng ngắn lại.',
    ],
    tips: ['Đọc chậm và bật rõ âm cuối khi mới luyện, sau đó tăng tốc.', 'Nghe độ dài nguyên âm để đoán âm cuối: dài là hữu thanh, ngắn là vô thanh.'],
    examples: [{ words: ['bat', 'bad'] }, { words: ['back', 'bag'] }, { words: ['cap', 'cab'] }, { words: ['life', 'live'] }, { words: ['rice', 'rise'] }, { words: ['white', 'wide'] }],
    quiz: { kind: 'pairs', pairs: [['bat', 'bad'], ['back', 'bag'], ['cap', 'cab'], ['life', 'live'], ['rice', 'rise'], ['white', 'wide'], ['seat', 'seed'], ['pick', 'pig']] },
  },
  {
    id: 'th',
    group: 'Âm',
    title: 'Âm /θ/ và /ð/',
    summary: 'think, this: đặt đầu lưỡi giữa hai hàm răng.',
    ready: true,
    theory: [
      'Cả hai âm đều đặt đầu lưỡi nhẹ giữa răng trên và răng dưới rồi đẩy hơi ra. Tiếng Việt không có hai âm này.',
      '/θ/ là âm vô thanh, chỉ có hơi, không rung cổ họng: think, three, mouth. Người Việt hay đọc thành /t/ hoặc /s/ (tink, sink).',
      '/ð/ là âm hữu thanh, cổ họng rung: this, they, mother. Người Việt hay đọc thành /d/ hoặc /z/ (dis, dey).',
    ],
    tips: ['Đặt ngón tay trước môi: lưỡi chạm nhẹ vào ngón tay là đúng vị trí.', 'Đặt tay lên cổ: /ð/ rung, /θ/ không rung.'],
    examples: [{ words: ['think', 'sink'] }, { words: ['three', 'tree'] }, { words: ['they', 'day'] }, { words: ['mouth', 'mouse'] }, { words: ['thank', 'tank'] }, { words: ['breathe', 'breeze'] }],
    quiz: { kind: 'pairs', pairs: [['think', 'sink'], ['three', 'tree'], ['they', 'day'], ['mouth', 'mouse'], ['thank', 'tank'], ['then', 'den'], ['thick', 'tick'], ['breathe', 'breeze']] },
  },
  {
    id: 'sh-s',
    group: 'Âm',
    title: 'Âm /ʃ/ và /s/',
    summary: 'she hay see, ship hay sip.',
    ready: true,
    theory: [
      '/s/ như "x" trong tiếng Việt: đầu lưỡi gần lợi răng trên, môi thả lỏng, hơi đi ra hẹp và rít.',
      '/ʃ/ như "s" nặng của miền Bắc khi nói "sẽ" thật rõ: lưỡi lùi về sau một chút, môi chu ra tròn, hơi ra rộng hơn.',
      'Nhầm hai âm này đổi nghĩa: she/see, ship/sip, shoe/Sue, sheet/seat.',
    ],
    tips: ['Chu môi khi nói /ʃ/, kéo môi sang hai bên khi nói /s/.', 'Chính tả: sh, ti trong -tion, ci trong -cial thường là /ʃ/ (nation, special).'],
    examples: [{ words: ['she', 'see'] }, { words: ['ship', 'sip'] }, { words: ['shoe', 'Sue'] }, { words: ['sheet', 'seat'] }, { words: ['shine', 'sign'] }, { words: ['shell', 'sell'] }],
    quiz: { kind: 'pairs', pairs: [['she', 'see'], ['ship', 'sip'], ['shoe', 'Sue'], ['sheet', 'seat'], ['shine', 'sign'], ['shell', 'sell'], ['shave', 'save'], ['shore', 'sore']] },
  },
  {
    id: 'ed',
    group: 'Âm',
    title: 'Đuôi -ed',
    ipa: '/t/ – /d/ – /ɪd/',
    summary: 'worked, played, wanted.',
    ready: true,
    theory: [
      'Đọc /ɪd/ (thêm một âm tiết) khi động từ kết thúc bằng âm /t/ hoặc /d/: wanted, needed, decided.',
      'Đọc /t/ khi động từ kết thúc bằng âm vô thanh /p/, /k/, /f/, /s/, /ʃ/, /tʃ/: stopped, worked, laughed, washed.',
      'Còn lại đọc /d/: sau nguyên âm và phụ âm hữu thanh: played, called, lived, opened.',
    ],
    tips: ['Chỉ /ɪd/ mới thêm âm tiết. Đừng đọc worked thành "work-ed".', 'Ở thì quá khứ, nuốt đuôi -ed làm câu nghe như thì hiện tại.'],
    examples: [{ words: ['worked', 'stopped', 'laughed'], note: '/t/' }, { words: ['played', 'called', 'lived'], note: '/d/' }, { words: ['wanted', 'needed', 'visited'], note: '/ɪd/' }],
    quiz: {
      kind: 'classify',
      labels: ['/t/', '/d/', '/ɪd/'],
      ask: 'Đuôi -ed của "{w}" đọc thế nào?',
      words: [['washed', 0], ['helped', 0], ['looked', 0], ['opened', 1], ['cleaned', 1], ['moved', 1], ['decided', 2], ['started', 2], ['ended', 2]],
    },
  },
  {
    id: 'word-stress',
    group: 'Trọng âm và nhịp',
    title: 'Trọng âm từ',
    summary: 'REcord (danh từ) và reCORD (động từ).',
    ready: true,
    theory: [
      'Từ có từ hai âm tiết trở lên luôn có một âm tiết được nhấn: to hơn, dài hơn, cao hơn. Các âm tiết khác đọc nhẹ, nguyên âm thường biến thành /ə/.',
      'Nhiều từ hai âm tiết: danh từ, tính từ nhấn âm tiết 1 (TAble, HAPpy); động từ nhấn âm tiết 2 (beGIN, deCIDE).',
      'Một số đuôi kéo trọng âm về âm tiết ngay trước nó: -tion (inforMAtion), -ic (ecoNOMic), -ity (abiLIty).',
    ],
    tips: ['Học trọng âm cùng lúc với từ mới; xem dấu ˈ trong phiên âm.', 'Sai trọng âm thường khó hiểu hơn sai một âm.'],
    examples: [{ words: ['record', 'present'], note: 'REcord (n), reCORD (v)' }, { words: ['photograph', 'photography'] }, { words: ['economy', 'economic'] }],
    quiz: {
      kind: 'classify',
      labels: ['Âm tiết 1', 'Âm tiết 2', 'Âm tiết 3'],
      ask: 'Trọng âm của "{w}" rơi vào âm tiết nào?',
      words: [['table', 0], ['photograph', 0], ['happy', 0], ['begin', 1], ['decide', 1], ['computer', 1], ['economic', 2], ['information', 2], ['engineer', 2]],
    },
  },
  {
    id: 'sentence-stress',
    group: 'Trọng âm và nhịp',
    title: 'Trọng âm câu và nhịp',
    summary: 'Nhấn từ nội dung, đọc lướt từ chức năng.',
    ready: true,
    theory: [
      'Tiếng Anh có nhịp theo trọng âm: các từ được nhấn cách nhau khá đều, từ không nhấn bị đọc nhanh và nhỏ lại.',
      'Từ nội dung thường được nhấn: danh từ, động từ chính, tính từ, trạng từ, từ phủ định.',
      'Từ chức năng thường đọc lướt, dạng yếu: a, the, to, of, and, can, is, are, đại từ. Ví dụ "to" thành /tə/, "and" thành /ən/.',
    ],
    tips: ['Thử gõ bàn theo nhịp các từ được nhấn khi đọc câu.', 'Đọc lướt từ chức năng giúp bạn nói tự nhiên hơn và nghe hiểu người bản xứ tốt hơn.'],
    examples: [{ words: ['I want to buy a new car.'], note: 'WANT, BUY, NEW, CAR' }, { words: ["She's going to the bank."], note: 'GOing, BANK' }],
    quiz: {
      kind: 'classify',
      labels: ['Từ nội dung (nhấn)', 'Từ chức năng (lướt)'],
      ask: 'Trong câu, "{w}" thường được nhấn hay đọc lướt?',
      words: [['meeting', 0], ['quickly', 0], ['never', 0], ['important', 0], ['the', 1], ['of', 1], ['can', 1], ['them', 1]],
    },
  },
  {
    id: 'linking',
    group: 'Trọng âm và nhịp',
    title: 'Nối âm và nuốt âm',
    summary: 'turn it off nghe như "tur-ni-toff".',
    ready: true,
    theory: [
      'Phụ âm cuối nối sang nguyên âm đầu của từ sau: turn it off nghe như "tur-ni-toff", pick it up như "pi-ki-tup", an apple như "a-napple".',
      'Khi /t/ hoặc /d/ nằm giữa hai phụ âm, âm này thường bị nuốt: next day nghe như "nex day", last night như "las night".',
      'Hai âm giống nhau đứng cạnh nhau chỉ đọc một lần, kéo dài hơn: big game, good day.',
    ],
    tips: ['Đây là lý do nghe người bản xứ thấy "dính chữ". Luyện nối âm giúp nghe tốt hơn.', 'Không cần nối âm khi đọc chậm; nối âm tự nhiên khi bạn nói nhanh dần.'],
    examples: [{ words: ['turn it off', 'pick it up', 'an apple'], note: 'nối' }, { words: ['next day', 'last night', 'good boy'], note: 'nuốt /t/ /d/' }],
    quiz: {
      kind: 'classify',
      labels: ['Nối phụ âm với nguyên âm', 'Nuốt /t/ hoặc /d/'],
      ask: 'Cụm "{w}" được nói thế nào?',
      words: [['look at it', 0], ['an hour', 0], ['check in', 0], ['find out', 0], ['must be', 1], ['next week', 1], ['old man', 1], ['last chance', 1]],
    },
  },
  {
    id: 'intonation',
    group: 'Ngữ điệu',
    title: 'Lên giọng, xuống giọng',
    summary: 'Câu hỏi Yes/No lên giọng, câu hỏi Wh- xuống giọng.',
    ready: true,
    theory: [
      'Câu trần thuật và câu hỏi Wh- (what, where, why...) thường xuống giọng ở cuối câu: Where do you live? ↘',
      'Câu hỏi Yes/No thường lên giọng ở cuối: Are you ready? ↗',
      'Câu hỏi đuôi xuống giọng khi bạn chắc chắn và chỉ muốn được đồng ý (It\'s cold, isn\'t it? ↘), lên giọng khi bạn thật sự hỏi (↗).',
    ],
    tips: ['Ngữ điệu thể hiện thái độ: xuống giọng nghe chắc chắn, lên giọng nghe chưa xong hoặc đang hỏi.', 'Liệt kê: lên giọng ở các ý đầu, xuống giọng ở ý cuối (apples ↗, bananas ↗ and oranges ↘).'],
    examples: [{ words: ['Are you ready?', 'Is it far?'], note: '↗' }, { words: ['Where do you live?', 'What time is it?'], note: '↘' }],
    quiz: {
      kind: 'classify',
      labels: ['Lên giọng ↗', 'Xuống giọng ↘'],
      ask: 'Câu "{w}" kết thúc thế nào?',
      words: [['Do you like coffee?', 0], ['Can you help me?', 0], ['Is this seat free?', 0], ['Have you finished?', 0], ['Where is the station?', 1], ['How much is it?', 1], ['Why are you late?', 1], ['I live in Hanoi.', 1]],
    },
  },
];

export interface Method {
  id: string;
  title: string;
  summary: string;
  /** shadow: nói đè ngay sau mẫu; chorus: nói cùng lúc, lặp một câu; video: cần mạng */
  practice?: 'shadow' | 'chorus' | 'video';
  ready: boolean;
  steps: string[];
  tips: string[];
}

export const METHODS: readonly Method[] = [
  {
    id: 'shadowing',
    title: 'Shadowing',
    summary: 'Nói đuổi theo người bản xứ, chậm hơn nửa nhịp.',
    practice: 'shadow',
    ready: true,
    steps: ['Nghe câu mẫu một lần, đọc lời để hiểu nghĩa.', 'Nghe lại và nói theo ngay sau người đọc, chậm hơn khoảng nửa giây, không dừng lại.', 'Bắt chước cả nhịp, chỗ ngắt và lên xuống giọng, không chỉ từng từ.', 'Lặp 3–5 lần, sau đó thử không nhìn lời.'],
    tips: ['Bắt đầu ở tốc độ 0,75× rồi tăng dần.', 'Tự ghi âm bằng điện thoại để so với mẫu.', 'Mỗi ngày 10 phút đều đặn hiệu quả hơn một buổi dài.'],
  },
  {
    id: 'chorusing',
    title: 'Chorusing',
    summary: 'Nói cùng lúc với mẫu, lặp một câu nhiều lần.',
    practice: 'chorus',
    ready: true,
    steps: ['Chọn một câu ngắn.', 'Phát mẫu và nói cùng lúc, như hát theo.', 'Lặp liên tục 5–10 lần đến khi giọng bạn "hoà" với giọng mẫu.'],
    tips: ['Hợp với câu có ngữ điệu rõ: câu hỏi, câu cảm thán.', 'Chú ý chỗ nối âm giữa các từ.'],
  },
  {
    id: 'video-intonation',
    title: 'Ngữ điệu theo video',
    summary: 'Nói theo lên xuống giọng của người thật trong video.',
    practice: 'video',
    ready: false,
    steps: ['Xem đoạn video ngắn, chia sẵn thành từng câu.', 'Lặp từng câu và nói theo cả nét mặt, cử chỉ.', 'Ghép lại nói cả đoạn.'],
    tips: ['Cần kết nối mạng.', 'Chọn video có tốc độ nói vừa phải.'],
  },
  { id: 'chunking', title: 'Học theo cụm', summary: 'Nói trọn cụm "I was wondering if…" thay vì ghép từng từ.', ready: true, steps: ['Nghe cụm câu thông dụng.', 'Lặp cả cụm như một khối, đúng nhịp.', 'Tự đặt 2 câu của bạn với cụm đó.'], tips: ['Cụm giúp nói trôi hơn vì không phải nghĩ ngữ pháp từng từ.'] },
  { id: 'retelling', title: 'Kể lại', summary: 'Nghe một đoạn ngắn rồi tự kể lại bằng lời của mình.', ready: true, steps: ['Nghe đoạn 30–60 giây.', 'Ghi 3–5 từ khoá.', 'Nhìn từ khoá và kể lại trong 1 phút.', 'Nghe lại đoạn gốc, so xem bạn thiếu gì.'], tips: ['Không cần giống từng chữ; quan trọng là đủ ý và trôi chảy.'] },
  { id: 'picture', title: 'Tả tranh', summary: 'Tả một bức tranh trong 30–60 giây.', ready: true, steps: ['Nói tổng quát: đây là đâu, có những ai.', 'Tả chi tiết: ai đang làm gì, ở đâu.', 'Nói suy đoán hoặc cảm nghĩ.'], tips: ['Dùng thì hiện tại tiếp diễn: "A man is holding…".', 'Dùng giới từ chỉ vị trí: next to, in front of, behind.'] },
  { id: 'one-minute', title: 'Nói 1 phút', summary: 'Một đề tài, một phút, không dừng.', ready: true, steps: ['Đọc đề, nghĩ 15 giây.', 'Nói liên tục một phút: mở ý, hai lý do hoặc ví dụ, kết.', 'Nghe lại bản ghi âm của chính bạn.'], tips: ['Dùng từ nối: first of all, another reason is, for example, overall.'] },
  { id: 'self-talk', title: 'Tự nói chuyện', summary: 'Luyện mỗi ngày ngoài app bằng cách nói về việc mình đang làm.', ready: true, steps: ['Khi nấu ăn, đi bộ, dọn dẹp: nói thầm bằng tiếng Anh bạn đang làm gì.', 'Gặp từ không biết thì ghi lại, tra sau.', 'Cuối ngày tự tóm tắt một ngày của mình trong 1 phút.'], tips: ['Không ai nghe nên không sợ sai.', 'Từ tra được hãy thêm vào Sổ tay.'] },
];
