import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ExportsModule } from '../exports/exports.module';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';

@Module({
  imports: [AuditModule, ExportsModule],
  controllers: [ImportsController],
  providers: [ImportsService],
})
export class ImportsModule {}
