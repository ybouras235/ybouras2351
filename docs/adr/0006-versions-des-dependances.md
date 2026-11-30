# ADR 0006 — Majeures de dépendances éprouvées pour le socle

**Statut :** accepté (Sprint 0)

## Contexte

Fin 2026, plusieurs dépendances ont publié de nouvelles versions majeures récentes : TypeScript 7 (compilateur natif), Prisma 7/8 (nouvelle configuration et adaptateurs obligatoires), NestJS 12, ESLint 10, Vitest 5. Leur compatibilité croisée (décorateurs Nest, typescript-eslint, SWC) n'est pas encore éprouvée.

## Décision

Le socle utilise des versions majeures stables et maintenues :

| Outil        | Version | Plus récente disponible |
| ------------ | ------- | ----------------------- |
| TypeScript   | 5.9     | 7.0                     |
| NestJS       | 11      | 12                      |
| Prisma       | 6.19    | 7.10 / 8 (rc)           |
| ESLint       | 9       | 10                      |
| Vitest       | 3.2     | 5.1                     |
| Next.js      | 16.4    | 16.4                    |
| Zod          | 4       | 4                       |
| Tailwind CSS | 4       | 4                       |

## Conséquences

- Ce socle a été vérifié de bout en bout (lint, types, tests, build, e2e).
- Une montée de version est prévue après le MVP (Sprint 9 ou suivant), une majeure par PR. La plus prioritaire est Prisma 7, car Prisma 6 signale déjà des dépréciations comme `package.json#prisma`.
