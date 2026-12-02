# FinancePilot

SaaS de pilotage financier pour PME. Marché de lancement : Maroc (devise par défaut MAD). Langues : français, anglais et arabe (interface RTL).

> **État : Sprint 10 terminé.** Comptes utilisateurs, organisations, rôles, audit, comptes financiers, catégories, taux de change, trésorerie, transactions, clients et fournisseurs, factures (HT, TVA, TTC) avec paiements partiels, tableau de bord, import/export CSV et XLSX, créances, dettes, budgets avec alertes, prévision de trésorerie en trois scénarios et rapports PDF/CSV/XLSX sont livrés. Notifications (application et email, alertes quotidiennes), export et suppression des données d'une organisation et [politique de conservation](docs/conservation-des-donnees.md) complètent le MVP. L'application est stabilisée et prête à déployer (images Docker, HTTPS, sauvegardes, supervision) : voir [docs/deploiement.md](docs/deploiement.md) et [docs/securite.md](docs/securite.md). Le choix de l'hébergeur (D3) reste ouvert.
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
- Chromium pour les rapports PDF : `pnpm --filter @financepilot/web exec playwright install chromium` (déjà requis par les tests de bout en bout)

## Démarrage rapide

```bash
pnpm install                 # dépendances (installe aussi les hooks Git)
cp .env.example .env         # configuration locale (valeurs de développement)
docker compose up -d         # PostgreSQL, Redis, Mailpit
pnpm db:migrate              # applique les migrations
pnpm build                   # compile les paquets partagés (requis une fois)
pnpm dev                     # API sur :3001, worker (emails), web sur :3000
```

Ouvrez http://localhost:3000 : vous arrivez sur la connexion. Créez un compte, puis ouvrez l'email de confirmation dans Mailpit (http://localhost:8025) pour pouvoir créer votre organisation.

| URL                                 | Service                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| http://localhost:3000               | Application web (connexion, puis tableau de bord ; langue selon le navigateur) |
| http://localhost:3000/fr/status     | État de l'API et de ses dépendances                                            |
| http://localhost:3001/api/v1/health | Endpoint de santé                                                              |
| http://localhost:3001/api/docs      | Documentation OpenAPI (Swagger)                                                |
| http://localhost:8025               | Mailpit (emails de développement)                                              |

## Commandes

| Commande                                     | Effet                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`                                   | API, worker et web en mode développement                                 |
| `pnpm build`                                 | Build de tous les paquets                                                |
| `pnpm lint` / `pnpm typecheck`               | ESLint / vérification TypeScript                                         |
| `pnpm test`                                  | Tests unitaires et d'intégration (PostgreSQL et Redis requis)            |
| `pnpm test:unit`                             | Tests unitaires uniquement (aucune dépendance)                           |
| `pnpm test:e2e`                              | Compile puis lance les parcours Playwright sur une pile isolée           |
| `pnpm verify`                                | Formatage, lint, types, tests et build : à lancer avant chaque PR        |
| `pnpm db:migrate` / `db:reset` / `db:seed`   | Migrations Prisma / réinitialisation / données de démonstration `[DEMO]` |
| `pnpm --filter @financepilot/api test:perf`  | Tests de volume (20 000 transactions) avec budget de temps de réponse    |
| `pnpm --filter @financepilot/api queue:ping` | Diagnostic de bout en bout API → Redis → worker (après `pnpm build`)     |

Les tests n'utilisent jamais les données de développement :

- tests d'intégration : base `financepilot_test` et Redis n°15 ;
- tests de bout en bout : base `financepilot_e2e`, Redis n°14, API sur le port 3101 et web sur le port 3100.

Ces bases sont créées automatiquement par Docker Compose (`infra/postgres/init`). Si vos volumes datent d'avant le Sprint 1, créez la base e2e une fois : `docker compose exec postgres createdb -U financepilot financepilot_e2e`.

## Comptes et accès

- **Inscription** par email et mot de passe (12 caractères minimum, haché en argon2id), puis confirmation de l'adresse par un lien envoyé par email.
- **Session** dans un cookie `HttpOnly`, révocable côté serveur, prolongée à l'usage (14 jours par défaut).
- **Organisations** : un utilisateur peut appartenir à plusieurs organisations, avec un rôle par organisation : Owner, Admin, Finance Manager, Accountant, Analyst ou Viewer. La matrice des permissions est dans `packages/contracts/src/permissions.ts` et elle est **appliquée côté serveur**.
- **Invitations** par email, valables 7 jours. Le destinataire accepte avec un compte qui porte la même adresse.
- **Journal d'audit** de toutes les actions sensibles, que la base de données interdit de modifier ou de supprimer.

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
