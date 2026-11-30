import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import { type Locale } from '@financepilot/contracts';
import { Queue } from 'bullmq';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { QueueName } from '../../infra/queue/queues';
import { type MailParams, type MailTemplate } from './templates';

export interface MailJobData<T extends MailTemplate = MailTemplate> {
  template: T;
  to: string;
  locale: Locale;
  params: MailParams[T];
}

/**
 * Envoi d'emails transactionnels : le message est placé dans la file « mail » et envoyé par le
 * worker (tentatives automatiques). Les jobs réussis sont supprimés aussitôt : les liens
 * contenant des jetons ne restent pas dans Redis.
 */
@Injectable()
export class MailService {
  constructor(
    @InjectQueue(QueueName.MAIL) private readonly queue: Queue<MailJobData>,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  async send<T extends MailTemplate>(job: MailJobData<T>): Promise<void> {
    await this.queue.add(job.template, job, { removeOnComplete: true, attempts: 5 });
  }

  /** Lien vers une page du frontend. */
  page(locale: Locale, path: string): string {
    return `${new URL(this.config.WEB_ORIGIN).origin}/${locale}${path}`;
  }

  /** Lien à jeton. Le jeton est placé dans le fragment (#) : il n'est jamais envoyé aux serveurs. */
  link(locale: Locale, path: string, token: string): string {
    return `${this.page(locale, path)}#token=${encodeURIComponent(token)}`;
  }
}
