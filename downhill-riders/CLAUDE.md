# DOWNHILL RIDERS : consignes pour Claude Code

Jeu de VTT de descente, solo, Unreal Engine 5.8, PC puis mobile. Lire `GDD.md` et `ARCHITECTURE.md` avant de coder. Répondre en français ; code et commentaires en anglais.

## Méthode
- Un seul sprint à la fois, dans l'ordre de `ROADMAP.md`. Attendre la validation de l'utilisateur avant le suivant.
- Pour chaque sprint : inspecter, annoncer le plan et les fichiers, coder, compiler, tester, corriger, donner les essais manuels, documenter.
- Point Git après chaque étape validée.

## Honnêteté
- Ne jamais annoncer une compilation ou un test réussi sans en avoir lu la sortie.
- Ne jamais prétendre avoir utilisé l'éditeur Unreal ou importé un asset si ce n'est pas le cas.
- Pas de code provisoire présenté comme terminé. Traiter les avertissements d'Unreal.
- La vidéo `1000107520.mp4` n'a pas été analysée tant que le GDD le dit.

## Code
- `BikeSim` n'inclut aucun en-tête Unreal et travaille en mètres, secondes, radians.
- Valeurs de jeu dans `UBikeTuningData`, jamais en dur.
- Le joueur contrôle réellement le vélo : aucune trajectoire prédéfinie.
- Mouvement -> événements -> score, audio, interface, caméra. Jamais l'inverse.
- Pas de plugin tiers sans accord.

## Assets
- Noms : préfixes de `ASSET_LIST.md`. Fichiers binaires Unreal dans Git LFS.
- Les vidéos Higgsfield sont des références, pas des animations de jeu.
- Demander avant toute génération Higgsfield coûteuse.
- Ne rien reprendre de STEEP.
