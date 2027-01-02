# Architecture technique

## Décisions

| Sujet | Choix | Raison |
|---|---|---|
| Moteur | **Unreal Engine 5.8, dernier correctif (5.8.4 repéré)** | La 5.9 vient de sortir ; la 5.8 a déjà reçu quatre correctifs. Version figée pour tout le prototype. |
| Déplacement | Composant C++ maison, pas à pas fixe | Chaos Vehicles vise les véhicules à roues multiples ; un deux-roues y demande de contourner l'équilibre. Le composant Character ne gère ni inclinaison ni glisse. |
| Physique pure | Bibliothèque C++ **sans dépendance à Unreal** | Compilable et testable automatiquement hors de l'éditeur, y compris dans cet environnement. |
| Chaos | Collisions, requêtes de sol, ragdoll de chute | C'est son point fort, sans lui confier la conduite. |
| C++ / Blueprints | C++ pour les règles, Blueprints pour assembler et régler | Le C++ se relit et se compare dans Git. |
| Interface | UMG, pilotée par événements | Pas de lecture à chaque image. |
| Plugins | Enhanced Input, Niagara | Livrés avec le moteur. Aucun plugin tiers. |

## Modules

```
Source/
  BikeSim/           Physique pure : état + commandes + sol -> nouvel état
  DownhillRiders/
    Player/          ABikePawn, ABikePlayerController, entrées
    Movement/        UBikeMovementComponent (relie BikeSim au monde)
    Camera/          UChaseCameraComponent
    Track/           ATrackSpline, ACheckpoint, AFinishLine, AHazard
    Race/            ARaceGameMode, URaceStateComponent, UScoreComponent
    UI/              UHudWidget et écrans
    Audio/           URideAudioComponent
    Save/            UBestRunSave
    Config/          UBikeTuningData, réglages par plateforme
  DownhillRidersTests/
```

## Flux d'une image

```
Enhanced Input -> FBikeInput
                     |
UBikeMovementComponent : 2 tests de sol (roues avant et arrière)
                     |
        BikeSim::Step  (120 Hz fixe, 8 sous-pas max)
                     |
   déplacement avec balayage de collision -> choc éventuel
                     |
 événements : OnLanded, OnCrashed, OnSkid, OnSpeedChanged
        |           |          |          |
      Score      Course      VFX/Audio   Caméra/HUD
```

Le score, l'audio, l'interface et la caméra **écoutent** le mouvement ; le mouvement n'en connaît aucun.

## Règles

- Tous les réglages de conduite sont dans `UBikeTuningData`. Aucune valeur de jeu en dur.
- `BikeSim` utilise mètres, secondes et radians ; la conversion en centimètres se fait à un seul endroit, le composant de mouvement.
- Le suivi de piste mesure la progression. **Il ne déplace jamais le joueur.**
- Une chute remplace le pilote animé par un ragdoll, puis restaure l'état du checkpoint.

## PC et mobile

| | PC | Mobile |
|---|---|---|
| Objectif | 1080p, 60 i/s | 30 i/s stables, 60 visées sur haut de gamme |
| Éclairage | Lumen selon profil | Éclairage précalculé |
| Géométrie | Nanite selon profil | LOD classiques |
| Entrées | Clavier, manette | Joystick et boutons |

Chaque maillage a donc des LOD et chaque matériau une version mobile **dès l'import**. La simulation est identique partout.

## Tests

| Niveau | Où | Quoi |
|---|---|---|
| `BikeSim` | Sans Unreal | Vitesse limite, distance de freinage, seuils de réception, résultat identique à 30 et 144 i/s |
| Automation Unreal | Votre PC | Checkpoints, score, sauvegarde |
| Manuel | Votre PC | Sensations, caméra, lisibilité |

## Extensions prévues

Nouvelle piste : un niveau et une fiche de données. Nouveau pilote ou vélo : une fiche de données. Classement : remplacer la sauvegarde locale derrière la même interface.
