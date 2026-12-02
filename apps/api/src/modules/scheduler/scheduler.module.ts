import { Module } from '@nestjs/common';
import { AlertsModule } from '../notifications/alerts.module';
import { OrganizationDataModule } from '../organization-data/organization-data.module';
import { ScheduledJobsProcessor } from './scheduled-jobs.processor';

/** Worker uniquement : consommateur de la file des tâches planifiées. */
@Module({
  imports: [AlertsModule, OrganizationDataModule],
  providers: [ScheduledJobsProcessor],
})
export class SchedulerModule {}
