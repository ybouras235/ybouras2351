'use client';

import { type NotificationDto, type NotificationListDto } from '@financepilot/contracts';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { cn } from '@/lib/utils';
import { useOrganization } from '../session-context';
import { NotificationItem } from './notification-item';
import { NotificationPreferences } from './notification-preferences';

type Filter = 'all' | 'unread';

/** Page des notifications : liste paginée, filtre non lues, préférences d'email. */
export function NotificationsPanel() {
  const t = useTranslations('notifications');
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const [filter, setFilter] = useState<Filter>('all');
  const [items, setItems] = useState<NotificationDto[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (after: string | null) => {
      const query = new URLSearchParams({ limit: '20' });
      if (filter === 'unread') query.set('unread', 'true');
      if (after) query.set('cursor', after);
      return apiFetch<NotificationListDto>(`/notifications?${query.toString()}`);
    },
    [filter],
  );

  useEffect(() => {
    let cancelled = false;
    fetchPage(null).then(
      (page) => {
        if (cancelled) return;
        setItems(page.items);
        setCursor(page.nextCursor);
        setUnread(page.unreadCount);
      },
      (e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fetchPage, errorMessage]);

  const loadMore = () => {
    if (!cursor) return;
    fetchPage(cursor).then(
      (page) => {
        setItems((current) => [...(current ?? []), ...page.items]);
        setCursor(page.nextCursor);
      },
      (e: unknown) => {
        setError(errorMessage(e));
      },
    );
  };

  const markRead = (notification: NotificationDto) => {
    if (notification.readAt !== null) return;
    const readAt = new Date().toISOString();
    setItems((list) => list?.map((n) => (n.id === notification.id ? { ...n, readAt } : n)) ?? null);
    setUnread((value) => Math.max(0, value - 1));
    void apiFetch(`/notifications/${notification.id}/read`, { method: 'POST' }).catch(
      () => undefined,
    );
  };

  const markAll = () => {
    apiFetch('/notifications/read-all', { method: 'POST' }).then(
      () => {
        const readAt = new Date().toISOString();
        setItems((list) => list?.map((n) => ({ ...n, readAt: n.readAt ?? readAt })) ?? null);
        setUnread(0);
      },
      (e: unknown) => {
        setError(errorMessage(e));
      },
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {error ? <Alert variant="error">{error}</Alert> : null}
      <Card className="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
          <div role="group" aria-label={t('filterLabel')} className="flex gap-1">
            {(['all', 'unread'] as const).map((value) => (
              <Button
                key={value}
                variant="ghost"
                size="sm"
                aria-pressed={filter === value}
                className={cn(filter === value && 'bg-muted font-semibold')}
                onClick={() => {
                  if (value === filter) return;
                  setItems(null);
                  setFilter(value);
                }}
              >
                {value === 'all' ? t('filterAll') : t('filterUnread')}
              </Button>
            ))}
          </div>
          {unread > 0 ? (
            <Button variant="outline" size="sm" className="ms-auto" onClick={markAll}>
              {t('markAllRead')}
            </Button>
          ) : null}
        </div>
        <div className="p-2">
          {items === null ? (
            <p role="status" className="p-3 text-sm text-muted-foreground">
              {t('loading')}
            </p>
          ) : items.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">
              {filter === 'unread' ? t('emptyUnread') : t('empty')}
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {items.map((n) => (
                <NotificationItem
                  key={n.id}
                  notification={n}
                  currentOrganizationId={organization.id}
                  onRead={markRead}
                />
              ))}
            </ul>
          )}
          {cursor ? (
            <div className="p-2">
              <Button variant="outline" size="sm" onClick={loadMore}>
                {t('loadMore')}
              </Button>
            </div>
          ) : null}
        </div>
      </Card>
      <NotificationPreferences />
    </div>
  );
}
