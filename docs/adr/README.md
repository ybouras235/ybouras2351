# Architecture Decision Records

Chaque décision structurante fait l'objet d'un court document : contexte, décision, conséquences.
Un ADR accepté n'est pas modifié ; s'il est remplacé, un nouvel ADR le rend obsolète.

| #                                                  | Décision                                                       | Statut                          |
| -------------------------------------------------- | -------------------------------------------------------------- | ------------------------------- |
| [0001](0001-monolithe-modulaire.md)                | Monolithe modulaire en monorepo pnpm                           | Accepté                         |
| [0002](0002-montants-decimaux.md)                  | Montants en précision décimale, jamais en flottant             | Accepté                         |
| [0003](0003-isolation-multi-tenant.md)             | Isolation des organisations sans RLS au MVP                    | Accepté, implémenté au Sprint 1 |
| [0004](0004-authentification-sessions.md)          | Authentification maison par sessions serveur                   | Accepté, implémenté au Sprint 1 |
| [0005](0005-stockage-objet-differe.md)             | Stockage objet S3 reporté au sprint des pièces jointes         | Accepté                         |
| [0006](0006-versions-des-dependances.md)           | Majeures de dépendances éprouvées pour le socle                | Accepté                         |
| [0007](0007-relais-api-meme-origine.md)            | Relais API de même origine plutôt que rewrite Next.js          | Accepté                         |
| [0008](0008-import-synchrone-borne.md)             | Import de transactions synchrone et borné                      | Proposé                         |
| [0009](0009-pdf-chromium.md)                       | Rapports PDF rendus par Chromium (HTML → PDF)                  | Proposé                         |
| [0010](0010-notifications-et-taches-planifiees.md) | Notifications rendues à la lecture, alertes planifiées         | Proposé                         |
| [0011](0011-suppression-des-organisations.md)      | Suppression d'organisation : délai de grâce et purge contrôlée | Proposé                         |
