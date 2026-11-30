import { Construction } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { navigationItem, type SectionKey } from '@/lib/navigation-items';
import { EmptyState } from './empty-state';
import { PageHeader } from './page-header';

/** Écran provisoire d'un module de la navigation, en attendant son sprint de livraison. */
export async function SectionPlaceholder({ section }: { section: SectionKey }) {
  const t = await getTranslations();
  const item = navigationItem(section);
  return (
    <>
      <PageHeader title={t(`nav.${section}`)} description={t(`sections.${section}`)} />
      <EmptyState
        icon={Construction}
        title={t('emptyState.title')}
        description={t('emptyState.comingSoon', { sprint: item.plannedSprint })}
      />
    </>
  );
}
