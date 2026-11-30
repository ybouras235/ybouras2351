# Architecture technique

Ce document décrit l'architecture **telle qu'elle est implémentée**. La cible complète et sa justification sont dans [`00-CADRAGE-SPRINT0.md`](00-CADRAGE-SPRINT0.md), §3. Les décisions structurantes sont consignées dans [`adr/`](adr/).

## Vue d'ensemble

```
Navigateur ──► apps/web (Next.js)
                 │  /api/* : rewrite de même origine
                 ▼
               apps/api, processus HTTP (NestJS)      apps/api, processus worker
                 │            │                          │
             PostgreSQL     Redis  ◄──── BullMQ ─────────┘
```

- **Monolithe modulaire** ([ADR 0001](adr/0001-monolithe-modulaire.md)) : un seul code backend et deux points d'entrée, `src/main.ts` (HTTP) et `src/worker.ts` (consommateurs de files).
- **Même origine** : le navigateur n'appelle que `/api/*` sur le domaine du frontend, et Next.js relaie vers l'API (`API_INTERNAL_URL`). Le CORS n'est activé qu'en développement.

## Backend (`apps/api`)

| Élément             | Emplacement                                    | Rôle                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration       | `src/config/env.schema.ts`                     | Schéma Zod des variables d'environnement. L'application refuse de démarrer si la configuration est invalide, et un secret de développement est refusé en production.                   |
| Chargement `.env`   | `src/config/load-env-file.ts`                  | Charge le `.env` de la racine du monorepo sans écraser l'environnement existant                                                                                                        |
| Bootstrap HTTP      | `src/bootstrap.ts`                             | Préfixe `/api`, versioning d'URL (`v1`), helmet, CORS (hors production), Swagger sur `/api/docs`, arrêt propre. Code partagé par `main.ts` et les tests.                               |
| Erreurs             | `src/common/filters/problem-details.filter.ts` | Toute erreur est renvoyée au format RFC 9457 (`application/problem+json`) avec un `code` stable et le `requestId`. Les erreurs 5xx sont journalisées, sans détail interne côté client. |
| Logs                | `src/common/logging/logger.options.ts`         | Logs JSON (pino), `x-request-id` propagé ou généré, en-têtes sensibles masqués                                                                                                         |
| Limitation de débit | `app.module.ts`                                | `ThrottlerGuard` global (stockage en mémoire au Sprint 0, Redis au Sprint 1)                                                                                                           |
| Base de données     | `src/infra/prisma`                             | Client Prisma à connexion paresseuse : l'API démarre même si la base est indisponible, et `/health` le signale                                                                         |
| Files               | `src/infra/queue`                              | BullMQ. `QueueModule.producer()` côté API, `QueueModule.worker()` côté worker. Tentatives avec backoff exponentiel par défaut.                                                         |
| Santé               | `src/modules/health`                           | `GET /api/v1/health` : 200 si PostgreSQL et Redis répondent, 503 sinon                                                                                                                 |

### Ajouter un module métier

```
src/modules/<module>/
  <module>.module.ts         déclaré dans AppModule.forRoot
  <module>.controller.ts     HTTP : validation Zod, permissions, DTO
  <module>.service.ts        cas d'usage, transaction DB, audit
  <module>.repository.ts     accès Prisma, toujours filtré par organizationId
  domain/                    fonctions pures (calculs), testées unitairement
  *.spec.ts / *.int-spec.ts
```

## Frontend (`apps/web`)

- Routage `/[locale]/...` (`fr`, `en`, `ar`). La langue est détectée par `src/proxy.ts` (next-intl) et lue via `next/root-params`.
- `<html lang dir>` est positionné selon la langue (`rtl` pour l'arabe). Seules les classes Tailwind **logiques** sont utilisées (`ms-*`, `start-*`, `border-e`…).
- Design tokens dans `src/app/globals.css` (clair et sombre selon le système), exposés à Tailwind via `@theme`.
- Coque applicative : `src/components/app-shell.tsx`. Barre latérale fixe sur desktop, tiroir sur mobile, lien d'évitement, navigation ARIA avec `aria-current`.
- Les catalogues de traduction sont typés (`src/global.d.ts`) et testés pour vérifier que les trois langues ont les mêmes clés.

## Paquets partagés

- `packages/money` ([ADR 0002](adr/0002-montants-decimaux.md)) : type `Money` immuable. Il refuse les `number`, plus de 4 décimales et les opérations entre devises différentes. Il fournit l'arrondi `HALF_UP`, une répartition sans perte (`allocate`), le parsing des formats `1 234,56`, `1.234,56` et `1,234.56`, et le formatage localisé. Couverture de tests : 100 %.
- `packages/contracts` : énumérations métier (rôles, types de compte, statuts…), devises ISO 4217, schémas Zod (montant décimal en chaîne, pagination, problem+json, santé). Ces schémas servent aussi à générer la documentation OpenAPI (`zodToOpenApi`).

Les deux paquets sont compilés en ESM et CJS (tsup), car l'API est en CommonJS et le web en ESM.

## Tests

| Niveau                                  | Outil                                                                                | Commande         |
| --------------------------------------- | ------------------------------------------------------------------------------------ | ---------------- |
| Unitaires                               | Vitest (SWC pour les décorateurs Nest)                                               | `pnpm test:unit` |
| Intégration (PostgreSQL et Redis réels) | Vitest + Supertest, base `financepilot_test`, migrations appliquées en `globalSetup` | `pnpm test`      |
| Bout en bout                            | Playwright (desktop et mobile) + axe-core (WCAG 2.1 AA)                              | `pnpm test:e2e`  |

La CI (`.github/workflows/ci.yml`) exécute formatage, lint, types, migrations, contrôle de dérive schéma/migrations, tests, build et e2e.
