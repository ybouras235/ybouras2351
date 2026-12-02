import { z } from 'zod';
import { decimalStringSchema } from './schemas.js';
import { ISO_4217_CURRENCIES } from './currencies.js';
import { DEFAULT_COUNTRY, DEFAULT_CURRENCY, DEFAULT_TIMEZONE, type Role } from './enums.js';
import { emailSchema, localeSchema, roleSchema } from './auth.js';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

/** Fuseau horaire IANA reconnu par le moteur JavaScript (ex. Africa/Casablanca). */
export const timezoneSchema = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Fuseau horaire inconnu');

export const addressSchema = z.object({
  line1: optionalText(200),
  line2: optionalText(200),
  city: optionalText(100),
  postalCode: optionalText(20),
});

const organizationFields = {
  legalName: z.string().trim().min(2).max(200),
  tradeName: optionalText(200),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/),
  industry: optionalText(100),
  baseCurrency: z.enum(ISO_4217_CURRENCIES),
  timezone: timezoneSchema,
  locale: localeSchema,
  fiscalYearStartMonth: z.number().int().min(1).max(12),
  taxId: optionalText(50),
  email: emailSchema
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null)),
  phone: optionalText(30),
  address: addressSchema.nullable().optional(),
  /** Seuil d'alerte de trésorerie (devise de base) : une prévision qui passe dessous est signalée. */
  lowCashThreshold: decimalStringSchema
    .refine((v) => !v.startsWith('-'), 'Seuil positif attendu')
    .nullable()
    .optional(),
};

export const createOrganizationSchema = z.object({
  ...organizationFields,
  countryCode: organizationFields.countryCode.default(DEFAULT_COUNTRY),
  baseCurrency: organizationFields.baseCurrency.default(DEFAULT_CURRENCY),
  timezone: organizationFields.timezone.default(DEFAULT_TIMEZONE),
  locale: organizationFields.locale.default('fr'),
  fiscalYearStartMonth: organizationFields.fiscalYearStartMonth.default(1),
});
export type CreateOrganizationInput = z.input<typeof createOrganizationSchema>;

export const updateOrganizationSchema = z.object(organizationFields).partial();
export type UpdateOrganizationInput = z.input<typeof updateOrganizationSchema>;

export interface OrganizationDto {
  id: string;
  legalName: string;
  tradeName: string | null;
  countryCode: string;
  industry: string | null;
  baseCurrency: string;
  timezone: string;
  locale: z.infer<typeof localeSchema>;
  fiscalYearStartMonth: number;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: z.infer<typeof addressSchema> | null;
  createdAt: string;
  /**
   * La devise de base ne peut plus changer dès qu'il existe des données financières
   * (comptes, taux de change) : tous les montants convertis en dépendent.
   */
  baseCurrencyLocked: boolean;
  lowCashThreshold: string | null;
  /** Date de suppression définitive programmée (CDC §9), ou null. */
  deletionScheduledFor: string | null;
  /** Rôle de l'utilisateur courant dans cette organisation. */
  myRole: Role;
}

/** Demande de suppression : nom de l'organisation retapé et mot de passe (double confirmation). */
export const scheduleDeletionSchema = z.object({
  confirmName: z.string().trim().min(1).max(200),
  password: z.string().min(1).max(200),
});
export type ScheduleDeletionInput = z.input<typeof scheduleDeletionSchema>;

export const updateMemberRoleSchema = z.object({ role: roleSchema });
export type UpdateMemberRoleInput = z.input<typeof updateMemberRoleSchema>;

export interface MemberDto {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  role: Role;
  joinedAt: string;
}

export const createInvitationSchema = z.object({ email: emailSchema, role: roleSchema });
export type CreateInvitationInput = z.input<typeof createInvitationSchema>;

export interface InvitationDto {
  id: string;
  email: string;
  role: Role;
  invitedBy: string | null;
  expiresAt: string;
  createdAt: string;
}

/** Aperçu d'une invitation, consultable par le détenteur du lien avant de l'accepter. */
export interface InvitationPreviewDto {
  organizationName: string;
  email: string;
  role: Role;
  invitedBy: string | null;
  expiresAt: string;
}

export const auditLogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  action: z.string().max(100).optional(),
});

export interface AuditLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actor: { id: string; fullName: string } | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: string;
}
