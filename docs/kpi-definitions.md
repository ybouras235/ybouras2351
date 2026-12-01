# Définitions des indicateurs financiers

> **Statut :** la trésorerie disponible est implémentée (Sprint 2, `apps/api/src/modules/accounts/domain/treasury.ts`) ; les autres indicateurs le seront aux sprints indiqués. Chaque formule est implémentée et testée au sprint indiqué. Ce document fait foi : l'infobulle de chaque KPI dans l'interface en reprend la définition.

## Règles communes à tous les indicateurs

1. **Calcul côté serveur uniquement**, en précision décimale ([ADR 0002](adr/0002-montants-decimaux.md)).
2. **Seules les données validées** entrent dans les agrégats : transactions `VALIDATED`, documents `ISSUED` ou `TO_PAY`. Les brouillons (`DRAFT`), les transactions annulées (`VOIDED`) et les documents annulés (`CANCELLED`) sont exclus.
3. **Les transferts entre comptes** (`TRANSFER`) ne sont jamais des revenus ni des dépenses.
4. **Devises** : conversion vers la devise de base uniquement si un taux existe à la date du montant. Sinon, le montant est **exclu et signalé** (« n montants en EUR non convertis »).
5. **Valeur non calculable** : affichée « Données insuffisantes », jamais 0.
6. **Périodes** : bornes inclusives, dans le fuseau de l'organisation (`Africa/Casablanca` par défaut). « Période précédente » désigne la période de même durée qui précède immédiatement.

## Deux bases de calcul (arbitrages A1 et A2)

| Base                               | Utilisée pour                                  | Source                                                                                                                                                 |
| ---------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Engagement** (date de facture)   | Indicateurs de résultat : CA, dépenses, marges | Factures émises et factures fournisseurs, **hors taxe**, à leur date d'émission, plus les transactions revenu/dépense **non rattachées** à un document |
| **Trésorerie** (date de mouvement) | Indicateurs de trésorerie et de flux           | Transactions validées, TTC                                                                                                                             |

Une transaction rattachée à un document par un paiement n'est **jamais recomptée** dans le CA ni dans les dépenses : c'est la règle anti-double comptage. Depuis le Sprint 4, ce rattachement est la table `payments` (une transaction au plus par paiement) ; une transaction est « rattachée » si une ligne `payments` la référence.

## Indicateurs

| Indicateur                      | Formule                                                                                                                              | Base       | Sprint |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Chiffre d'affaires (CA)         | Σ montants HT des factures émises sur la période + Σ transactions `INCOME` non rattachées                                            | Engagement | 5      |
| Croissance du CA                | (CA période − CA précédente) ÷ CA précédente. « Données insuffisantes » si CA précédente = 0                                         | Engagement | 5      |
| Dépenses                        | Σ montants HT des factures fournisseurs + Σ transactions `EXPENSE` non rattachées                                                    | Engagement | 5      |
| Résultat brut                   | CA − dépenses des catégories `COST_OF_SALES`. « Données insuffisantes » si aucune catégorie de ce type n'est utilisée (arbitrage A4) | Engagement | 5      |
| Résultat opérationnel           | Résultat brut − dépenses `OPERATING_EXPENSE`                                                                                         | Engagement | 5      |
| Résultat net estimé             | CA − toutes les dépenses (y compris `FINANCIAL`, `TAX`, `OTHER`)                                                                     | Engagement | 5      |
| Marge brute                     | Résultat brut ÷ CA                                                                                                                   | Engagement | 5      |
| Marge nette                     | Résultat net estimé ÷ CA                                                                                                             | Engagement | 5      |
| Trésorerie disponible           | Σ soldes des comptes actifs, avec solde = solde initial + Σ entrées − Σ sorties validées depuis la date du solde initial             | Trésorerie | 5      |
| Entrées / sorties de trésorerie | Σ transactions validées `IN` / `OUT` de la période, hors transferts                                                                  | Trésorerie | 5      |
| Flux net                        | Entrées − sorties                                                                                                                    | Trésorerie | 5      |
| Créances clients                | Σ (total TTC − Σ paiements) des factures émises non soldées                                                                          | —          | 7      |
| Dettes fournisseurs             | Σ (total TTC − Σ paiements) des factures fournisseurs non soldées                                                                    | —          | 7      |
| Fonds de roulement (estimation) | Trésorerie + créances − dettes fournisseurs, affiché comme estimation (arbitrage A5)                                                 | —          | 7      |
| Ratio de liquidité              | « Données insuffisantes » au MVP (pas de passifs courants complets)                                                                  | —          | —      |
| MRR / ARR                       | Post-MVP                                                                                                                             | —          | —      |

## Balance âgée des créances (§4.11)

Âge = date du jour − date d'échéance, en jours, dans le fuseau de l'organisation. Tranches : **non échue** (≤ 0), **1-30**, **31-60**, **61-90**, **> 90**.
