# Rapport de fin de Sprint 6 — Import et export

**Date :** 2026-12-01 · **Branche :** `ccr-acfc0f87-4luha1` · **Périmètre :** CDC §14 Sprint 6, §4.13, §4.6 (import/export), §13.2 (doublons d'import)

## Résultat

| Vérification                                         | Résultat                                                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `pnpm verify` (formatage, lint, types, tests, build) | ✅ vert                                                                                           |
| Tests unitaires et d'intégration                     | ✅ 437 : api 229 (dont 17 unitaires et 11 d'intégration nouveaux), contracts 97, money 81, web 30 |
| Tests de bout en bout (desktop et mobile)            | ✅ 83 réussis (dont 2 nouveaux parcours × 2 formats) ; 9 ignorés par conception                   |
| Accessibilité axe WCAG 2.1 AA                        | ✅ 0 violation sur l'écran de vérification de l'import                                            |
| Dérive schéma Prisma / migrations                    | ✅ aucune                                                                                         |
| Isolation multi-tenant                               | ✅ les 13 nouvelles routes sont couvertes par le test matriciel                                   |

## Les 8 étapes d'import du CDC (§4.13)

| Étape                     | Réalisation                                                                                                             |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1. Sélection du fichier   | CSV ou XLSX, 5 Mo et 5 000 lignes au plus ; fichier modèle téléchargeable (CSV ou Excel, dans la langue de l'interface) |
| 2. Détection des colonnes | En-têtes et premières lignes ; séparateur et encodage (UTF-8, Windows-1252) détectés                                    |
| 3. Association            | Proposée automatiquement (date, libellé, montant ou débit/crédit, référence, catégorie, tiers), modifiable              |
| 4. Prévisualisation       | Aperçu du fichier, puis tableau des lignes normalisées filtrable (valides, en erreur, doublons)                         |
| 5. Validation             | Erreurs bloquantes ligne par ligne (date, libellé, montant…) ; avertissements pour une catégorie ou un tiers inconnus   |
| 6. Doublons               | Contre les transactions existantes et entre lignes du fichier ; écartés par défaut, réintégrables ligne par ligne       |
| 7. Confirmation           | Tout ou rien, transactions créées **en brouillon** (arbitrage A8), validation du lot en une action                      |
| 8. Rapport                | Compteurs et rapport ligne par ligne (importée, écartée, rejetée et pourquoi) en CSV ou Excel                           |

## Exports

Transactions, factures clients et fournisseurs, clients et fournisseurs, **avec les filtres affichés**, en CSV (séparateur « ; », UTF-8 avec BOM, lisible par Excel en français) ou en Excel (nombres et dates typés, feuille « Infos » : organisation, filtres, devise, date de génération). Le texte est protégé contre l'injection de formules (`=`, `+`, `-`, `@`). Chaque export est tracé dans le journal d'audit. Permission `data:export` (Owner, Admin, Finance Manager, Accountant, Analyst).

## Décisions prises pendant le sprint (à valider)

| #    | Décision                                                                                                                        | Raison                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| S6-1 | Import **synchrone**, limité à 5 Mo / 5 000 lignes, au lieu d'un job BullMQ ([ADR 0008](../adr/0008-import-synchrone-borne.md)) | Étapes interactives ; quelques secondes à ce volume ; BullMQ prévu au-delà          |
| S6-2 | Le fichier n'est pas conservé, seules ses lignes le sont ; un import abandonné les supprime                                     | Minimisation des données, pas de stockage objet nécessaire                          |
| S6-3 | L'import ne crée que des transactions (revenus et dépenses), pas de factures ni de tiers                                        | Usage principal : relevés bancaires. Import de factures et de tiers à planifier     |
| S6-4 | Un mouvement d'un relevé est un revenu s'il est entrant, une dépense s'il est sortant                                           | Un transfert entre ses propres comptes importé ainsi doit être annulé puis ressaisi |
| S6-5 | Catégorie ou tiers inconnus : la ligne est importée sans eux (avertissement), sans création automatique                         | Éviter de polluer les référentiels avec des fautes de frappe                        |
| S6-6 | Les exports PDF et les rapports financiers restent au Sprint 8 (Rapports)                                                       | Conforme à la feuille de route                                                      |

## Problèmes trouvés et corrigés

- Le séparateur décimal de « 1,234.50 » était mal détecté, et une cellule vide comptait comme un montant invalide (tests unitaires).
- Des clés de traduction contenant un point (« DD.MM.YYYY ») cassaient la recherche de next-intl : clés renommées (détecté par le test des catalogues).
- La colonne de contrôle reprenait le libellé du bouton, et les dates de la vérification s'affichaient au format ISO : corrigés après revue des captures.
- Des caractères invisibles (BOM) s'étaient glissés littéralement dans le code : remplacés par leur code (`0xfeff`).

## Fichiers principaux

- `packages/contracts/src/imports.ts` (+ tests) : association, lignes, limites, options d'export.
- `apps/api/prisma/migrations/20261201130000_sprint6_imports/` : `import_batches`, `import_rows`, `transactions.import_batch_id` et contraintes.
- `apps/api/src/modules/imports/` : `domain/read-file.ts`, `domain/normalize.ts` (+ tests), service, contrôleur, `imports.int-spec.ts`.
- `apps/api/src/modules/exports/` : `domain/spreadsheet.ts`, `domain/labels.ts` (+ tests), service, contrôleur, `exports.int-spec.ts`.
- `apps/web/src/components/imports/import-wizard.tsx`, `apps/web/src/components/export-menu.tsx`, page `transactions/import`.
- `apps/web/e2e/imports.spec.ts` ; `docs/adr/0008-import-synchrone-borne.md`.

## Prochaine étape : Sprint 7 (créances, dettes et budgets)

Balance âgée des créances, échéancier des dettes fournisseurs, budgets par catégorie et comparaison budget / réel (qui complétera le tableau de bord).
