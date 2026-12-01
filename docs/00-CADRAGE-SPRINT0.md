# FinancePilot — Cadrage technique et plan du Sprint 0

> **Statut : VALIDÉ le 2026-11-30** (décisions D1 à D9 acceptées telles que recommandées ; D3, hébergement, reste ouverte).
> Sprint 0 implémenté : voir [`sprints/SPRINT-0-RAPPORT.md`](sprints/SPRINT-0-RAPPORT.md).
> Référence : [`CAHIER_DES_CHARGES.md`](./CAHIER_DES_CHARGES.md) (v1.0).
> Date : 2026-11-30.

Sommaire :

1. Résumé du besoin et périmètre MVP
2. Ambiguïtés, risques et propositions de résolution
3. Architecture détaillée
4. Structure du repository
5. Modèle de données initial
6. Conventions de code et de tests
7. Plan du Sprint 0
8. Décisions à valider avant de démarrer

---

## 1. Résumé du besoin et périmètre MVP

**Le produit.** Un SaaS multi-tenant qui centralise les données financières d'une PME (marocaine au lancement, devise MAD) pour répondre à huit questions de dirigeant : trésorerie disponible, rentabilité, revenus/dépenses du mois, qui me doit quoi, quoi payer bientôt, dépassement de budget, risque de trésorerie, postes de dépenses en hausse.

**Principe directeur** (§19 du CDC) : _des données fiables et compréhensibles avant toute IA_. Concrètement : calculs côté serveur, précision décimale, exclusion explicite des données non validées, et affichage « données insuffisantes » plutôt que zéro.

**Périmètre MVP (19 modules), regroupé par domaine :**

| Domaine          | Contenu MVP                                                                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identité & accès | Inscription, connexion, vérification email, reset mot de passe, organisations multiples par utilisateur, invitations, 6 rôles appliqués côté serveur |
| Référentiels     | Comptes financiers, catégories (système + personnalisées, sous-catégories), clients, fournisseurs                                                    |
| Flux             | Transactions (revenu / dépense / transfert / ajustement), revenus (factures émises), dépenses (factures fournisseurs), paiements partiels            |
| Suivi            | Créances avec balance âgée (non échu, 1-30, 31-60, 61-90, >90), dettes et échéancier                                                                 |
| Pilotage         | Dashboard KPI avec filtres de période et comparaison, budgets simples, prévision de trésorerie 30/60/90 j                                            |
| Données          | Import CSV/XLSX en 8 étapes avec mapping, prévisualisation et détection de doublons ; export CSV/XLSX ; rapports (PDF/CSV/XLSX)                      |
| Transverse       | Notifications in-app + email, journal d'audit, paramètres d'organisation, abonnement (plans et limites, sans paiement en ligne)                      |

**Hors MVP** : connexion bancaire, IA, multi-scénarios avancés, intégrations, API publique, consolidation, multi-devises avancé. **Hors périmètre** : comptabilité réglementaire, télédéclaration, paiements, conseil certifié.

---

## 2. Ambiguïtés, risques et propositions de résolution

### 2.1 Ambiguïtés fonctionnelles (bloquantes pour le modèle de données)

| #   | Ambiguïté                                                                                                                                                                                | Pourquoi c'est important                                                                                      | Proposition                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | **Revenu ≠ transaction ?** Le CDC décrit des « revenus » (avec statut, échéance, paiement partiel) ET des « transactions » de type revenu, ainsi que les entités `Invoice` et `Payment`. | Risque majeur de **double comptage** : une facture de 10 000 MAD encaissée apparaîtrait deux fois dans le CA. | Deux natures distinctes : **document** (`Invoice` / `SupplierBill` = ce qui est dû, base engagement) et **mouvement** (`Transaction` = ce qui a bougé sur un compte, base trésorerie). Un `Payment` relie les deux. Une transaction rattachée à un document via un paiement **n'est pas recomptée** dans le CA. Une transaction de type revenu _sans_ document (ex. import bancaire) compte comme revenu. |
| A2  | **CA en engagement ou en encaissement ?** « Revenus reconnus sur la période » n'est pas défini.                                                                                          | Change tous les KPI de rentabilité.                                                                           | **Engagement** (date d'émission des factures + transactions non rattachées) pour les KPI de résultat ; **encaissement** (transactions validées) pour les KPI de trésorerie. Les deux sont affichés et documentés dans chaque infobulle KPI.                                                                                                                                                               |
| A3  | **HT / TTC / TVA** : absents du CDC. Au Maroc, taux de TVA 20 / 14 / 10 / 7 %.                                                                                                           | Un CA TTC gonfle artificiellement la marge ; la TVA collectée n'est pas un revenu.                            | Stocker sur chaque document `montantHT`, `montantTVA`, `montantTTC` (+ taux). KPI de résultat calculés en **HT** ; créances/dettes et trésorerie en **TTC**. Pas de déclaration TVA (hors périmètre).                                                                                                                                                                                                     |
| A4  | **Résultat brut / opérationnel** nécessite de classer les dépenses (coûts directs vs charges opérationnelles).                                                                           | Sans classement, ces KPI sont incalculables.                                                                  | Attribut `pnlClass` sur chaque catégorie : `REVENUE`, `COST_OF_SALES`, `OPERATING_EXPENSE`, `FINANCIAL`, `TAX`, `OTHER`. Les catégories système sont pré-classées ; si aucune catégorie `COST_OF_SALES` n'est utilisée → « données insuffisantes ».                                                                                                                                                       |
| A5  | **Fonds de roulement / ratio de liquidité** : « actifs/passifs courants si disponibles ».                                                                                                | Le MVP ne gère ni stocks ni dettes financières.                                                               | Approximation documentée : _trésorerie + créances − dettes fournisseurs_, libellée clairement comme estimation. Ratio de liquidité = « données insuffisantes » au MVP.                                                                                                                                                                                                                                    |
| A6  | **Statut « en retard »** listé comme statut stocké.                                                                                                                                      | Un statut stocké devient faux le lendemain sans job.                                                          | Statut **dérivé** à la lecture : cycle de vie stocké (`DRAFT`, `ISSUED`, `CANCELLED`) + statut de paiement calculé (impayé / partiel / payé) + retard calculé (échéance < aujourd'hui dans le fuseau de l'organisation).                                                                                                                                                                                  |
| A7  | **Expert-comptable externe** : persona décrite mais pas de rôle dédié.                                                                                                                   | —                                                                                                             | Pas de rôle spécifique : il est membre de chaque organisation cliente avec le rôle `ACCOUNTANT` ou `ANALYST`. Le multi-organisation par utilisateur couvre le besoin. Un rôle « commentateur » pourra venir post-MVP.                                                                                                                                                                                     |
| A8  | **Validation des transactions** : « statut de validation » sans workflow.                                                                                                                | Les KPI doivent n'utiliser que les données validées.                                                          | Statuts `DRAFT` → `VALIDATED` → `VOIDED` (annulée). Les imports arrivent en `DRAFT` ; la saisie manuelle par un rôle ≥ Accountant peut valider directement. Seules les `VALIDATED` entrent dans les agrégats. Une transaction validée n'est jamais supprimée : elle est annulée (avec audit).                                                                                                             |
| A9  | **Multi-devises au MVP** : « stocker la devise », « ne pas additionner sans conversion ».                                                                                                | Un compte en EUR fausse la trésorerie totale.                                                                 | Au MVP : taux saisis manuellement par organisation (`ExchangeRate`). Les agrégats convertissent en devise de base si un taux existe à la date ; sinon le montant est **exclu et signalé** (« 2 transactions en EUR non converties »).                                                                                                                                                                     |
| A10 | **Exercice financier** et périodes « ce trimestre / cette année ».                                                                                                                       | Une PME peut avoir un exercice décalé.                                                                        | Paramètre `fiscalYearStartMonth` (défaut : janvier). « Cette année » = année civile ; un filtre « exercice en cours » est ajouté.                                                                                                                                                                                                                                                                         |
| A11 | **Abonnement** : pas de fournisseur de paiement choisi.                                                                                                                                  | —                                                                                                             | MVP : module `Billing` limité aux plans, statuts, limites et historique ; activation manuelle par un super-admin. Intégration paiement (CMI, Stripe, etc.) après validation marché.                                                                                                                                                                                                                       |

### 2.2 Risques techniques

| Risque                                                                                                                                                  | Impact                                                                                                                   | Mitigation                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Erreurs d'arrondi / flottants                                                                                                                           | Écarts de centimes, perte de confiance                                                                                   | `NUMERIC(19,4)` en base, `Prisma.Decimal` (decimal.js) côté serveur, montants transportés en **chaînes** dans l'API, aucune arithmétique côté frontend (formatage uniquement). Arrondi `HALF_UP` à 2 décimales à l'affichage. Lint interdisant `Number()`/`parseFloat` sur les montants dans le module `money`.                                                                              |
| Fuite inter-organisations                                                                                                                               | Critique (sécurité, juridique)                                                                                           | 3 couches : (1) guard vérifiant l'appartenance à chaque requête `/orgs/:orgId/...` ; (2) repositories qui exigent `organizationId` (extension Prisma) ; (3) clés étrangères composites `(organizationId, id)` empêchant de référencer une entité d'une autre org. Option : RLS PostgreSQL en défense en profondeur (cf. D4). Test « matrice d'isolation » automatique sur toutes les routes. |
| Transferts comptés comme revenus/dépenses                                                                                                               | KPI faux                                                                                                                 | Type `TRANSFER` = paire de transactions liées (`transferGroupId`), exclues par construction des agrégats de résultat. Test critique dédié.                                                                                                                                                                                                                                                   |
| Imports volumineux / formats hétérogènes (dates `dd/mm/yyyy`, séparateurs décimaux `,`, encodages Windows-1252)                                         | Données corrompues                                                                                                       | Traitement asynchrone BullMQ, parseurs tolérants avec détection de format, prévisualisation obligatoire, rapport ligne par ligne, empreinte de déduplication.                                                                                                                                                                                                                                |
| Fuseau horaire Maroc (décalage changeant selon la réglementation : UTC+1, UTC+0 pendant le Ramadan, voire UTC+0 toute l'année selon la base IANA 2026e) | Transactions affectées au mauvais jour/mois                                                                              | Dates métier stockées en `DATE` (sans heure) ; horodatages techniques en `timestamptz` ; calcul de « aujourd'hui » via la base IANA `Africa/Casablanca`.                                                                                                                                                                                                                                     |
| Génération PDF                                                                                                                                          | Dépendance lourde (Chromium)                                                                                             | Reportée au Sprint 8 ; choix entre rendu HTML→PDF (Playwright) et `pdfmake` à ce moment-là.                                                                                                                                                                                                                                                                                                  |
| Workflow GitHub existant `.github/workflows/google.yml`                                                                                                 | Modèle GKE avec valeurs factices ; son filtre `branches: '"main"'` (guillemets inclus) fait qu'il ne se déclenche jamais | Proposition : le supprimer et le remplacer par un workflow CI (cf. D7).                                                                                                                                                                                                                                                                                                                      |

### 2.3 Risques de sécurité et conformité

- **Loi marocaine 09-08 (CNDP)** : traitement de données personnelles (contacts clients/fournisseurs, utilisateurs) ; le transfert hors du Maroc peut nécessiter une déclaration/autorisation. **Le choix de l'hébergement (D3) a un impact juridique** : à valider avec un conseil.
- Authentification : argon2id, sessions serveur révocables en cookie `httpOnly; Secure; SameSite=Lax`, protection CSRF, limitation de débit sur login/reset/invitation, jetons (vérification, reset, invitation) stockés **hachés** et à usage unique avec expiration, messages neutres (pas d'énumération de comptes).
- Fichiers joints : stockage S3-compatible privé, URL signées à courte durée, contrôle du type MIME et de la taille, clé de stockage préfixée par `organizationId`.
- Import : protection contre l'injection de formules CSV/Excel à l'**export** (préfixer `=`, `+`, `-`, `@`).
- Journal d'audit en ajout seul (pas d'UPDATE/DELETE applicatif).
- Secrets uniquement par variables d'environnement, validées au démarrage ; `.env` ignoré par Git, `.env.example` sans valeur réelle.

---

## 3. Architecture détaillée

### 3.1 Vue d'ensemble

```
                    ┌──────────────────────────────┐
  Navigateur ──────▶│  apps/web  (Next.js, App Router)│
                    │  UI, i18n fr/en/ar (RTL)       │
                    └──────────────┬───────────────┘
                     /api/* (rewrite même origine, cookie de session)
                    ┌──────────────▼───────────────┐
                    │  apps/api  (NestJS)           │  ← monolithe modulaire
                    │  REST /api/v1 + OpenAPI       │
                    │  Auth · Orgs · Transactions…  │
                    │  calculs financiers (domain)  │
                    └───┬───────────┬───────────┬───┘
                        │           │           │ enqueue
                 ┌──────▼──┐  ┌─────▼────┐  ┌───▼────────────────┐
                 │PostgreSQL│  │  Redis   │◀─│ apps/api — worker  │
                 │ (Prisma) │  │ (BullMQ) │  │ imports, exports,  │
                 └──────────┘  └──────────┘  │ alertes, emails    │
                                             └───┬────────────────┘
                              Stockage S3 (MinIO en dev) · SMTP (Mailpit en dev)
```

- **Un seul backend NestJS**, deux points d'entrée : `main.ts` (HTTP) et `worker.ts` (consommateurs BullMQ). Même code, même modules, déploiement séparé possible.
- **Le frontend n'effectue aucun calcul financier** : il affiche des valeurs déjà calculées et formatées (ou formate des chaînes décimales via `Intl.NumberFormat`).
- **Même origine** : Next.js redirige `/api/*` vers NestJS (rewrite) → cookie de session first-party, pas de CORS en production.

### 3.2 Backend — organisation d'un module

```
modules/transactions/
  transactions.module.ts
  transactions.controller.ts      # HTTP : validation, permissions, mapping DTO
  transactions.service.ts         # cas d'usage, transactions DB, audit, événements
  transactions.repository.ts      # accès Prisma, toujours scopé par organizationId
  domain/                         # fonctions PURES, sans Nest ni Prisma → tests unitaires
    dedup-hash.ts
    transaction-rules.ts
  dto/                            # schémas Zod (importés de packages/contracts)
  transactions.controller.spec.ts / *.int-spec.ts
```

**Briques transverses (`src/common`)** :

- `AuthGuard` (session) → `OrgMembershipGuard` (charge le membership pour `:orgId`, 404 si non membre — pas 403, pour ne pas révéler l'existence) → `PermissionGuard` (`@RequirePermission('transactions:write')`).
- Matrice rôles → permissions déclarée **une seule fois** dans `packages/contracts` (utilisée par le backend pour l'autorisation, par le frontend uniquement pour masquer des boutons).
- `ProblemDetailsFilter` : erreurs au format RFC 9457 (`application/problem+json`) avec code métier stable.
- Validation : `ZodValidationPipe` ; OpenAPI généré depuis les schémas Zod (`nestjs-zod`).
- Logs JSON structurés (`pino`) avec `requestId`, `userId`, `organizationId` ; jamais de montants ni données personnelles en clair dans les logs.
- Config validée par Zod au démarrage (l'app refuse de démarrer si une variable manque).
- Sécurité HTTP : `helmet`, `@nestjs/throttler` (Redis), CSRF (en-tête personnalisé + vérification d'origine).
- `AuditService.record()` appelé dans la même transaction DB que la modification.

### 3.3 Frontend

- Next.js (App Router) + TypeScript strict + Tailwind + shadcn/ui + Recharts.
- `next-intl` avec routes `/[locale]/...` (`fr` par défaut, `en`, `ar` avec `dir="rtl"`) ; Tailwind en **propriétés logiques** (`ms-*`, `pe-*`, `start-*`) dès le premier composant pour que le RTL soit gratuit.
- Données serveur : TanStack Query ; formulaires : react-hook-form + Zod (mêmes schémas que le backend).
- Design tokens CSS (clair/sombre) consommés par Tailwind et shadcn/ui ; composants maison : `KpiCard` (valeur, définition, période, comparaison, état « données insuffisantes »), `DataTable` (tri, filtres, pagination serveur), `Money`, `EmptyState`, `ConfirmDialog`.

### 3.4 Infrastructure de développement

`docker compose up -d` démarre : PostgreSQL 16, Redis 7, Mailpit (emails de dev, UI web), MinIO (stockage S3). Les applications tournent sur l'hôte avec `pnpm dev` (rechargement rapide) ; un profil `compose --profile full` les conteneurise aussi.

### 3.5 Stack — versions et choix complémentaires au CDC

| Sujet                 | Choix proposé                                                                      | Raison                                                                              |
| --------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Monorepo              | pnpm workspaces + Turborepo                                                        | Partage des contrats, cache de build, une seule CI                                  |
| Validation / contrats | Zod (partagé front/back)                                                           | Une source de vérité, OpenAPI généré                                                |
| Tests                 | Vitest (unitaires + intégration), Supertest (API), Playwright (parcours critiques) | Rapide, ESM natif, une seule syntaxe                                                |
| Auth                  | Implémentation maison dans NestJS (argon2id + sessions en base)                    | Contrôle total multi-org, pas de dépendance SaaS ni transfert de données hors Maroc |
| Emails                | Nodemailer (SMTP) ; fournisseur à choisir pour la prod                             | Indépendant du fournisseur                                                          |
| Fichiers              | SDK S3 (MinIO en dev)                                                              | Compatible avec la plupart des hébergeurs                                           |
| Excel                 | ExcelJS (lecture/écriture XLSX en flux) ; PapaParse (CSV)                          | Gestion des gros fichiers                                                           |
| Dates                 | `date-fns` + `date-fns-tz`                                                         | Légère, fuseaux IANA                                                                |

---

## 4. Structure du repository

```
financepilot/
├── apps/
│   ├── api/                       # NestJS (HTTP + worker)
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts            # données de DÉMO, préfixées « [DEMO] »
│   │   ├── src/
│   │   │   ├── main.ts            # serveur HTTP
│   │   │   ├── worker.ts          # consommateurs BullMQ
│   │   │   ├── app.module.ts
│   │   │   ├── config/            # schéma Zod des variables d'env
│   │   │   ├── common/            # guards, filtres, interceptors, decorators, logger
│   │   │   ├── infra/             # prisma, redis, queue, storage, mailer
│   │   │   └── modules/           # auth, users, organizations, members, accounts,
│   │   │                          # transactions, categories, customers, suppliers,
│   │   │                          # receivables, payables, budgets, cashflow, reports,
│   │   │                          # imports, notifications, billing, audit, health
│   │   └── test/                  # helpers d'intégration, factories, matrice d'isolation
│   └── web/                       # Next.js
│       ├── src/app/[locale]/(auth)/...      # login, register, reset
│       ├── src/app/[locale]/(app)/[orgId]/  # dashboard, transactions, ... settings
│       ├── src/components/ui/     # shadcn/ui
│       ├── src/components/        # KpiCard, DataTable, Money, ...
│       ├── src/lib/               # client API, formatage
│       ├── messages/{fr,en,ar}.json
│       └── e2e/                   # Playwright
├── packages/
│   ├── contracts/                 # schémas Zod, enums, matrice des permissions, types API
│   ├── money/                     # Decimal : parse, arrondi, opérations mono-devise, format
│   ├── eslint-config/
│   └── tsconfig/
├── docs/
│   ├── CAHIER_DES_CHARGES.md
│   ├── 00-CADRAGE-SPRINT0.md      # ce document
│   ├── architecture.md
│   ├── kpi-definitions.md         # formules documentées (exigence §5)
│   └── adr/                       # Architecture Decision Records
├── docker-compose.yml
├── .env.example
├── .github/workflows/ci.yml
├── turbo.json · pnpm-workspace.yaml · package.json
└── README.md                      # installation et démarrage
```

> `packages/money` contient uniquement des primitives pures et testées (pas de logique métier) ; les calculs de KPI restent dans `apps/api/src/modules/*/domain`.

---

## 5. Modèle de données initial

Conventions : identifiants `uuid` (v7, triables) ; toute table métier porte `organization_id` (NOT NULL, indexé) ; montants `NUMERIC(19,4)` ; devise `CHAR(3)` ISO 4217 ; dates métier `DATE` ; horodatages `TIMESTAMPTZ` ; `created_at`, `updated_at`, `created_by_id` ; `version INT` pour le verrouillage optimiste ; `archived_at` pour l'archivage (pas de suppression physique des données financières).

### 5.1 Identité, organisations, accès

| Entité               | Champs principaux                                                                                                                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`               | email (unique, citext), passwordHash, fullName, locale, emailVerifiedAt, lastLoginAt                                                                                                                      |
| `Session`            | userId, tokenHash, expiresAt, ip, userAgent, revokedAt                                                                                                                                                    |
| `UserToken`          | userId, type (`EMAIL_VERIFY`, `PASSWORD_RESET`), tokenHash, expiresAt, usedAt                                                                                                                             |
| `Organization`       | legalName, tradeName, countryCode (`MA`), industry, baseCurrency (`MAD`), timezone (`Africa/Casablanca`), locale, fiscalYearStartMonth, address (jsonb), logoFileId, taxId (ICE, facultatif)              |
| `OrganizationMember` | organizationId, userId, role (`OWNER`, `ADMIN`, `FINANCE_MANAGER`, `ACCOUNTANT`, `ANALYST`, `VIEWER`), status — unique (organizationId, userId)                                                           |
| `Invitation`         | organizationId, email, role, tokenHash, invitedById, expiresAt, acceptedAt, declinedAt, revokedAt                                                                                                         |
| `Subscription`       | organizationId, plan (`TRIAL`, `STARTER`, `BUSINESS`, `PRO`), status (`TRIALING`, `ACTIVE`, `PAST_DUE`, `SUSPENDED`, `CANCELLED`), startedAt, renewsAt, limits (jsonb) + `SubscriptionEvent` (historique) |

### 5.2 Référentiels

| Entité                  | Champs principaux                                                                                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FinancialAccount`      | name, type (`BANK`, `CASH`, `CARD`, `SAVINGS`, `OTHER`), institution, currency, openingBalance, openingBalanceDate, isActive                                                                                |
| `Category`              | kind (`INCOME`, `EXPENSE`), name, parentId (1 niveau), pnlClass, isSystem, color, icon — les catégories système sont copiées dans l'organisation à sa création (modifiables, non supprimables si utilisées) |
| `Customer` / `Supplier` | name, contactName, email, phone, address (jsonb), taxId, paymentTermsDays, notes                                                                                                                            |
| `ExchangeRate`          | organizationId, baseCurrency, quoteCurrency, rate `NUMERIC(19,8)`, rateDate, source (`MANUAL`) — unique (org, paire, date)                                                                                  |

### 5.3 Flux financiers

| Entité                   | Champs principaux                                                                                                                                                                                                                                                                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Transaction`            | accountId, date, description, amount (> 0), direction (`IN`, `OUT`), currency, type (`INCOME`, `EXPENSE`, `TRANSFER`, `ADJUSTMENT`), categoryId?, customerId?, supplierId?, externalRef?, status (`DRAFT`, `VALIDATED`, `VOIDED`), source (`MANUAL`, `IMPORT`, `INTEGRATION`), importBatchId?, transferGroupId?, dedupHash, voidReason?, validatedAt/ById |
| `Invoice` (revenu)       | customerId?, number, issueDate, dueDate, currency, subtotal (HT), taxAmount, total (TTC), categoryId, lifecycle (`DRAFT`, `ISSUED`, `CANCELLED`), reference, description                                                                                                                                                                                  |
| `SupplierBill` (dépense) | supplierId?, number, issueDate, dueDate, currency, subtotal, taxAmount, total, categoryId, accountId?, lifecycle (`DRAFT`, `TO_PAY`, `CANCELLED`), recurrence (jsonb, facultatif)                                                                                                                                                                         |
| `Payment`                | invoiceId XOR supplierBillId, transactionId?, amount, date — contrainte : Σ paiements ≤ total du document                                                                                                                                                                                                                                                 |
| `Attachment`             | entityType, entityId, storageKey, fileName, mimeType, size, uploadedById                                                                                                                                                                                                                                                                                  |

**Règles de calcul clés (implémentées comme fonctions pures et testées) :**

- `resteDû(document) = total − Σ paiements` ; statut de paiement dérivé.
- `soldeCompte(compte, date) = openingBalance + Σ IN − Σ OUT` (transactions `VALIDATED`, `date ≥ openingBalanceDate`).
- `trésorerieDisponible = Σ soldes des comptes actifs` convertis en devise de base ; montants non convertibles exclus et signalés.
- Agrégats de résultat : `TRANSFER` exclus par construction ; `VOIDED` et `DRAFT` exclus ; documents `CANCELLED` exclus.

### 5.4 Budgets, imports, notifications, audit

| Entité         | Champs principaux                                                                                                                              |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `Budget`       | name, periodicity (`MONTHLY`, `QUARTERLY`, `YEARLY`), startDate, endDate, currency, status (`DRAFT`, `ACTIVE`, `ARCHIVED`), revisionOf?        |
| `BudgetLine`   | budgetId, categoryId, periodStart, amount                                                                                                      |
| `ImportBatch`  | fileId, fileName, status (`UPLOADED`, `MAPPED`, `PREVIEWED`, `IMPORTING`, `COMPLETED`, `FAILED`), mapping (jsonb), totals, reportFileId        |
| `ImportRow`    | batchId, rowNumber, raw (jsonb), normalized (jsonb), errors (jsonb), duplicateOfId?, decision (`IMPORT`, `SKIP`)                               |
| `Notification` | organizationId, userId, type, payload (jsonb), readAt, emailedAt                                                                               |
| `AuditLog`     | organizationId, actorUserId, action, entityType, entityId, before (jsonb), after (jsonb), ip, userAgent, requestId, createdAt — **ajout seul** |

Le schéma Prisma n'est pas écrit d'un bloc : chaque sprint ajoute les entités dont il a besoin (Sprint 1 : identité/orgs/audit ; Sprint 2 : comptes/catégories/taux ; etc.).

---

## 6. Conventions de code et de tests

### 6.1 Code

- **TypeScript strict** + `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` ; aucun `any` non justifié (règle ESLint en erreur).
- ESLint (flat config) + Prettier ; `lint-staged` + `husky` en pre-commit.
- Nommage : fichiers `kebab-case`, classes `PascalCase`, variables `camelCase`, tables/colonnes SQL `snake_case` (via `@@map`/`@map`), enums `SCREAMING_SNAKE_CASE`, permissions `ressource:action`.
- Commits : **Conventional Commits** (`feat(transactions): …`), une branche par sprint/fonctionnalité, revue avant merge.
- Pas de valeur financière réelle dans le code ou les seeds : seeds préfixés « [DEMO] » et activables uniquement hors production.
- Chaque décision structurante = un ADR court dans `docs/adr/`.

### 6.2 API

- Préfixe `/api/v1` ; ressources d'organisation sous `/api/v1/orgs/:orgId/...`.
- Pagination serveur `?page=&pageSize=` (max 100) + `?sort=field:asc` ; réponses `{ data, meta: { page, pageSize, total } }`.
- **Montants en chaînes** (`"12500.00"`) + champ `currency` ; dates métier `YYYY-MM-DD`, horodatages ISO 8601 UTC.
- Erreurs `application/problem+json` avec `code` stable (ex. `CURRENCY_MISMATCH`, `PAYMENT_EXCEEDS_BALANCE`).
- Écritures sensibles avec `If-Match`/`version` pour éviter les écrasements concurrents.

### 6.3 Tests

| Niveau                 | Outil                                                                                                                               | Cible                                                                 | Seuil                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------- |
| Unitaires              | Vitest                                                                                                                              | `packages/money`, fonctions `domain/` (KPI, aging, prévision, dédup)  | **≥ 95 % de couverture** sur money et domain |
| Intégration            | Vitest + PostgreSQL réel (base de test dédiée, migrations appliquées, transaction annulée par test)                                 | repositories, services, contraintes SQL                               | —                                            |
| API                    | Supertest sur l'app Nest complète                                                                                                   | endpoints, permissions par rôle, codes d'erreur                       | chaque endpoint                              |
| Isolation multi-tenant | test générique : pour chaque route `/orgs/:orgId/*` enregistrée, un utilisateur de l'org B reçoit 404 sur les ressources de l'org A | **toutes les routes**, échec si une nouvelle route n'est pas couverte | 100 %                                        |
| Permissions            | test table-driven rôle × permission × endpoint                                                                                      | matrice complète                                                      | 100 %                                        |
| Frontend               | Playwright                                                                                                                          | parcours critiques (inscription → org → transaction → dashboard)      | parcours MVP                                 |

Les 7 cas critiques du §13.2 du CDC deviennent des tests nommés explicitement (`critical: transfer does not create income`, etc.).

Commande unique : `pnpm verify` = lint + typecheck + test + build, exécutée en CI et avant chaque rapport de sprint.

---

## 7. Plan du Sprint 0 — Fondations

**Objectif** : un squelette qui démarre, se teste et se déploie en CI, sans aucune fonctionnalité métier, mais avec les garde-fous (décimaux, config, erreurs, i18n/RTL) en place.

| #     | Tâche                                                                                                                                                                                                                                                                                                       | Critères d'acceptation                                                                                                                                                                                                 |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S0-1  | **Monorepo** : pnpm workspaces, Turborepo, `packages/tsconfig`, `packages/eslint-config`, Prettier, EditorConfig, husky + lint-staged + commitlint, `.nvmrc` (Node 22 LTS)                                                                                                                                  | `pnpm install` sans erreur ; `pnpm lint` et `pnpm typecheck` passent sur tout le monorepo ; un commit non conforme est refusé                                                                                          |
| S0-2  | **Docker Compose** (Postgres 16, Redis 7, Mailpit, MinIO) avec healthchecks et volumes ; `.env.example` commenté ; `.gitignore`                                                                                                                                                                             | `docker compose up -d` → 4 services `healthy` ; aucun secret réel versionné                                                                                                                                            |
| S0-3  | **API NestJS** : config Zod, logger pino, `ProblemDetailsFilter`, versioning `/api/v1`, helmet, throttler, Swagger sur `/api/docs`, `GET /api/v1/health` (DB + Redis), arrêt propre                                                                                                                         | L'API refuse de démarrer si une variable obligatoire manque (message clair) ; `/health` renvoie `200` avec l'état de chaque dépendance, `503` si Postgres est arrêté ; Swagger accessible ; logs JSON avec `requestId` |
| S0-4  | **Prisma** : client, module Nest, première migration minimale (table technique + extension `citext`), script `db:migrate`, `db:reset`, `db:seed` (squelette, marqueur [DEMO])                                                                                                                               | `pnpm db:migrate` applique la migration sur une base vide ; `pnpm db:reset` est idempotent                                                                                                                             |
| S0-5  | **`packages/money`** : type `Money { amount: Decimal; currency }`, parse depuis chaîne (y compris `1 234,56` et `1,234.56`), add/sub/sum/negate **refusant les devises différentes**, `allocate` sans perte de centimes, arrondi HALF_UP, sérialisation en chaîne, `formatMoney(locale)` (fr-MA, en, ar-MA) | 100 % de couverture ; tests : `0.1 + 0.2 === 0.3` exact, erreur `CURRENCY_MISMATCH`, round-trip chaîne ↔ Money, 10 000 additions sans dérive                                                                           |
| S0-6  | **`packages/contracts`** : enums partagés (rôles, devises ISO 4217, types de compte…), schéma Zod d'exemple, export ESM/CJS                                                                                                                                                                                 | Importable depuis `api` et `web` ; le typecheck échoue si un enum est utilisé avec une valeur invalide                                                                                                                 |
| S0-7  | **Worker** : `worker.ts`, module queue BullMQ, une file `system` avec un job de démonstration                                                                                                                                                                                                               | `pnpm dev` démarre API + worker ; un job enqueued est consommé et journalisé                                                                                                                                           |
| S0-8  | **Web Next.js** : Tailwind, shadcn/ui, tokens clair/sombre, `next-intl` (fr/en/ar), `dir="rtl"` pour `ar`, shell applicatif (sidebar avec les 12 entrées de navigation, pages vides avec état vide), page « Statut » appelant `/api/v1/health` via rewrite                                                  | Bascule fr/en/ar fonctionnelle, mise en page miroir en arabe ; navigation clavier sur la sidebar ; Lighthouse accessibilité ≥ 90 sur le shell                                                                          |
| S0-9  | **Infrastructure de tests** : Vitest (unit + int), base de test, Supertest, Playwright smoke                                                                                                                                                                                                                | `pnpm test` exécute unitaires + intégration ; `pnpm test:e2e` passe le smoke (la page d'accueil s'affiche, la page statut voit l'API)                                                                                  |
| S0-10 | **CI GitHub Actions** (`ci.yml`) : install avec cache, lint, typecheck, test (services Postgres + Redis), build ; sort du workflow GKE non fonctionnel (selon D7)                                                                                                                                           | CI verte sur la branche ; un test volontairement cassé fait échouer la CI                                                                                                                                              |
| S0-11 | **Documentation** : README (prérequis, installation, commandes), `docs/architecture.md`, ADR 0001 monolithe modulaire, 0002 montants décimaux, 0003 isolation multi-tenant, 0004 authentification par sessions, `docs/kpi-definitions.md` (squelette avec les formules du §5 + arbitrages A1–A5)            | Un développeur suit le README de zéro à `pnpm dev` en < 15 min                                                                                                                                                         |

**Définition de « terminé » pour le Sprint 0**

- `pnpm install && docker compose up -d && pnpm db:migrate && pnpm dev` fonctionne sur une machine vierge.
- `pnpm verify` est vert en local et en CI.
- Aucune fonctionnalité métier, aucun secret, aucune donnée financière réelle.
- Rapport de fin de sprint : fichiers créés/modifiés, résultats lint/typecheck/tests, écarts éventuels.

**Hors Sprint 0** (pour lever toute ambiguïté) : authentification, modèles métier, matrice de permissions effective (Sprint 1).

---

## 8. Décisions à valider avant de démarrer

Mes recommandations sont indiquées en gras ; il suffit de répondre « OK » ou de préciser les points à modifier.

| #   | Décision                                                                                                    | Recommandation                                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Modèle revenus/transactions et règle anti-double-comptage (A1, A2)                                          | **Documents (factures) + mouvements (transactions) reliés par des paiements ; résultat en engagement, trésorerie en encaissement**                  |
| D2  | Gestion HT/TVA/TTC (A3)                                                                                     | **Oui dès le MVP, KPI de résultat en HT**                                                                                                           |
| D3  | Hébergement et région (impact loi 09-08)                                                                    | À décider par vous — l'architecture reste portable (Docker, S3, Postgres standard). Pas bloquant pour le Sprint 0                                   |
| D4  | Isolation : guards + scoping Prisma + FK composites, avec ou sans RLS PostgreSQL                            | **Sans RLS au MVP** (moins de complexité avec Prisma), les tests d'isolation couvrant toutes les routes ; RLS réévaluée avant la mise en production |
| D5  | Authentification maison vs service externe (Clerk, Auth0, Keycloak)                                         | **Maison** (sessions + argon2id) — contrôle multi-org, données au même endroit                                                                      |
| D6  | Monorepo pnpm + Turborepo, Vitest, Zod partagé (écarts mineurs par rapport aux outils par défaut de NestJS) | **Oui**                                                                                                                                             |
| D7  | Workflow existant `.github/workflows/google.yml` (modèle GKE non configuré, jamais déclenché)               | **Le supprimer** et le remplacer par `ci.yml` ; le déploiement sera traité au Sprint 9                                                              |
| D8  | Le dépôt `ybouras2351` devient le dépôt FinancePilot (code à la racine)                                     | **Oui**                                                                                                                                             |
| D9  | Taux de change au MVP                                                                                       | **Saisie manuelle par organisation**, source automatique post-MVP                                                                                   |

Dès validation (ou ajustement) de ces points, je lance le Sprint 0 tâche par tâche et je termine par le rapport de fin de sprint.
