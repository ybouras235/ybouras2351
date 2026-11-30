import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { OrganizationSettingsForm } from '@/components/settings/organization-settings-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('settings'))('organizationTab') };
}

export default function OrganizationSettingsPage() {
  return <OrganizationSettingsForm />;
}
