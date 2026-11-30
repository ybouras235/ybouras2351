/**
 * Diagnostic : ajoute un job « ping » dans la file système et attend son traitement par le worker.
 * Usage : pnpm --filter @financepilot/api queue:ping   (le worker doit tourner)
 */
import { Queue, QueueEvents } from 'bullmq';
import { validateEnv } from '../config/env.schema';
import { loadRootEnvFile } from '../config/load-env-file';
import { type PingJobData, type PingJobResult, QueueName, SystemJob } from '../infra/queue/queues';
import { redisOptionsFromUrl } from '../infra/redis/redis-options';

async function main(): Promise<void> {
  loadRootEnvFile();
  const env = validateEnv(process.env);
  const connection = { ...redisOptionsFromUrl(env.REDIS_URL), maxRetriesPerRequest: null };
  const queue = new Queue<PingJobData, PingJobResult>(QueueName.SYSTEM, { connection });
  const events = new QueueEvents(QueueName.SYSTEM, { connection });
  try {
    const job = await queue.add(SystemJob.PING, { requestedAt: new Date().toISOString() });
    const result = await job.waitUntilFinished(events, 10_000);
    process.stdout.write(`Job ${String(job.id)} traité : ${JSON.stringify(result)}\n`);
  } finally {
    await Promise.all([queue.close(), events.close()]);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});
