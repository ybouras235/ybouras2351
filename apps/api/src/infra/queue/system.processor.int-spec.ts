import { getQueueToken } from '@nestjs/bullmq';
import { type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type Queue, QueueEvents } from 'bullmq';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testEnv } from '../../../test/test-env';
import { WorkerModule } from '../../worker.module';
import { type PingJobData, type PingJobResult, QueueName, SystemJob } from './queues';
import { redisOptionsFromUrl } from '../redis/redis-options';

describe('Worker — file système', () => {
  const env = testEnv();
  let worker: INestApplicationContext;
  let events: QueueEvents;

  beforeAll(async () => {
    worker = await NestFactory.createApplicationContext(WorkerModule.forRoot(env), {
      logger: false,
    });
    await worker.init();
    events = new QueueEvents(QueueName.SYSTEM, {
      connection: { ...redisOptionsFromUrl(env.REDIS_URL), maxRetriesPerRequest: null },
    });
    await events.waitUntilReady();
  });

  afterAll(async () => {
    await events.close();
    await worker.close();
  });

  it('consomme un job ping ajouté dans la file', async () => {
    const queue = worker.get<Queue<PingJobData, PingJobResult>>(getQueueToken(QueueName.SYSTEM));
    const requestedAt = new Date().toISOString();
    const job = await queue.add(SystemJob.PING, { requestedAt });
    const result = await job.waitUntilFinished(events, 10_000);
    expect(result).toMatchObject({ pong: true, requestedAt });
  });

  it('échoue explicitement sur un job inconnu', async () => {
    const queue = worker.get<Queue<PingJobData, PingJobResult>>(getQueueToken(QueueName.SYSTEM));
    const job = await queue.add('inconnu', { requestedAt: '' }, { attempts: 1 });
    await expect(job.waitUntilFinished(events, 10_000)).rejects.toThrow('Job inconnu');
  });
});
