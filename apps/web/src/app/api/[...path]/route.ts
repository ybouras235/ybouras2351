import type { NextRequest } from 'next/server';

/**
 * Relais de même origine vers l'API NestJS : le navigateur n'appelle que /api/* sur le domaine du
 * frontend (cookie de session first-party, pas de CORS). L'URL de l'API est lue à l'exécution
 * (API_INTERNAL_URL), ce qui permet de déployer la même image dans tous les environnements.
 */
export const dynamic = 'force-dynamic';

// En-têtes propres à une connexion, à ne pas retransmettre.
const HOP_BY_HOP = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
];

function apiBaseUrl(): string {
  return process.env.API_INTERNAL_URL ?? 'http://localhost:3001';
}

async function relay(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const target = new URL(
    `/api/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`,
    apiBaseUrl(),
  );

  const headers = new Headers(request.headers);
  for (const name of HOP_BY_HOP) headers.delete(name);

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  try {
    const response = await fetch(target, {
      method: request.method,
      headers,
      ...(hasBody ? { body: await request.arrayBuffer() } : {}),
      redirect: 'manual',
      cache: 'no-store',
    });
    const responseHeaders = new Headers(response.headers);
    // fetch a déjà décompressé le corps.
    for (const name of ['content-encoding', 'content-length', 'transfer-encoding']) {
      responseHeaders.delete(name);
    }
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch {
    return Response.json(
      {
        type: 'https://docs.financepilot.app/errors/api-unreachable',
        title: 'Bad Gateway',
        status: 502,
        code: 'API_UNREACHABLE',
        detail: 'API injoignable',
      },
      { status: 502, headers: { 'content-type': 'application/problem+json' } },
    );
  }
}

export { relay as DELETE, relay as GET, relay as PATCH, relay as POST, relay as PUT };
