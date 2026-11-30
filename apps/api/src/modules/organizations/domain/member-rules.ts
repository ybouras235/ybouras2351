import { assignableRoles, Role } from '@financepilot/contracts';

export type MemberRuleViolation = 'OWNER_ROLE_RESERVED' | 'LAST_OWNER' | 'ROLE_NOT_ASSIGNABLE';

/**
 * Règles de gestion des membres (fonctions pures, testées unitairement) :
 * - seul un Owner peut attribuer le rôle Owner, ou modifier/retirer un Owner ;
 * - une organisation garde toujours au moins un Owner.
 */
export function checkRoleChange(input: {
  actorRole: Role;
  targetCurrentRole: Role;
  newRole: Role;
  ownerCount: number;
}): MemberRuleViolation | null {
  const { actorRole, targetCurrentRole, newRole, ownerCount } = input;
  if (actorRole !== Role.OWNER && (targetCurrentRole === Role.OWNER || newRole === Role.OWNER)) {
    return 'OWNER_ROLE_RESERVED';
  }
  if (!assignableRoles(actorRole).includes(newRole)) return 'ROLE_NOT_ASSIGNABLE';
  if (targetCurrentRole === Role.OWNER && newRole !== Role.OWNER && ownerCount <= 1) {
    return 'LAST_OWNER';
  }
  return null;
}

export function checkRemoval(input: {
  actorRole: Role;
  targetRole: Role;
  ownerCount: number;
  isSelf: boolean;
}): MemberRuleViolation | null {
  const { actorRole, targetRole, ownerCount, isSelf } = input;
  if (!isSelf && actorRole !== Role.OWNER && targetRole === Role.OWNER)
    return 'OWNER_ROLE_RESERVED';
  if (targetRole === Role.OWNER && ownerCount <= 1) return 'LAST_OWNER';
  return null;
}

export function checkInvitationRole(
  actorRole: Role,
  invitedRole: Role,
): MemberRuleViolation | null {
  if (invitedRole === Role.OWNER && actorRole !== Role.OWNER) return 'OWNER_ROLE_RESERVED';
  return assignableRoles(actorRole).includes(invitedRole) ? null : 'ROLE_NOT_ASSIGNABLE';
}
