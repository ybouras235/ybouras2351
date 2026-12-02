import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { OrganizationDataPanel } from '@/components/settings/organization-data-panel';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('settings'))('dataTab') };
}

export default function OrganizationDataPage() {
  return <OrganizationDataPanel />;
}
