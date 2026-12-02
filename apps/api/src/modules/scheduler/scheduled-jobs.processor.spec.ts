import { type Job, type Queue } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import { type AlertsService } from '../notifications/alerts.service';
import { type RetentionService } from '../organization-data/retention.service';
import { SCHEDULES, ScheduledJobsProcessor } from './scheduled-jobs.processor';

const setup = () => {
  const queue = { upsertJobScheduler: vi.fn().mockResolvedValue(undefined) };
  const alerts = { scan: vi.fn().mockResolvedValue({ notifications: 2 }) };
  const retention = { run: vi.fn().mockResolvedValue({ sessions: 1 }) };
  const processor = new ScheduledJobsProcessor(
    queue as unknown as Queue,
    alerts as unknown as AlertsService,
    retention as unknown as RetentionService,
  );
  return { processor, queue, alerts, retention };
};

describe('ScheduledJobsProcessor', () => {
  it('enregistre chaque planification à l’heure du Maroc (idempotent)', async () => {
    const { processor, queue } = setup();
    await processor.onApplicationBootstrap();
    expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(Object.keys(SCHEDULES).length);
    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      'alerts-scan',
      { pattern: '0 7 * * *', tz: 'Africa/Casablanca' },
      expect.objectContaining({ name: 'alerts-scan' }),
    );
  });

  it('aiguille les tâches et refuse les inconnues', async () => {
    const { processor, alerts, retention } = setup();
    await expect(processor.process({ name: 'alerts-scan' } as Job)).resolves.toEqual({
      notifications: 2,
    });
    await expect(processor.process({ name: 'maintenance' } as Job)).resolves.toEqual({
      sessions: 1,
    });
    expect(alerts.scan).toHaveBeenCalledOnce();
    expect(retention.run).toHaveBeenCalledOnce();
    await expect(processor.process({ name: 'nope' } as Job)).rejects.toThrow(/Job inconnu/);
  });
});
