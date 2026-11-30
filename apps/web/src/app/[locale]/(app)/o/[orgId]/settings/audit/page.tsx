import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuditLogTable } from '@/components/settings/audit-log-table';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('settings'))('auditTab') };
}

export default function AuditPage() {
  return <AuditLogTable />;
}
