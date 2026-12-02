'use client';

import { type NotificationDto } from '@financepilot/contracts';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { isolateValues } from '@/lib/bidi';
import { formatAmount, numberLocale } from '@/lib/money-format';

export interface NotificationText {
  title: string;
  body: string;
}

/**
 * Texte d'une notification dans la langue de l'interface. Le serveur ne stocke que le type et
 * les paramètres : changer de langue traduit aussi les notifications déjà reçues.
 */
export function useNotificationText(): (notification: NotificationDto) => NotificationText {
  const t = useTranslations('notifications');
  const tRoles = useTranslations('roles');
  const format = useFormatter();
  const locale = useLocale();

  return useCallback(
    (n: NotificationDto): NotificationText => {
      // Date métier « AAAA-MM-JJ » : affichée à midi UTC pour éviter tout décalage de jour.
      const date = (value: string) =>
        format.dateTime(new Date(value.length === 10 ? `${value}T12:00:00Z` : value), {
          dateStyle: 'medium',
        });
      const money = (amount: string, currency: string) => formatAmount(amount, currency, locale);
      const ratio = (value: string | null) =>
        value === null
          ? '—'
          : new Intl.NumberFormat(numberLocale(locale), { style: 'percent' }).format(Number(value));

      switch (n.type) {
        case 'INVOICE_OVERDUE':
        case 'BILL_DUE_SOON': {
          const p = n.params;
          const values = {
            reference: p.reference ?? 'none',
            counterparty: p.counterparty ?? t('unknownCounterparty'),
            amount: money(p.remaining, p.currency),
            days: n.type === 'INVOICE_OVERDUE' ? n.params.daysPastDue : n.params.daysUntilDue,
            date: date(p.dueDate),
          };
          return {
            title: t(`text.${n.type}.title`, isolateValues(values)),
            body: t(`text.${n.type}.body`, isolateValues(values)),
          };
        }
        case 'BUDGET_EXCEEDED':
        case 'BUDGET_WARNING': {
          const p = n.params;
          const values = {
            budget: p.budget,
            category: p.category,
            actual: money(p.actual, p.currency),
            budgeted: money(p.budgeted, p.currency),
            ratio: ratio(p.ratio),
          };
          return {
            title: t(`text.${n.type}.title`, isolateValues(values)),
            body: t(`text.${n.type}.body`, isolateValues(values)),
          };
        }
        case 'LOW_CASH': {
          const values = {
            amount: money(n.params.minBalance, n.params.currency),
            date: date(n.params.date),
          };
          return {
            title: t('text.LOW_CASH.title'),
            body: t('text.LOW_CASH.body', isolateValues(values)),
          };
        }
        case 'INVITATION_RECEIVED': {
          const values = { ...n.params, role: tRoles(n.params.role) };
          return {
            title: t('text.INVITATION_RECEIVED.title', isolateValues(values)),
            body: t('text.INVITATION_RECEIVED.body', isolateValues(values)),
          };
        }
        case 'MEMBER_JOINED': {
          const values = { ...n.params, role: tRoles(n.params.role) };
          return {
            title: t('text.MEMBER_JOINED.title'),
            body: t('text.MEMBER_JOINED.body', isolateValues(values)),
          };
        }
        case 'ROLE_CHANGED': {
          const values = {
            actor: n.params.actor,
            role: tRoles(n.params.role),
            previousRole: tRoles(n.params.previousRole),
          };
          return {
            title: t('text.ROLE_CHANGED.title'),
            body: t('text.ROLE_CHANGED.body', isolateValues(values)),
          };
        }
        case 'MEMBER_REMOVED':
        case 'ORG_DELETION_CANCELLED':
          return {
            title: t(`text.${n.type}.title`, isolateValues(n.params)),
            body: t(`text.${n.type}.body`, isolateValues(n.params)),
          };
        case 'DATA_EXPORTED':
          return {
            title: t('text.DATA_EXPORTED.title'),
            body: t('text.DATA_EXPORTED.body', isolateValues(n.params)),
          };
        case 'ORG_DELETION_SCHEDULED': {
          const values = { ...n.params, date: date(n.params.date) };
          return {
            title: t('text.ORG_DELETION_SCHEDULED.title', isolateValues(values)),
            body: t('text.ORG_DELETION_SCHEDULED.body', isolateValues(values)),
          };
        }
      }
    },
    [t, tRoles, format, locale],
  );
}
