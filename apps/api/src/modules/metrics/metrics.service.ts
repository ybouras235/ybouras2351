import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { type Queue } from 'bullmq';
import { collectDefaultMetrics, Gauge, Histogram, Registry } from 'prom-client';
import { QueueName } from '../../infra/queue/queues';

/**
 * Métriques Prometheus de l'API : processus Node (mémoire, boucle d'événements…), durée des
 * requêtes HTTP par route (modèle d'URL, jamais l'URL réelle : pas d'identifiants ni de données)
 * et profondeur des files BullMQ, lue au moment de la collecte.
 */
@Injectable()
export class MetricsService {
  readonly registry = new Registry();
  readonly httpDuration: Histogram<'method' | 'route' | 'status'>;

  constructor(
    @InjectQueue(QueueName.MAIL) private readonly mailQueue: Queue,
    @InjectQueue(QueueName.SYSTEM) private readonly systemQueue: Queue,
    @InjectQueue(QueueName.SCHEDULED) private readonly scheduledQueue: Queue,
  ) {
    this.registry.setDefaultLabels({ service: 'financepilot-api' });
    collectDefaultMetrics({ register: this.registry });
    this.httpDuration = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'Durée des requêtes HTTP, par méthode, modèle de route et code de statut',
      labelNames: ['method', 'route', 'status'],
      buckets: [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
      registers: [this.registry],
    });
    const queues = [this.mailQueue, this.systemQueue, this.scheduledQueue];
    new Gauge({
      name: 'queue_jobs',
      help: 'Jobs BullMQ par file et par état',
      labelNames: ['queue', 'state'],
      registers: [this.registry],
      async collect() {
        for (const queue of queues) {
          const counts = await queue.getJobCounts('waiting', 'active', 'delayed', 'failed');
          for (const [state, count] of Object.entries(counts))
            this.set({ queue: queue.name, state }, count);
        }
      },
    });
  }
}
