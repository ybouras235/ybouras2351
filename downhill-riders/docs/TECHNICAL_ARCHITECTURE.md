# Technical architecture

React 19, TypeScript, Vite, Three.js through React Three Fiber, Drei (performance monitor), Zustand. No physics engine: the game is arcade and the collision shapes are boxes.

## Three layers, one direction

```
devices ─► InputState ─► GameWorld (simulation) ─► scene components (read only)
                              └─ events ─► audio, HUD callouts, particles, camera shake
Zustand store: phase, settings, best score, results. Changes rarely.
```

- **Simulation** (`GameLoop.ts`, `player/*Controller|TrickSystem|Autopilot`, `systems/`) is plain TypeScript with no rendering imports. It runs in Node, which is how the tests ride a whole race in under 0.1 s.
- **Rendering** reads `world` inside `useFrame`. Nothing per-frame goes through React state; the HUD writes text nodes directly.
- Frame order: simulation (−2), camera and sun (−1), components (0), mirror pass + main render (1).

## Road space

The rider, obstacles and cars live in `(s, d, h)`: distance along the road, metres to the right, height above the surface. The rider therefore cannot leave the surface by accident, collisions are 2D box tests, and the camera is always placed above the road, never inside a hill.

`Track.ts` integrates a list of `{length, turn, slope}` segments into a curvature-continuous centreline sampled every metre. Headings stay within ±65° or so, so `z` always decreases, which makes nearest-point lookups a binary search.

## Rendering

| Piece | How |
| --- | --- |
| Sky | Cumulus are sphere piles rasterised once into a 4096×1024 strip; gradient and cirrus are in the shader |
| Puddles | A per-metre wetness map; planar mirror pass about the road plane by the rider, or sky-only on Low. The same map drives splashes |
| Terrain | World-aligned 7 m heightfield in chunks, plus a fine verge ribbon beside the road; both use one world-space shader, so the join is invisible |
| Trees | Leaf cards with the normals of the clump they sit on; instanced per 130 m of road |
| Rider | Procedural parts posed by blending pose tables, with two-bone IK for arms and legs; inverted-hull ink lines |
| Shadows | One directional map that follows the rider |

## Performance controls

Presets are in `render/quality.ts`. Measured cost of a whole frame, all passes included (two or three sample points each):

| Preset | Draw calls | Triangles |
| --- | --- | --- |
| Low | 70–220 | 0.20–0.41 M |
| Medium | 260–350 | 0.63–0.74 M |
| High | 220–350 | 0.93–1.06 M |

Resolution scales down when the frame rate drops. If that is not enough, the preset steps down by itself, until the player picks one in Settings.

## Notes

- `?debug` exposes `window.__DR` for automated tests. Without the flag nothing is attached.
- Saves use one LocalStorage key, `downhill-riders/v1`. If storage is blocked the game still plays.
- Sound and music are synthesised with WebAudio in `AudioManager.ts`. To use recordings, replace the methods there.
