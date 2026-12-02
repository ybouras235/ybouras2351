import { Module } from '@nestjs/common';
import { BudgetsModule } from '../budgets/budgets.module';
import { ForecastModule } from '../forecast/forecast.module';
import { ReceivablesModule } from '../receivables/receivables.module';
import { AlertsService } from './alerts.service';

/** Analyse des alertes (worker) ; NotificationsModule est global. */
@Module({
  imports: [ReceivablesModule, BudgetsModule, ForecastModule],
  providers: [AlertsService],
  exports: [AlertsService],
})
export class AlertsModule {}
