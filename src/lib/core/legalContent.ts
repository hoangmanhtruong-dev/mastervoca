import { LEGAL } from '@/config/legal';

export type LegalDocId = 'privacy' | 'terms' | 'credits';
export type LegalLocale = 'vi' | 'en';

export interface LegalSection {
  heading: string;
  /** Mỗi phần tử là một đoạn; dòng bắt đầu bằng "- " được hiển thị dạng gạch đầu dòng */
  body: string[];
}

export interface LegalDoc {
  title: string;
  intro: string;
  sections: LegalSection[];
}

const { supportEmail, minAge } = LEGAL;

const PRIVACY_VI: LegalDoc = {
  title: 'Chính sách quyền riêng tư',
  intro: 'MasterVoca là ứng dụng học từ vựng tiếng Anh. Chúng tôi thu thập ít dữ liệu nhất có thể: bạn dùng đầy đủ ứng dụng mà không cần tài khoản.',
  sections: [
    {
      heading: '1. Khi bạn không đăng nhập (chế độ khách)',
      body: [
        'Tiến độ học, điểm, cài đặt và các bộ từ bạn tự nạp chỉ được lưu trên chính máy của bạn (bộ nhớ cục bộ của ứng dụng). Chúng tôi không nhận được các dữ liệu này.',
        'Ứng dụng không chứa quảng cáo, không dùng công cụ theo dõi hành vi và không gửi dữ liệu phân tích ra bên ngoài.',
        'Cụ thể, bản cài đặt Windows Desktop không gửi bất kỳ tín hiệu đo đếm hay phân tích nào (0 analytics/beacons); riêng bản Web công khai có thể dùng bộ đếm lượt truy cập tổng hợp không cookie (Cloudflare Web Analytics) và hoàn toàn không thu thập dữ liệu cá nhân hay lập hồ sơ trẻ em.',
        'Các tính năng như nhắc ôn bằng thông báo, cửa hàng vật phẩm bằng XP, widget nổi và chế độ Focus đều chạy trên máy của bạn. Phím tắt toàn cục (Ctrl+Shift+E) chỉ đọc nội dung clipboard đúng một lần khi bạn bấm phím, để tra từ trong dữ liệu có sẵn; nội dung này không được lưu và không gửi đi đâu.',
      ],
    },
    {
      heading: '2. Khi bạn tạo tài khoản (tuỳ chọn)',
      body: [
        'Chỉ dùng khi bạn muốn đồng bộ giữa các máy và lên bảng xếp hạng. Chúng tôi lưu:',
        '- Địa chỉ email (để gửi mã đăng nhập 6 số; không có mật khẩu).',
        '- Tên hiển thị tự sinh từ danh sách có sẵn (ví dụ "Swift Fox"); bạn không thể nhập tên tự do.',
        '- Tiến độ học: trạng thái từng từ, thống kê, lịch sử theo ngày, bộ từ tự nạp, điểm các trò chơi.',
        'Tên hiển thị và điểm là thông tin công khai trên bảng xếp hạng. Email không bao giờ hiển thị cho người khác.',
        'Giải đấu tuần: chỉ hồ sơ người lớn (Chiến binh) của chủ máy đã đăng nhập tham gia; tên hiển thị tự sinh và số XP trong tuần được thấy bởi những người cùng nhóm giải đấu. Hồ sơ của trẻ em không tham gia giải đấu, bảng xếp hạng hay đồng bộ.',
      ],
    },
    {
      heading: '3. Mục đích và cơ sở sử dụng',
      body: [
        'Dữ liệu chỉ dùng để cung cấp tính năng bạn yêu cầu: đăng nhập, đồng bộ tiến độ, xếp hạng, và mở khoá gói Pro. Chúng tôi không bán dữ liệu và không dùng dữ liệu để quảng cáo.',
      ],
    },
    {
      heading: '4. Nơi lưu trữ và bên xử lý',
      body: [
        'Dữ liệu tài khoản được lưu trên Supabase (nhà cung cấp hạ tầng cơ sở dữ liệu và đăng nhập). Giao dịch mua Pro do Microsoft Store xử lý; chúng tôi không nhận số thẻ hay thông tin thanh toán của bạn.',
      ],
    },
    {
      heading: '5. Quyền của bạn và cách xoá dữ liệu',
      body: [
        'Xoá tài khoản: mở Tài khoản trong ứng dụng, chọn "Xoá tài khoản". Toàn bộ dữ liệu của bạn trên máy chủ (hồ sơ, tiến độ, điểm xếp hạng) bị xoá vĩnh viễn và không thể hoàn tác.',
        'Dữ liệu trên máy của bạn: xoá bằng cách gỡ cài đặt ứng dụng, hoặc dùng chức năng Sao lưu / Khôi phục để xuất trước khi gỡ.',
        `Bạn cũng có thể yêu cầu truy cập, chỉnh sửa hoặc xoá dữ liệu qua ${supportEmail}. Chúng tôi phản hồi trong vòng 30 ngày.`,
      ],
    },
    {
      heading: '6. Độ tuổi',
      body: [
        `Tài khoản dành cho người từ ${minAge} tuổi trở lên. Người dưới 16 tuổi chỉ được tạo tài khoản khi có cha mẹ hoặc người giám hộ đồng ý: khi đăng ký, app hỏi năm sinh và yêu cầu email cùng xác nhận của phụ huynh; năm sinh, email phụ huynh và thời điểm đồng ý được lưu kèm tài khoản làm bằng chứng. Chế độ khách và Bé học không thu thập dữ liệu cá nhân nên mọi lứa tuổi đều dùng được. Cha mẹ có thể yêu cầu xem hoặc xoá tài khoản của con bất cứ lúc nào qua email hỗ trợ.`,
      ],
    },
    {
      heading: '7. Bảo mật và thay đổi chính sách',
      body: [
        'Dữ liệu được truyền qua kết nối mã hoá và được bảo vệ bằng quy tắc truy cập theo từng người dùng. Khi chính sách thay đổi, chúng tôi cập nhật ngày hiệu lực ở đầu trang.',
        `Liên hệ: ${supportEmail}`,
      ],
    },
  ],
};

const PRIVACY_EN: LegalDoc = {
  title: 'Privacy Policy',
  intro: 'MasterVoca is an English vocabulary app. We collect as little data as possible: you can use the whole app without an account.',
  sections: [
    {
      heading: '1. When you are not signed in (guest mode)',
      body: [
        'Your learning progress, scores, settings and any word sets you import are stored only on your own device (the app’s local storage). We never receive this data.',
        'The app has no ads, uses no behavioural tracking and sends no analytics to third parties.',
        'Specifically, the Windows Desktop app sends zero analytics or telemetry beacons, while the public Web version may use cookie-free aggregate pageview counting (Cloudflare Web Analytics) with no personal data collection or child profiling.',
        'Features such as review reminders, the XP shop, the floating widget and Focus mode all run on your device. The global shortcut (Ctrl+Shift+E) reads the clipboard only once, when you press it, to look the text up in the built-in word data; it is not stored or sent anywhere.',
      ],
    },
    {
      heading: '2. When you create an account (optional)',
      body: [
        'Only needed if you want to sync between devices and appear on leaderboards. We store:',
        '- Your email address (to send a 6-digit sign-in code; there is no password).',
        '- A display name generated from a fixed list (for example "Swift Fox"); you cannot enter a free-text name.',
        '- Learning progress: per-word status, statistics, daily history, imported word sets and game scores.',
        'Your display name and scores are public on leaderboards. Your email is never shown to other users.',
        'Weekly league: only adult (Warrior) profiles of a signed-in device owner take part; your generated display name and weekly XP are visible to others in your league group. Children’s profiles do not join leagues or leaderboards and are never synced.',
      ],
    },
    {
      heading: '3. Purpose of use',
      body: [
        'Data is used only to provide features you ask for: signing in, syncing progress, leaderboards and unlocking Pro. We do not sell data and do not use it for advertising.',
      ],
    },
    {
      heading: '4. Where data is stored and who processes it',
      body: [
        'Account data is stored with Supabase (database and authentication provider). Pro purchases are handled by the Microsoft Store; we never receive your card or payment details.',
      ],
    },
    {
      heading: '5. Your rights and how to delete your data',
      body: [
        'Delete your account: open Account in the app and choose "Delete account". All of your server-side data (profile, progress, leaderboard scores) is permanently erased and cannot be recovered.',
        'Data on your device: remove it by uninstalling the app, or use Backup / Restore to export it first.',
        `You can also request access, correction or deletion at ${supportEmail}. We reply within 30 days.`,
      ],
    },
    {
      heading: '6. Age',
      body: [
        `Accounts are for people aged ${minAge} or older. Users under 16 can only create an account with the consent of a parent or guardian: at sign-up the app asks for the birth year and requires a parent's email and confirmation; the birth year, parent email and time of consent are stored with the account as a record. Guest mode and Kids mode collect no personal data, so they can be used at any age. Parents may ask to view or delete their child's account at any time via the support email.`,
      ],
    },
    {
      heading: '7. Security and changes',
      body: [
        'Data is sent over encrypted connections and protected by per-user access rules. If this policy changes we will update the effective date at the top of the page.',
        `Contact: ${supportEmail}`,
      ],
    },
  ],
};

const TERMS_VI: LegalDoc = {
  title: 'Điều khoản sử dụng',
  intro: 'Bằng việc cài đặt hoặc sử dụng MasterVoca, bạn đồng ý với các điều khoản dưới đây.',
  sections: [
    {
      heading: '1. Sử dụng ứng dụng',
      body: ['Bạn được dùng ứng dụng cho mục đích học tập cá nhân. Không được sao chép, bán lại, dịch ngược hoặc dùng nội dung từ vựng để phân phối lại.'],
    },
    {
      heading: '2. Tài khoản và bảng xếp hạng',
      body: [
        `Bạn phải từ ${minAge} tuổi trở lên để tạo tài khoản (dưới 16 tuổi cần cha mẹ đồng ý). Không được gian lận điểm (dùng công cụ tự động, can thiệp dữ liệu). Chúng tôi có thể loại điểm hoặc khoá tài khoản vi phạm.`,
      ],
    },
    {
      heading: '3. Gói Pro và thanh toán',
      body: [
        'Gói Pro mở khoá thêm chủ đề và trò chơi. Thanh toán, gia hạn, huỷ và hoàn tiền do Microsoft Store xử lý theo chính sách của Microsoft. Gói trọn đời có hiệu lực trong thời gian ứng dụng còn được cung cấp.',
      ],
    },
    {
      heading: '4. Nội dung học tập và giới hạn trách nhiệm',
      body: [
        'Nội dung từ vựng, phiên âm và nghĩa được biên soạn với sự cẩn trọng nhưng có thể còn sai sót. Các cấp độ "Band" chỉ là quy ước tham khảo; ứng dụng không liên kết với và không được chứng nhận bởi bất kỳ kỳ thi hay tổ chức khảo thí nào.',
        'Ứng dụng được cung cấp "như hiện có". Trong phạm vi pháp luật cho phép, chúng tôi không chịu trách nhiệm về thiệt hại gián tiếp phát sinh từ việc sử dụng.',
      ],
    },
    {
      heading: '5. Thay đổi và liên hệ',
      body: ['Chúng tôi có thể cập nhật điều khoản; bản mới có hiệu lực từ ngày ghi ở đầu trang.', `Liên hệ: ${supportEmail}`],
    },
  ],
};

const TERMS_EN: LegalDoc = {
  title: 'Terms of Use',
  intro: 'By installing or using MasterVoca you agree to the terms below.',
  sections: [
    {
      heading: '1. Using the app',
      body: ['You may use the app for personal learning. You may not copy, resell, reverse-engineer or redistribute the vocabulary content.'],
    },
    {
      heading: '2. Accounts and leaderboards',
      body: [
        `You must be ${minAge} or older to create an account (under 16 requires parental consent). Cheating (automation tools, tampering with data) is not allowed. We may remove scores or suspend accounts that break this rule.`,
      ],
    },
    {
      heading: '3. Pro plan and payments',
      body: [
        'Pro unlocks extra topics and games. Payment, renewal, cancellation and refunds are handled by the Microsoft Store under Microsoft’s policies. The lifetime plan lasts for as long as the app is offered.',
      ],
    },
    {
      heading: '4. Learning content and liability',
      body: [
        'Vocabulary, pronunciation and meanings are prepared with care but may contain errors. "Band" levels are a reference convention only; the app is not affiliated with or endorsed by any exam or testing organisation.',
        'The app is provided "as is". To the extent permitted by law, we are not liable for indirect damages arising from its use.',
      ],
    },
    {
      heading: '5. Changes and contact',
      body: ['We may update these terms; the new version applies from the date shown at the top of the page.', `Contact: ${supportEmail}`],
    },
  ],
};

const CREDITS_VI: LegalDoc = {
  title: 'Nguồn dữ liệu và giấy phép',
  intro: 'Danh sách từ theo kỳ thi và cấp độ trong MasterVoca được chọn từ các bộ dữ liệu mở dưới đây. Nghĩa tiếng Việt, ví dụ và định nghĩa do chúng tôi biên soạn.',
  sections: [
    {
      heading: '1. Danh sách từ tần suất (CC BY-SA 4.0)',
      body: [
        '- NGSL (New General Service List) 1.2, TSL (TOEIC Service List) 1.2, NAWL (New Academic Word List) 1.2, BSL (Business Service List) 1.2: Charles Browne, Brent Culligan, Joseph Phillips và cộng sự, newgeneralservicelist.org.',
        'Các bộ từ theo kỳ thi trong ứng dụng là phần chọn lọc và sắp xếp lại từ những danh sách này, được chia sẻ theo cùng giấy phép CC BY-SA 4.0.',
      ],
    },
    {
      heading: '2. Cấp độ CEFR',
      body: [
        '- CEFR-J Vocabulary Profile 1.5: Tono Laboratory, Đại học Ngoại ngữ Tokyo (TUFS).',
        '- Octanove Vocabulary Profile (cấp C1, C2): Octanove Labs, CC BY-SA 4.0.',
      ],
    },
    {
      heading: '3. Từ điển và phiên âm',
      body: ['- ECDICT: skywind3000, giấy phép MIT. Dùng để đối chiếu từ loại, tần suất, dạng biến đổi của từ.'],
    },
    {
      heading: '4. Giọng đọc và hình ảnh đề thi',
      body: [
        '- Giọng đọc bài nghe và kỹ năng: tạo sẵn bằng Kokoro-82M (hexgrad), giấy phép trọng số Apache-2.0. Đề nghe sử dụng kết hợp giọng Anh – Mỹ và Anh – Anh.',
        '- Hình ảnh minh hoạ phần Nghe tranh (TOEIC Phần 1): ảnh miễn phí bản quyền CC0 1.0 từ Wikimedia Commons (nguồn tác giả và đường dẫn gốc được lưu trong dữ liệu từng đề).',
      ],
    },
    {
      heading: '5. Lưu ý',
      body: [
        'MasterVoca không dùng nội dung có bản quyền của các kỳ thi (TOEIC, IELTS, VSTEP) hay của nhà xuất bản. Tên kỳ thi chỉ dùng để mô tả mục đích học và không có liên kết hay chứng nhận nào từ ETS hay Bộ Giáo dục và Đào tạo Việt Nam. Các đề trong Phòng thi và bài Kiểm tra từ vựng đều do chúng tôi tự biên soạn theo định dạng, không phải đề thi thật; điểm hiển thị là ước lượng.',
        `Nếu bạn là chủ sở hữu dữ liệu và muốn bổ sung ghi công hoặc gỡ nội dung, hãy liên hệ ${supportEmail}.`,
      ],
    },
  ],
};

const CREDITS_EN: LegalDoc = {
  title: 'Data sources and licences',
  intro: 'The exam and level word lists in MasterVoca are selected from the open datasets below. Vietnamese meanings, examples and definitions are written by us.',
  sections: [
    {
      heading: '1. Frequency word lists (CC BY-SA 4.0)',
      body: [
        '- NGSL (New General Service List) 1.2, TSL (TOEIC Service List) 1.2, NAWL (New Academic Word List) 1.2, BSL (Business Service List) 1.2: Charles Browne, Brent Culligan, Joseph Phillips and colleagues, newgeneralservicelist.org.',
        'The exam word sets in the app are a selection and rearrangement of these lists, shared under the same CC BY-SA 4.0 licence.',
      ],
    },
    {
      heading: '2. CEFR levels',
      body: [
        '- CEFR-J Vocabulary Profile 1.5: Tono Laboratory, Tokyo University of Foreign Studies (TUFS).',
        '- Octanove Vocabulary Profile (levels C1, C2): Octanove Labs, CC BY-SA 4.0.',
      ],
    },
    {
      heading: '3. Dictionary and pronunciation',
      body: ['- ECDICT: skywind3000, MIT licence. Used to cross-check parts of speech, frequency and word forms.'],
    },
    {
      heading: '4. Audio voices and exam images',
      body: [
        '- Listening and skills audio: pre-generated with Kokoro-82M (hexgrad), weights under the Apache-2.0 licence. Listening passages use a mix of US and UK English voices.',
        '- TOEIC Part 1 photographs: CC0 1.0 public-domain photos from Wikimedia Commons (author credits and source URLs are recorded in each exam paper metadata).',
      ],
    },
    {
      heading: '5. Notes',
      body: [
        'MasterVoca does not use copyrighted exam or publisher content. Exam names (TOEIC, IELTS, VSTEP) only describe the study goal and imply no affiliation or endorsement by ETS or the Vietnam Ministry of Education and Training. All Exam Room papers and vocabulary quizzes are authored by us to match the exam format and are not real exam papers; scores are estimates.',
        `If you own any of this data and want attribution added or content removed, contact ${supportEmail}.`,
      ],
    },
  ],
};

const DOCS: Record<LegalDocId, Record<LegalLocale, LegalDoc>> = {
  credits: { vi: CREDITS_VI, en: CREDITS_EN },
  privacy: { vi: PRIVACY_VI, en: PRIVACY_EN },
  terms: { vi: TERMS_VI, en: TERMS_EN },
};

export function getLegalDoc(id: LegalDocId, locale: LegalLocale): LegalDoc {
  return DOCS[id][locale];
}
