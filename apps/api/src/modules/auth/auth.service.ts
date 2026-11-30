import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type LoginInput,
  type MeResponse,
  type registerSchema,
  type UserDto,
} from '@financepilot/contracts';
import { type User, UserTokenType } from '@prisma/client';
import { type z } from 'zod';
import { RequestContext } from '../../common/context/request-context';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { PasswordService } from './password.service';
import { SessionService } from './session.service';
import { TokenService } from './token.service';

const HOUR_MS = 60 * 60 * 1000;
export const EMAIL_VERIFICATION_TTL_MS = 24 * HOUR_MS;
export const PASSWORD_RESET_TTL_MS = HOUR_MS;

export const invalidToken = () =>
  new AppException('INVALID_OR_EXPIRED_TOKEN', 'Lien invalide ou expiré', HttpStatus.BAD_REQUEST);

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    locale: user.locale,
    emailVerified: user.emailVerifiedAt !== null,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Inscription. La réponse est identique que l'email soit libre ou déjà utilisé (pas
   * d'énumération) : dans le second cas, le titulaire est prévenu par email.
   */
  async register(input: z.output<typeof registerSchema>): Promise<void> {
    const passwordHash = await this.passwords.hash(input.password);
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      await this.mail.send({
        template: 'account-exists',
        to: existing.email,
        locale: existing.locale,
        params: { link: this.mail.page(existing.locale, '/forgot-password') },
      });
      return;
    }

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { email: input.email, fullName: input.fullName, passwordHash, locale: input.locale },
      });
      await this.audit.record(
        {
          actorUserId: created.id,
          action: 'auth.registered',
          entityType: 'user',
          entityId: created.id,
        },
        tx,
      );
      return created;
    });
    await this.sendVerificationEmail(user);
  }

  /** Connexion : message d'erreur et durée identiques que le compte existe ou non. */
  async login(input: LoginInput): Promise<{ user: User; token: string; expiresAt: Date }> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    const valid = user
      ? await this.passwords.verify(user.passwordHash, input.password)
      : await this.passwords.verifyAgainstDummy(input.password);

    if (!user || !valid) {
      await this.audit.record({
        actorUserId: user?.id ?? null,
        action: 'auth.login_failed',
        entityType: 'user',
        entityId: user?.id ?? null,
      });
      throw new AppException(
        'INVALID_CREDENTIALS',
        'Email ou mot de passe incorrect',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const { ip, userAgent } = RequestContext.metadata();
    const session = await this.sessions.create(user.id, { ip, userAgent });
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.record({
      actorUserId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
    });
    return { user, ...session };
  }

  async logout(userId: string, sessionId: string): Promise<void> {
    await this.sessions.revoke(sessionId);
    await this.audit.record({
      actorUserId: userId,
      action: 'auth.logout',
      entityType: 'user',
      entityId: userId,
    });
  }

  async me(userId: string): Promise<MeResponse> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        memberships: {
          where: { organization: { archivedAt: null } },
          include: { organization: { select: { legalName: true, tradeName: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    return {
      user: toUserDto(user),
      memberships: user.memberships.map((m) => ({
        organizationId: m.organizationId,
        organizationName: m.organization.tradeName ?? m.organization.legalName,
        role: m.role,
      })),
    };
  }

  async verifyEmail(token: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const userToken = await this.consumeToken(tx, token, UserTokenType.EMAIL_VERIFICATION);
      await tx.user.updateMany({
        where: { id: userToken.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      await this.audit.record(
        {
          actorUserId: userToken.userId,
          action: 'auth.email_verified',
          entityType: 'user',
          entityId: userToken.userId,
        },
        tx,
      );
    });
  }

  async resendVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerifiedAt) return;
    await this.sendVerificationEmail(user);
  }

  /** Mot de passe oublié : réponse identique que le compte existe ou non. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return;
    const token = await this.issueToken(
      user.id,
      UserTokenType.PASSWORD_RESET,
      PASSWORD_RESET_TTL_MS,
    );
    await this.mail.send({
      template: 'password-reset',
      to: user.email,
      locale: user.locale,
      params: { link: this.mail.link(user.locale, '/reset-password', token) },
    });
  }

  /**
   * Réinitialisation : nouveau mot de passe, révocation de toutes les sessions, et l'adresse est
   * considérée comme vérifiée (le titulaire a reçu le lien).
   */
  async resetPassword(token: string, password: string): Promise<void> {
    const passwordHash = await this.passwords.hash(password);
    const user = await this.prisma.$transaction(async (tx) => {
      const userToken = await this.consumeToken(tx, token, UserTokenType.PASSWORD_RESET);
      const updated = await tx.user.update({
        where: { id: userToken.userId },
        data: { passwordHash, emailVerifiedAt: userToken.user.emailVerifiedAt ?? new Date() },
      });
      await tx.session.updateMany({
        where: { userId: updated.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(
        {
          actorUserId: updated.id,
          action: 'auth.password_reset',
          entityType: 'user',
          entityId: updated.id,
        },
        tx,
      );
      return updated;
    });
    await this.mail.send({
      template: 'password-changed',
      to: user.email,
      locale: user.locale,
      params: { fullName: user.fullName },
    });
  }

  private async sendVerificationEmail(user: User): Promise<void> {
    const token = await this.issueToken(
      user.id,
      UserTokenType.EMAIL_VERIFICATION,
      EMAIL_VERIFICATION_TTL_MS,
    );
    await this.mail.send({
      template: 'email-verification',
      to: user.email,
      locale: user.locale,
      params: {
        fullName: user.fullName,
        link: this.mail.link(user.locale, '/verify-email', token),
      },
    });
  }

  /** Émet un jeton à usage unique ; les jetons précédents du même type sont invalidés. */
  private async issueToken(userId: string, type: UserTokenType, ttlMs: number): Promise<string> {
    const token = this.tokens.generate();
    await this.prisma.$transaction([
      this.prisma.userToken.updateMany({
        where: { userId, type, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.userToken.create({
        data: {
          userId,
          type,
          tokenHash: this.tokens.hash(token),
          expiresAt: new Date(Date.now() + ttlMs),
        },
      }),
    ]);
    return token;
  }

  /** Consomme un jeton de façon atomique : un jeton ne peut servir qu'une fois, même en concurrence. */
  private async consumeToken(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    token: string,
    type: UserTokenType,
  ) {
    const found = await tx.userToken.findUnique({
      where: { tokenHash: this.tokens.hash(token) },
      include: { user: true },
    });
    if (!found || found.type !== type || found.usedAt || found.expiresAt.getTime() <= Date.now()) {
      throw invalidToken();
    }
    const claimed = await tx.userToken.updateMany({
      where: { id: found.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw invalidToken();
    return found;
  }
}
