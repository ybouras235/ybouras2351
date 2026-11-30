# Rapport de fin de Sprint 1 — Authentification et organisations

**Date :** 2026-11-30 · **Branche :** `ccr-acfc0f87-4luha1` · **Périmètre :** CDC §14 Sprint 1 et §4.1, §4.2, §2.2, §9

## Résultat

| Vérification                                                     | Résultat                                                                                                                     |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `pnpm verify` (formatage, lint, types, tests, build : 16 tâches) | ✅ vert                                                                                                                      |
| Tests unitaires et d'intégration                                 | ✅ 213 : api 89 (dont 54 nouveaux d'intégration), contracts 44, money 66, web 14. Suite de l'API exécutée 3 fois sans échec. |
| Tests de bout en bout Playwright (desktop et mobile, mode CI)    | ✅ 37 réussis, 1 ignoré par conception (clavier testé sur desktop)                                                           |
| Accessibilité axe WCAG 2.1 AA                                    | ✅ 0 violation sur 7 écrans (connexion, inscription en arabe, tableau de bord fr/ar, paramètres, membres, audit) × 2 formats |
| Dérive schéma Prisma / migrations                                | ✅ aucune                                                                                                                    |

## Livré

### Backend

- **Comptes** : inscription, connexion, déconnexion, utilisateur courant (`/auth/me`), confirmation de l'email, renvoi du lien, mot de passe oublié et réinitialisation.
- **Sécurité** :
  - argon2id ;
  - sessions serveur révocables, avec empreinte HMAC du jeton et expiration glissante ;
  - cookie `HttpOnly; SameSite=Lax`, qui devient `__Host-…; Secure` en production ;
  - protection CSRF par en-tête et contrôle de l'origine ;
  - limitation de débit stockée dans Redis, renforcée sur les endpoints d'authentification ;
  - aucune énumération de comptes, temps de réponse comparable pour les comptes inconnus ;
  - jetons d'email à usage unique, consommés de façon atomique ;
  - `trust proxy` configurable.
- **Organisations** : création (adresse vérifiée exigée), consultation, paramètres (raison sociale, devise, fuseau, exercice, ICE…), plusieurs organisations par utilisateur.
- **Membres et rôles** : matrice des 6 rôles (`packages/contracts/src/permissions.ts`) appliquée par `PermissionGuard`. Changement de rôle, retrait, départ. Règles : seul un Owner gère les Owners, et il reste toujours au moins un Owner (verrou SQL contre les opérations simultanées).
- **Invitations** : envoi par email (fr/en/ar), aperçu, acceptation (l'adresse doit correspondre), refus, révocation, remplacement de l'invitation précédente, expiration à 7 jours.
- **Isolation** : `OrgAccessGuard` renvoie 404 à un non-membre. Le **test matriciel** parcourt automatiquement toutes les routes ; un test de mutation (garde désactivé) confirme qu'il détecte une faille.
- **Journal d'audit** : 14 types d'action, avec IP, user-agent et identifiant de requête. Ne sont enregistrés que les champs modifiés. **Un trigger PostgreSQL interdit UPDATE et DELETE.** Consultation paginée et filtrable (Owner, Admin, Finance Manager).
- **Emails** : file BullMQ, envoi par le worker (nodemailer), retrait immédiat de Redis après envoi. Testé contre un vrai serveur SMTP.

### Frontend

- Écrans publics : connexion, inscription, mot de passe oublié, réinitialisation, confirmation de l'email, invitation. Les jetons sont lus dans le fragment `#token=` puis retirés de l'URL.
- Création d'organisation (onboarding), sélecteur d'organisation, menu utilisateur, bandeau « email non confirmé ».
- Paramètres : organisation (lecture seule selon le rôle), membres (rôles, retrait avec confirmation, invitations), journal d'audit.
- Validation avec les mêmes schémas Zod que l'API, messages en fr/en/ar, erreurs de l'API traduites à partir de leur code.

## Décisions prises pendant le sprint (à valider)

| #    | Décision                                                                                             | Raison                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| S1-1 | Un compte non confirmé peut se connecter mais **pas créer d'organisation**                           | Inscription fluide, sans laisser une adresse non prouvée créer un espace                                       |
| S1-2 | Accepter une invitation **confirme l'adresse**                                                       | Le lien a été reçu dans cette boîte : la possession est prouvée                                                |
| S1-3 | Lecture du journal d'audit : Owner, Admin, Finance Manager                                           | L'expert-comptable (rôle Accountant) n'y a pas accès ; à ajuster si besoin                                     |
| S1-4 | La devise de base reste modifiable                                                                   | Aucune donnée financière n'existe encore ; **elle sera verrouillée au Sprint 2** dès qu'une transaction existe |
| S1-5 | Relais API de même origine plutôt que `rewrite` ([ADR 0007](../adr/0007-relais-api-meme-origine.md)) | URL de l'API lue à l'exécution : une seule image pour tous les environnements                                  |

## Problèmes trouvés et corrigés

- Tableaux défilants inaccessibles au clavier sur mobile (violation axe `scrollable-region-focusable`).
- Noms en caractères latins mal ordonnés dans l'interface arabe (corrigé avec `<bdi>`).
- `pnpm dev` : l'API et le worker se disputaient le dossier `dist`. Le worker réutilise désormais la compilation de l'API.
- Fichier `dump.rdb` (sauvegarde de mon Redis local de test) commité par erreur au Sprint 0 : retiré et ignoré.

## Limites connues

- **Mailpit n'a pas pu être lancé ici** (Docker Hub : erreur 429). L'envoi a été vérifié contre un serveur SMTP de test, mais le rendu dans Mailpit reste à voir chez vous.
- Emails en texte brut (pas de modèle HTML) : suffisant pour le MVP, à habiller plus tard.
- Pas de double authentification (2FA), de SSO, ni de suppression de compte en libre-service : hors périmètre MVP.
- Notifications dans l'application : prévues avec les alertes (Sprint 7).
- Traductions arabes (interface et emails) à faire relire.

## Prochaine étape : Sprint 2 (comptes financiers et catégories)

Comptes financiers (banque, caisse, carte…), soldes initiaux, catégories système et personnalisées avec leur classement (`pnlClass`), taux de change saisis à la main, verrouillage de la devise de base, et premières clés étrangères composites `(organization_id, id)`.
