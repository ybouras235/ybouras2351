/**
 * Destination après connexion : uniquement un chemin interne (« /… »), jamais une URL externe
 * (« //site.com », « https://… ») — protection contre les redirections ouvertes.
 */
export function safeRedirect(next: string | undefined | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}
