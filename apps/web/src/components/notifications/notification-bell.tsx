'use client';

import { type NotificationDto, type NotificationListDto } from '@financepilot/contracts';
import { Bell } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { useOrganization } from '../session-context';
import { NotificationItem } from './notification-item';

const POLL_MS = 60_000;

/**
 * Cloche de l'en-tête : nombre de non lues (rafraîchi chaque minute et au retour sur l'onglet)
 * et panneau des dernières notifications.
 */
export function NotificationBell() {
  const t = useTranslations('notifications');
  const organization = useOrganization();
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<NotificationDto[] | null>(null);
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const refreshCount = useCallback(() => {
    apiFetch<{ count: number }>('/notifications/unread-count').then(
      (r) => {
        setCount(r.count);
      },
      () => undefined,
    );
  }, []);

  useEffect(() => {
    refreshCount();
    const timer = window.setInterval(refreshCount, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshCount();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshCount]);

  const load = useCallback(() => {
    apiFetch<NotificationListDto>('/notifications?limit=8').then(
      (r) => {
        setList(r.items);
        setCount(r.unreadCount);
      },
      () => {
        setList([]);
      },
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    load();
    heading.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open, load]);

  const markRead = (notification: NotificationDto) => {
    setOpen(false);
    if (notification.readAt !== null) return;
    void apiFetch(`/notifications/${notification.id}/read`, { method: 'POST' }).then(
      refreshCount,
      () => undefined,
    );
  };

  const markAll = () => {
    void apiFetch('/notifications/read-all', { method: 'POST' }).then(
      () => {
        setCount(0);
        setList(
          (items) =>
            items?.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })) ?? null,
        );
      },
      () => undefined,
    );
  };

  return (
    <div ref={container} className="relative">
      <Button
        ref={button}
        variant="outline"
        size="icon"
        className="relative"
        aria-label={t('bellLabel', { count })}
        aria-expanded={open}
        aria-controls={panelId}
        data-testid="notification-bell"
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <Bell aria-hidden="true" />
        {count > 0 ? (
          <span
            aria-hidden="true"
            data-testid="notification-count"
            className="absolute -end-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-none text-primary-foreground"
          >
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </Button>
      {open ? (
        <div
          id={panelId}
          role="region"
          aria-labelledby={`${panelId}-title`}
          className="fixed inset-x-4 top-16 z-40 flex max-h-[70dvh] flex-col rounded-2xl border bg-surface text-surface-foreground shadow-xl sm:absolute sm:inset-x-auto sm:end-0 sm:top-11 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
            <h2
              ref={heading}
              id={`${panelId}-title`}
              tabIndex={-1}
              className="font-semibold focus:outline-none"
            >
              {t('panelTitle')}
            </h2>
            {count > 0 ? (
              <Button variant="ghost" size="sm" onClick={markAll}>
                {t('markAllRead')}
              </Button>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {list === null ? (
              <p role="status" className="p-3 text-sm text-muted-foreground">
                {t('loading')}
              </p>
            ) : list.length === 0 ? (
              <p className="p-3 text-sm text-muted-foreground">{t('empty')}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {list.map((n) => (
                  <NotificationItem
                    key={n.id}
                    notification={n}
                    currentOrganizationId={organization.id}
                    onRead={markRead}
                    compact
                  />
                ))}
              </ul>
            )}
          </div>
          <div className="border-t p-2">
            <Link
              href={`/o/${organization.id}/notifications`}
              className="block rounded-lg px-3 py-2 text-center text-sm font-medium text-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => {
                setOpen(false);
              }}
            >
              {t('viewAll')}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
