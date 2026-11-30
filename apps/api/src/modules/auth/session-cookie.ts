import { type CookieOptions, type Request, type Response } from 'express';
import { type Env } from '../../config/env.schema';

/**
 * En production, le préfixe « __Host- » impose Secure, Path=/ et l'absence de Domain :
 * le cookie ne peut être ni posé ni lu par un sous-domaine.
 */
export function sessionCookieName(env: Env): string {
  return env.NODE_ENV === 'production' ? '__Host-fp_session' : 'fp_session';
}

function cookieOptions(env: Env, expires: Date): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires,
  };
}

export function readSessionCookie(req: Request, env: Env): string | null {
  const value: unknown = (req.cookies as Record<string, unknown> | undefined)?.[
    sessionCookieName(env)
  ];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function setSessionCookie(res: Response, env: Env, token: string, expires: Date): void {
  res.cookie(sessionCookieName(env), token, cookieOptions(env, expires));
}

export function clearSessionCookie(res: Response, env: Env): void {
  res.clearCookie(sessionCookieName(env), {
    ...cookieOptions(env, new Date(0)),
    expires: undefined,
  });
}
