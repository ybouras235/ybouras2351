# ADR 0003 — Isolation des organisations sans RLS au MVP

**Statut :** accepté (Sprint 0, décision D4) — à réévaluer avant la mise en production · **Implémenté au Sprint 1**

## Contexte

Une fuite de données entre organisations est le risque le plus grave du produit (CDC §9, §13.2).

## Décision

Trois couches, appliquées à partir du Sprint 1 :

1. **Guard** `OrgMembershipGuard` sur toute route `/api/v1/orgs/:orgId/...`. Il renvoie **404** (et non 403) aux non-membres, pour ne pas révéler l'existence de l'organisation.
2. **Repositories** qui exigent un `organizationId` sur chaque requête Prisma.
3. **Clés étrangères composites** `(organization_id, id)`, qui empêchent en base de référencer une entité d'une autre organisation.

Un **test matriciel** parcourt automatiquement toutes les routes `/orgs/:orgId/*` enregistrées et échoue si une route n'est pas couverte.

La sécurité au niveau des lignes de PostgreSQL (RLS) n'est pas activée au MVP : avec Prisma, elle impose de positionner une variable de session dans chaque transaction.

## Conséquences

- La complexité reste réduite, et la sécurité repose sur la discipline des repositories et sur les tests.
- Avant la production, on réévalue l'ajout de la RLS en défense en profondeur.
