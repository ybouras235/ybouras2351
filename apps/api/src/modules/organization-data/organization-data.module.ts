import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { OrganizationDataController } from './organization-data.controller';
import { OrganizationDataService } from './organization-data.service';
import { RetentionService } from './retention.service';

@Module({
  imports: [AuditModule, OrganizationsModule],
  controllers: [OrganizationDataController],
  providers: [OrganizationDataService, RetentionService],
  exports: [OrganizationDataService, RetentionService],
})
export class OrganizationDataModule {}
