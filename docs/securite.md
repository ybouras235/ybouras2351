# Sécurité

Correspondance entre les exigences du cahier des charges (§9) et les contrôles en place, état de la revue du Sprint 9 et risques acceptés.

## Exigences et contrôles

| Exigence (§9)                             | Contrôle                                                                                                                                                                                                                          | Vérifié par                                                                                                                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Mots de passe protégés                    | Argon2id (`@node-rs/argon2`) ; comparaison à durée constante même pour un email inconnu (pas d'énumération de comptes)                                                                                                            | tests d'authentification                                                                                                                       |
| Sessions sécurisées                       | Session côté serveur, cookie `__Host-fp_session` (`Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`), expiration `SESSION_TTL_DAYS`, révocation à la déconnexion et au changement de mot de passe                                    | tests d'intégration, e2e                                                                                                                       |
| Protection CSRF                           | En-tête `x-fp-csrf` obligatoire sur les méthodes non sûres et contrôle de l'en-tête `Origin` contre `WEB_ORIGIN`                                                                                                                  | tests d'intégration                                                                                                                            |
| Limitation des tentatives                 | Limiteur de débit global stocké dans Redis, renforcé sur les routes d'authentification                                                                                                                                            | tests d'intégration                                                                                                                            |
| **Isolation stricte entre organisations** | Garde `OrgAccess` sur toute route `:orgId` (404 si l'utilisateur n'est pas membre, sans révéler l'existence de l'organisation) ; dépôts toujours filtrés par `organizationId` ([ADR 0003](adr/0003-isolation-multi-tenant.md))    | **test matriciel automatique** : chaque route découverte est appelée par un membre d'une autre organisation                                    |
| Contrôle des permissions par rôle         | Garde `Permission` (403) déclarée sur chaque route                                                                                                                                                                                | **test matriciel automatique (Sprint 9)** : pour les 5 rôles, chaque route `:orgId` renvoie 403 exactement quand le rôle n'a pas la permission |
| Validation des entrées                    | Schémas Zod partagés (`packages/contracts`) sur toutes les entrées ; montants en décimal exact                                                                                                                                    | tests unitaires                                                                                                                                |
| Imports de fichiers                       | 5 Mo maximum, type vérifié, nombre de lignes borné ; **classeurs XLSX contrôlés avant décompression** (taille décompressée, nombre d'entrées, taux de compression) contre les « bombes zip » (Sprint 9)                           | `zip-guard.spec.ts`                                                                                                                            |
| En-têtes HTTP                             | API : Helmet. Web : **CSP** stricte (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), **HSTS** en production, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy` (Sprint 9) | e2e sur build de production, `infra/smoke-test.sh`                                                                                             |
| Journalisation sans secret                | Journaux JSON ; mots de passe, jetons, cookies et en-têtes d'autorisation masqués ; destinataires d'emails jamais journalisés                                                                                                     | `mail.processor.spec.ts`, tests de journalisation                                                                                              |
| Journal d'audit                           | Actions sensibles (membres, rôles, validations, suppressions, exports) enregistrées avec auteur et date                                                                                                                           | tests d'intégration                                                                                                                            |
| Secrets hors du code                      | Variables d'environnement validées au démarrage ; `.env*` ignorés par Git et par le contexte Docker ; secrets de build via BuildKit, jamais copiés dans les images                                                                | revue                                                                                                                                          |
| Surface exposée minimale                  | Seul Caddy publie des ports ; documentation OpenAPI désactivée en production ; métriques protégées par jeton et bloquées par Caddy                                                                                                | `infra/smoke-test.sh` (CI)                                                                                                                     |
| Chiffrement en transit                    | HTTPS obligatoire (Caddy, certificat automatique), HSTS                                                                                                                                                                           | `infra/smoke-test.sh`                                                                                                                          |
| Sauvegardes                               | `pg_dump` quotidien vérifié, empreinte SHA-256, rotation ; restauration testée ([déploiement](deploiement.md#restauration-procédure-testée))                                                                                      | procédure exécutée au Sprint 9                                                                                                                 |

## Dépendances

`pnpm audit --prod` : **aucune vulnérabilité connue** dans les dépendances livrées en production (vérifié le 2026-12-01).

Corrigé au Sprint 9 : `nodemailer` (passage en v10), et par `overrides` dans `pnpm-workspace.yaml` : `deepmerge-ts` et `effect` (dépendances de Prisma), `uuid` (dépendance d'ExcelJS).

**Risques acceptés** — avis restants, tous dans des outils de développement absents des images de production :

| Paquet                                 | Origine                                 | Pourquoi c'est acceptable                                             | Action                                            |
| -------------------------------------- | --------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------- |
| `tinypool`, `vitest`, `@vitest/mocker` | lanceur de tests                        | Ne s'exécute que sur les postes et en CI, sur du code du dépôt        | Passage à Vitest 4 (changements de configuration) |
| `glob`, `minimatch`                    | `@nestjs/cli`                           | Outil de build, motifs fournis par le dépôt                           | Suivre la prochaine version de `@nestjs/cli`      |
| `file-type`                            | `@swc/cli` (téléchargement de binaires) | Outil de build                                                        | Idem                                              |
| `esbuild`                              | `tsup` (build de `contracts`)           | Seul le serveur de développement d'esbuild est concerné ; non utilisé | Mise à jour de `tsup`                             |

## Points encore ouverts

- **Export et suppression des données d'une organisation**, politique de conservation (§9, loi 09-08) : proposés pour le Sprint 10.
- **Double authentification** : non demandée par le MVP ; recommandée pour les rôles Propriétaire et Administrateur après le lancement.
- **CSP** : `script-src` et `style-src` autorisent `'unsafe-inline'` (scripts d'hydratation de Next.js). Passer à des _nonces_ imposerait le rendu dynamique de toutes les pages ; à réévaluer.
- **Test d'intrusion externe** avant l'ouverture à de vrais clients.
- **Hébergement, CNDP et transferts de données** : décision D3 ([déploiement](deploiement.md#hébergement-et-loi-09-08)).

## Signaler une vulnérabilité

Pendant la phase pilote, écrire à l'équipe projet (adresse à définir avec l'hébergement) ; ne pas ouvrir de ticket public.
