# Rapport de fin de Sprint 2 — Comptes financiers et catégories

**Date :** 2026-12-01 · **Branche :** `ccr-acfc0f87-4luha1` · **Périmètre :** CDC §14 Sprint 2, §4.7, §4.8, §10

## Résultat

| Vérification                                         | Résultat                                                                          |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| `pnpm verify` (formatage, lint, types, tests, build) | ✅ vert                                                                           |
| Tests unitaires et d'intégration                     | ✅ 283 : api 125 (dont 21 nouveaux d'intégration), contracts 58, money 70, web 30 |
| Tests de bout en bout (desktop et mobile, mode CI)   | ✅ 59 réussis ; 9 ignorés par conception (tests propres à un format d'écran)      |
| Accessibilité axe WCAG 2.1 AA                        | ✅ 0 violation, dont trésorerie, catégories et devises                            |
| Dérive schéma Prisma / migrations                    | ✅ aucune                                                                         |
| Isolation multi-tenant                               | ✅ les 11 nouvelles routes sont couvertes automatiquement par le test matriciel   |

## Livré

- **Comptes financiers** (banque, caisse, carte, épargne, autre) : solde initial et date, devise, établissement, activation et désactivation. Le nom est unique par organisation (insensible à la casse). Toute modification est auditée, champ par champ.
- **Trésorerie disponible** : somme des comptes actifs en devise de base, avec le détail par devise et le taux utilisé.
  - Une **devise sans taux n'est jamais additionnée** : elle est exclue du total et signalée, avec un lien pour saisir le taux (cas critique du CDC §13.2).
  - Les taux futurs ne sont pas utilisés : seul compte le dernier taux connu à la date du jour, dans le fuseau de l'organisation.
- **Taux de change saisis manuellement** (décision D9) : 8 décimales, strictement positifs. Un taux saisi pour une date déjà renseignée remplace l'ancien.
- **Devise de base figée** dès qu'un compte ou un taux existe, côté API (409) et dans l'interface.
- **Catégories** :
  - 19 catégories proposées, créées dans la langue de l'organisation et pré-classées (coût direct, charge d'exploitation, financier, impôts…) pour que le résultat brut soit calculable dès le départ ;
  - catégories personnalisées, avec un seul niveau de sous-catégories ;
  - archivage en cascade du parent vers ses sous-catégories ; une catégorie proposée par défaut peut être archivée mais pas supprimée.
- **Intégrité en base** :
  - clé étrangère composite `(organization_id, parent_id)` : le parent d'une catégorie appartient forcément à la même organisation ;
  - contraintes CHECK : classement compatible avec la nature, taux positif, codes de devise valides.
- **Bibliothèque monétaire** : `Money.convert(taux, devise)`, seule conversion possible entre devises.
- **Interface** :
  - page Trésorerie : total, détail par devise, tableau des comptes, boîte de dialogue de saisie ;
  - onglets Catégories et Devises dans les Paramètres ;
  - saisie des montants au format local (`25 000,50`, `1,234.56`, `(300)` pour un négatif) ;
  - le tout en fr, en et ar.

## Décisions prises pendant le sprint (à valider)

| #    | Décision                                                                                        | Raison                                                                            |
| ---- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| S2-1 | Les comptes se gèrent depuis la page **Trésorerie**, plutôt que via une nouvelle entrée de menu | La navigation du CDC (§6.2) ne prévoit pas d'entrée « Comptes »                   |
| S2-2 | Les taux de change utilisent les permissions des comptes (`accounts:read` / `accounts:write`)   | Mêmes profils concernés (Owner, Admin, Finance Manager, Accountant)               |
| S2-3 | Un compte se **désactive**, il ne se supprime pas                                               | Les transactions du Sprint 3 y seront rattachées                                  |
| S2-4 | Catégories : la couleur seulement, sans icône                                                   | Le CDC demande « couleur **ou** icône »                                           |
| S2-5 | Le solde affiché est, pour l'instant, le solde initial                                          | Les mouvements validés s'y ajouteront au Sprint 3 ; c'est indiqué sous le tableau |

## Problèmes trouvés et corrigés

- **Fuseau de Casablanca** : mon hypothèse d'un décalage fixe UTC+1 était fausse. La base IANA 2026e indique UTC+0 en novembre 2026. Le code s'appuie sur la base IANA, sans aucun décalage codé en dur, et le test le vérifie.
- **Tri des catégories** : la base classe « Énergie » après « Transport ». Le tri suit désormais l'ordre alphabétique de la langue affichée.
- **Taux affiché « 10.8547 »** en français : le format suit désormais la langue (`10,8547`).
- **Test e2e du changement de langue instable** sur mobile, apparu en fin de sprint 1 : la langue était choisie avant que la page soit prête. Corrigé en attendant le chargement complet.

## Points d'attention

- La base IANA place le Maroc en UTC+0 fin 2026. Si cela ne correspond pas à la réalité réglementaire, il faudra mettre à jour la base de fuseaux horaires (Node.js et le système), pas le code.
- Les noms des catégories proposées en arabe sont à faire relire.

## Prochaine étape : Sprint 3 (transactions)

Saisie, recherche, filtres, pagination et validation des transactions ; transferts entre comptes exclus des revenus et dépenses ; annulation plutôt que suppression ; historique et audit ; soldes de comptes mis à jour par les transactions validées ; détection de doublons.
