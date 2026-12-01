'use client';

import {
  Permission,
  type TransactionDto,
  type TransactionHistoryEntryDto,
} from '@financepilot/contracts';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { useCan } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Link } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { AmountCell } from './amount-cell';
import { StatusBadge } from './status-badge';

interface DetailsProps {
  organizationId: string;
  transaction: TransactionDto | null;
  onClose: () => void;
  onChanged: () => void;
  onEdit: (transaction: TransactionDto) => void;
}

export function TransactionDetailsDialog({
  organizationId,
  transaction,
  onClose,
  onChanged,
  onEdit,
}: DetailsProps) {
  const t = useTranslations('transactions');
  return (
    <Dialog
      open={transaction !== null}
      onClose={onClose}
      title={t('detailsTitle')}
      className="w-[min(40rem,calc(100vw-2rem))]"
    >
      {transaction ? (
        <DetailsBody
          key={`${transaction.id}-${transaction.version}`}
          organizationId={organizationId}
          transaction={transaction}
          onClose={onClose}
          onChanged={onChanged}
          onEdit={onEdit}
        />
      ) : null}
    </Dialog>
  );
}

function DetailsBody({
  organizationId,
  transaction,
  onClose,
  onChanged,
  onEdit,
}: DetailsProps & { transaction: TransactionDto }) {
  const t = useTranslations('transactions');
  const tTypes = useTranslations('transactionTypes');
  const tActions = useTranslations('auditActions');
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const canWrite = useCan(Permission.TRANSACTIONS_WRITE);
  const canValidate = useCan(Permission.TRANSACTIONS_VALIDATE);
  const path = `/orgs/${organizationId}/transactions/${transaction.id}`;
  const [history] = useResource<TransactionHistoryEntryDto[]>(`${path}/history`);
  const [error, setError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');

  const act = async (action: () => Promise<unknown>, closeAfter = false) => {
    setError(null);
    try {
      await action();
      onChanged();
      if (closeAfter) onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const isDraft = transaction.status === 'DRAFT';
  const isTransfer = transaction.type === 'TRANSFER';
  const rows: [string, ReactNode][] = [
    [t('type'), tTypes(transaction.type)],
    [t('date'), format.dateTime(new Date(`${transaction.date}T12:00:00Z`), { dateStyle: 'long' })],
    [t('amount'), <AmountCell key="amount" transaction={transaction} locale={locale} />],
    [
      t('account'),
      isTransfer && transaction.counterpartAccount
        ? transaction.direction === 'OUT'
          ? `${transaction.account.name} → ${transaction.counterpartAccount.name}`
          : `${transaction.counterpartAccount.name} → ${transaction.account.name}`
        : transaction.account.name,
    ],
    [
      t('category'),
      transaction.category?.name ??
        (isTransfer || transaction.type === 'ADJUSTMENT' ? '—' : t('uncategorized')),
    ],
    ...(transaction.counterparty
      ? ([
          [
            transaction.type === 'INCOME' ? t('customer') : t('supplier'),
            <bdi key="party">{transaction.counterparty.name}</bdi>,
          ],
        ] as [string, ReactNode][])
      : []),
    ...(transaction.document
      ? ([
          [
            t('linkedDocument'),
            <Link
              key="document"
              href={`/o/${organizationId}/${transaction.document.kind === 'INVOICE' ? 'revenues' : 'expenses'}?q=${encodeURIComponent(transaction.document.reference ?? '')}`}
              className="underline"
            >
              {transaction.document.reference ?? t('linkedDocumentNoRef')}
            </Link>,
          ],
        ] as [string, ReactNode][])
      : []),
    [t('externalRef'), transaction.externalRef ?? '—'],
    [t('status'), <StatusBadge key="status" status={transaction.status} />],
  ];

  return (
    <div className="flex flex-col gap-5">
      <p className="text-base font-medium">
        <bdi>{transaction.description}</bdi>
      </p>
      {transaction.voidReason ? (
        <Alert variant="info">{t('voidedBecause', { reason: transaction.voidReason })}</Alert>
      ) : null}
      {isTransfer ? <p className="text-sm text-muted-foreground">{t('transferNote')}</p> : null}
      {transaction.document ? (
        <p className="text-sm text-muted-foreground">{t('paymentNote')}</p>
      ) : null}
      <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {error ? <Alert variant="error">{error}</Alert> : null}

      {voiding ? (
        <form
          className="flex flex-col gap-2 rounded-lg border p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void act(() => apiFetch(`${path}/void`, { method: 'POST', body: { reason } }), true);
          }}
        >
          <label htmlFor="void-reason" className="text-sm font-medium">
            {t('voidReason')}
          </label>
          <Input
            id="void-reason"
            value={reason}
            minLength={3}
            required
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setVoiding(false);
              }}
            >
              {t('back')}
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-danger text-white hover:bg-danger/90"
              disabled={reason.trim().length < 3}
            >
              {t('confirmVoid')}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {isDraft && canValidate ? (
            <Button
              size="sm"
              onClick={() => void act(() => apiFetch(`${path}/validate`, { method: 'POST' }), true)}
            >
              {isTransfer ? t('validateTransfer') : t('validate')}
            </Button>
          ) : null}
          {isDraft && canWrite && !isTransfer && !transaction.document ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onEdit(transaction);
              }}
            >
              {t('edit')}
            </Button>
          ) : null}
          {transaction.status !== 'VOIDED' && canValidate ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setVoiding(true);
              }}
            >
              {isTransfer ? t('voidTransfer') : t('void')}
            </Button>
          ) : null}
          {isDraft && canWrite ? (
            <ConfirmButton
              size="sm"
              variant="ghost"
              title={t('deleteTitle')}
              description={isTransfer ? t('deleteTransferDescription') : t('deleteDescription')}
              confirmLabel={t('delete')}
              onConfirm={() => void act(() => apiFetch(path, { method: 'DELETE' }), true)}
            >
              {t('delete')}
            </ConfirmButton>
          ) : null}
        </div>
      )}

      <section aria-labelledby="transaction-history">
        <h3 id="transaction-history" className="text-sm font-semibold">
          {t('history')}
        </h3>
        {history.status === 'success' ? (
          <ol className="mt-2 flex flex-col gap-1.5 border-s ps-4 text-sm">
            {history.data.map((entry) => {
              const key = entry.action.replaceAll('.', '_') as Parameters<typeof tActions>[0];
              return (
                <li key={entry.id}>
                  <span className="font-medium">
                    {tActions.has(key) ? tActions(key) : entry.action}
                  </span>{' '}
                  <span className="text-muted-foreground">
                    — <bdi>{entry.actor?.fullName ?? t('system')}</bdi>,{' '}
                    {format.dateTime(new Date(entry.createdAt), {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : null}
      </section>
    </div>
  );
}
