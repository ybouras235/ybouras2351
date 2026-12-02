'use client';

import { type NotificationDto } from '@financepilot/contracts';
import { useFormatter, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useNotificationText } from './use-notification-text';

/** Une notification : titre, texte, organisation, date ; un clic l'ouvre et la marque comme lue. */
export function NotificationItem({
  notification,
  currentOrganizationId,
  onRead,
  compact = false,
}: {
  notification: NotificationDto;
  currentOrganizationId: string;
  onRead: (notification: NotificationDto) => void;
  compact?: boolean;
}) {
  const t = useTranslations('notifications');
  const format = useFormatter();
  const text = useNotificationText()(notification);
  const unread = notification.readAt === null;
  const organization =
    notification.organization === null
      ? t('personal')
      : notification.organization.id !== currentOrganizationId
        ? notification.organization.name
        : null;

  const content = (
    <>
      <span className="flex items-start gap-2">
        <span
          aria-hidden="true"
          className={cn(
            'mt-1.5 size-2 shrink-0 rounded-full',
            unread ? 'bg-primary' : 'bg-transparent',
          )}
        />
        <span className="min-w-0 flex-1">
          <span className={cn('block', unread ? 'font-semibold' : 'font-medium')}>
            <bdi>{text.title}</bdi>
            {unread ? <span className="sr-only"> ({t('unread')})</span> : null}
          </span>
          <span className={cn('block text-muted-foreground', compact && 'line-clamp-2')}>
            <bdi>{text.body}</bdi>
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {organization ? (
              <>
                <bdi>{organization}</bdi> ·{' '}
              </>
            ) : null}
            <time dateTime={notification.createdAt}>
              {format.relativeTime(new Date(notification.createdAt))}
            </time>
          </span>
        </span>
      </span>
    </>
  );

  const className =
    'block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <li data-testid="notification" data-type={notification.type} data-unread={unread}>
      {notification.link ? (
        <Link
          href={notification.link}
          className={className}
          onClick={() => {
            onRead(notification);
          }}
        >
          {content}
        </Link>
      ) : (
        <button
          type="button"
          className={className}
          onClick={() => {
            onRead(notification);
          }}
        >
          {content}
        </button>
      )}
    </li>
  );
}
