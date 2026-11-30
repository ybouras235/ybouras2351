/** Noms des files BullMQ. Une file par famille de traitements (imports, exports, alertes…). */
export const QueueName = {
  SYSTEM: 'system',
  MAIL: 'mail',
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
