# Définitions des indicateurs financiers

> **Statut :** tous les indicateurs ci-dessous sont implémentés depuis le Sprint 5 (`apps/api/src/modules/dashboard/domain/kpis.ts`, testés unitairement et en intégration), sauf le ratio de liquidité et MRR/ARR. Ce document fait foi : la définition affichée sous chaque KPI dans l'interface en reprend le texte.

## Règles communes à tous les indicateurs

1. **Calcul côté serveur uniquement**, en précision décimale ([ADR 0002](adr/0002-montants-decimaux.md)).
2. **Seules les données validées** entrent dans les agrégats : transactions `VALIDATED`, documents `ISSUED`. Les brouillons (`DRAFT`), les transactions annulées (`VOIDED`) et les documents annulés (`CANCELLED`) sont exclus.
3. **Les transferts entre comptes** (`TRANSFER`) ne sont jamais des revenus ni des dépenses.
4. **Devises** : conversion vers la devise de base uniquement si un taux existe à la date du montant. Sinon, le montant est **exclu et signalé** (« n montants en EUR non convertis »).
5. **Valeur non calculable** : affichée « Données insuffisantes », jamais 0.
6. **Périodes** : bornes inclusives, dans le fuseau de l'organisation (`Africa/Casablanca` par défaut). Aujourd'hui, cette semaine (lundi-dimanche), ce mois, ce trimestre, cette année (civile), exercice en cours (`fiscalYearStartMonth`) ou période personnalisée (3 ans au plus). « Période précédente » : la période calendaire qui précède (le mois précédent pour « ce mois ») ; pour une période personnalisée, la période de même durée qui la précède immédiatement.
7. **Variation** : relative pour un montant ((valeur − précédente) ÷ |précédente|, non calculée si la précédente est nulle) ; en points pour un ratio.

## Deux bases de calcul (arbitrages A1 et A2)

| Base                               | Utilisée pour                                  | Source                                                                                                                                                 |
| ---------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Engagement** (date de facture)   | Indicateurs de résultat : CA, dépenses, marges | Factures émises et factures fournisseurs, **hors taxe**, à leur date d'émission, plus les transactions revenu/dépense **non rattachées** à un document |
| **Trésorerie** (date de mouvement) | Indicateurs de trésorerie et de flux           | Transactions validées, TTC                                                                                                                             |

Une transaction rattachée à un document par un paiement n'est **jamais recomptée** dans le CA ni dans les dépenses : c'est la règle anti-double comptage. Depuis le Sprint 4, ce rattachement est la table `payments` (une transaction au plus par paiement) ; une transaction est « rattachée » si une ligne `payments` la référence.

## Indicateurs

| Indicateur                      | Formule                                                                                                                                                          | Base       |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Chiffre d'affaires (CA)         | Σ HT des factures émises de la période + Σ transactions `INCOME` validées non rattachées, des catégories `REVENUE` ou non catégorisées                           | Engagement |
| Autres produits                 | Même source, catégories `FINANCIAL` ou `OTHER` : hors CA, mais dans le résultat net                                                                              | Engagement |
| Croissance du CA                | (CA − CA précédent) ÷ CA précédent. « Données insuffisantes » si le CA précédent est nul ou sans comparaison                                                     | Engagement |
| Dépenses                        | Σ HT des factures fournisseurs + Σ transactions `EXPENSE` validées non rattachées                                                                                | Engagement |
| Résultat brut                   | CA − dépenses `COST_OF_SALES`. « Données insuffisantes » si aucune dépense de ce type sur la période (arbitrage A4)                                              | Engagement |
| Résultat opérationnel           | Résultat brut − dépenses `OPERATING_EXPENSE` − dépenses non catégorisées                                                                                         | Engagement |
| Résultat net estimé             | CA + autres produits − toutes les dépenses                                                                                                                       | Engagement |
| Marge brute / nette             | Résultat brut ÷ CA / résultat net estimé ÷ CA. « Données insuffisantes » si CA ≤ 0                                                                               | Engagement |
| Trésorerie disponible           | Σ soldes des comptes actifs ouverts à la date (solde initial + Σ entrées − Σ sorties validées), à la fin de la période ou aujourd'hui si elle n'est pas terminée | Trésorerie |
| Entrées / sorties de trésorerie | Σ transactions validées `IN` / `OUT` de la période, TTC, hors transferts                                                                                         | Trésorerie |
| Flux net                        | Entrées − sorties                                                                                                                                                | Trésorerie |
| Créances clients                | Σ (TTC − payé validé) des factures émises non soldées, à aujourd'hui, converties au taux du jour ; dont échues (échéance < aujourd'hui)                          | —          |
| Dettes fournisseurs             | Idem pour les factures fournisseurs                                                                                                                              | —          |
| Fonds de roulement (estimation) | Trésorerie du jour + créances − dettes fournisseurs (arbitrage A5)                                                                                               | —          |
| Ratio de liquidité              | « Données insuffisantes » au MVP (pas de passifs courants complets)                                                                                              | —          |
| MRR / ARR                       | Post-MVP                                                                                                                                                         | —          |

Conversion : chaque montant est converti au dernier taux connu **à sa date** (date d'émission, de transaction ou de fin de période pour un solde). Un montant sans taux est exclu, sa devise est listée et l'indicateur est marqué « incomplet ».

Hypothèse : une transaction de revenu ou de dépense non rattachée est prise pour son montant saisi (le HT n'est pas connu pour un mouvement bancaire).

Graphiques : séries par jour (≤ 31 jours), par semaine ISO (≤ 92 jours) ou par mois ; ventilation des dépenses par catégorie (6 premières + « autres ») et du CA par client (5 premiers + « autres »).

## Balance âgée des créances (§4.11) et échéancier des dettes (§4.12)

Restant dû = total TTC − paiements validés, des documents émis non soldés, à la date du jour, converti au taux du jour (montants sans taux exclus et signalés).

- **Ancienneté** = date du jour − échéance, en jours, dans le fuseau de l'organisation. Tranches : **non échue** (≤ 0), **1-30**, **31-60**, **61-90**, **> 90**.
- **Échéancier** des paiements à venir : **en retard** (échéance dépassée), **sous 7 jours**, **8-30**, **31-60**, **au-delà de 60 jours**.

## Budgets (§4.14)

- Un budget couvre 12 mois à partir de son premier mois, découpés en 12 mois, 4 trimestres ou 1 année ; montants HT en devise de base, par catégorie.
- **Réel** : même base que le tableau de bord (engagement, HT, sans double comptage), converti au taux de la date de chaque montant. Le réel d'une catégorie parente inclut ses sous-catégories ; une catégorie et sa sous-catégorie ne peuvent pas être budgétées ensemble.
- **Écart** = réel − budget ; **taux de réalisation** = réel ÷ budget (non calculé si le budget est nul).
- **Alertes** (dépenses) : « seuil atteint » dès que le réel atteint le seuil de l'organisation (90 % par défaut, réglable de 50 à 100 %), « dépassé » au-delà de 100 % (ou tout réel sur un budget nul). **Revenus** : « objectif manqué » quand une période close reste sous le seuil.
- Les alertes portent sur la période en cours des budgets actifs.

## Prévision de trésorerie (§4.15)

- **Réel** : solde du jour des comptes actifs (transactions validées), converti au taux du jour ; historique des 30 derniers jours.
- **Échéances connues** : restant dû des factures émises (+) et fournisseurs (−) à leur échéance, ou aujourd'hui si elle est dépassée ; transactions validées datées dans le futur.
- **Estimations** : flux moyens quotidiens des revenus et dépenses validés **non rattachés** à une facture sur les 90 derniers jours, projetés linéairement.
- **Scénarios** :

| Scénario  | Créances à venir          | Créances en retard                                    | Entrées estimées | Sorties estimées |
| --------- | ------------------------- | ----------------------------------------------------- | ---------------- | ---------------- |
| Optimiste | à l'échéance              | encaissées aujourd'hui                                | × 1,1            | × 0,9            |
| Central   | à l'échéance              | encaissées dans 15 jours                              | × 1              | × 1              |
| Prudent   | 30 jours après l'échéance | dans 30 jours ; exclues au-delà de 90 jours de retard | × 0,8            | × 1,1            |

Les dettes fournisseurs sont payées à l'échéance dans tous les scénarios. **Alerte de solde faible** : premier jour où le solde prévu passe sous le seuil de l'organisation (paramètre facultatif), ou sous zéro sans seuil.

## Rapports (§4.16)

Neuf rapports, chacun avec la période (ou la date de situation), la devise et la date de génération : résumé financier, revenus par période, dépenses par période, dépenses par catégorie, résultat estimé, créances clients, dettes fournisseurs, budget et réel, flux de trésorerie. Ils reprennent exactement les calculs du tableau de bord, de la balance âgée et des budgets.
