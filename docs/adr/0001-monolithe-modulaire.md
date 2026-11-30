# ADR 0001 — Monolithe modulaire en monorepo pnpm

**Statut :** accepté (Sprint 0, décisions D6 et D8)

## Contexte

Le cahier des charges (§7.1) recommande un monolithe modulaire pour limiter la complexité du MVP. Le frontend et le backend doivent partager des contrats (énumérations, validation) et une bibliothèque monétaire.

## Décision

- Un seul dépôt, organisé en espaces de travail pnpm et orchestré par Turborepo : `apps/api`, `apps/web`, `packages/*`.
- Un seul backend NestJS, avec un module par domaine métier. Deux processus partagent le même code : HTTP (`main.ts`) et worker BullMQ (`worker.ts`).
- Les modules ne communiquent que par leurs services exportés, jamais par accès direct aux tables d'un autre module.

## Conséquences

- Un seul déploiement backend ; le worker peut être dimensionné séparément.
- Un contrat modifié est vérifié par le typage du frontend et du backend dans la même PR.
- Si un module doit un jour être extrait en service, ses frontières sont déjà en place.
