import type { Metadata } from 'next';
import { LegalPage } from '@/components/modals/LegalPage';

export const metadata: Metadata = { title: 'MasterVoca - Terms of Use / Điều khoản sử dụng' };

export default function TermsPage() {
  return <LegalPage id="terms" />;
}
