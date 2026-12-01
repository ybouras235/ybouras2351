# Rapport de fin de Sprint 7 — Créances, dettes et budgets

**Date :** 2026-12-01 · **Branche :** `ccr-acfc0f87-4luha1` · **Périmètre :** CDC §14 Sprint 7, §4.11, §4.12, §4.14, §4.3 (budget/réel, créances et dettes en retard)

## Résultat

| Vérification                                         | Résultat                                                                                        |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm verify` (formatage, lint, types, tests, build) | ✅ vert                                                                                         |
| Tests unitaires et d'intégration                     | ✅ 450 : api 240 (dont 6 unitaires et 5 d'intégration nouveaux), contracts 99, money 81, web 30 |
| Tests de bout en bout (desktop et mobile)            | ✅ 87 réussis (dont 2 nouveaux parcours × 2 formats) ; 9 ignorés par conception                 |
| Accessibilité axe WCAG 2.1 AA                        | ✅ 0 violation (budget, créances)                                                               |
| Dérive schéma Prisma / migrations                    | ✅ aucune                                                                                       |
| Isolation multi-tenant                               | ✅ les 10 nouvelles routes sont couvertes par le test matriciel                                 |

## Livré

- **Créances (balance âgée)** : restant dû TTC par tranche (non échue, 1-30, 31-60, 61-90, > 90 jours), par client et par facture, avec jours de retard ; montants convertis au taux du jour, devises sans taux signalées.
- **Dettes fournisseurs (échéancier)** : en retard, sous 7 jours, 8-30, 31-60, au-delà ; liste des paiements à venir triée par échéance.
- **Budgets** mensuels, trimestriels ou annuels (12 mois à partir de n'importe quel mois), par catégorie de revenus ou de dépenses :
  - saisie dans une grille, avec recopie d'un montant sur toutes les périodes ;
  - comparaison budget / réel par période ou sur le budget entier : écart en montant et en pourcentage, jauge et état (icône et libellé) ;
  - **alertes de dépassement** : seuil réglable (90 % par défaut), « dépassé » au-delà de 100 % ; « objectif manqué » pour un revenu sur une période close ;
  - cycle brouillon → actif → archivé, **révision** (copie modifiable qui remplace et archive le budget actif à son activation), suppression des brouillons, journal d'audit.
- **Tableau de bord** : la carte « Budget et réel » affiche désormais les alertes de la période en cours.
- Le réel des budgets et celui du tableau de bord proviennent de la **même requête** (base engagement, HT, sans double comptage).

## Décisions prises pendant le sprint (à valider)

| #    | Décision                                                                                             | Raison                                                                       |
| ---- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| S7-1 | Un budget couvre toujours 12 mois (12 mois, 4 trimestres ou 1 an) et s'exprime en devise de base, HT | Simple à comparer au réel et au tableau de bord                              |
| S7-2 | On budgète une catégorie **ou** ses sous-catégories ; le réel d'un parent inclut ses sous-catégories | Évite de compter deux fois le même réel                                      |
| S7-3 | Un budget actif ne se modifie pas : on crée une révision                                             | Traçabilité (CDC « révision et archivage »)                                  |
| S7-4 | Budget par département ou projet **non implémenté** (« si activé » dans le CDC)                      | Nécessite un axe analytique sur les transactions : à planifier post-MVP      |
| S7-5 | Les alertes sont affichées dans l'application (budgets, tableau de bord) ; pas encore d'email        | Les notifications (in-app et email) relèvent du module Notifications (§4.18) |
| S7-6 | Créances et dettes : situation à la date du jour (pas de balance âgée à une date passée)             | L'historique des paiements à une date viendra avec les rapports              |

## Problèmes trouvés et corrigés

- Le test matriciel d'isolation a détecté que la balance âgée exigeait le paramètre `kind` : il vaut désormais « créances » par défaut.
- Un nom de type partagé entrait en conflit avec celui du tableau de bord (`OutstandingDto`) : renommé `AgedBalanceDto`.
- Le bouton d'export de la page des créances aurait exporté toutes les factures, pas seulement celles restant dues : retiré.

## Fichiers principaux

- `packages/contracts/src/receivables.ts`, `packages/contracts/src/budgets.ts` (+ tests).
- `apps/api/prisma/migrations/20261201140000_sprint7_budgets/`.
- `apps/api/src/modules/receivables/` (`domain/aging.ts` + tests), `apps/api/src/modules/budgets/` (`domain/budget-rules.ts` + tests, `budgets.int-spec.ts`).
- `apps/api/src/modules/dashboard/domain/sources.ts` : requête du réel partagée.
- `apps/web/src/components/aged-balance/`, `apps/web/src/components/budgets/`, pages `receivables`, `payables`, `budgets`, `budgets/[budgetId]`.
- `apps/web/e2e/budgets.spec.ts`.

## Prochaine étape : Sprint 8 (trésorerie et rapports)

Prévision de trésorerie à 30, 60 et 90 jours (échéances des factures et dépenses récurrentes) et rapports financiers exportables (PDF, CSV, XLSX).
