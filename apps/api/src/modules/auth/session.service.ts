import { Inject, Injectable } from '@nestjs/common';
import { type Session, type User } from '@prisma/client';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { TokenService } from './token.service';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Fréquence maximale de mise à jour de last_seen_at, pour limiter les écritures. */
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export interface ValidSession {
  session: Session;
  user: User;
  /** Nouvelle date d'expiration si la session vient d'être prolongée (cookie à renouveler). */
  renewedUntil: Date | null;
}

@Injectable()
export class SessionService {
  private readonly ttlMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    @Inject(APP_CONFIG) config: Env,
  ) {
    this.ttlMs = config.SESSION_TTL_DAYS * DAY_MS;
  }

  async create(
    userId: string,
    metadata: { ip: string | null; userAgent: string | null },
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = this.tokens.generate();
    const expiresAt = new Date(Date.now() + this.ttlMs);
    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: this.tokens.hash(token),
        expiresAt,
        ip: metadata.ip,
        userAgent: metadata.userAgent,
      },
    });
    return { token, expiresAt };
  }

  /** Valide un jeton de session et prolonge la session (expiration glissante) si besoin. */
  async validate(token: string): Promise<ValidSession | null> {
    const now = Date.now();
    const found = await this.prisma.session.findUnique({
      where: { tokenHash: this.tokens.hash(token) },
      include: { user: true },
    });
    if (!found || found.revokedAt || found.expiresAt.getTime() <= now) return null;

    const { user, ...session } = found;
    const shouldRenew = found.expiresAt.getTime() - now < this.ttlMs / 2;
    const shouldTouch = now - found.lastSeenAt.getTime() > TOUCH_INTERVAL_MS;
    let renewedUntil: Date | null = null;

    if (shouldRenew || shouldTouch) {
      renewedUntil = shouldRenew ? new Date(now + this.ttlMs) : null;
      await this.prisma.session.update({
        where: { id: found.id },
        data: { lastSeenAt: new Date(now), ...(renewedUntil ? { expiresAt: renewedUntil } : {}) },
      });
    }
    return { session, user, renewedUntil };
  }

  async revoke(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Révoque toutes les sessions d'un utilisateur (ex. après réinitialisation du mot de passe). */
  async revokeAllForUser(userId: string): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }
}
