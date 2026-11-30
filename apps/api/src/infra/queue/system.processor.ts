import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job } from 'bullmq';
import { type PingJobData, type PingJobResult, QueueName, SystemJob } from './queues';

@Processor(QueueName.SYSTEM)
export class SystemProcessor extends WorkerHost {
  private readonly logger = new Logger(SystemProcessor.name);

  process(job: Job<PingJobData>): Promise<PingJobResult> {
    if (job.name !== SystemJob.PING) {
      return Promise.reject(new Error(`Job inconnu sur la file ${QueueName.SYSTEM} : ${job.name}`));
    }
    const result: PingJobResult = {
      pong: true,
      requestedAt: job.data.requestedAt,
      processedAt: new Date().toISOString(),
    };
    this.logger.log({ jobId: job.id, ...result }, 'Job ping traité');
    return Promise.resolve(result);
  }
}
