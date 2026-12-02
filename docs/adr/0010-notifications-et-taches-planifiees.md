# ADR 0010 — Notifications rendues à la lecture et alertes par tâche planifiée

- **Statut :** proposé (à valider avec le rapport du Sprint 10)
- **Date :** 2026-12-02

## Contexte

Le MVP exige des notifications dans l'application et par email (CDC §4.18) : factures en retard ou bientôt dues, dépassements budgétaires, trésorerie faible, activité importante du compte. L'application est en trois langues, et un utilisateur peut appartenir à plusieurs organisations.

## Décision

- **Une table `notifications`** par destinataire : type, paramètres structurés (JSON), lien interne, date de lecture. **Le texte n'est pas stocké** : il est rendu dans la langue du lecteur (frontend avec next-intl, emails côté serveur). Changer de langue traduit aussi les notifications passées.
- **Déduplication** par `(userId, dedupeKey)` : une même situation (cette facture, ce dépassement sur cette période, la trésorerie faible cette semaine) n'est signalée qu'une fois, même si l'analyse est relancée.
- **Visibilité** calculée à la lecture : notifications personnelles, plus celles des organisations dont l'utilisateur est **encore** membre. Un membre retiré ne voit plus rien de l'organisation, sans suppression à orchestrer.
- **Alertes financières** : tâche quotidienne du worker (BullMQ `upsertJobScheduler`, 07:00 heure du Maroc) qui **réutilise les services des écrans** (balance âgée, budgets, prévision) : une alerte dit exactement ce que montre la page vers laquelle elle renvoie. Destinataires : membres disposant de la permission de lecture correspondante.
- **Événements d'activité** (invitation, arrivée, changement de rôle, retrait, export, suppression) : notifiés après la validation de l'action, sans jamais la faire échouer.
- **Emails** : un seul email récapitulatif par destinataire et par organisation à chaque déclenchement, selon une politique par type (`on`/`off` modifiable par l'utilisateur, `always` pour les événements essentiels, `never` pour l'invitation qui a déjà son email).
- **Fraîcheur** : la cloche interroge le nombre de non-lues toutes les minutes et au retour sur l'onglet. Pas de WebSocket au MVP.

## Conséquences

- Les alertes financières ont jusqu'à 24 h de décalage ; les écrans restent la source en temps réel (et affichent déjà leurs alertes).
- Une facture déjà en retard de plus de 7 jours au premier passage n'est pas signalée (fenêtre de 7 jours) : elle reste visible dans la balance âgée.
- Plusieurs workers peuvent tourner : la planification BullMQ est unique dans Redis.
- Évolutions possibles : temps réel (SSE), notifications push, résumé hebdomadaire.
