import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { type Job } from 'bullmq';
import { createTransport, type Transporter } from 'nodemailer';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { QueueName } from '../../infra/queue/queues';
import { type MailJobData } from './mail.service';
import { renderMail } from './templates';

@Processor(QueueName.MAIL)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);
  private readonly transport: Transporter;

  constructor(@Inject(APP_CONFIG) private readonly config: Env) {
    super();
    this.transport = createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      ...(config.SMTP_USER ? { auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } } : {}),
    });
  }

  async process(job: Job<MailJobData>): Promise<void> {
    const { subject, text } = renderMail(job.data.template, job.data.locale, job.data.params);
    await this.transport.sendMail({ from: this.config.SMTP_FROM, to: job.data.to, subject, text });
    // Ni destinataire ni contenu dans les logs (données personnelles, liens à jeton).
    this.logger.log({ jobId: job.id, template: job.data.template }, 'Email envoyé');
  }

  /**
   * Échec d'envoi : journalisé à chaque tentative (avertissement), puis en erreur quand les
   * tentatives sont épuisées, pour qu'une panne SMTP ne passe jamais inaperçue. Sans destinataire.
   */
  @OnWorkerEvent('failed')
  onFailed(job: Job<MailJobData> | undefined, error: Error): void {
    const attempts = job?.opts.attempts ?? 1;
    const made = job?.attemptsMade ?? attempts;
    const context = {
      jobId: job?.id,
      template: job?.data.template,
      attempt: made,
      attempts,
      reason: error.message,
    };
    if (made >= attempts) this.logger.error(context, 'Email non envoyé : tentatives épuisées');
    else this.logger.warn(context, 'Échec d’envoi d’email, nouvelle tentative prévue');
  }
}
