# FinancePilot

SaaS de pilotage financier pour PME. Marché de lancement : Maroc (devise par défaut MAD). Langues : français, anglais et arabe (interface RTL).

> **État : Sprint 0 (fondations).** Le socle technique est en place, mais aucune fonctionnalité métier n'est encore livrée.
> Cadrage et plan : [`docs/00-CADRAGE-SPRINT0.md`](docs/00-CADRAGE-SPRINT0.md). Cahier des charges : [`docs/CAHIER_DES_CHARGES.md`](docs/CAHIER_DES_CHARGES.md).

## Stack

| Couche                  | Technologies                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------- |
| Frontend                | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui, next-intl |
| Backend                 | NestJS 11 (monolithe modulaire), API REST `/api/v1` documentée en OpenAPI           |
| Données                 | PostgreSQL 16, Prisma 6 ; montants en `NUMERIC(19,4)`                               |
| Traitements asynchrones | Redis 7, BullMQ (processus worker séparé)                                           |
| Contrats partagés       | Zod 4 (`packages/contracts`), bibliothèque décimale (`packages/money`)              |
| Qualité                 | Vitest, Supertest, Playwright, axe-core, ESLint, Prettier, GitHub Actions           |

## Prérequis

- Node.js 22 LTS (`nvm use` lit `.nvmrc`)
- pnpm 10 (`corepack enable`)
- Docker et Docker Compose

## Démarrage rapide

```bash
pnpm install                 # dépendances (installe aussi les hooks Git)
cp .env.example .env         # configuration locale (valeurs de développement)
docker compose up -d         # PostgreSQL, Redis, Mailpit
pnpm db:migrate              # applique les migrations
pnpm build                   # compile les paquets partagés (requis une fois)
pnpm dev                     # API sur :3001, web sur :3000
```

Dans un second terminal, lancez le worker de tâches asynchrones :

```bash
pnpm --filter @financepilot/api dev:worker
```

| URL                                 | Service                                                                           |
| ----------------------------------- | --------------------------------------------------------------------------------- |
| http://localhost:3000               | Application web (redirige vers `/fr/dashboard`, ou selon la langue du navigateur) |
| http://localhost:3000/fr/status     | État de l'API et de ses dépendances                                               |
| http://localhost:3001/api/v1/health | Endpoint de santé                                                                 |
| http://localhost:3001/api/docs      | Documentation OpenAPI (Swagger)                                                   |
| http://localhost:8025               | Mailpit (emails de développement)                                                 |

## Commandes

| Commande                                     | Effet                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`                                   | API et web en mode développement                                         |
| `pnpm build`                                 | Build de tous les paquets                                                |
| `pnpm lint` / `pnpm typecheck`               | ESLint / vérification TypeScript                                         |
| `pnpm test`                                  | Tests unitaires et d'intégration (PostgreSQL et Redis requis)            |
| `pnpm test:unit`                             | Tests unitaires uniquement (aucune dépendance)                           |
| `pnpm test:e2e`                              | Parcours Playwright (lance l'API et le web compilés si besoin)           |
| `pnpm verify`                                | Formatage, lint, types, tests et build : à lancer avant chaque PR        |
| `pnpm db:migrate` / `db:reset` / `db:seed`   | Migrations Prisma / réinitialisation / données de démonstration `[DEMO]` |
| `pnpm --filter @financepilot/api queue:ping` | Diagnostic de bout en bout API → Redis → worker (après `pnpm build`)     |

Les tests d'intégration utilisent la base `financepilot_test` (variable `TEST_DATABASE_URL`), créée automatiquement par Docker Compose. Ils n'utilisent jamais la base de développement.

## Structure

```
apps/api            NestJS : serveur HTTP (main.ts) et worker BullMQ (worker.ts)
apps/web            Next.js : interface fr/en/ar
packages/contracts  Énumérations et schémas Zod partagés front/back
packages/money      Montants en précision décimale (aucun flottant)
packages/tsconfig   Configurations TypeScript strictes
packages/eslint-config
docs/               Cadrage, architecture, ADR, définitions des KPI
infra/              Scripts d'initialisation des services de développement
```

## Règles du projet

- Les calculs financiers se font **uniquement côté backend**, avec `packages/money` ou `Prisma.Decimal`. Ne jamais utiliser de `number` pour un montant.
- Les montants circulent dans l'API sous forme de **chaînes** (`"1234.50"`) accompagnées d'une devise.
- Chaque donnée financière est rattachée à une organisation. L'isolation entre organisations est vérifiée côté serveur sur chaque endpoint.
- Aucun secret dans le code : configuration par variables d'environnement, validée au démarrage.
- Les données de démonstration sont préfixées `[DEMO]` et le seed est interdit en production.
- Commits au format [Conventional Commits](https://www.conventionalcommits.org/fr/) (vérifié par un hook Git).

Voir aussi : [`docs/architecture.md`](docs/architecture.md), [`docs/adr/`](docs/adr/) et [`docs/kpi-definitions.md`](docs/kpi-definitions.md).
