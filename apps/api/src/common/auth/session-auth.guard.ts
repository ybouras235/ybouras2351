import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Request, type Response } from 'express';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { SessionService } from '../../modules/auth/session.service';
import { readSessionCookie, setSessionCookie } from '../../modules/auth/session-cookie';
import { AppException } from '../errors/app-exception';
import { IS_PUBLIC } from './decorators';

/**
 * Authentification par cookie de session, appliquée à toutes les routes sauf @Public().
 * Sur une route publique, une session valide est tout de même rattachée à la requête.
 */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();

    const token = readSessionCookie(req, this.config);
    const valid = token ? await this.sessions.validate(token) : null;

    if (valid && token) {
      req.auth = {
        userId: valid.user.id,
        sessionId: valid.session.id,
        email: valid.user.email,
        emailVerified: valid.user.emailVerifiedAt !== null,
      };
      if (valid.renewedUntil) {
        setSessionCookie(http.getResponse<Response>(), this.config, token, valid.renewedUntil);
      }
      return true;
    }

    if (isPublic) return true;
    throw new AppException('UNAUTHENTICATED', 'Authentification requise', HttpStatus.UNAUTHORIZED);
  }
}
