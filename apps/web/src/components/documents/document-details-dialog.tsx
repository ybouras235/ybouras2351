'use client';

import { type DocumentDto, type FinancialAccountDto, Permission } from '@financepilot/contracts';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { useCan } from '@/components/session-context';
import { StatusBadge } from '@/components/transactions/status-badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { Link } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { todayLocal } from '@/lib/currency-options';
import { formatAmount, parseUserAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { DocumentStatusBadge } from './document-status-badge';

interface DetailsProps {
  organizationId: string;
  documentId: string | null;
  accounts: readonly FinancialAccountDto[];
  onClose: () => void;
  onChanged: () => void;
  onEdit: (document: DocumentDto) => void;
}

export function DocumentDetailsDialog({
  organizationId,
  documentId,
  accounts,
  onClose,
  onChanged,
  onEdit,
}: DetailsProps) {
  const t = useTranslations('documents');
  return (
    <Dialog
      open={documentId !== null}
      onClose={onClose}
      title={t('detailsTitle')}
      className="w-[min(44rem,calc(100vw-2rem))]"
    >
      {documentId ? (
        <DetailsBody
          key={documentId}
          organizationId={organizationId}
          documentId={documentId}
          accounts={accounts}
          onClose={onClose}
          onChanged={onChanged}
          onEdit={onEdit}
        />
      ) : null}
    </Dialog>
  );
}

type Mode = 'view' | 'pay' | 'cancel';

function DetailsBody({
  organizationId,
  documentId,
  accounts,
  onClose,
  onChanged,
  onEdit,
}: DetailsProps & { documentId: string }) {
  const t = useTranslations('documents');
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const canWrite = useCan(Permission.DOCUMENTS_WRITE);
  const canPay = useCan(Permission.TRANSACTIONS_WRITE);
  const canValidate = useCan(Permission.TRANSACTIONS_VALIDATE);
  const path = `/orgs/${organizationId}/documents/${documentId}`;
  const [detail, reload] = useResource<DocumentDto>(path);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('view');
  const [reason, setReason] = useState('');
  const [payment, setPayment] = useState({
    accountId: '',
    date: todayLocal(),
    amount: '',
    validate: canValidate,
  });

  if (detail.status === 'loading') return <p role="status">{t('loading')}</p>;
  if (detail.status === 'error') return <Alert variant="error">{errorMessage(detail.error)}</Alert>;
  const document = detail.data;
  const tKind = (key: string) => t(`${document.kind}.${key}` as Parameters<typeof t>[0]);
  const date = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), { dateStyle: 'long' });
  const amount = (value: string) => formatAmount(value, document.currency, locale);

  const act = async (action: () => Promise<unknown>, closeAfter = false) => {
    setError(null);
    try {
      await action();
      onChanged();
      if (closeAfter) onClose();
      else {
        setMode('view');
        reload();
      }
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const isDraft = document.lifecycle === 'DRAFT';
  const isIssued = document.lifecycle === 'ISSUED';
  // Le reste dû n'est jamais négatif : il est non nul dès qu'il contient un chiffre non nul.
  const payable = isIssued && /[1-9]/.test(document.remaining);
  const payAccounts = accounts.filter((a) => a.isActive && a.currency === document.currency);
  const payAmount = parseUserAmount(payment.amount);
  const startPayment = () => {
    setPayment({
      accountId: payAccounts[0]?.id ?? '',
      date: todayLocal(),
      amount: document.remaining,
      validate: canValidate,
    });
    setMode('pay');
  };

  const rows: [string, ReactNode][] = [
    [tKind('counterparty'), document.counterparty ? <bdi>{document.counterparty.name}</bdi> : '—'],
    [t('reference'), document.reference ?? '—'],
    [t('issueDate'), date(document.issueDate)],
    [
      t('dueDate'),
      <>
        {date(document.dueDate)}
        {document.status === 'OVERDUE' ? (
          <span className="ms-2 text-xs text-danger">
            {t('overdueDays', { days: document.overdueDays })}
          </span>
        ) : null}
      </>,
    ],
    [t('category'), document.category?.name ?? t('uncategorized')],
    [t('status'), <DocumentStatusBadge key="status" status={document.status} />],
  ];

  return (
    <div className="flex flex-col gap-5">
      {document.description ? (
        <p className="text-base font-medium">
          <bdi>{document.description}</bdi>
        </p>
      ) : null}
      {document.cancelReason ? (
        <Alert variant="info">{t('cancelledBecause', { reason: document.cancelReason })}</Alert>
      ) : null}
      <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <dl className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/40 p-3 text-sm sm:grid-cols-3">
        {(
          [
            ['subtotalShort', document.subtotal],
            ['taxAmountRate', document.taxAmount],
            ['total', document.total],
            ['paid', document.paidAmount],
            ['remaining', document.remaining],
          ] as const
        ).map(([key, value]) => (
          <div key={key}>
            <dt className="text-xs text-muted-foreground">{t(key, { rate: document.taxRate })}</dt>
            <dd
              className={
                key === 'remaining'
                  ? 'text-base font-semibold tabular-nums'
                  : 'font-medium tabular-nums'
              }
              data-testid={`document-${key}`}
            >
              {amount(value)}
            </dd>
          </div>
        ))}
      </dl>

      {error ? <Alert variant="error">{error}</Alert> : null}

      {mode === 'pay' ? (
        <form
          className="flex flex-col gap-3 rounded-lg border p-3"
          aria-label={tKind('recordPayment')}
          onSubmit={(event) => {
            event.preventDefault();
            void act(() =>
              apiFetch(`${path}/payments`, {
                method: 'POST',
                body: {
                  accountId: payment.accountId,
                  date: payment.date,
                  amount: payAmount,
                  validate: payment.validate,
                },
              }),
            );
          }}
        >
          <p className="text-sm font-medium">{tKind('recordPayment')}</p>
          {payAccounts.length === 0 ? (
            <Alert variant="error">
              {t('noAccountInCurrency', { currency: document.currency })}
            </Alert>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-sm">
              {t('account')}
              <Select
                value={payment.accountId}
                onChange={(event) => {
                  setPayment({ ...payment, accountId: event.target.value });
                }}
              >
                {payAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {t('paymentDate')}
              <Input
                type="date"
                value={payment.date}
                onChange={(event) => {
                  setPayment({ ...payment, date: event.target.value });
                }}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {t('paymentAmount', { currency: document.currency })}
              <Input
                inputMode="decimal"
                className="tabular-nums"
                value={payment.amount}
                onChange={(event) => {
                  setPayment({ ...payment, amount: event.target.value });
                }}
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">{tKind('paymentHint')}</p>
          {canValidate ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--primary)]"
                checked={payment.validate}
                onChange={(event) => {
                  setPayment({ ...payment, validate: event.target.checked });
                }}
              />
              {t('validatePayment')}
            </label>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setMode('view');
              }}
            >
              {t('back')}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={payAccounts.length === 0 || payAmount === null || payAmount.startsWith('-')}
            >
              {t('savePayment')}
            </Button>
          </div>
        </form>
      ) : null}

      {mode === 'cancel' ? (
        <form
          className="flex flex-col gap-2 rounded-lg border p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void act(() => apiFetch(`${path}/cancel`, { method: 'POST', body: { reason } }));
          }}
        >
          <label htmlFor="cancel-reason" className="text-sm font-medium">
            {t('cancelReason')}
          </label>
          <Input
            id="cancel-reason"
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
                setMode('view');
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
              {t('confirmCancel')}
            </Button>
          </div>
        </form>
      ) : null}

      {mode === 'view' && canWrite ? (
        <div className="flex flex-wrap gap-2">
          {isDraft ? (
            <Button
              size="sm"
              onClick={() => void act(() => apiFetch(`${path}/issue`, { method: 'POST' }))}
            >
              {t('issue')}
            </Button>
          ) : null}
          {payable && canPay ? (
            <Button size="sm" onClick={startPayment}>
              {tKind('recordPayment')}
            </Button>
          ) : null}
          {document.lifecycle !== 'CANCELLED' ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onEdit(document);
              }}
            >
              {t('edit')}
            </Button>
          ) : null}
          {isIssued ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setMode('cancel');
              }}
            >
              {t('cancelDocument')}
            </Button>
          ) : null}
          {isDraft ? (
            <ConfirmButton
              size="sm"
              variant="ghost"
              title={t('deleteTitle')}
              description={t('deleteDescription')}
              confirmLabel={t('delete')}
              onConfirm={() => void act(() => apiFetch(path, { method: 'DELETE' }), true)}
            >
              {t('delete')}
            </ConfirmButton>
          ) : null}
        </div>
      ) : null}
      {isDraft ? <p className="text-xs text-muted-foreground">{t('draftHint')}</p> : null}

      <section aria-labelledby="document-payments">
        <h3 id="document-payments" className="text-sm font-semibold">
          {t('payments')}
        </h3>
        {document.payments && document.payments.length > 0 ? (
          <ul className="mt-2 divide-y rounded-lg border text-sm">
            {document.payments.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                data-testid="document-payment"
              >
                <span>
                  {date(entry.date)} · <bdi>{entry.transaction.account.name}</bdi>
                </span>
                <span className="flex items-center gap-2">
                  <strong className="tabular-nums">{amount(entry.amount)}</strong>
                  <StatusBadge status={entry.transaction.status} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">{t('noPayments')}</p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          {t('paymentsHint')}{' '}
          <Link
            href={`/o/${organizationId}/transactions?q=${encodeURIComponent(document.reference ?? '')}`}
            className="underline"
          >
            {t('seeTransactions')}
          </Link>
        </p>
      </section>
    </div>
  );
}
