# ADR 0007 — Relais API de même origine plutôt que rewrite Next.js

**Statut :** accepté (Sprint 1)

## Contexte

Au Sprint 0, Next.js transmettait `/api/*` à l'API par un `rewrite`. Or les `rewrites` sont figés **au moment du build** : la même image ne pourrait pas pointer vers des API différentes selon l'environnement (staging, production, tests e2e isolés).

## Décision

- Un route handler `apps/web/src/app/api/[...path]/route.ts` relaie toutes les méthodes vers `API_INTERNAL_URL`, lue **à l'exécution**.
- Il retire les en-têtes propres à la connexion, transmet les cookies (`Set-Cookie` compris), ne suit pas les redirections, et renvoie un 502 `API_UNREACHABLE` au format problem+json si l'API est injoignable.
- Les composants serveur appellent directement l'API interne (`lib/api/server.ts`), en transmettant le cookie et `x-forwarded-for`.

## Conséquences

- Une seule image web pour tous les environnements ; les tests e2e tournent sur une pile isolée (ports 3100/3101).
- Le navigateur reste en même origine : cookie first-party, pas de CORS.
- L'IP du client doit être transmise par le répartiteur (`x-forwarded-for`) et approuvée par l'API (`TRUST_PROXY`) : voir `architecture.md`.
