import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { hasPermission, type Permission } from '@financepilot/contracts';
import { Reflector } from '@nestjs/core';
import { type Request } from 'express';
import { AppException } from '../errors/app-exception';
import { REQUIRED_PERMISSION } from './decorators';

/** Vérifie la permission déclarée par @RequirePermission() selon le rôle du membre. */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const permission = this.reflector.getAllAndOverride<Permission | undefined>(
      REQUIRED_PERMISSION,
      [context.getHandler(), context.getClass()],
    );
    if (!permission) return true;

    const { membership } = context.switchToHttp().getRequest<Request>();
    if (!membership) {
      // Erreur de programmation : permission déclarée sur une route sans :orgId.
      throw new InternalServerErrorException('@RequirePermission exige une route /orgs/:orgId');
    }
    if (!hasPermission(membership.role, permission)) {
      throw new AppException(
        'FORBIDDEN',
        'Votre rôle ne permet pas cette action',
        HttpStatus.FORBIDDEN,
      );
    }
    return true;
  }
}
