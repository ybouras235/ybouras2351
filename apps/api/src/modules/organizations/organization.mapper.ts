import { type OrganizationDto } from '@financepilot/contracts';
import { type Organization, type Role } from '@prisma/client';

export function toOrganizationDto(
  org: Organization,
  myRole: Role,
  baseCurrencyLocked: boolean,
): OrganizationDto {
  return {
    id: org.id,
    legalName: org.legalName,
    tradeName: org.tradeName,
    countryCode: org.countryCode,
    industry: org.industry,
    baseCurrency: org.baseCurrency,
    timezone: org.timezone,
    locale: org.locale,
    fiscalYearStartMonth: org.fiscalYearStartMonth,
    taxId: org.taxId,
    email: org.email,
    phone: org.phone,
    address: (org.address as OrganizationDto['address']) ?? null,
    createdAt: org.createdAt.toISOString(),
    baseCurrencyLocked,
    lowCashThreshold: org.lowCashThreshold?.toFixed(2) ?? null,
    deletionScheduledFor: org.deletionScheduledFor?.toISOString() ?? null,
    myRole,
  };
}

/** Champs audités lors d'une modification de l'organisation. */
export function auditableOrganization(org: Organization): Record<string, unknown> {
  const {
    createdAt: _c,
    updatedAt: _u,
    archivedAt: _a,
    id: _id,
    deletionScheduledFor: _d,
    deletionRequestedById: _r,
    ...fields
  } = org;
  return fields;
}

/** Sélection Prisma des compteurs qui verrouillent la devise de base. */
export const baseCurrencyUsage = {
  _count: { select: { financialAccounts: true, exchangeRates: true } },
} as const;

export function isBaseCurrencyLocked(org: {
  _count: { financialAccounts: number; exchangeRates: number };
}): boolean {
  return org._count.financialAccounts > 0 || org._count.exchangeRates > 0;
}
