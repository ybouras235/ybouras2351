import { Role } from './enums.js';

/**
 * Permissions applicatives, au format « ressource:action ».
 * Elles sont déclarées pour tout le MVP afin que chaque sprint n'ait qu'à les utiliser.
 * Elles sont vérifiées côté serveur (PermissionGuard) ; le frontend s'en sert
 * uniquement pour masquer les actions indisponibles.
 */
export const Permission = {
  ORG_READ: 'org:read',
  ORG_UPDATE: 'org:update',
  ORG_DELETE: 'org:delete',
  /** Export complet des données de l'organisation (CDC §9). */
  ORG_EXPORT: 'org:export',
  BILLING_MANAGE: 'billing:manage',
  MEMBERS_READ: 'members:read',
  MEMBERS_MANAGE: 'members:manage',
  AUDIT_READ: 'audit:read',
  ACCOUNTS_READ: 'accounts:read',
  ACCOUNTS_WRITE: 'accounts:write',
  CATEGORIES_READ: 'categories:read',
  CATEGORIES_WRITE: 'categories:write',
  TRANSACTIONS_READ: 'transactions:read',
  TRANSACTIONS_WRITE: 'transactions:write',
  TRANSACTIONS_VALIDATE: 'transactions:validate',
  COUNTERPARTIES_READ: 'counterparties:read',
  COUNTERPARTIES_WRITE: 'counterparties:write',
  DOCUMENTS_READ: 'documents:read',
  DOCUMENTS_WRITE: 'documents:write',
  BUDGETS_READ: 'budgets:read',
  BUDGETS_WRITE: 'budgets:write',
  REPORTS_READ: 'reports:read',
  IMPORTS_RUN: 'imports:run',
  DATA_EXPORT: 'data:export',
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];
export const PERMISSIONS = Object.values(Permission);

const P = Permission;

const READ_ONLY: readonly Permission[] = [
  P.ORG_READ,
  P.MEMBERS_READ,
  P.ACCOUNTS_READ,
  P.CATEGORIES_READ,
  P.TRANSACTIONS_READ,
  P.COUNTERPARTIES_READ,
  P.DOCUMENTS_READ,
  P.BUDGETS_READ,
  P.REPORTS_READ,
];

const ACCOUNTING: readonly Permission[] = [
  ...READ_ONLY,
  P.ACCOUNTS_WRITE,
  P.CATEGORIES_WRITE,
  P.TRANSACTIONS_WRITE,
  P.TRANSACTIONS_VALIDATE,
  P.COUNTERPARTIES_WRITE,
  P.DOCUMENTS_WRITE,
  P.IMPORTS_RUN,
  P.DATA_EXPORT,
];

/** Matrice rôle → permissions (cahier des charges §2.2). */
export const ROLE_PERMISSIONS: Readonly<Record<Role, ReadonlySet<Permission>>> = {
  [Role.OWNER]: new Set(PERMISSIONS),
  [Role.ADMIN]: new Set(PERMISSIONS.filter((p) => p !== P.ORG_DELETE && p !== P.BILLING_MANAGE)),
  [Role.FINANCE_MANAGER]: new Set([...ACCOUNTING, P.BUDGETS_WRITE, P.AUDIT_READ]),
  [Role.ACCOUNTANT]: new Set(ACCOUNTING),
  [Role.ANALYST]: new Set([...READ_ONLY, P.DATA_EXPORT]),
  [Role.VIEWER]: new Set(READ_ONLY),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

/** Rôles qu'un membre peut attribuer : seul un Owner peut nommer ou retirer un Owner. */
export function assignableRoles(actorRole: Role): Role[] {
  if (actorRole === Role.OWNER) return Object.values(Role);
  if (hasPermission(actorRole, P.MEMBERS_MANAGE)) {
    return Object.values(Role).filter((role) => role !== Role.OWNER);
  }
  return [];
}
