# Rapport de fin de Sprint 9 — Stabilisation et préparation au lancement

**Date :** 2026-12-01 · **Branche :** `ccr-acfc0f87-4luha1` · **Périmètre :** CDC §14 Sprint 9, §9, §10

## Résultat

| Vérification                                         | Résultat                                                                                           |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm verify` (formatage, lint, types, tests, build) | ✅ vert                                                                                            |
| Tests unitaires et d'intégration                     | ✅ 478 : api 265 (13 nouveaux), contracts 102, money 81, web 30                                    |
| Tests de bout en bout (desktop et mobile)            | ✅ 91 réussis sur le build de production **avec la CSP active** ; 9 ignorés par conception         |
| Test matriciel des permissions (nouveau)             | ✅ 5 rôles × toutes les routes d'organisation : 403 exactement quand la permission manque          |
| Test matriciel multi-tenant                          | ✅ inchangé, couvre les 2 nouvelles routes publiques                                               |
| Tests de volume (nouveau)                            | ✅ 20 000 transactions, 2 000 documents : tous les écrans sous 400 ms (budget 2 s)                 |
| `pnpm audit --prod`                                  | ✅ aucune vulnérabilité connue en production                                                       |
| Images Docker + pile de production                   | ✅ construites, démarrées en HTTPS, test de fumée vert, parcours complet (inscription → PDF arabe) |
| Sauvegarde et restauration                           | ✅ sauvegarde, destruction volontaire de données, restauration complète, test de fumée vert        |

## Livré

### Tests

- **Matrice des permissions** (`test/permissions.int-spec.ts`) : crée un membre de chaque rôle et appelle chaque route d'organisation découverte automatiquement ; toute nouvelle route est couverte sans écrire de test.
- **Tests de volume** (`test/volume.perf-spec.ts`, `pnpm --filter @financepilot/api test:perf`) :

| Écran (20 000 transactions) | Temps (ms) |
| --------------------------- | ---------- |
| Transactions, page 1        | 33         |
| Recherche plein texte       | 64         |
| Documents                   | 16         |
| Trésorerie                  | 47         |
| Tableau de bord, mois       | 66         |
| Tableau de bord, année      | 219        |
| Balance âgée                | 52         |
| Prévision 90 jours          | 361        |
| Rapport de résultat         | 152        |
| Clients                     | 24         |

### Sécurité ([docs/securite.md](../securite.md))

- Revue des exigences §9 contrôle par contrôle.
- Frontend : **Content-Security-Policy**, **HSTS** en production, `Cross-Origin-Opener-Policy`.
- Imports : contrôle des classeurs XLSX **avant décompression** contre les bombes zip (taille décompressée, nombre d'entrées, taux de compression).
- Documentation OpenAPI désactivée par défaut en production.
- Dépendances : `nodemailer` 10 et trois correctifs transitifs (Prisma, ExcelJS) ; les avis restants ne touchent que les outils de développement (risque accepté et documenté).

### Supervision

- `GET /api/v1/health/live` (vivacité) en plus de `/health` (disponibilité).
- `GET /api/v1/metrics` au format Prometheus, protégé par jeton : durées par modèle de route, files BullMQ, métriques Node.js.
- Échecs d'envoi d'emails journalisés (avertissement puis erreur), sans destinataire.
- Alertes recommandées dans [docs/deploiement.md](../deploiement.md#supervision).

### Infrastructure de déploiement ([docs/deploiement.md](../deploiement.md))

- `Dockerfile` multi-étapes : image `api` (API, worker et migrations ; Chromium et polices arabes), image `web` (Next.js standalone) ; utilisateur non privilégié, `tini`, healthchecks.
- `compose.prod.yml` : PostgreSQL, Redis avec mot de passe, migrations, API, worker, web et **Caddy** (HTTPS automatique) ; seuls les ports 80/443 sont publiés.
- Scripts `infra/` : `smoke-test.sh`, `backup.sh` (vérifiée, empreinte, rotation), `restore.sh` (confirmée, transactionnelle).
- CI : nouveau job `images` qui construit les images et lance le test de fumée sur la pile de production à chaque push.

## Décisions prises pendant le sprint (à valider)

| #    | Décision                                                                 | Raison                                                                                    |
| ---- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| S9-1 | **Docker Compose + Caddy** sur un serveur, sans Kubernetes               | Suffisant pour le pilote, portable chez tout hébergeur, en attendant D3                   |
| S9-2 | Une seule image pour l'API, le worker et les migrations                  | Versions toujours cohérentes, une seule image à construire                                |
| S9-3 | Métriques Prometheus internes, protégées par jeton et bloquées par Caddy | Aucune donnée d'exploitation exposée publiquement                                         |
| S9-4 | CSP avec `'unsafe-inline'` pour les scripts                              | Exigé par l'hydratation de Next.js sans rendu dynamique de toutes les pages ; réévaluable |
| S9-5 | Avis de sécurité des outils de développement acceptés                    | Absents des images ; leur correction impose Vitest 4 (migration de configuration)         |

## État du MVP (CDC §6)

Livrés : authentification, organisations et rôles, comptes, catégories, transactions, revenus et dépenses, clients et fournisseurs, factures et paiements, tableau de bord, import/export, créances et dettes, budgets, prévisions, rapports, multilingue fr/en/ar, audit.

**Écarts restants**, proposés pour un Sprint 10 :

1. **Notifications et alertes (point 17)** : seules les alertes à l'écran existent (budgets, solde faible, retards). Manquent un **centre de notifications** et les **emails** (facture en retard, dépassement de budget, solde prévisionnel faible), avec préférences par utilisateur.
2. **Export et suppression des données d'une organisation**, **politique de conservation** (§9, loi 09-08).

Hors MVP ou reportés : facturation de l'abonnement (§11), stockage des pièces jointes (S3, ADR 0005), récurrence des dépenses, départements et projets, passage à Vitest 4, **déploiement réel** (attend D3).

## Décision attendue

- **D3 — hébergeur et région** : Maroc, Union européenne ou hybride ; conditionne la déclaration CNDP et le premier déploiement ([options](../deploiement.md#hébergement-et-loi-09-08)).

## Fichiers

**Nouveaux**

- `Dockerfile`, `.dockerignore`, `compose.prod.yml`, `.env.production.example`
- `infra/caddy/Caddyfile`, `infra/smoke-test.sh`, `infra/backup.sh`, `infra/restore.sh`
- `apps/api/src/modules/metrics/` (service, contrôleur, module, test d'intégration)
- `apps/api/src/modules/imports/domain/zip-guard.ts` et `zip-guard.spec.ts`
- `apps/api/src/modules/mail/mail.processor.spec.ts`
- `apps/api/test/permissions.int-spec.ts`, `apps/api/test/volume.perf-spec.ts`
- `docs/deploiement.md`, `docs/securite.md`, ce rapport

**Modifiés**

- `apps/api` : `bootstrap.ts` (documentation conditionnelle), `env.schema.ts` (`METRICS_TOKEN`, `API_DOCS_ENABLED`), `app.module.ts`, `health.controller.ts` (`/live`), `read-file.ts` (contrôle zip), `mail.processor.ts` (échecs), `tenancy.int-spec.ts`, `vitest.config.ts` (projet `perf`), `package.json`
- `apps/web/next.config.ts` (CSP, HSTS, COOP)
- `turbo.json` (tâche `generate`, variables transmises), `pnpm-workspace.yaml` (overrides), `pnpm-lock.yaml`
- `.github/workflows/ci.yml` (job `images`), `.env.example`, `.gitignore`
- `README.md`, `docs/architecture.md`, `docs/adr/0009-pdf-chromium.md`
