-- Base dédiée aux tests d'intégration (jamais utilisée par l'application en dev).
CREATE DATABASE financepilot_test;
-- Base « shadow » utilisée par Prisma pour détecter les dérives schéma/migrations.
CREATE DATABASE financepilot_shadow;
-- Base dédiée aux tests de bout en bout (Playwright).
CREATE DATABASE financepilot_e2e;
