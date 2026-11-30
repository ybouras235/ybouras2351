import { Role } from '@financepilot/contracts';
import { describe, expect, it } from 'vitest';
import { checkInvitationRole, checkRemoval, checkRoleChange } from './member-rules';

describe('checkRoleChange', () => {
  it('autorise un Admin à changer le rôle d’un membre non Owner', () => {
    expect(
      checkRoleChange({
        actorRole: Role.ADMIN,
        targetCurrentRole: Role.VIEWER,
        newRole: Role.ACCOUNTANT,
        ownerCount: 1,
      }),
    ).toBeNull();
  });

  it('interdit à un Admin de promouvoir en Owner ou de modifier un Owner', () => {
    expect(
      checkRoleChange({
        actorRole: Role.ADMIN,
        targetCurrentRole: Role.VIEWER,
        newRole: Role.OWNER,
        ownerCount: 1,
      }),
    ).toBe('OWNER_ROLE_RESERVED');
    expect(
      checkRoleChange({
        actorRole: Role.ADMIN,
        targetCurrentRole: Role.OWNER,
        newRole: Role.VIEWER,
        ownerCount: 2,
      }),
    ).toBe('OWNER_ROLE_RESERVED');
  });

  it('interdit de rétrograder le dernier Owner', () => {
    expect(
      checkRoleChange({
        actorRole: Role.OWNER,
        targetCurrentRole: Role.OWNER,
        newRole: Role.ADMIN,
        ownerCount: 1,
      }),
    ).toBe('LAST_OWNER');
    expect(
      checkRoleChange({
        actorRole: Role.OWNER,
        targetCurrentRole: Role.OWNER,
        newRole: Role.ADMIN,
        ownerCount: 2,
      }),
    ).toBeNull();
  });

  it('refuse toute attribution par un rôle sans gestion des membres', () => {
    expect(
      checkRoleChange({
        actorRole: Role.ANALYST,
        targetCurrentRole: Role.VIEWER,
        newRole: Role.ANALYST,
        ownerCount: 1,
      }),
    ).toBe('ROLE_NOT_ASSIGNABLE');
  });
});

describe('checkRemoval', () => {
  it('interdit à un Admin de retirer un Owner, mais un Owner le peut s’il en reste un autre', () => {
    expect(
      checkRemoval({ actorRole: Role.ADMIN, targetRole: Role.OWNER, ownerCount: 2, isSelf: false }),
    ).toBe('OWNER_ROLE_RESERVED');
    expect(
      checkRemoval({ actorRole: Role.OWNER, targetRole: Role.OWNER, ownerCount: 2, isSelf: false }),
    ).toBeNull();
  });

  it('empêche le dernier Owner de partir', () => {
    expect(
      checkRemoval({ actorRole: Role.OWNER, targetRole: Role.OWNER, ownerCount: 1, isSelf: true }),
    ).toBe('LAST_OWNER');
  });

  it('laisse tout membre quitter l’organisation', () => {
    expect(
      checkRemoval({
        actorRole: Role.VIEWER,
        targetRole: Role.VIEWER,
        ownerCount: 1,
        isSelf: true,
      }),
    ).toBeNull();
  });
});

describe('checkInvitationRole', () => {
  it('réserve l’invitation d’un Owner à un Owner', () => {
    expect(checkInvitationRole(Role.ADMIN, Role.OWNER)).toBe('OWNER_ROLE_RESERVED');
    expect(checkInvitationRole(Role.OWNER, Role.OWNER)).toBeNull();
    expect(checkInvitationRole(Role.ADMIN, Role.ACCOUNTANT)).toBeNull();
    expect(checkInvitationRole(Role.VIEWER, Role.VIEWER)).toBe('ROLE_NOT_ASSIGNABLE');
  });
});
