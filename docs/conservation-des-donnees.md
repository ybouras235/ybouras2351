# Conservation et suppression des données

Politique appliquée par FinancePilot (CDC §9). Les durées sont dans `apps/api/src/modules/organization-data/retention-policy.ts` et appliquées **chaque nuit à 03:30** (heure du Maroc) par la tâche de maintenance du worker.

> **À valider (décision du CDC §18 « Politique de conservation des données ») :** les durées ci-dessous sont des propositions raisonnables pour le pilote. Elles doivent être confirmées avec un juriste, avec la déclaration à la CNDP (loi 09-08) et la politique de confidentialité.

## Données d'une organisation

| Données                                                                             | Conservation                                           |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Comptes, transactions, factures, paiements, budgets, tiers, taux, imports confirmés | Tant que l'organisation existe                         |
| Journal d'audit de l'organisation                                                   | Tant que l'organisation existe                         |
| Imports jamais confirmés (contenu du fichier)                                       | 30 jours, puis lignes effacées et import annulé        |
| Invitations acceptées, refusées, révoquées ou expirées                              | 90 jours après leur création                           |
| **Toutes les données ci-dessus**                                                    | Effacées **30 jours après une demande de suppression** |

FinancePilot n'est pas le logiciel comptable légal de l'entreprise : les obligations de conservation des pièces comptables (10 ans au Maroc) restent assurées par la comptabilité de la PME. L'**export complet** permet de conserver une copie avant suppression.

## Données des utilisateurs

| Données                                            | Conservation                             |
| -------------------------------------------------- | ---------------------------------------- |
| Compte (nom, email, langue)                        | Tant que le compte existe                |
| Compte jamais confirmé et sans organisation        | 30 jours                                 |
| Sessions (journal de connexion : IP, navigateur)   | 30 jours après expiration ou déconnexion |
| Jetons d'email (confirmation, mot de passe oublié) | 7 jours après expiration ou utilisation  |
| Notifications                                      | 90 jours après lecture, 1 an au maximum  |
| Préférences de notification                        | Tant que le compte existe                |

## Export des données d'une organisation

**Paramètres → Données → Télécharger l'export** (Propriétaire, Administrateur) : archive ZIP contenant une table par fichier JSON (organisation, membres, invitations, comptes, catégories, taux de change, tiers, documents, paiements, transactions, budgets, lignes budgétaires, imports, journal d'audit). Les montants sont des chaînes décimales exactes, les dates au format ISO 8601. Les mots de passe, sessions et jetons ne sont jamais exportés. L'export est inscrit au journal d'audit et les autres administrateurs en sont informés.

## Suppression d'une organisation

1. **Paramètres → Données → Supprimer l'organisation** (Propriétaire uniquement), en retapant le nom de l'organisation et son mot de passe.
2. La suppression est **programmée à J+30** (`ORG_DELETION_GRACE_DAYS`). Tous les membres sont prévenus par email ; un bandeau l'annonce dans toute l'organisation, qui reste utilisable.
3. Un Propriétaire peut **annuler** pendant ce délai.
4. À l'échéance, la maintenance efface **toutes** les données de l'organisation en une transaction ([ADR 0011](adr/0011-suppression-des-organisations.md)). Les comptes des membres sont conservés. Seule subsiste une trace technique (identifiant et volumes supprimés, aucune donnée).

**Sauvegardes** : une donnée supprimée reste présente dans les sauvegardes jusqu'à leur rotation (14 jours par défaut, [déploiement](deploiement.md#sauvegardes)). Une restauration ultérieure ferait réapparaître une organisation supprimée : après une restauration, relancer la maintenance (elle repurge les organisations dont l'échéance est passée).

## Ce qui reste à traiter

- **Suppression du compte utilisateur** par l'utilisateur lui-même (aujourd'hui : quitter ses organisations, puis demande au support).
- **Export des données personnelles** d'un utilisateur (droit d'accès), distinct de l'export d'une organisation.
