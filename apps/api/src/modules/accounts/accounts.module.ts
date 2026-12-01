import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';

@Module({
  imports: [AuditModule, ExchangeRatesModule],
  controllers: [AccountsController],
  providers: [AccountsService],
})
export class AccountsModule {}
