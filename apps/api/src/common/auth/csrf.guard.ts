import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { type Request } from 'express';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { AppException } from '../errors/app-exception';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export const CSRF_HEADER = 'x-fp-csrf';

/**
 * Protection CSRF des requêtes authentifiées par cookie :
 * 1. en-tête personnalisé obligatoire sur les méthodes non sûres — un formulaire ou une image
 *    d'un site tiers ne peut pas l'envoyer, et un fetch cross-origin déclenche un preflight refusé ;
 * 2. si le navigateur fournit l'en-tête Origin, il doit correspondre au frontend.
 * S'ajoute au cookie SameSite=Lax.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly allowedOrigin: string;

  constructor(@Inject(APP_CONFIG) config: Env) {
    this.allowedOrigin = new URL(config.WEB_ORIGIN).origin;
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (!UNSAFE_METHODS.has(req.method)) return true;

    const origin = req.get('origin');
    if (req.get(CSRF_HEADER) !== '1' || (origin !== undefined && origin !== this.allowedOrigin)) {
      throw new AppException(
        'CSRF_CHECK_FAILED',
        'Requête refusée (protection CSRF)',
        HttpStatus.FORBIDDEN,
      );
    }
    return true;
  }
}
