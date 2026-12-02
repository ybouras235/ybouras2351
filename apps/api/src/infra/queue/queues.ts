/** Noms des files BullMQ. Une file par famille de traitements (imports, exports, alertes…). */
export const QueueName = {
  SYSTEM: 'system',
  MAIL: 'mail',
  /** Tâches planifiées (worker) : alertes quotidiennes, maintenance et conservation. */
  SCHEDULED: 'scheduled',
} as const;

export type QueueName = (typeof QueueName)[keyof typeof QueueName];

export const SystemJob = {
  /** Job de diagnostic : vérifie de bout en bout la chaîne API → Redis → worker. */
  PING: 'ping',
} as const;

export interface PingJobData {
  requestedAt: string;
}

export interface PingJobResult {
  pong: true;
  requestedAt: string;
  processedAt: string;
}

export const ScheduledJob = {
  ALERTS_SCAN: 'alerts-scan',
  MAINTENANCE: 'maintenance',
} as const;
export type ScheduledJob = (typeof ScheduledJob)[keyof typeof ScheduledJob];
