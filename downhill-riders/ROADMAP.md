# Feuille de route

Chaque sprint se termine par une compilation vérifiée, un point Git et **votre validation**.

| Sprint | Contenu | Terminé quand |
|---|---|---|
| 0 Fondation | Vidéo analysée, Unreal installé, projet vide, Git LFS | Le projet vide compile et s'ouvre sur votre PC |
| 1 Personnage | Pilote et vélo, squelette, entrées | Le vélo roule au clavier et à la manette |
| 2 Physique | `BikeSim`, glisse, sauts, collisions | Tests verts et conduite validée par vous sur piste grise |
| 3 Caméra | Suivi, champ de vision, vibrations | Une descente entière sans gêne ni perte de vue |
| 4 Décor | Terrain, 3 zones, matériaux, lumière | La piste se parcourt du départ à l'arrivée |
| 5 Règles | Checkpoints, score, chrono, victoire, défaite | Une partie complète sans intervention |
| 6 Interface et son | Menus, HUD, sons, musique | On joue du lancement aux résultats sans l'éditeur |
| 7 Finition | VFX, animations, cinématique intégrée | Comparaison validée avec le concept art |
| 8 Optimisation | Profilage, LOD, essai mobile | 60 i/s mesurées sur le PC cible, rapport mobile |
| 9 Livraison | Exécutable Windows, captures, vidéo | Installation testée sur une machine sans Unreal |

Le Sprint 2 est le point de décision : si la conduite n'est pas amusante sur une piste grise, on n'investit pas dans le décor.

## État du Sprint 0

- [ ] Vidéo de référence analysée (**non reçue**)
- [x] GDD, architecture, liste des assets, feuille de route rédigés
- [x] Higgsfield connecté et utilisé
- [x] Git disponible ; Git LFS installé ici, pas encore configuré pour le projet
- [ ] Fondation validée par vous
- [ ] Unreal Engine installé et accessible (**absent de l'environnement de développement**)
- [ ] Projet Unreal créé et compilé

## Préparer votre PC

1. Installer Unreal Engine 5.8 par l'Epic Games Launcher, avec le composant Android si le mobile compte tôt.
2. Installer Visual Studio avec « Développement de jeux en C++ » (version exacte : notes de version 5.8).
3. Installer Git, Git LFS et Blender. Prévoir environ 150 Go libres sur SSD.
4. Cloner ce dépôt dans un dossier court, par exemple `C:\Dev\DownhillRiders`.
5. Lancer Claude Code dans ce dossier. C'est ce qui permet de compiler et de lire les erreurs d'Unreal.

Une version iOS demande en plus un Mac et un compte développeur Apple.

## Risques

| Risque | Gravité | Réponse |
|---|---|---|
| La vidéo montre un autre sport | Haute | Aucun code de conduite avant de l'avoir vue, ou votre accord explicite |
| Pas d'Unreal dans l'environnement cloud | Haute | Claude Code sur votre PC ; `BikeSim` testable sans Unreal |
| Conduite peu agréable | Haute | Sprint 2 sur piste grise, réglages modifiables en direct |
| Modèles 3D générés inutilisables tels quels | Moyenne | Nettoyage Blender, ou modèles sous licence |
| Décor trop lourd pour mobile | Moyenne | LOD dès l'import, essai mobile dès le Sprint 4 |
| Ressemblance avec STEEP | Moyenne | Référence d'ambiance seulement : ni logo, ni image, ni personnage |
| Crédits Higgsfield épuisés | Moyenne | Devis avant chaque vidéo, 720p pour les essais |
| Nom « Downhill Riders » déjà pris | À vérifier | Recherche de marque avant toute page publique |
