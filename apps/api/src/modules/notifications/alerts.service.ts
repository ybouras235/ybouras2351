import { Injectable, Logger } from '@nestjs/common';
import { hasPermission } from '@financepilot/contracts';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { BudgetsService } from '../budgets/budgets.service';
import { ForecastService } from '../forecast/forecast.service';
import { ReceivablesService } from '../receivables/receivables.service';
import { ALERT_WINDOWS, buildAlerts } from './domain/alert-rules';
import { NotificationsService } from './notifications.service';

export interface AlertsScanResult {
  organizations: number;
  notifications: number;
  failed: number;
}

/**
 * Analyse quotidienne (worker) : factures en retard ou bientôt dues, budgets, trésorerie
 * prévisionnelle. Réutilise les calculs des écrans : une alerte dit toujours la même chose que
 * la page vers laquelle elle renvoie.
 */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly receivables: ReceivablesService,
    private readonly budgets: BudgetsService,
    private readonly forecast: ForecastService,
    private readonly notifications: NotificationsService,
  ) {}

  async scan(): Promise<AlertsScanResult> {
    const organizations = await this.prisma.organization.findMany({
      where: { archivedAt: null },
      select: { id: true, baseCurrency: true },
      orderBy: { id: 'asc' },
    });
    const result: AlertsScanResult = { organizations: 0, notifications: 0, failed: 0 };
    for (const org of organizations) {
      try {
        result.notifications += await this.scanOrganization(org.id, org.baseCurrency);
        result.organizations += 1;
      } catch (error) {
        // Une organisation en erreur n'empêche pas l'analyse des autres.
        result.failed += 1;
        this.logger.error(
          {
            organizationId: org.id,
            reason: error instanceof Error ? error.message : String(error),
          },
          'Analyse des alertes impossible pour une organisation',
        );
      }
    }
    this.logger.log(result, 'Analyse quotidienne des alertes terminée');
    return result;
  }

  async scanOrganization(organizationId: string, baseCurrency: string): Promise<number> {
    const hasAccounts =
      (await this.prisma.financialAccount.count({ where: { organizationId } })) > 0;
    const [invoices, bills, budgets, forecast] = await Promise.all([
      this.receivables.agedBalance(organizationId, 'INVOICE'),
      this.receivables.agedBalance(organizationId, 'BILL'),
      this.budgets.alerts(organizationId),
      hasAccounts
        ? this.forecast.forecast(organizationId, { horizon: ALERT_WINDOWS.forecastHorizon })
        : Promise.resolve(null),
    ]);
    const alerts = buildAlerts({
      organizationId,
      baseCurrency,
      invoices,
      bills,
      budgets,
      forecast,
    });
    if (alerts.length === 0) return 0;

    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId },
      select: { userId: true, role: true },
    });
    return this.notifications.notify(
      alerts.flatMap(({ permission, ...alert }) =>
        members
          .filter((m) => hasPermission(m.role, permission))
          .map((m) => ({ ...alert, userId: m.userId, organizationId })),
      ),
    );
  }
}
