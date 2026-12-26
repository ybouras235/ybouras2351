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
- **Même origine** : le navigateur n'appelle que `/api/*` sur le domaine du frontend. Un relais Next.js (`src/app/api/[...path]/route.ts`) transmet ces appels à l'API, dont l'adresse est lue à l'exécution (`API_INTERNAL_URL`, [ADR 0007](adr/0007-relais-api-meme-origine.md)). Le CORS n'est activé qu'en développement.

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

### Sécurité des requêtes (Sprint 1)

Cinq gardes globaux s'exécutent dans cet ordre (`app.module.ts`) :

| Garde              | Rôle                                                                                                                                                              | Échec                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `ThrottlerGuard`   | Limitation de débit stockée dans Redis. Limite globale, et limite renforcée sur les routes `@AuthRateLimit()` (connexion, inscription, mot de passe, invitations) | 429 `RATE_LIMITED`                                                             |
| `CsrfGuard`        | Sur POST, PUT, PATCH et DELETE : en-tête `x-fp-csrf: 1` obligatoire, et `Origin` égale à `WEB_ORIGIN` si elle est présente                                        | 403 `CSRF_CHECK_FAILED`                                                        |
| `SessionAuthGuard` | Cookie de session obligatoire, sauf sur les routes `@Public()`                                                                                                    | 401 `UNAUTHENTICATED`                                                          |
| `OrgAccessGuard`   | Toute route `:orgId` exige d'être membre de l'organisation                                                                                                        | **404** `ORGANIZATION_NOT_FOUND` (ne révèle pas l'existence de l'organisation) |
| `PermissionGuard`  | Permission `@RequirePermission()` du rôle (matrice dans `packages/contracts`)                                                                                     | 403 `FORBIDDEN`                                                                |

- **Sessions** (`modules/auth`) : jeton aléatoire de 256 bits dans un cookie `HttpOnly; SameSite=Lax`, qui devient `__Host-…; Secure` en production. Seule son empreinte HMAC est stockée. La session est prolongée à mi-vie et révocable : déconnexion, réinitialisation du mot de passe.
- **Jetons envoyés par email** (vérification, réinitialisation, invitation) : à usage unique, consommés de façon atomique, expirants, stockés sous forme d'empreinte. Ils sont placés dans le **fragment** de l'URL (`#token=…`), qui n'est jamais transmis aux serveurs, puis retirés de la barre d'adresse.
- **Pas d'énumération de comptes** : l'inscription et le mot de passe oublié renvoient une réponse identique. La connexion renvoie la même erreur, en un temps comparable, que le compte existe ou non.
- **Emails** (`modules/mail`) : modèles fr/en/ar, mis en file BullMQ et envoyés par le worker. Un email envoyé est retiré de Redis aussitôt.
- **Audit** (`modules/audit`) : `AuditService.record()` est appelé dans la même transaction que la modification. L'IP, l'user-agent et l'identifiant de requête proviennent du contexte de requête (`AsyncLocalStorage`). Un trigger PostgreSQL interdit UPDATE et DELETE sur `audit_logs`.
- **Règles des membres** (`organizations/domain/member-rules.ts`) : fonctions pures. Seul un Owner gère le rôle Owner, et il reste toujours au moins un Owner. Les lignes Owner sont verrouillées (`FOR UPDATE`) pour que deux opérations simultanées ne puissent pas retirer les deux derniers.
- **Test matriciel d'isolation** (`test/tenancy.int-spec.ts`) : il découvre toutes les routes, vérifie que chaque route `:orgId` déclare une permission, et qu'un membre d'une autre organisation reçoit 404 partout. Toute nouvelle route hors organisation doit être ajoutée explicitement à la liste revue.

### Référentiels financiers (Sprint 2)

| Module           | Routes                               | Règles principales                                                                                                                                                                                                                                                                                                                                        |
| ---------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts`       | `/orgs/:orgId/accounts`, `…/summary` | Solde initial en `NUMERIC(19,4)`, nom unique par organisation (insensible à la casse), désactivation plutôt que suppression. `summary` calcule la trésorerie disponible (fonction pure `domain/treasury.ts`).                                                                                                                                             |
| `categories`     | `/orgs/:orgId/categories`            | Catégories système créées dans la langue de l'organisation (et recréées si elles manquent), un seul niveau de sous-catégories de même nature, classement `pnlClass` compatible avec la nature (contrôlé aussi par une contrainte CHECK), archivage en cascade du parent vers les enfants, suppression réservée aux catégories personnalisées sans enfant. |
| `exchange-rates` | `/orgs/:orgId/exchange-rates`        | Taux saisi vers la devise de base (1 devise = taux × base), remplacé s'il existe déjà pour la même date. La conversion utilise le dernier taux connu à la date du calcul.                                                                                                                                                                                 |

- **Aucune addition de devises différentes** : `Money.convert(rate, devise)` est la seule conversion possible. Une devise sans taux est exclue du total et signalée (`unconvertedCurrencies`) ; le total n'est jamais faussé.
- **Devise de base figée** dès qu'un compte ou un taux existe (`BASE_CURRENCY_LOCKED`, indicateur `baseCurrencyLocked` dans la réponse de l'organisation).
- **Clés composites** `(organization_id, id)` sur les comptes et les catégories. Le parent d'une catégorie est contraint en base à la même organisation ; les transactions du Sprint 3 référenceront les comptes de la même façon.
- **Dates métier** : `common/dates/business-date.ts`. « Aujourd'hui » est calculé dans le fuseau de l'organisation à partir de la base IANA, sans aucun décalage codé en dur.

### Transactions (Sprint 3)

| Élément                | Règle                                                                                                                                                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Statuts                | `DRAFT` → `VALIDATED` → `VOIDED` (ou `DRAFT` → `VOIDED`). Seules les écritures **validées** comptent dans les soldes et les totaux.                                                                                                     |
| Immuabilité            | Une écriture validée ne se modifie ni ne se supprime ; elle s'annule avec un motif. Garanti dans l'API **et** en base, par le trigger `transactions_protect_finalized`.                                                                 |
| Montant et sens        | Montant toujours > 0, sens (`IN`/`OUT`) séparé. Il est imposé pour les revenus et les dépenses, choisi pour un ajustement. Contraintes CHECK en base.                                                                                   |
| Transferts             | Deux écritures `TRANSFER` liées par `transfer_group_id`, validées, annulées et supprimées ensemble. Elles sont exclues des totaux d'entrées et de sorties. Entre deux devises, le montant reçu est saisi explicitement.                 |
| Intégrité multi-tenant | Clés étrangères composites `(organization_id, account_id)` et `(organization_id, category_id)`.                                                                                                                                         |
| Soldes                 | `solde initial + Σ entrées − Σ sorties` des écritures validées datées de la date du solde initial à aujourd'hui (fuseau de l'organisation), calculé en SQL (`SUM` sur `NUMERIC`). La devise d'un compte se fige à sa première écriture. |
| Doublons               | Empreinte SHA-256 (compte, date, montant, sens, libellé normalisé, référence). Un doublon probable renvoie 409 `POSSIBLE_DUPLICATE`, et l'utilisateur peut confirmer (`allowDuplicate`).                                                |
| Concurrence            | Champ `version`, exigé pour modifier un brouillon ; 409 `CONCURRENT_UPDATE` si la version a changé entre-temps.                                                                                                                         |
| Recherche              | Filtres (compte, catégorie, type, statut, sens, période, montant), tri, pagination côté serveur. Recherche insensible à la casse, avec un index trigramme sur le libellé.                                                               |
| Historique             | `GET …/transactions/:id/history` : les entrées du journal d'audit propres à la transaction et à son transfert.                                                                                                                          |

Interface : les filtres de la liste sont portés par l'URL (partage, favoris, bouton « Précédent ») ; le montant est signé et coloré (le signe garantit l'accessibilité) ; une fiche de détail regroupe les actions et l'historique.

### Revenus, dépenses et tiers (Sprint 4)

| Élément              | Règle                                                                                                                                                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tiers                | Table unique `counterparties` (`CUSTOMER` / `SUPPLIER`), nom unique par organisation et par type (insensible à la casse), archivage plutôt que suppression.                                                                                           |
| Documents            | Table unique `documents` : `INVOICE` (facture émise, revenu) et `BILL` (facture fournisseur, dépense). Le serveur calcule TVA et TTC à partir du HT et du taux (`computeDocumentTotals`, arrondi au centime) ; CHECK `total = subtotal + tax_amount`. |
| Cycle de vie         | `DRAFT` → `ISSUED` → `CANCELLED`. Un document émis a ses montants, son tiers, sa devise et sa date d'émission figés par le trigger `documents_protect_issued` ; il ne se supprime pas et une annulation est définitive.                               |
| Statut affiché       | Calculé : brouillon, émise, partiellement payée, payée, en retard (échéance dépassée dans le fuseau de l'organisation et reste dû > 0), annulée. Les filtres par statut sont traduits en SQL.                                                         |
| Paiements            | `POST …/documents/:id/payments` crée la transaction (`INCOME` ou `EXPENSE`) sur le compte choisi, de même devise que le document, et la ligne `payments` qui la relie au document. Verrou `FOR UPDATE` sur le document.                               |
| Montant payé         | `paid_amount` = Σ paiements dont la transaction est **validée**, recalculé en SQL dans la même transaction à chaque création, validation, annulation ou suppression. Le contrôle de dépassement compte aussi les paiements en brouillon.              |
| Anti double comptage | Une transaction liée à un paiement porte `document` dans son DTO ; elle ne se modifie pas directement (409 `TRANSACTION_LINKED_TO_DOCUMENT`) et sera exclue du CA et des dépenses (arbitrage A1).                                                     |
| Intégrité            | Clés composites `(organization_id, …)` vers tiers, catégories, documents et transactions ; `payments.transaction_id` unique.                                                                                                                          |

### Tableau de bord (Sprint 5)

`GET /orgs/:orgId/dashboard?period=…&from=…&to=…&compare=previous|none` (permission `reports:read`) renvoie indicateurs, séries, ventilations, créances et dettes. Le service agrège en SQL (`SUM` sur `NUMERIC`, groupé par date, devise et catégorie) sur la période courante **et** la précédente en une seule passe, puis convertit et calcule en décimal exact dans des fonctions pures (`domain/periods.ts`, `domain/rate-book.ts`, `domain/kpis.ts`). Les formules sont dans [`kpi-definitions.md`](kpi-definitions.md).

Interface : filtres dans l'URL ; graphiques en SVG maison (pas de bibliothèque), palette catégorielle validée (vision des couleurs et contraste) déclarée en variables CSS claires et sombres, infobulle au survol et au clavier, et tableau des données sous chaque graphique.

### Import et export (Sprint 6)

| Élément      | Règle                                                                                                                                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lecture      | CSV (PapaParse : séparateur détecté, UTF-8 ou Windows-1252, BOM) ou XLSX (ExcelJS, première feuille ; dates en AAAA-MM-JJ, nombres conservés). Format reconnu au contenu, pas à l'extension. 5 Mo et 5 000 lignes au plus ([ADR 0008](adr/0008-import-synchrone-borne.md)).                   |
| Association  | Proposée d'après les en-têtes (fr, en, ar) et les premières valeurs : colonnes, montant signé ou débit/crédit, format de date, séparateur décimal. L'utilisateur la corrige.                                                                                                                  |
| Vérification | Chaque ligne est normalisée (`domain/normalize.ts`) : erreurs bloquantes (date, libellé, montant…) et avertissements (catégorie ou tiers inconnus). Montants par `parseAmount`, jamais de flottant (cellules XLSX arrondies à 4 décimales).                                                   |
| Doublons     | Même empreinte que la saisie (`dedup_hash`) contre les transactions non annulées et entre lignes du fichier. Écartés par défaut, l'utilisateur peut les réintégrer.                                                                                                                           |
| Confirmation | Tout ou rien : transactions en **brouillon**, source `IMPORT`, reliées au lot (`import_batch_id`, CHECK de cohérence). Une entrée d'audit par transaction ; validation du lot en une action.                                                                                                  |
| Exports      | Transactions, factures et tiers avec les filtres de la liste. CSV « ; » UTF-8 avec BOM (Excel en français) ou XLSX typé (nombres, dates) avec une feuille « Infos » (organisation, filtres, devise, date de génération). Texte protégé contre l'injection de formules. Audit `data.exported`. |

### Créances, dettes et budgets (Sprint 7)

- `GET …/aged-balance?kind=INVOICE|BILL` : balance âgée et échéancier calculés à la lecture (aucun statut stocké, arbitrage A6), par tranche, par tiers et par document.
- Budgets : `budgets` et `budget_lines` (une ligne par catégorie et par période, CHECK sur montants, périodes et seuil). Cycle `DRAFT` → `ACTIVE` → `ARCHIVED` ; une révision est une copie en brouillon qui archive le budget révisé à son activation. Montants modifiables seulement en brouillon, avec verrouillage optimiste.
- Le « réel » des budgets et celui du tableau de bord viennent de la même requête (`dashboard/domain/sources.ts`), pour qu'ils ne divergent jamais.

### Prévisions et rapports (Sprint 8)

- `GET …/cash-forecast?horizon=30|60|90|custom` : fonctions pures (`forecast/domain/forecast.ts`) alimentées par le tableau de bord (historique), la balance âgée (échéances) et les transactions ; trois scénarios calculés en décimal exact.
- `GET …/reports/:type?format=json|pdf|csv|xlsx` : un rapport est une liste de sections tabulaires typées (montant, ratio, date…), construite à partir des services existants, puis rendue en JSON (aperçu), CSV, XLSX ou PDF ([ADR 0009](adr/0009-pdf-chromium.md)). Le JSON demande `reports:read`, les fichiers aussi `data:export`.

### Notifications et données de l'organisation (Sprint 10)

- **Notifications** ([ADR 0010](adr/0010-notifications-et-taches-planifiees.md)) : module global `notifications` ; `NotificationsService.notify()` crée des notifications dédupliquées (`userId` + `dedupeKey`) et envoie un email récapitulatif selon les préférences ; il ne lève jamais d'exception. Routes utilisateur `/api/v1/notifications` (liste paginée par curseur, non-lues, lecture, préférences), hors organisation : la visibilité est filtrée par appartenance.
- **Alertes quotidiennes** : `AlertsService` (worker) appelle la balance âgée, les budgets et la prévision, puis `domain/alert-rules.ts` (fonctions pures) décide des alertes.
- **Tâches planifiées** : file BullMQ `scheduled`, consommée par `SchedulerModule` (worker uniquement) : `maintenance` à 03:30 et `alerts-scan` à 07:00, heure du Maroc.
- **Données de l'organisation** ([ADR 0011](adr/0011-suppression-des-organisations.md)) : `GET …/data-export` (ZIP), `POST`/`DELETE …/deletion` ; `organization-purge.ts` efface une organisation en une transaction ; `RetentionService` applique la [politique de conservation](conservation-des-donnees.md). Toute nouvelle table liée à une organisation doit être ajoutée à la purge et à l'export.

### Exploitation (Sprint 9)

- **Santé** : `GET /api/v1/health/live` (processus seul, sonde Docker) et `GET /api/v1/health` (base et Redis).
- **Métriques** : module `metrics` (prom-client). Un middleware mesure toutes les requêtes par **modèle de route** (`/api/v1/orgs/:orgId/...`, jamais l'identifiant réel) ; une jauge suit les files BullMQ. `GET /api/v1/metrics` répond 404 sans `METRICS_TOKEN`, 401 sans le bon jeton (comparaison à durée constante).
- **Emails** : le worker journalise chaque échec d'envoi (avertissement, puis erreur quand les tentatives sont épuisées), sans le destinataire.
- **Déploiement** : `Dockerfile` multi-étapes (cibles `api` et `web`), `compose.prod.yml` derrière Caddy, scripts `infra/` ; voir [deploiement.md](deploiement.md). Contrôles de sécurité : [securite.md](securite.md).

### IP du client derrière un proxy

L'API applique `trust proxy = TRUST_PROXY` (par défaut `loopback`). En production, derrière un répartiteur de charge, il faut lui faire confiance (ex. `TRUST_PROXY=2` : répartiteur + Next.js ; `compose.prod.yml` utilise `uniquelocal`, Caddy et Next.js étant sur le réseau privé Docker). Sinon tous les utilisateurs partagent la même IP pour la limitation de débit.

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

**Style visuel « Graphite »** (décembre 2026) : inspiré du modèle gratuit uberdesigner _budget-mixer_ (groupe Graphite tools). Gris calmes, filets d'un pixel, polices Geist et Geist Mono (licence SIL OFL, auto-hébergées par le paquet `geist` car la CSP n'autorise que les polices locales), menu latéral en « pupitre » graphite, élément actif en capuchon métal, montants et en-têtes de tableaux en Geist Mono. La couleur vive est réservée aux états (succès, alerte, dépassement) ; un seul accent (`--highlight`) pour le focus et la seconde série des graphiques. Tout passe par les jetons de `src/app/globals.css` (thème sombre graphite selon le système, variante claire sinon) ; les contrastes restent vérifiés par axe (WCAG 2.1 AA).

- Routage `/[locale]/...` (`fr`, `en`, `ar`). La langue est détectée par `src/proxy.ts` (next-intl) et lue via `next/root-params`.
- `<html lang dir>` est positionné selon la langue (`rtl` pour l'arabe). Seules les classes Tailwind **logiques** sont utilisées (`ms-*`, `start-*`, `border-e`…).
- Design tokens dans `src/app/globals.css` (clair et sombre selon le système), exposés à Tailwind via `@theme`.
- Routes : écrans publics dans `(auth)` (connexion, inscription, liens reçus par email) et `/status` ; espace connecté dans `(app)`, avec l'assistant `onboarding` et les modules d'une organisation sous `o/[orgId]/…`.
- Le layout de `(app)` vérifie la session côté serveur (`getMe`) ; celui de `o/[orgId]` renvoie 404 si l'utilisateur n'est pas membre. `useCan(permission)` sert uniquement à adapter l'interface : l'API reste seule juge.
- Formulaires : react-hook-form avec les **mêmes schémas Zod** que l'API, et messages de validation dans la langue de l'interface (`z.locales`). Les erreurs de l'API sont traduites à partir de leur `code` (catalogue `errors`).
- Coque applicative : `src/components/app-shell.tsx` et `src/components/sidebar/`. **Sidebar flottante** en verre dépoli sur dégradé bleu :
  - **≥ 1280 px** étendue, **768–1279 px** compacte (icônes et infobulles), **< 768 px** tiroir avec voile, fermé par Échap, par clic sur le voile et après navigation ;
  - le choix compact/étendu est mémorisé dans le cookie `fp_sidebar`, lu au rendu serveur (pas de saut au chargement) ; sans choix, la largeur d'écran décide en CSS (`data-sidebar="auto"`) ;
  - la marge du contenu suit la largeur de la sidebar avec la même transition : le contenu n'est jamais masqué ;
  - une **capsule claire** unique glisse vers l'élément actif (mesure du DOM, sans dépendance d'animation) ; `prefers-reduced-motion` coupe toutes les transitions ;
  - configuration unique dans `lib/navigation-items.ts` : 11 modules, Paramètres en bas, permission requise par entrée ;
  - section « Espaces de travail » : les organisations de l'utilisateur, à la place des « projets » des maquettes ;
  - lien d'évitement, navigation ARIA avec `aria-current`, noms saisis par les utilisateurs isolés par `<bdi>` pour rester lisibles en arabe.
- Les catalogues de traduction sont typés (`src/global.d.ts`) et testés pour vérifier que les trois langues ont les mêmes clés.

## Paquets partagés

- `packages/money` ([ADR 0002](adr/0002-montants-decimaux.md)) : type `Money` immuable. Il refuse les `number`, plus de 4 décimales et les opérations entre devises différentes. Il fournit l'arrondi `HALF_UP`, une répartition sans perte (`allocate`), le parsing des formats `1 234,56`, `1.234,56` et `1,234.56`, et le formatage localisé. Couverture de tests : 100 %.
- `packages/contracts` : énumérations métier (rôles, types de compte, statuts…), devises ISO 4217, schémas Zod (montant décimal en chaîne, pagination, problem+json, santé). Ces schémas servent aussi à générer la documentation OpenAPI (`zodToOpenApi`).

Les deux paquets sont compilés en ESM et CJS (tsup), car l'API est en CommonJS et le web en ESM.

## Tests

| Niveau                                  | Outil                                                                                | Commande                                    |
| --------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------- |
| Unitaires                               | Vitest (SWC pour les décorateurs Nest)                                               | `pnpm test:unit`                            |
| Intégration (PostgreSQL et Redis réels) | Vitest + Supertest, base `financepilot_test`, migrations appliquées en `globalSetup` | `pnpm test`                                 |
| Bout en bout                            | Playwright (desktop et mobile) + axe-core (WCAG 2.1 AA)                              | `pnpm test:e2e`                             |
| Volume                                  | Vitest, 20 000 transactions, budget de 2 s par écran                                 | `pnpm --filter @financepilot/api test:perf` |

La CI (`.github/workflows/ci.yml`) exécute formatage, lint, types, migrations, contrôle de dérive schéma/migrations, tests, build et e2e ; le job `images` construit les images Docker, démarre `compose.prod.yml` en HTTPS local et lance `infra/smoke-test.sh`.

Deux tests matriciels découvrent automatiquement toutes les routes : `tenancy.int-spec.ts` (aucune route `:orgId` accessible depuis une autre organisation) et `permissions.int-spec.ts` (403 exactement quand le rôle n'a pas la permission).
