import { getQueueToken } from '@nestjs/bullmq';
import { type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { simpleParser } from 'mailparser';
import { type AddressInfo } from 'node:net';
import { SMTPServer } from 'smtp-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testEnv } from '../../../test/test-env';
import { QueueName } from '../../infra/queue/queues';
import { WorkerModule } from '../../worker.module';
import { type MailJobData } from './mail.service';

interface ReceivedMail {
  from: string;
  to: string;
  subject: string;
  text: string;
}

describe('Worker — envoi des emails par SMTP', () => {
  const received: ReceivedMail[] = [];
  let smtp: SMTPServer;
  let worker: INestApplicationContext;

  beforeAll(async () => {
    smtp = new SMTPServer({
      authOptional: true,
      disabledCommands: ['STARTTLS'],
      onData(stream, _session, callback) {
        simpleParser(stream)
          .then((mail) => {
            received.push({
              from: mail.from?.text ?? '',
              to: Array.isArray(mail.to) ? '' : (mail.to?.text ?? ''),
              subject: mail.subject ?? '',
              text: mail.text ?? '',
            });
            callback();
          })
          .catch(callback);
      },
    });
    await new Promise<void>((resolve) => smtp.listen(0, '127.0.0.1', resolve));
    const { port } = smtp.server.address() as AddressInfo;

    // Les autres tests d'intégration laissent des emails en file : on part d'une file vide.
    const redis = new Redis(testEnv().REDIS_URL);
    await redis.flushdb();
    redis.disconnect();

    worker = await NestFactory.createApplicationContext(
      WorkerModule.forRoot(testEnv({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(port) })),
      { logger: false },
    );
    await worker.init();
  });

  afterAll(async () => {
    await worker.close();
    await new Promise<void>((resolve) => {
      smtp.close(resolve);
    });
  });

  it('rend le modèle dans la langue du destinataire et le livre au serveur SMTP', async () => {
    const queue = worker.get<Queue<MailJobData>>(getQueueToken(QueueName.MAIL));
    await queue.add('invitation', {
      template: 'invitation',
      to: 'compta@atlas.test',
      locale: 'ar',
      params: {
        organizationName: '[DEMO] Atlas',
        inviterName: '[DEMO] Karim',
        roleLabel: 'المحاسب',
        link: 'http://localhost:3000/ar/invitation#token=abc',
      },
    });

    await expect.poll(() => received.length, { timeout: 10_000 }).toBe(1);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      to: 'compta@atlas.test',
      subject: 'دعوة للانضمام إلى [DEMO] Atlas على FinancePilot',
    });
    expect(received[0]?.from).toContain(testEnv().SMTP_FROM.replace(/^.*<|>$/g, ''));
    expect(received[0]?.text).toContain('http://localhost:3000/ar/invitation#token=abc');
    expect(received[0]?.text).toContain('فريق FinancePilot');
  });
});
