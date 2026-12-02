import { describe, expect, it } from 'vitest';
import { Role, ROLES } from './enums.js';
import {
  assignableRoles,
  hasPermission,
  Permission,
  PERMISSIONS,
  ROLE_PERMISSIONS,
} from './permissions.js';

describe('matrice des permissions', () => {
  it('définit des permissions pour chacun des 6 rôles', () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual([...ROLES].sort());
  });

  it('donne toutes les permissions à l’Owner', () => {
    for (const permission of PERMISSIONS) expect(hasPermission(Role.OWNER, permission)).toBe(true);
  });

  it('réserve la facturation et la suppression de l’organisation à l’Owner', () => {
    for (const role of ROLES.filter((r) => r !== Role.OWNER)) {
      expect(hasPermission(role, Permission.BILLING_MANAGE)).toBe(false);
      expect(hasPermission(role, Permission.ORG_DELETE)).toBe(false);
    }
  });

  it('laisse l’Admin gérer l’organisation et ses membres', () => {
    expect(hasPermission(Role.ADMIN, Permission.ORG_UPDATE)).toBe(true);
    expect(hasPermission(Role.ADMIN, Permission.MEMBERS_MANAGE)).toBe(true);
    expect(hasPermission(Role.ADMIN, Permission.ORG_EXPORT)).toBe(true);
  });

  it.each([Role.FINANCE_MANAGER, Role.ACCOUNTANT, Role.ANALYST, Role.VIEWER])(
    '%s ne peut ni modifier l’organisation ni gérer les membres',
    (role) => {
      expect(hasPermission(role, Permission.ORG_UPDATE)).toBe(false);
      expect(hasPermission(role, Permission.MEMBERS_MANAGE)).toBe(false);
      expect(hasPermission(role, Permission.ORG_EXPORT)).toBe(false);
      expect(hasPermission(role, Permission.MEMBERS_READ)).toBe(true);
    },
  );

  it('permet au comptable de saisir, valider et importer, mais pas de budgéter', () => {
    expect(hasPermission(Role.ACCOUNTANT, Permission.TRANSACTIONS_WRITE)).toBe(true);
    expect(hasPermission(Role.ACCOUNTANT, Permission.TRANSACTIONS_VALIDATE)).toBe(true);
    expect(hasPermission(Role.ACCOUNTANT, Permission.IMPORTS_RUN)).toBe(true);
    expect(hasPermission(Role.ACCOUNTANT, Permission.BUDGETS_WRITE)).toBe(false);
    expect(hasPermission(Role.FINANCE_MANAGER, Permission.BUDGETS_WRITE)).toBe(true);
  });

  it('limite l’Analyst à la consultation et à l’export', () => {
    expect(hasPermission(Role.ANALYST, Permission.TRANSACTIONS_READ)).toBe(true);
    expect(hasPermission(Role.ANALYST, Permission.DATA_EXPORT)).toBe(true);
    expect(hasPermission(Role.ANALYST, Permission.TRANSACTIONS_WRITE)).toBe(false);
  });

  it('limite le Viewer à la lecture seule', () => {
    const viewer = [...ROLE_PERMISSIONS[Role.VIEWER]];
    expect(viewer.every((p) => p.endsWith(':read'))).toBe(true);
    expect(hasPermission(Role.VIEWER, Permission.AUDIT_READ)).toBe(false);
  });
});

describe('assignableRoles', () => {
  it('seul l’Owner peut attribuer le rôle Owner', () => {
    expect(assignableRoles(Role.OWNER)).toContain(Role.OWNER);
    expect(assignableRoles(Role.ADMIN)).not.toContain(Role.OWNER);
    expect(assignableRoles(Role.ADMIN)).toContain(Role.ADMIN);
  });

  it('un rôle sans gestion des membres ne peut rien attribuer', () => {
    expect(assignableRoles(Role.FINANCE_MANAGER)).toEqual([]);
    expect(assignableRoles(Role.VIEWER)).toEqual([]);
  });
});
