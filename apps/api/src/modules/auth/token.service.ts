import { Inject, Injectable } from '@nestjs/common';
import { createHmac, randomBytes } from 'node:crypto';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';

/**
 * Jetons opaques (sessions, liens envoyés par email).
 * - 256 bits d'entropie, encodés en base64url ;
 * - seule leur empreinte HMAC-SHA256 (clé : SESSION_SECRET) est stockée : une fuite de la base
 *   ne permet ni de réutiliser un jeton, ni d'en vérifier un sans le secret.
 */
@Injectable()
export class TokenService {
  constructor(@Inject(APP_CONFIG) private readonly config: Env) {}

  generate(): string {
    return randomBytes(32).toString('base64url');
  }

  hash(token: string): string {
    return createHmac('sha256', this.config.SESSION_SECRET).update(token).digest('hex');
  }
}
