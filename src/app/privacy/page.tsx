import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'MasterVoca - Privacy Policy / Chính sách quyền riêng tư' };

export default function PrivacyPage() {
  return <LegalPage id="privacy" />;
}
