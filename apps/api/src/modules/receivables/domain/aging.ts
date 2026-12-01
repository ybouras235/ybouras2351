import { type AgingBucket, type ScheduleBucket } from '@financepilot/contracts';

/** Jours écoulés depuis l'échéance (positif = en retard), dans le calendrier de l'organisation. */
export function daysPastDue(dueDate: string, today: string): number {
  return Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / 86_400_000,
  );
}

/** Tranches du CDC §4.11 : non échue, 1-30, 31-60, 61-90, plus de 90 jours. */
export function agingBucket(days: number): AgingBucket {
  if (days <= 0) return 'notDue';
  if (days <= 30) return 'd1to30';
  if (days <= 60) return 'd31to60';
  if (days <= 90) return 'd61to90';
  return 'over90';
}

/** Échéancier des paiements à venir : en retard, sous 7 jours, 8-30, 31-60, au-delà. */
export function scheduleBucket(days: number): ScheduleBucket {
  if (days > 0) return 'overdue';
  const until = -days;
  if (until <= 7) return 'next7';
  if (until <= 30) return 'd8to30';
  if (until <= 60) return 'd31to60';
  return 'later';
}
