# ADR 0005 — Stockage objet S3 reporté au sprint des pièces jointes

**Statut :** accepté (Sprint 0)

## Contexte

Le plan du Sprint 0 prévoyait MinIO dans Docker Compose. Or MinIO a cessé fin 2025 de publier des images Docker communautaires (le tag prévu n'existe pas). De plus, aucune fonctionnalité du Sprint 0 au Sprint 3 n'utilise de fichiers.

## Décision

- Pas de service de stockage objet dans `docker-compose.yml` pour l'instant.
- Au sprint qui introduit les pièces jointes (Sprint 4), on choisira un service compatible S3 et maintenu pour le développement (ex. SeaweedFS, Garage), derrière une interface `StorageService` utilisant le SDK S3. On choisira en même temps le fournisseur de production, en cohérence avec la décision d'hébergement (D3).

## Conséquences

- Moins de services à lancer en développement d'ici là.
- Les variables `S3_*` seront ajoutées à `.env.example` à ce moment-là.
