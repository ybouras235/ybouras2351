# DOWNHILL RIDERS : Game Design Document

Version 0.1, à valider. Prototype jouable, solo, PC d'abord, mobile ensuite.

## 1. Sources et hypothèse

| Source | État | Ce qu'on en tire |
|---|---|---|
| Vidéo `1000107520.mp4` | **Non reçue, non analysée** | Rien. Aucune mécanique de ce document n'en provient. |
| Image « virage VTT » | Reçue | Sport, piste terre et rochers, fanions, télésiège, poussière |
| Image « personnage » | Reçue | Tenue rouge et noire, lunettes turquoise, sac noir |
| Image « STEEP » | Reçue | Sensation de vitesse et de vide. Jeu d'Ubisoft : ambiance seulement, aucun élément repris |

**Hypothèse de travail : le sport est le VTT de descente.** Elle repose sur l'image du virage et sur le nom du jeu. L'image STEEP montre du wingsuit : si la vidéo porte sur ce sport, les sections 3 à 5 sont à réécrire.

## 2. Vision

Une descente d'environ 90 secondes que l'on recommence pour gagner une demi-seconde. Le joueur doit sentir trois choses : la pente qui l'entraîne, le pneu qui accroche ou décroche, et le soulagement d'une réception réussie.

**Principe de réalisme :** arcade crédible. Le vélo obéit tout de suite, mais la vitesse, la pente et l'adhérence ont toujours des conséquences.

## 3. Boucle de jeu

1. **Seconde par seconde :** lire la piste, choisir la ligne, doser le frein, charger puis sauter.
2. **Par manche (env. 90 s) :** départ, 5 checkpoints, arrivée, résultats.
3. **Entre les manches :** comparer au meilleur temps, recommencer en moins de 2 secondes.

## 4. Mécaniques

| Action | Comportement |
|---|---|
| Pédaler | Accélère fortement à basse vitesse, n'apporte presque plus rien au-delà de 40 km/h |
| Freiner | Ralentit ; freiner en braquant fait glisser l'arrière |
| Tourner | Le vélo s'incline ; l'angle maximal dépend de la vitesse et de l'adhérence |
| Virage relevé | Donne plus d'adhérence et se prend donc plus vite |
| Sauter | Maintenir charge la suspension (0,5 s max), relâcher saute ; plus haut sur une lèvre de tremplin |
| En l'air | Contrôle du tangage et légère correction latérale, sans demi-tour |
| Réception | Jugée sur l'angle entre vélo et pente : propre, lourde (perte de vitesse) ou chute |
| Chute | Retour au dernier checkpoint après 1,5 s, le chrono continue |

### Réglages de départ

Valeurs à ajuster en jeu au Sprint 2, pas des résultats de test.

| Paramètre | Valeur | Unité |
|---|---|---|
| Vitesse maximale | 75 | km/h |
| Accélération au pédalage | 4,0 | m/s² |
| Freinage | 9,0 | m/s² |
| Résistance au roulement | 0,25 | m/s² |
| Traînée de l'air | 0,007 | 1/m |
| Gravité | 12,0 | m/s² (renforcée pour raccourcir les sauts) |
| Adhérence terre / roche / bois / herbe | 1,0 / 0,85 / 0,75 / 0,6 | coefficient |
| Inclinaison maximale | 48 | degrés |
| Impulsion de saut maximale | 4,5 | m/s |
| Contrôle aérien (tangage) | 110 | degrés/s |
| Réception propre / chute | < 15 / > 40 | degrés d'écart |
| Choc frontal provoquant une chute | > 7 | m/s perpendiculaires à l'obstacle |

## 5. Première piste : « La Crête »

Environ 1 250 m de piste et 220 m de dénivelé, soit 50 km/h de moyenne pour 90 s.

| Zone | Longueur | Lumière | Rôle | Obstacles |
|---|---|---|---|---|
| 1. Le Sommet | 300 m | Aube froide | Apprendre vitesse et direction | Pierres isolées, petites bosses |
| 2. La Forêt | 500 m | Rayons de soleil | Maîtriser freinage et virages relevés | Racines, pierrier, arbres, tremplin bois |
| 3. Le Canyon | 450 m | Fin de journée | Récompenser la vitesse | Passerelle, grand saut, vide |

La lumière change par zone, sans cycle jour-nuit dynamique.

## 6. Score, victoire, défaite

- **Le temps est le résultat principal.** Le score récompense le style.
- Temps en l'air : 100 points par seconde. Réception propre : 150. Frôlement d'obstacle : 50. Checkpoint : 200.
- Les actions de style enchaînées en moins de 3 s multiplient les points, jusqu'à x4. Une chute remet à x1.
- **Victoire :** franchir l'arrivée. Médailles bronze 2:00, argent 1:45, or 1:32 (à recaler après essais).
- **Défaite :** 5 chutes dans une manche, ou 3:00 dépassées.

## 7. Caméra

Troisième personne. Distance de 3,2 m à l'arrêt à 4,6 m à vitesse maximale ; champ de vision de 75° à 98°. Regard anticipé dans le virage. L'horizon ne suit que 20 % de l'inclinaison du vélo. Vibration réservée aux réceptions lourdes, aux pierriers et aux chutes, réglable jusqu'à zéro.

## 8. Commandes

| Action | Clavier | Manette | Tactile |
|---|---|---|---|
| Tourner | Q/D ou A/D, flèches | Stick gauche | Joystick virtuel |
| Pédaler | Z ou W | Gâchette droite | Automatique, désactivable |
| Freiner | S | Gâchette gauche | Bouton |
| Charger / sauter | Espace | A / Croix | Bouton |
| Tangage en l'air | Z/S ou W/S | Stick gauche | Joystick |
| Recommencer | R | Y / Triangle | Menu pause |
| Pause | Échap | Menu | Bouton |

## 9. Interface

Chrono et écart en haut à gauche, score en haut à droite, vitesse en bas à droite, progression verticale à gauche. Texte blanc cassé, un seul accent jaune acide repris du vélo. Maquette : `docs/concept/UI_HUD_Mockup.jpg`.

Écrans : menu principal, réglages, jeu, pause, résultats.

## 10. Direction visuelle

- **Rouge :** réservé au pilote, à la fourche et à l'arrivée, pour que l'œil les trouve.
- **Jaune acide :** vélo et informations à l'écran.
- **Décor :** ocres, verts sapin, gris roche, neige ; jamais aussi saturé que le pilote.
- **Casque intégral** à la place du casque ouvert de votre image : c'est la norme en descente, et aucun visage n'est à animer. Le choix reste ouvert.
- Poussière et débris réagissent à la glisse : c'est aussi une information d'adhérence.

## 11. Hors du prototype

Multijoueur, classement en ligne, personnalisation, figures complexes, météo, autres pistes. L'architecture les permet, mais rien n'est développé pour eux.
