import type { Metadata } from 'next';
import Link from 'next/link';
import { PLAN_META, PRICES_VND, formatVnd } from '@/config/pricing';

export const metadata: Metadata = {
  title: 'Nâng cấp MasterVoca Pro - 49.000đ/tháng · 349.000đ/năm · 699.000đ trọn đời',
  description:
    'Bảng giá MasterVoca Pro cho bé 0–10 tuổi học tiếng Anh: 49.000đ/tháng, 349.000đ/năm (tiết kiệm 41%) hoặc 699.000đ trọn đời. Thanh toán VietQR hoặc Microsoft Store.',
};

const tiers = [PLAN_META.monthly, PLAN_META.yearly, PLAN_META.lifetime];

const features = [
  'Toàn bộ chủ đề Mẫu giáo & Tiểu học Lớp 1–5 (Band 0–4.5)',
  'Mọi trò chơi từ vựng, Trùm cuối tuần và Bản đồ phiêu lưu',
  'Không giới hạn số từ học & ôn tập mỗi ngày',
  'Ôn từ sắp quên 3 phút không giới hạn',
  'Báo cáo trí nhớ hằng tuần cho phụ huynh',
  'Nhiều hồ sơ bé trên cùng một máy',
  'Không quảng cáo, dữ liệu lưu ngay trên máy của bé',
];

const compare: [string, string, string, string][] = [
  ['Giá', formatVnd(PRICES_VND.yearly) + '/năm', 'Theo gói thuê bao riêng', 'Theo gói thuê bao riêng'],
  ['Mua trọn đời 1 lần', 'Có (699.000đ)', 'Không', 'Không'],
  ['Hồ sơ cho nhiều bé', 'Đến 3–5 hồ sơ', 'Tuỳ gói', 'Tuỳ gói'],
  ['Học ngoại tuyến', 'Có', 'Hạn chế', 'Hạn chế'],
  ['Không quảng cáo', 'Có', 'Tuỳ gói', 'Tuỳ gói'],
];

const faqs: [string, string][] = [
  ['Gói Free có gì?', 'Toàn bộ mục Bé học Mẫu giáo, 3 chủ đề đầu tiên của mỗi cấp và 50 từ mỗi ngày — không cần thẻ.'],
  ['Thanh toán như thế nào?', 'Quét VietQR (PayOS) để kích hoạt tự động trong khoảng 5 giây, hoặc mua qua Microsoft Store. Cả hai đều có cổng xác nhận dành cho phụ huynh.'],
  ['Bé có tự mua được không?', 'Không. Mỗi lần mua đều yêu cầu phụ huynh trả lời một phép nhân đơn giản.'],
  ['Mã kích hoạt WS1.* là gì?', 'Là khoá kích hoạt Pro. Dán vào mục "Nhập mã kích hoạt WS1.*" trong ứng dụng để mở khoá offline.'],
  ['Tôi có thể đổi gói sau không?', 'Có. Bạn có thể nâng cấp từ gói tháng lên năm hoặc trọn đời bất cứ lúc nào.'],
];

export default function UpgradePage() {
  return (
    <main className="mx-auto min-h-screen max-w-5xl bg-bg px-4 py-12 text-ink">
      <header className="text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-brand sm:text-4xl">Nâng cấp MasterVoca Pro</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-muted">Học tiếng Anh vui mỗi ngày cho bé 0–10 tuổi. Chọn gói phù hợp với gia đình bạn.</p>
      </header>

      <section aria-label="Bảng giá" className="mt-10 grid gap-4 md:grid-cols-3">
        {tiers.map((p) => (
          <article key={p.id} className={`relative flex flex-col rounded-2xl border-2 p-6 text-center ${p.recommended ? 'border-accent bg-soft' : 'border-line bg-surface'}`}>
            {p.recommended && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand px-3 py-0.5 text-xs font-bold text-white">Khuyên dùng ⭐</span>}
            <h2 className="text-base font-bold">{p.name}{p.recommended ? ' ⭐' : ''}</h2>
            <p className="mt-3 text-3xl font-extrabold tabular-nums text-brand">{formatVnd(p.priceVnd)}</p>
            <p className="text-sm text-muted">{p.period}</p>
            {p.note && <p className="mt-2 text-xs font-semibold text-ok">{p.note}</p>}
            <p className="mt-3 text-xs text-muted">Đến {p.profiles} hồ sơ bé</p>
            <Link href="/" className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-brand text-sm font-bold text-white hover:brightness-110">
              Chọn trong ứng dụng
            </Link>
          </article>
        ))}
      </section>

      <section aria-label="Tính năng Pro" className="mt-14">
        <h2 className="text-xl font-extrabold">7 tính năng Pro cho bé</h2>
        <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          {features.map((f) => (
            <li key={f} className="flex gap-2 rounded-xl border border-line bg-surface p-3"><span className="text-ok">✓</span>{f}</li>
          ))}
        </ul>
      </section>

      <section aria-label="So sánh" className="mt-14 overflow-x-auto">
        <h2 className="text-xl font-extrabold">So sánh với ứng dụng khác</h2>
        <table className="mt-4 w-full min-w-[520px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line text-muted">
              <th className="py-2 pr-3">Tiêu chí</th><th className="py-2 pr-3 text-brand">MasterVoca Pro</th><th className="py-2 pr-3">Monkey Junior</th><th className="py-2">Lingokids</th>
            </tr>
          </thead>
          <tbody>
            {compare.map((r) => (
              <tr key={r[0]} className="border-b border-line">
                <td className="py-2 pr-3 font-semibold">{r[0]}</td><td className="py-2 pr-3">{r[1]}</td><td className="py-2 pr-3 text-muted">{r[2]}</td><td className="py-2 text-muted">{r[3]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted">Thông tin đối thủ mang tính tham khảo, vui lòng xem trang chính thức của từng ứng dụng.</p>
      </section>

      <section aria-label="Câu hỏi của phụ huynh" className="mt-14">
        <h2 className="text-xl font-extrabold">Câu hỏi của phụ huynh</h2>
        <div className="mt-4 space-y-2">
          {faqs.map(([q, a]) => (
            <details key={q} className="rounded-xl border border-line bg-surface p-4">
              <summary className="cursor-pointer text-sm font-bold">{q}</summary>
              <p className="mt-2 text-sm text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="mt-14 text-center">
        <Link href="/" className="inline-flex h-12 items-center rounded-xl bg-brand px-8 text-sm font-bold text-white hover:brightness-110">Quay lại ứng dụng</Link>
      </div>
    </main>
  );
}
