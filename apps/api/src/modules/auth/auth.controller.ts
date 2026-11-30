import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Res } from '@nestjs/common';
import {
  forgotPasswordSchema,
  type LoginInput,
  loginSchema,
  type MeResponse,
  registerSchema,
  resetPasswordSchema,
  tokenBodySchema,
  type UserDto,
} from '@financepilot/contracts';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type Response } from 'express';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  AuthRateLimit,
  CurrentUser,
  Public,
} from '../../common/auth/decorators';
import { zodToOpenApi } from '../../common/openapi/zod-to-openapi';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { AuthService, toUserDto } from './auth.service';
import { clearSessionCookie, setSessionCookie } from './session-cookie';

/** Réponse volontairement identique quel que soit l'état du compte (pas d'énumération). */
const ACCEPTED = { message: 'Si l’adresse est valide, un email vient d’être envoyé.' } as const;

@ApiTags('Authentification')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  @Post('register')
  @Public()
  @AuthRateLimit()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Créer un compte (un email de confirmation est envoyé)' })
  @ApiBody({ schema: zodToOpenApi(registerSchema, 'input') })
  async register(
    @Body(new ZodPipe(registerSchema)) body: z.output<typeof registerSchema>,
  ): Promise<typeof ACCEPTED> {
    await this.auth.register(body);
    return ACCEPTED;
  }

  @Post('login')
  @Public()
  @AuthRateLimit()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Se connecter (pose le cookie de session)' })
  @ApiBody({ schema: zodToOpenApi(loginSchema, 'input') })
  async login(
    @Body(new ZodPipe(loginSchema)) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: UserDto }> {
    const { user, token, expiresAt } = await this.auth.login(body);
    setSessionCookie(res, this.config, token, expiresAt);
    return { user: toUserDto(user) };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Se déconnecter (révoque la session courante)' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(user.userId, user.sessionId);
    clearSessionCookie(res, this.config);
  }

  @Get('me')
  @ApiOperation({ summary: 'Utilisateur connecté et ses organisations' })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeResponse> {
    return this.auth.me(user.userId);
  }

  @Post('verify-email')
  @Public()
  @AuthRateLimit()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirmer l’adresse email avec le jeton reçu' })
  @ApiBody({ schema: zodToOpenApi(tokenBodySchema, 'input') })
  async verifyEmail(@Body(new ZodPipe(tokenBodySchema)) body: { token: string }): Promise<void> {
    await this.auth.verifyEmail(body.token);
  }

  @Post('verify-email/resend')
  @AuthRateLimit()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Renvoyer l’email de confirmation' })
  async resendVerification(@CurrentUser() user: AuthenticatedUser): Promise<typeof ACCEPTED> {
    await this.auth.resendVerification(user.userId);
    return ACCEPTED;
  }

  @Post('password/forgot')
  @Public()
  @AuthRateLimit()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Demander un lien de réinitialisation du mot de passe' })
  @ApiBody({ schema: zodToOpenApi(forgotPasswordSchema, 'input') })
  async forgotPassword(
    @Body(new ZodPipe(forgotPasswordSchema)) body: { email: string },
  ): Promise<typeof ACCEPTED> {
    await this.auth.forgotPassword(body.email);
    return ACCEPTED;
  }

  @Post('password/reset')
  @Public()
  @AuthRateLimit()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Choisir un nouveau mot de passe (déconnecte toutes les sessions)' })
  @ApiBody({ schema: zodToOpenApi(resetPasswordSchema, 'input') })
  async resetPassword(
    @Body(new ZodPipe(resetPasswordSchema)) body: { token: string; password: string },
  ): Promise<void> {
    await this.auth.resetPassword(body.token, body.password);
  }
}
