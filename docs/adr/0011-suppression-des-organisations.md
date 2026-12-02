# ADR 0011 — Suppression d'une organisation : délai de grâce et purge contrôlée

- **Statut :** proposé (à valider avec le rapport du Sprint 10)
- **Date :** 2026-12-02

## Contexte

Le CDC §9 exige l'export et la suppression des données d'une organisation. Or plusieurs protections empêchent volontairement toute suppression : journal d'audit en ajout seul, transactions validées et factures émises non supprimables (triggers PostgreSQL), clés étrangères en `RESTRICT`.

## Décision

- **Export** : archive ZIP générée à la demande (une table par fichier JSON, montants en chaînes décimales), réservée à la nouvelle permission `org:export` (Propriétaire, Administrateur). Les autres administrateurs sont notifiés ; l'export est audité. Ni mot de passe, ni session, ni jeton n'est exporté.
- **Suppression** : réservée au Propriétaire, après double confirmation (nom de l'organisation retapé et mot de passe). Elle est **programmée** à J+30 (`ORG_DELETION_GRACE_DAYS`) : l'organisation reste utilisable, un bandeau l'annonce, tous les membres sont prévenus par email, et un Propriétaire peut annuler.
- **Purge** : la maintenance quotidienne efface, dans **une seule transaction**, toutes les tables de l'organisation dans l'ordre des clés étrangères. Les triggers de protection acceptent une suppression **uniquement** lorsque la transaction a posé `financepilot.purge_organization_id` (variable locale à la transaction) et **uniquement** pour les lignes de cette organisation. Hors purge, les protections restent absolues (testé).
- Une trace minimale subsiste hors organisation (`organization.purged` : identifiant et volumes, aucune donnée). Les comptes utilisateurs ne sont pas supprimés.

## Conséquences

- La suppression est irréversible après le délai, y compris le journal d'audit de l'organisation. Les sauvegardes conservent les données jusqu'à leur rotation (14 jours), ce qui doit figurer dans la politique de confidentialité.
- Toute nouvelle table liée à une organisation doit être ajoutée à `organization-purge.ts` et à l'export ; sinon la purge échoue sur la clé étrangère (échec visible, jamais silencieux).
