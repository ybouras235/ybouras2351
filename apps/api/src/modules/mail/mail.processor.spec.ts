import { Logger } from '@nestjs/common';
import { type Job } from 'bullmq';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Env } from '../../config/env.schema';
import { MailProcessor } from './mail.processor';
import { type MailJobData } from './mail.service';

const processor = new MailProcessor({
  SMTP_HOST: 'localhost',
  SMTP_PORT: 1025,
  SMTP_SECURE: false,
  SMTP_FROM: 'x <x@x.test>',
} as Env);
const job = (attemptsMade: number) =>
  ({
    id: '7',
    attemptsMade,
    opts: { attempts: 3 },
    data: { template: 'verify-email', to: 'secret@client.test' },
  }) as unknown as Job<MailJobData>;

describe('MailProcessor — échecs d’envoi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('avertit tant qu’une tentative reste, puis journalise une erreur, sans le destinataire', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    processor.onFailed(job(1), new Error('ECONNREFUSED'));
    expect(warn).toHaveBeenCalledWith(
      { jobId: '7', template: 'verify-email', attempt: 1, attempts: 3, reason: 'ECONNREFUSED' },
      expect.any(String),
    );
    processor.onFailed(job(3), new Error('ECONNREFUSED'));
    expect(error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([...warn.mock.calls, ...error.mock.calls])).not.toContain(
      'secret@client.test',
    );
  });
});
