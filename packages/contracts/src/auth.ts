import { z } from 'zod';
import { LOCALES, type Role, ROLES } from './enums.js';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** Email normalisé : espaces retirés et minuscules avant validation du format. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const passwordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);
export const localeSchema = z.enum(LOCALES);
export const roleSchema = z.enum(ROLES);

/** Jeton opaque transmis par email (vérification, réinitialisation, invitation). */
export const tokenSchema = z.string().min(20).max(200);

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: emailSchema,
  password: passwordSchema,
  locale: localeSchema.default('fr'),
});
export type RegisterInput = z.input<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  // Pas de règle de complexité à la connexion : seule la longueur maximale est bornée.
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});
export type LoginInput = z.input<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({ token: tokenSchema, password: passwordSchema });
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

export const tokenBodySchema = z.object({ token: tokenSchema });
export type TokenBody = z.input<typeof tokenBodySchema>;

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  locale: z.infer<typeof localeSchema>;
  emailVerified: boolean;
}

export interface MembershipDto {
  organizationId: string;
  organizationName: string;
  role: Role;
}

export interface MeResponse {
  user: UserDto;
  memberships: MembershipDto[];
}
