# Rapport de fin de Sprint 0 — Fondations

**Date :** 2026-11-30 · **Branche :** `ccr-acfc0f87-4luha1` · **Plan :** [`../00-CADRAGE-SPRINT0.md`](../00-CADRAGE-SPRINT0.md) §7

## Résultat

Le socle démarre, se teste et passe la CI. Aucune fonctionnalité métier, aucun secret, aucune donnée financière réelle.

| Vérification                                                               | Résultat                                                                                                  |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `pnpm verify` (formatage, lint, types, tests, build : 16 tâches Turborepo) | ✅ vert                                                                                                   |
| Tests unitaires et d'intégration                                           | ✅ 126 tests : money 66, contracts 22, api 32 (dont 8 d'intégration sur PostgreSQL et Redis réels), web 6 |
| Couverture `packages/money`                                                | ✅ 100 % (lignes, branches, fonctions)                                                                    |
| Tests de bout en bout Playwright (desktop et mobile, mode CI)              | ✅ 18 réussis, 2 ignorés par conception (tests propres au desktop)                                        |
| Accessibilité axe-core WCAG 2.1 A/AA (fr, ar, en, desktop et mobile)       | ✅ 0 violation                                                                                            |
| Dérive schéma Prisma / migrations                                          | ✅ aucune différence                                                                                      |

## Critères d'acceptation

| #     | Tâche                                     | Statut                      | Preuve ou remarque                                                                                                                                                                                                     |
| ----- | ----------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S0-1  | Monorepo, lint, format, hooks             | ✅                          | Un commit non conventionnel est refusé par commitlint                                                                                                                                                                  |
| S0-2  | Docker Compose et `.env.example`          | ⚠️ partiel                  | Compose valide (`docker compose config`). Démarrage non vérifié ici : Docker Hub renvoie 429 (limite de débit) dans cet environnement. Tests exécutés sur PostgreSQL 16 et Redis 7 locaux. MinIO retiré, cf. ADR 0005. |
| S0-3  | API NestJS                                | ✅                          | `/api/v1/health` : 200, ou 503 si PostgreSQL est arrêté (test). Swagger sur `/api/docs`. Refus de démarrer sans configuration, ou avec un secret de développement en production. Logs JSON avec `x-request-id`.        |
| S0-4  | Prisma, migration initiale, seed `[DEMO]` | ✅                          | Migration `20261130000000_init` (extension citext + table technique)                                                                                                                                                   |
| S0-5  | `packages/money`                          | ✅                          | `0,1 + 0,2 = 0,3` exact, `CURRENCY_MISMATCH`, 10 000 additions sans dérive, aller-retour chaîne ↔ Money                                                                                                                |
| S0-6  | `packages/contracts`                      | ✅                          | Compilé en ESM et CJS, consommé par l'API (CJS) et le web (ESM)                                                                                                                                                        |
| S0-7  | Worker BullMQ                             | ✅                          | Job `ping` envoyé par `queue:ping` et traité par le worker (vérifié en réel et par un test d'intégration)                                                                                                              |
| S0-8  | Web Next.js, i18n, RTL, coque applicative | ✅                          | 12 entrées de navigation, bascule fr/en/ar, barre latérale à droite en arabe, page État. Accessibilité contrôlée par axe dans les tests (plutôt que par Lighthouse).                                                   |
| S0-9  | Infrastructure de tests                   | ✅                          | `pnpm test`, `pnpm test:unit`, `pnpm test:e2e`                                                                                                                                                                         |
| S0-10 | CI GitHub Actions                         | ✅ (à confirmer sur GitHub) | `.github/workflows/ci.yml`. Workflow GKE supprimé (D7). Pas encore exécuté sur GitHub : il se déclenchera sur PR ou sur push vers `main`.                                                                              |
| S0-11 | Documentation                             | ✅                          | README, `architecture.md`, ADR 0001 à 0006, `kpi-definitions.md`                                                                                                                                                       |

## Écarts par rapport au plan

1. **MinIO retiré** du compose : il ne publie plus d'images communautaires, et le stockage n'est utile qu'au Sprint 4 (ADR 0005).
2. **Limitation de débit en mémoire** au Sprint 0 ; stockage Redis prévu au Sprint 1 avec les endpoints d'authentification.
3. **Versions** : majeures éprouvées plutôt que les toutes dernières (TypeScript 5.9, NestJS 11, Prisma 6.19, ESLint 9, Vitest 3), cf. ADR 0006.
4. **Accessibilité** : vérifiée par axe-core dans les tests Playwright, automatisée en CI, plutôt que par un score Lighthouse manuel.

## Problèmes trouvés et corrigés pendant le sprint

- Barre latérale non défilable : sur un écran de 720 px de haut, les derniers liens étaient inatteignables (détecté par un test e2e).
- Tests de file BullMQ perturbés par un worker de développement actif : les tests utilisent désormais la base Redis 15.
- `setRequestLocale` déprécié par next-intl 4.16 : migration vers `next/root-params`.

## Points d'attention pour la suite

- **Traductions arabes** à faire relire par un locuteur natif avant toute démonstration client.
- **Format des montants** : CLDR `fr-MA` affiche `1.234,56 MAD` (point comme séparateur de milliers), alors que `fr` affiche `1 234,56 MAD`. À trancher avec les utilisateurs pilotes.
- **D3 (hébergement)** reste ouverte, avec un impact sur la loi 09-08 et le choix du stockage objet.

## Prochaine étape : Sprint 1 (authentification et organisations)

Inscription, connexion et sessions (ADR 0004), vérification d'email via Mailpit, organisations et membres avec les 6 rôles, matrice des permissions dans `packages/contracts`, `OrgMembershipGuard`, test matriciel d'isolation multi-tenant (ADR 0003), journal d'audit, limitation de débit sur Redis.
