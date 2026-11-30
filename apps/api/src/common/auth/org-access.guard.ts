import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { type Request } from 'express';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AppException } from '../errors/app-exception';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const organizationNotFound = () =>
  new AppException('ORGANIZATION_NOT_FOUND', 'Organisation introuvable', HttpStatus.NOT_FOUND);

/**
 * Isolation des organisations (ADR 0003) : toute route portant :orgId exige que l'utilisateur
 * en soit membre. Un non-membre reçoit 404 — et non 403 — pour ne pas révéler l'existence
 * de l'organisation.
 */
@Injectable()
export class OrgAccessGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const orgId: unknown = req.params.orgId;
    if (orgId === undefined) return true;

    if (!req.auth || typeof orgId !== 'string' || !UUID_PATTERN.test(orgId))
      throw organizationNotFound();

    const membership = await this.prisma.organizationMember.findFirst({
      where: { organizationId: orgId, userId: req.auth.userId, organization: { archivedAt: null } },
      select: { id: true, organizationId: true, role: true },
    });
    if (!membership) throw organizationNotFound();

    req.membership = membership;
    return true;
  }
}
