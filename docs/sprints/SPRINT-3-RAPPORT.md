# Rapport de fin de Sprint 3 — Transactions

**Date :** 2026-12-01 · **Branche :** `ccr-acfc0f87-4luha1` · **Périmètre :** CDC §14 Sprint 3, §4.6, §8.1, §13.2

## Résultat

| Vérification                                         | Résultat                                                                          |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| `pnpm verify` (formatage, lint, types, tests, build) | ✅ vert                                                                           |
| Tests unitaires et d'intégration                     | ✅ 324 : api 154 (dont 20 nouveaux d'intégration), contracts 70, money 70, web 30 |
| Tests de bout en bout (desktop et mobile, mode CI)   | ✅ 69 réussis ; 9 ignorés par conception (tests propres à un format d'écran)      |
| Accessibilité axe WCAG 2.1 AA                        | ✅ 0 violation (liste et fiche de détail)                                         |
| Dérive schéma Prisma / migrations                    | ✅ aucune                                                                         |
| Isolation multi-tenant                               | ✅ les 8 nouvelles routes sont couvertes automatiquement par le test matriciel    |

## Cas critiques du CDC (§13.2) vérifiés

| Cas                                                 | Preuve                                                                                                            |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Un transfert ne crée ni revenu ni dépense           | Tests d'intégration et e2e : type `TRANSFER`, aucun résultat pour les filtres revenu ou dépense, exclu des totaux |
| Les transactions annulées sont exclues des agrégats | Le solde revient à sa valeur initiale après annulation (intégration et e2e)                                       |
| Pas d'addition entre devises sans conversion        | Totaux par devise ; transfert entre deux devises avec montant reçu explicite                                      |
| Précision décimale                                  | `NUMERIC(19,4)`, `SUM` en SQL, combinaison en décimal exact                                                       |
| Isolation entre organisations                       | Compte ou catégorie d'une autre organisation : 404 dans l'API, **rejet par la base** (clés composites)            |

## Livré

- **Saisie** de revenus, dépenses et ajustements : en brouillon, ou validés directement par les rôles qui en ont le droit. Contrôles : catégorie de même nature et active, compte actif, date postérieure ou égale au solde initial.
- **Transferts** : deux écritures liées, y compris entre devises (montant reçu saisi).
- **Cycle de vie** : validation, annulation avec motif, suppression des seuls brouillons. Un trigger PostgreSQL rend les écritures validées **immuables**, même pour un accès direct à la base.
- **Soldes réels** des comptes et trésorerie disponible, calculés à partir des écritures validées jusqu'à aujourd'hui.
- **Détection des doublons** avec confirmation, et **verrouillage optimiste** des modifications concurrentes.
- **Liste** : recherche, filtres, tri, pagination côté serveur, totaux validés par devise (hors transferts).
- **Historique** des modifications de chaque transaction.
- **Effets sur les référentiels** : la devise d'un compte se fige à sa première écriture, la date du solde initial ne peut pas dépasser la première écriture, et une catégorie utilisée ne se supprime plus (elle s'archive).

## Décisions prises pendant le sprint (à valider)

| #    | Décision                                                                                   | Raison                                                                     |
| ---- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| S3-1 | Une écriture validée ne se modifie pas : elle s'annule et se ressaisit                     | Principe comptable, traçabilité (CDC §8.1)                                 |
| S3-2 | Un transfert ne se modifie pas : il se supprime (brouillon) ou s'annule, puis se ressaisit | Garantit la cohérence des deux écritures                                   |
| S3-3 | Le solde « actuel » ne compte pas les écritures validées datées dans le futur              | Elles relèvent des prévisions (Sprint 8)                                   |
| S3-4 | Les totaux de la liste excluent les transferts                                             | Conformité au §4.6 : les transferts ne doivent pas fausser les indicateurs |
| S3-5 | Clients et fournisseurs ne sont pas encore rattachables aux transactions                   | Ces entités arrivent au Sprint 4                                           |

## Problèmes trouvés et corrigés

- Les totaux comptaient les transferts comme entrées et sorties (« Entrées 50 500 » pour 48 500 de ventes). Corrigé, et couvert par un test.
- En français, « Annuler… » (annuler la transaction) côtoyait « Annuler » (fermer le formulaire). Les libellés sont désormais « Annuler la transaction… » et « Retour ».
- Les libellés des filtres étaient tronqués, et les filtres trop hauts sur mobile : nouvelle grille.

## Prochaine étape : Sprint 4 (revenus, dépenses et tiers)

Clients et fournisseurs ; factures émises (revenus) et factures fournisseurs (dépenses) avec montants HT, TVA et TTC (décision D2) ; paiements partiels reliés aux transactions (règle anti-double comptage, arbitrage A1) ; solde restant dû et statut de paiement calculés.
