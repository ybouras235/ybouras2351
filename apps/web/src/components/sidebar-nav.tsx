'use client';

import { Activity } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { NAVIGATION_ITEMS } from '@/lib/navigation-items';
import { cn } from '@/lib/utils';

const linkClass =
  'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-foreground';

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav aria-label={t('label')} className="flex flex-1 flex-col">
      <ul className="flex flex-col gap-1">
        {NAVIGATION_ITEMS.map(({ key, href, icon: Icon }) => (
          <li key={key}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={isActive(href) ? 'page' : undefined}
              className={cn(
                linkClass,
                isActive(href)
                  ? 'bg-sidebar-active font-medium text-white'
                  : 'text-sidebar-muted hover:bg-sidebar-active/60 hover:text-sidebar-foreground',
              )}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-4">
        <Link
          href="/status"
          onClick={onNavigate}
          aria-current={isActive('/status') ? 'page' : undefined}
          className={cn(
            linkClass,
            isActive('/status')
              ? 'bg-sidebar-active text-white'
              : 'text-sidebar-muted hover:text-sidebar-foreground',
          )}
        >
          <Activity aria-hidden="true" className="size-4 shrink-0" />
          {t('status')}
        </Link>
      </div>
    </nav>
  );
}
