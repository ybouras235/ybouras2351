# ADR 0004 — Authentification maison par sessions serveur

**Statut :** accepté (Sprint 0, décision D5) · **Implémenté au Sprint 1**

## Contexte

Il faut gérer des utilisateurs appartenant à plusieurs organisations, avec un rôle par organisation, et garder les données personnelles au même endroit que les données financières (loi 09-08).

## Décision

- Mots de passe hachés avec **argon2id**.
- **Sessions serveur** stockées en base (`Session`, jeton haché), révocables, dans un cookie `httpOnly; Secure; SameSite=Lax` signé avec `SESSION_SECRET`.
- Protection CSRF par vérification de l'origine et d'un en-tête personnalisé sur les requêtes qui modifient des données.
- Jetons de vérification d'email, de réinitialisation et d'invitation : aléatoires, stockés **hachés**, à usage unique, avec expiration.
- Limitation de débit dédiée (stockage Redis) sur la connexion, la réinitialisation et les invitations. Messages neutres pour ne pas permettre l'énumération de comptes.

## Conséquences

- Aucun fournisseur d'identité tiers ni transfert de données hors de l'hébergement choisi.
- L'authentification unique (SSO) et la double authentification (2FA) restent possibles plus tard (post-MVP).
