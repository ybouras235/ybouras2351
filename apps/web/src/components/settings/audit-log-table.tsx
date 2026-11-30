'use client';

import { type AuditLogDto, type Paginated, Permission } from '@financepilot/contracts';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TableScroll } from '@/components/ui/table-scroll';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { useCan, useOrganization } from '../session-context';

const PAGE_SIZE = 25;

export function AuditLogTable() {
  const t = useTranslations('audit');
  const tActions = useTranslations('auditActions');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const { id } = useOrganization();
  const canRead = useCan(Permission.AUDIT_READ);
  const [page, setPage] = useState(1);
  const [logs] = useResource<Paginated<AuditLogDto>>(
    canRead ? `/orgs/${id}/audit-logs?page=${page}&pageSize=${PAGE_SIZE}` : null,
  );

  if (!canRead) return <Alert variant="info">{t('forbidden')}</Alert>;

  const actionLabel = (action: string) => {
    const key = action.replaceAll('.', '_') as Parameters<typeof tActions>[0];
    return tActions.has(key) ? tActions(key) : action;
  };

  return (
    <Card className="p-0">
      {logs.status === 'loading' ? (
        <p className="p-6" role="status">
          {t('loading')}
        </p>
      ) : null}
      {logs.status === 'error' ? (
        <Alert variant="error" className="m-6">
          {errorMessage(logs.error)}
        </Alert>
      ) : null}
      {logs.status === 'success' ? (
        <>
          <TableScroll label={t('title')}>
            <table className="w-full text-sm">
              <caption className="sr-only">{t('title')}</caption>
              <thead className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="px-6 py-2 text-start font-medium">
                    {t('when')}
                  </th>
                  <th scope="col" className="px-6 py-2 text-start font-medium">
                    {t('who')}
                  </th>
                  <th scope="col" className="px-6 py-2 text-start font-medium">
                    {t('action')}
                  </th>
                  <th scope="col" className="hidden px-6 py-2 text-start font-medium lg:table-cell">
                    {t('details')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logs.data.data.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-6 py-3 tabular-nums text-muted-foreground">
                      {format.dateTime(new Date(log.createdAt), {
                        dateStyle: 'short',
                        timeStyle: 'medium',
                      })}
                    </td>
                    <td className="px-6 py-3">
                      <bdi>{log.actor?.fullName ?? t('system')}</bdi>
                    </td>
                    <td className="px-6 py-3">{actionLabel(log.action)}</td>
                    <td className="hidden max-w-md px-6 py-3 lg:table-cell">
                      {log.after !== null || log.before !== null ? (
                        <code className="block truncate text-xs text-muted-foreground" dir="ltr">
                          {JSON.stringify(log.after ?? log.before)}
                        </code>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          {logs.data.meta.total === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">{t('empty')}</p>
          ) : null}
          <div className="flex items-center justify-between gap-2 border-t px-6 py-3 text-sm">
            <span className="text-muted-foreground">
              {t('pageOf', {
                page,
                pages: Math.max(1, Math.ceil(logs.data.meta.total / PAGE_SIZE)),
              })}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => p - 1);
                }}
              >
                {t('previous')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page * PAGE_SIZE >= logs.data.meta.total}
                onClick={() => {
                  setPage((p) => p + 1);
                }}
              >
                {t('next')}
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </Card>
  );
}
