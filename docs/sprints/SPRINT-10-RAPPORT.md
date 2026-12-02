# Rapport de fin de Sprint 10 — Notifications, export et suppression des données

**Date :** 2026-12-02 · **Branche :** `ccr-acfc0f87-4luha1` · **Périmètre :** CDC §4.18 (MVP point 17), §9 (export, suppression, conservation)

## Résultat

| Vérification                                         | Résultat                                                                                                                                     |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm verify` (formatage, lint, types, tests, build) | ✅ vert                                                                                                                                      |
| Tests unitaires et d'intégration                     | ✅ 504 : api 286 (21 nouveaux), contracts 106 (4 nouveaux), money 81, web 31 (1 nouveau)                                                     |
| Tests de bout en bout (desktop et mobile)            | ✅ 95 réussis (2 nouveaux parcours × 2 formats) ; 9 ignorés par conception                                                                   |
| Accessibilité axe WCAG 2.1 AA                        | ✅ 0 violation (page des notifications, boîte de dialogue de suppression)                                                                    |
| Isolation multi-tenant et permissions                | ✅ les tests matriciels couvrent les 3 nouvelles routes d'organisation ; les 6 routes `/notifications` sont filtrées par utilisateur (testé) |
| Purge d'une organisation                             | ✅ efface tout (y compris données protégées par triggers) sans toucher aux autres organisations                                              |
| Dérive schéma Prisma / migrations                    | ✅ aucune                                                                                                                                    |

## Livré

### Notifications (MVP point 17, CDC §4.18)

- **Cloche** dans l'en-tête avec le nombre de non-lues, panneau des dernières notifications, **page Notifications** (filtre non lues, « tout marquer comme lu », pagination).
- **Alertes quotidiennes** (07:00, heure du Maroc), calculées avec les mêmes services que les écrans :
  - facture client en retard (7 premiers jours de retard) ;
  - facture fournisseur due dans les 3 jours ;
  - budget dépassé ou seuil d'alerte atteint (période en cours) ;
  - trésorerie prévisionnelle sous le seuil ou sous zéro à 30 jours (au plus une fois par semaine).
- **Activité importante du compte** : invitation reçue (utilisateur déjà inscrit), nouveau membre (administrateurs), changement de rôle, retrait d'une organisation, export complet des données, suppression programmée ou annulée.
- **Emails** : un récapitulatif par destinataire et par organisation, dans sa langue ; chaque utilisateur choisit les types reçus par email. Les événements essentiels (suppression d'une organisation) sont toujours envoyés.
- Trois langues ; en arabe, montants, dates et noms sont isolés pour garder leur ordre dans la phrase.

### Données de l'organisation (CDC §9) — Paramètres → Données

- **Export complet** (Propriétaire, Administrateur) : archive ZIP, une table par fichier JSON, sans aucun secret ; audité et signalé aux autres administrateurs.
- **Suppression** (Propriétaire) : nom de l'organisation et mot de passe exigés, effacement programmé à **J+30**, bandeau dans toute l'organisation, emails à tous les membres, annulation possible. À l'échéance, effacement de toutes les données en une transaction.
- **Politique de conservation** appliquée chaque nuit : sessions, jetons d'email, invitations, notifications, comptes jamais confirmés, imports abandonnés ([conservation des données](../conservation-des-donnees.md)).

## Décisions prises pendant le sprint (à valider)

| #     | Décision                                                                                                                                 | Raison                                                                                   |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| S10-1 | Texte des notifications rendu à la lecture, pas stocké ([ADR 0010](../adr/0010-notifications-et-taches-planifiees.md))                   | Trois langues ; le changement de langue traduit aussi l'historique                       |
| S10-2 | Alertes financières **quotidiennes** (07:00), cloche rafraîchie chaque minute, sans temps réel                                           | Suffisant pour des échéances au jour ; les écrans affichent déjà leurs alertes en direct |
| S10-3 | Fenêtres d'alerte : 7 jours de retard, 3 jours avant échéance, prévision à 30 jours                                                      | Signaler ce qui change, sans inonder les utilisateurs d'anciens retards                  |
| S10-4 | Emails : récapitulatif par organisation ; types activés par défaut (retards, échéances, dépassements, trésorerie, rôle, retrait, export) | Événements essentiels par email (§4.18) sans spam                                        |
| S10-5 | Nouvelle permission `org:export` (Propriétaire, Administrateur) pour l'export complet                                                    | L'export contient membres et journal d'audit : plus large que `data:export`              |
| S10-6 | Suppression **programmée à J+30**, annulable ([ADR 0011](../adr/0011-suppression-des-organisations.md))                                  | Protège contre une erreur ou un compte compromis ; tous les membres sont prévenus        |
| S10-7 | Purge : protections levées uniquement pour l'organisation purgée, dans la transaction de purge                                           | Les triggers restent absolus partout ailleurs (vérifié par test)                         |
| S10-8 | Durées de conservation proposées ([politique](../conservation-des-donnees.md))                                                           | À confirmer juridiquement (CDC §18) avec la déclaration CNDP                             |

## Hors périmètre ou reporté

- « Import terminé ou échoué » (§4.18) : les imports sont synchrones ([ADR 0008](../adr/0008-import-synchrone-borne.md)), le résultat s'affiche immédiatement ; une notification sera utile si l'import devient asynchrone.
- Suppression de son propre compte utilisateur et export de ses données personnelles.
- Notifications en temps réel (SSE) et push mobile.

## État du MVP (CDC §6)

Les 19 points du MVP sont livrés. Restent hors MVP : facturation de l'abonnement (§11), pièces jointes (stockage S3, ADR 0005), récurrence des dépenses, départements et projets, passage à Vitest 4, et le **déploiement réel**, qui attend la décision D3 (hébergeur et région).

## Fichiers

**Nouveaux**

- Migration `20261202090000_sprint10_notifications_data` (tables `notifications`, `notification_preferences`, colonnes de suppression, triggers autorisant la purge contrôlée)
- `apps/api/src/modules/notifications/` : service, contrôleur, module, `alerts.service.ts`, `alerts.module.ts`, `domain/alert-rules.ts`, `domain/notification-texts.ts`, tests
- `apps/api/src/modules/organization-data/` : service (export, suppression, purge), contrôleur, module, `organization-purge.ts`, `retention-policy.ts`, `retention.service.ts`, test d'intégration
- `apps/api/src/modules/scheduler/` : processeur des tâches planifiées, module, test
- `packages/contracts/src/notifications.ts` et son test
- Web : `components/notifications/` (cloche, élément, page, préférences, textes), `components/settings/organization-data-panel.tsx`, `components/deletion-banner.tsx`, `lib/bidi.ts` et son test, pages `notifications`, `o/[orgId]/notifications`, `o/[orgId]/settings/data`, `e2e/notifications.spec.ts`
- Docs : ADR 0010 et 0011, `conservation-des-donnees.md`, ce rapport

**Modifiés**

- API : `schema.prisma`, `env.schema.ts` (`ORG_DELETION_GRACE_DAYS`), `app.module.ts`, `worker.module.ts`, files BullMQ (`scheduled`), métriques, modèle d'email `notifications`, membres et invitations (événements), `organization.mapper.ts`, tests (remise à zéro, routes hors organisation), `package.json` (`jszip`)
- Contrats : permission `org:export`, `OrganizationDto.deletionScheduledFor`, `scheduleDeletionSchema`
- Web : traductions fr/en/ar, en-tête (cloche, bandeau), onglet Données, variante de bouton `destructive`
- `compose.prod.yml`, `.env.example`, `pnpm-lock.yaml`, `README.md`, `docs/architecture.md`, `docs/deploiement.md`, `docs/securite.md`, `docs/adr/README.md`
