import { ApiError } from './errors';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/**
 * Appel de l'API depuis le navigateur, via le relais de même origine /api/*.
 * Envoie l'en-tête anti-CSRF exigé par l'API sur les méthodes modifiantes.
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: { method?: Method; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  // Un fichier part en multipart : le navigateur fixe lui-même le content-type (avec sa frontière).
  const isForm = options.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        accept: 'application/json',
        'x-fp-csrf': '1',
        ...(options.body !== undefined && !isForm ? { 'content-type': 'application/json' } : {}),
      },
      ...(isForm
        ? { body: options.body as FormData }
        : options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
    });
  } catch {
    throw new ApiError(0, { code: 'NETWORK_ERROR' });
  }

  if (response.status === 204) return undefined as T;
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, payload ?? {});
  return payload as T;
}
