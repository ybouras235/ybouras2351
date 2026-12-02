import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { type Job, Queue } from 'bullmq';
import { QueueName, ScheduledJob } from '../../infra/queue/queues';
import { AlertsService } from '../notifications/alerts.service';
import { RetentionService } from '../organization-data/retention.service';

/** Planning des tâches, à l'heure du Maroc (heure des utilisateurs du MVP). */
export const SCHEDULES: Record<ScheduledJob, { pattern: string; tz: string }> = {
  [ScheduledJob.MAINTENANCE]: { pattern: '30 3 * * *', tz: 'Africa/Casablanca' },
  [ScheduledJob.ALERTS_SCAN]: { pattern: '0 7 * * *', tz: 'Africa/Casablanca' },
};

/**
 * Tâches planifiées du worker. Les planifications BullMQ sont enregistrées dans Redis au
 * démarrage (idempotent) : plusieurs workers ne déclenchent jamais deux fois la même tâche.
 */
@Processor(QueueName.SCHEDULED)
export class ScheduledJobsProcessor extends WorkerHost implements OnApplicationBootstrap {
  private readonly logger = new Logger(ScheduledJobsProcessor.name);

  constructor(
    @InjectQueue(QueueName.SCHEDULED) private readonly queue: Queue,
    private readonly alerts: AlertsService,
    private readonly retention: RetentionService,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    for (const [name, schedule] of Object.entries(SCHEDULES)) {
      await this.queue.upsertJobScheduler(name, schedule, {
        name,
        opts: { attempts: 1, removeOnComplete: { count: 30 }, removeOnFail: { count: 30 } },
      });
    }
    this.logger.log(SCHEDULES, 'Tâches planifiées enregistrées');
  }

  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case ScheduledJob.ALERTS_SCAN:
        return this.alerts.scan();
      case ScheduledJob.MAINTENANCE:
        return this.retention.run();
      default:
        throw new Error(`Job inconnu sur la file ${QueueName.SCHEDULED} : ${job.name}`);
    }
  }
}
