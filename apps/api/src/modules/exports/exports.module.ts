import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CounterpartiesModule } from '../counterparties/counterparties.module';
import { DocumentsModule } from '../documents/documents.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { ExportsController } from './exports.controller';
import { ExportsService } from './exports.service';

@Module({
  imports: [AuditModule, TransactionsModule, DocumentsModule, CounterpartiesModule],
  controllers: [ExportsController],
  providers: [ExportsService],
  exports: [ExportsService],
})
export class ExportsModule {}
