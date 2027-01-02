# Game design

## What we took from the reference

The supplied clip (93 s) shows an anime-styled descent just after rain. We kept the mood and built every asset from scratch:

- saturated blue sky, combed cirrus, towering cumulus
- near-mirror puddles broken by dry asphalt
- mountain on the left, sea on the right
- a low chase camera that banks hard into bends
- heavy wide lettering, with short callouts for each move

The rider, board, car, signs, logo, music and sounds are original. Nothing was extracted from the clip or from the other games in the screenshots.

## Loop

Start → tuck for speed → slide the tight bends → dodge or hop obstacles → trick off ramps → bank the combo → finish → score → again.

## Course

One circuit of 2,565 m with 21 segments after the start straight, dropping about 125 m. A clean run takes 100 to 115 s. It has 6 ramps, 7 cars, and 19 groups of cones, barriers and rocks. Every obstacle group leaves a gap; ramps sit right after a place to build speed.

## Handling

- Gravity does the work; tucking raises top speed from about 72 to 95 km/h.
- The board follows 70 % of a bend by itself. The rest pushes you outward and is yours to correct.
- Sliding turns 75 % harder but costs speed, so the skill is how late you start and how soon you let go.
- Cones cost speed and the combo. Rocks, barriers, cars and hard rail hits cause a bail, with a short invulnerable restart. Five bails end the run.

## Scoring

All values live in `src/game/GameConfig.ts`.

| Move | Points |
| --- | --- |
| Slide | 150 per second held, capped at 2.5 s |
| Ollie | 100 |
| Kickflip / heelflip | 250 |
| 360 | 350 |
| Backflip | 600 |
| Landing a trick | +50 |
| Big air (1.25 s or more) | +150 |
| Over cones, barrier or rock | 200 |
| Car hop | 500 |
| Close call with a car | 100 |
| Finish | 1,000 + 40 per second under 2:10 |

- Each *different* move raises the multiplier by one, up to ×5. Repeating the last move pays half each time and does not raise it.
- Nothing is paid until you land. Landing mid-trick pays nothing.
- The combo timer stops while you are airborne or sliding.
