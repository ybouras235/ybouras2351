# Rapport de fin de Sprint 5 — Tableau de bord

**Date :** 2026-12-01 · **Branche :** `ccr-acfc0f87-4luha1` · **Périmètre :** CDC §14 Sprint 5, §4.3, §5 ; arbitrages A1, A2, A3, A4, A5, A9, A10

## Résultat

| Vérification                                         | Résultat                                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `pnpm verify` (formatage, lint, types, tests, build) | ✅ vert                                                                                          |
| Tests unitaires et d'intégration                     | ✅ 406 : api 201 (dont 11 unitaires et 7 d'intégration nouveaux), contracts 94, money 81, web 30 |
| Tests de bout en bout (desktop et mobile)            | ✅ 79 réussis (dont 2 nouveaux parcours × 2 formats) ; 9 ignorés par conception                  |
| Accessibilité axe WCAG 2.1 AA                        | ✅ 0 violation sur le tableau de bord                                                            |
| Palette des graphiques                               | ✅ validée (séparation daltonisme ΔE ≥ 26, contraste) en clair et en sombre                      |
| Isolation multi-tenant                               | ✅ la nouvelle route est couverte par le test matriciel                                          |

## Cas critiques vérifiés (scénario chiffré à la main, `dashboard.int-spec.ts`)

| Cas                                        | Preuve                                                                                                    |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Pas de double comptage (A1)                | Facture HT 10 000 encaissée 12 000 : CA 10 000 (+ revenus non rattachés), jamais 22 000                   |
| Résultat en HT, trésorerie en TTC (A2, A3) | CA et dépenses en HT ; entrées et sorties de trésorerie en TTC                                            |
| Transferts, brouillons, annulations        | Exclus des flux et du résultat                                                                            |
| Devises                                    | 100 EUR convertis au taux de leur date ; 50 EUR sans taux à leur date exclus, signalés, KPI « incomplet » |
| Valeurs non calculables                    | « Données insuffisantes » avec la raison (pas de coût des ventes, pas de CA, pas de compte), jamais 0     |
| Comparaison                                | Variation relative (montants) ou en points (ratios), période précédente calendaire ou de même durée       |

## Livré

- **Filtres** : aujourd'hui, semaine, mois, trimestre, année, exercice en cours (mois de début de l'organisation), période personnalisée ; comparaison avec la période précédente activable ; tout est dans l'URL.
- **16 KPI** en trois groupes (résultat, trésorerie, créances et dettes), chacun avec sa valeur, sa variation (icône, signe et couleur selon que la hausse est favorable), la valeur précédente, sa date pour les soldes et **sa définition** dépliable.
- **Graphiques** : revenus et dépenses par période (colonnes), évolution de la trésorerie (courbe), dépenses par catégorie et revenus par client (classements), créances et dettes en retard. Infobulle au survol et au clavier, tableau des données pour chaque graphique.
- Calcul **côté serveur** : agrégation SQL en une passe sur les deux périodes, conversion et formules en décimal exact dans des fonctions pures testées.
- Traductions fr / en / ar ; rendu RTL et mode sombre.

## Décisions prises pendant le sprint (à valider)

| #    | Décision                                                                                                                     | Raison                                                                       |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| S5-1 | Le CA ne retient que les catégories « vente » et non catégorisées ; produits financiers et divers vont dans le résultat net  | Un intérêt bancaire n'est pas du chiffre d'affaires                          |
| S5-2 | Les dépenses non catégorisées comptent comme charges opérationnelles                                                         | Hypothèse prudente pour le résultat opérationnel                             |
| S5-3 | « Période précédente » = période calendaire précédente (mois, trimestre…) ; pour une période personnalisée, même durée avant | Plus naturel qu'une durée identique pour « ce mois » (31 j vs 30 j)          |
| S5-4 | Créances, dettes et fonds de roulement sont calculés dès maintenant (prévu au Sprint 7), à la date du jour, sans comparaison | Les données existent depuis le Sprint 4 ; l'historique des paiements viendra |
| S5-5 | Graphiques en SVG maison plutôt qu'une bibliothèque                                                                          | Accessibilité, RTL, mode sombre et poids maîtrisés                           |
| S5-6 | Comparaison budget / réel affichée comme « à venir » (module Budgets, Sprint 7)                                              | Pas de données fictives                                                      |
| S5-7 | Un revenu ou une dépense saisi sans facture est pris pour son montant (le HT n'est pas connu)                                | Un mouvement bancaire ne porte pas de TVA détaillée                          |

## Problèmes trouvés et corrigés

- Le libellé « Période » englobait la liste déroulante : son nom accessible devenait « Période Ce mois ». Libellés désormais reliés par `for`/`id`.
- La trésorerie d'une date antérieure à l'ouverture des comptes affichait 0 : elle est maintenant « données insuffisantes ».
- Sur mobile, 16 cartes en une colonne rendaient la page interminable : deux colonnes ; la période précédente n'est plus répétée sur chaque carte.
- Le formatage du dépôt remplaçait des échappements ` ` par le caractère lui-même (refusé par ESLint) : les tests utilisent `\s`.

## Fichiers principaux

- `packages/contracts/src/dashboard.ts` (+ tests) : requête et DTO.
- `apps/api/src/modules/dashboard/` : `domain/periods.ts`, `domain/rate-book.ts`, `domain/kpis.ts` (+ tests unitaires), `dashboard.service.ts`, `dashboard.int-spec.ts`.
- `apps/web/src/components/dashboard/` : panneau, filtre de période, carte KPI, graphique temporel SVG, classements.
- `apps/web/e2e/dashboard.spec.ts` ; `docs/kpi-definitions.md` mis à jour.

## Prochaine étape : Sprint 6 (import et export)

Import CSV et XLSX de transactions avec mapping des colonnes, validation et détection des doublons ; export des données.
