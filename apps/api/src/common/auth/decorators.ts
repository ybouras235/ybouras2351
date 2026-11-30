import {
  createParamDecorator,
  type ExecutionContext,
  InternalServerErrorException,
  SetMetadata,
} from '@nestjs/common';
import { type Permission } from '@financepilot/contracts';
import { type Request } from 'express';

export const IS_PUBLIC = 'fp:isPublic';
export const REQUIRED_PERMISSION = 'fp:requiredPermission';
export const AUTH_RATE_LIMITED = 'fp:authRateLimited';

/** Route accessible sans session (inscription, connexion, santé…). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Permission exigée sur une route d'organisation (/orgs/:orgId/...).
 * Toute route portant :orgId DOIT la déclarer (vérifié par le test d'isolation).
 */
export const RequirePermission = (permission: Permission) =>
  SetMetadata(REQUIRED_PERMISSION, permission);

/** Applique la limitation de débit renforcée des endpoints d'authentification. */
export const AuthRateLimit = () => SetMetadata(AUTH_RATE_LIMITED, true);

export type AuthenticatedUser = NonNullable<Request['auth']>;
export type CurrentMembershipContext = NonNullable<Request['membership']>;

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  const auth = ctx.switchToHttp().getRequest<Request>().auth;
  if (!auth) throw new InternalServerErrorException('Route sans authentification');
  return auth;
});

export const CurrentMembership = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  const membership = ctx.switchToHttp().getRequest<Request>().membership;
  if (!membership) throw new InternalServerErrorException('Route sans organisation');
  return membership;
});
