# Rapport de fin de Sprint 4 — Revenus, dépenses, clients et fournisseurs

**Date :** 2026-12-01 · **Branche :** `ccr-acfc0f87-4luha1` · **Périmètre :** CDC §14 Sprint 4, §4.4, §4.5, §4.9, §4.10, §13.2 ; décision D2 ; arbitrages A1, A3, A6

## Résultat

| Vérification                                         | Résultat                                                                          |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| `pnpm verify` (formatage, lint, types, tests, build) | ✅ vert                                                                           |
| Tests unitaires et d'intégration                     | ✅ 385 : api 183 (dont 22 nouveaux d'intégration), contracts 91, money 81, web 30 |
| Tests de bout en bout (desktop et mobile)            | ✅ 75 réussis (dont 3 nouveaux parcours × 2 formats) ; 9 ignorés par conception   |
| Accessibilité axe WCAG 2.1 AA                        | ✅ 0 violation (clients, fournisseurs, revenus, dépenses, fiche de facture)       |
| Dérive schéma Prisma / migrations                    | ✅ aucune                                                                         |
| Isolation multi-tenant                               | ✅ les 11 nouvelles routes sont couvertes automatiquement par le test matriciel   |

## Cas critiques vérifiés

| Cas                            | Preuve                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Paiements partiels et reste dû | 5 000 puis 3 000 (brouillon, puis validé) puis 4 000 sur 12 000 TTC : reste dû 7 000 → 4 000 → 0, statut « Payée » |
| Paiement annulé exclu          | Après annulation de la transaction, payé 0 et reste dû 12 000 ; solde du compte revenu à 0                         |
| Pas de dépassement             | Refus d'un paiement au-delà du reste dû, paiements en brouillon compris (`PAYMENT_EXCEEDS_BALANCE`)                |
| Pas d'addition entre devises   | Paiement refusé depuis un compte d'une autre devise ; totaux et soldes des tiers par devise                        |
| Pas de double comptage (A1)    | Le paiement crée une seule transaction, liée au document (`document` dans son DTO), non modifiable en direct       |
| Montants figés                 | Trigger : montant d'une facture émise non modifiable et facture non supprimable, même en accès direct à la base    |
| Précision décimale             | HT, TVA, TTC en `NUMERIC` ; TVA arrondie au centime (1 234,57 HT à 20 % → 246,91 TVA → 1 481,48 TTC)               |
| Isolation entre organisations  | Document ou tiers d'une autre organisation : 404 ; clés composites en base                                         |

## Livré

- **Clients et fournisseurs** : fiche (contact, email, téléphone, ICE, délai de paiement, adresse, notes), archivage, recherche ; montant facturé, payé et restant dû par devise, nombre de factures et de retards.
- **Revenus et dépenses** : factures émises et factures fournisseurs avec **HT, taux de TVA (20, 14, 10, 7, 0 %), TVA et TTC** calculés par le serveur ; aperçu identique dans le formulaire. Brouillon, émission, annulation avec motif, suppression des brouillons. Échéance proposée selon le délai du tiers.
- **Paiements partiels** : depuis la fiche de facture, sur un compte de même devise, validés immédiatement ou en brouillon. Le reste dû ne baisse qu'avec les paiements validés.
- **Statut calculé** et filtres (statut, tiers, période, recherche), tri, pagination, totaux facturé / payé / reste dû par devise.
- **Transactions** : rattachement facultatif à un client (revenu) ou un fournisseur (dépense) ; la fiche d'une transaction de paiement affiche la facture réglée.
- Traductions fr / en / ar et journal d'audit pour toutes les actions.

## Décisions prises pendant le sprint (à valider)

| #    | Décision                                                                                                    | Raison                                                                 |
| ---- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| S4-1 | Tables uniques `counterparties` et `documents`, avec un type                                                | Mêmes règles pour clients/fournisseurs et factures émises/reçues       |
| S4-2 | Un paiement doit être dans la devise du document (compte de même devise)                                    | Pas de conversion implicite ; paiements multi-devises reportés         |
| S4-3 | Référence unique par organisation (factures émises) et par fournisseur (factures fournisseurs), facultative | Deux fournisseurs peuvent utiliser le même numéro                      |
| S4-4 | Un document émis ne change plus de montant : on l'annule (sans paiement actif) et on en crée un autre       | Traçabilité, comme pour les transactions                               |
| S4-5 | Le dépassement compte les paiements en brouillon ; le reste dû affiché ne compte que les validés            | Évite de saisir deux fois le même règlement sans fausser le reste dû   |
| S4-6 | **Récurrence des dépenses non implémentée**                                                                 | À planifier (Sprint 8 avec les prévisions, ou plus tôt si prioritaire) |
| S4-7 | Pas de génération de facture PDF ni de numérotation automatique                                             | Hors périmètre du CDC pour le MVP                                      |

## Problèmes trouvés et corrigés

- Les listes de tiers et de documents exigeaient un type : le test matriciel d'isolation l'a détecté ; le type est devenu un filtre facultatif.
- Le test e2e a révélé un caractère d'espace insécable littéral dans un fichier de test (règle ESLint) : remplacé par son échappement.

## Fichiers principaux

- `packages/money/src/tax.ts` : calcul HT / TVA / TTC.
- `packages/contracts/src/documents.ts` : schémas et DTO des tiers, documents et paiements.
- `apps/api/prisma/migrations/20261201120000_sprint4_counterparties_documents_payments/` : tables, CHECK et trigger.
- `apps/api/src/modules/counterparties/`, `apps/api/src/modules/documents/` (dont `domain/document-rules.ts`, `domain/ledger.ts`) : modules API.
- `apps/api/src/modules/transactions/` : tiers sur les transactions, verrou des transactions de paiement, recalcul du payé.
- `apps/web/src/components/documents/`, `apps/web/src/components/counterparties/` : écrans ; pages `revenues`, `expenses`, `customers`, `suppliers`.
- Tests : `documents.int-spec.ts`, `document-rules.spec.ts`, `tax.spec.ts`, `documents.spec.ts` (contrats), `e2e/documents.spec.ts`.

## Prochaine étape : Sprint 5 (tableau de bord)

KPI de résultat en base engagement (HT, hors transactions rattachées) et de trésorerie, avec périodes, comparaison et graphiques.
