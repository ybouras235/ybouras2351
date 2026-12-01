# ADR 0008 — Import de transactions synchrone et borné

- **Statut :** proposé (à valider avec le rapport du Sprint 6)
- **Date :** 2026-12-01

## Contexte

Le cadrage prévoyait de traiter les imports dans le worker BullMQ (CDC §12 : « traitement asynchrone des imports lourds »). Un import passe par plusieurs étapes interactives (association des colonnes, prévisualisation, décisions sur les doublons) : l'utilisateur attend la réponse de chacune avant de continuer. Le stockage objet (S3) n'est pas encore en place (ADR 0005).

## Décision

- L'import est traité **dans l'API, de façon synchrone**, avec des limites : **5 Mo et 5 000 lignes par fichier**. À ce volume, lecture, vérification et création des transactions prennent quelques secondes (une requête SQL groupée par étape).
- Le fichier n'est **pas conservé** : seules ses lignes (texte brut) sont stockées dans `import_rows`, pour la prévisualisation et le rapport. Un import abandonné supprime ses lignes.
- La confirmation est **tout ou rien** (une transaction PostgreSQL), et protégée contre une double confirmation (changement d'état conditionnel).

## Conséquences

- Pas de dépendance au worker ni au stockage objet pour ce sprint ; parcours simple à tester de bout en bout.
- Les relevés plus longs doivent être découpés (message explicite `FILE_TOO_MANY_ROWS`).
- Quand des volumes supérieurs seront nécessaires (intégrations bancaires, post-MVP), la confirmation passera dans un job BullMQ avec suivi d'avancement ; le modèle `ImportBatch` (statuts) le permet sans migration de données.
