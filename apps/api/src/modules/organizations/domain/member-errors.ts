import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../../common/errors/app-exception';
import { type MemberRuleViolation } from './member-rules';

const MESSAGES: Record<MemberRuleViolation, [string, HttpStatus]> = {
  OWNER_ROLE_RESERVED: ['Seul un propriétaire peut gérer le rôle Owner', HttpStatus.FORBIDDEN],
  ROLE_NOT_ASSIGNABLE: ['Vous ne pouvez pas attribuer ce rôle', HttpStatus.FORBIDDEN],
  LAST_OWNER: ['L’organisation doit conserver au moins un propriétaire', HttpStatus.CONFLICT],
};

export function memberRuleException(violation: MemberRuleViolation): AppException {
  const [message, status] = MESSAGES[violation];
  return new AppException(violation, message, status);
}
