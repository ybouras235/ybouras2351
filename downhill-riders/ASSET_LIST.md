# Assets et production Higgsfield

Statuts : **Généré** (référence 2D ou vidéo), **À produire**. Aucun asset n'est encore importé dans Unreal, et aucun modèle 3D n'existe.

## 1. Références générées

Tous les fichiers sont dans `docs/concept/`. Images en 2K, 16:9. Les références 1 et 2 sont vos images recadrées.

| Nom | Usage | Identifiant Higgsfield |
|---|---|---|
| `CH_Rider_Turnaround.jpg` | Modélisation du pilote | `15e16559-b497-40c1-baa3-f6e2a324135f` |
| `BK_Downhill_Sheet.jpg` | Modélisation du vélo | `854d4fe1-0a3c-4147-899e-046930afac31` |
| `ENV_Z1_Summit.jpg` | Zone 1, lumière et décor | `d0db09f7-343d-4f75-a1a6-c30a9f5a71d4` |
| `ENV_Z2_Forest.jpg` | Zone 2 | `a5c0fed3-8142-49ab-8d91-d69dde8b7167` |
| `ENV_Z3_Canyon.jpg` | Zone 3 et arrivée | `03fa4248-7ffa-4f5e-8f0c-44731e9208a0` |
| `UI_HUD_Mockup.jpg` | Interface et cadrage de caméra (4 repères dessinés au lieu de 5) | `b2218b44-fd05-4170-80b9-5b355d00d2af` |
| `CIN_Teaser_v1.mp4` | Présentation cinématique, 15 s, 720p | `e07f21c5-72a2-4228-9239-593f6da1e95c` |

**Défauts connus de `CIN_Teaser_v1` :** faux lettrages sur les bannières de l'arrivée, et pilote qui saute dos à l'arche. À corriger avant toute diffusion publique.

Le prompt complet de chaque image est conservé dans votre historique Higgsfield sous son identifiant.

**Utiliser ces fichiers dans Unreal :** les images servent de modèle visuel, hors du dossier `Content`. Pour le menu, convertir la vidéo en MP4 H.264, la placer dans `Content/Movies`, puis la lire avec Media Player.

## 2. Modèles 3D à produire

| Asset | Nom Unreal | Méthode recommandée | Triangles PC / mobile | Sprint |
|---|---|---|---|---|
| Pilote | `SK_Rider` | Image vers 3D depuis les 4 vues, retopologie Blender, squelette UE5 | 45 000 / 12 000 | 1 |
| Vélo | `SK_Bike` | **Modélisation Blender** : roues, fourche, guidon, pédalier et amortisseur doivent être séparés | 35 000 / 10 000 | 1 |
| Terrain | `L_Ridge` | Landscape Unreal, piste sculptée sur spline | n/a | 4 |
| Sapins (3) | `SM_Pine_A..C` | Bibliothèque sous licence (Fab) | LOD requis | 4 |
| Rochers (6) | `SM_Rock_A..F` | Bibliothèque sous licence (Fab) | LOD requis | 4 |
| Tremplin, passerelle, départ | `SM_Ramp`, `SM_Bridge`, `SM_StartRamp` | Blender, pièces modulaires | 5 000 chacun | 4 |
| Fanions, arche, télésiège, chalets | `SM_*` | Blender ou bibliothèque | 1 000 à 8 000 | 4 |

La génération 3D donne souvent un seul bloc à la géométrie irrégulière. C'est acceptable pour un pilote retravaillé, pas pour un vélo mécanique.

**Import :** FBX depuis Blender, échelle 1 unité = 1 cm, axe Z vers le haut. Vérifier échelle, normales, collisions et LOD avant validation. Textures en PNG : couleur en sRGB, rugosité et normales sans sRGB.

## 3. Animations à produire

Sprint 1 : attente, pédalage, position neutre, virage gauche et droite. Sprint 2 : charge, saut, tangage avant et arrière, réception. Sprint 7 : départ, victoire. La chute utilise un ragdoll.

Mains et pieds suivent le vélo par cinématique inverse ; les animations n'apportent que la posture.

## 4. Effets et sons

| Type | Éléments | Sprint |
|---|---|---|
| Niagara | `NS_DustRoll`, `NS_DirtSkid`, `NS_LandBurst`, `NS_SpeedLines`, `NS_Pollen` | 7 |
| Sons | Roue libre, pneus par surface, vent, freins, réception, chute, interface | 6 |
| Musique | Menu, course en 3 couches d'intensité | 6 |

## 5. Prochains prompts Higgsfield

À lancer après validation de la direction visuelle.

**`CH_Rider_Variants`** : variations de tenue. 16:9, 2K, PNG. Référence : `CH_Rider_Turnaround`.
> The same downhill racer from the reference shown full-body in four outfits side by side: original red and black, forest green and sand, deep blue and white, all black with acid yellow accents. Identical body, pose, helmet shape and proportions. Semi-realistic AAA game render, light grey seamless background. No text, no logos, no bicycle.

**`FX_Dust_Reference`** : référence pour Niagara. 16:9, 2K, PNG.
> Visual effects reference sheet, four isolated dirt effects on plain mid-grey background: light rolling dust behind a tire, heavy dirt spray arc from a skidding rear tire, circular dust burst on landing, small flying gravel. Realistic, side view. No bicycle, no people, no text.

**`CIN_MenuLoop`** : fond du menu. 16:9, 1080p, 10 s, MP4. Référence : `ENV_Z1_Summit` comme première et dernière image.
> Static locked camera on the alpine summit start at dawn. Mist drifts slowly through the valley, pennant flags flutter, a chairlift moves far away. No people, no camera movement, no text, no logos.

## 6. Licences

- Noter la source et la licence de chaque asset externe avant import.
- Vérifier les droits commerciaux de votre formule Higgsfield avant toute vente.
- L'image STEEP n'a servi à aucune génération et n'est pas dans ce dépôt.
