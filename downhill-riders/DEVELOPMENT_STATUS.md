# Development status

**Current sprint:** 5 (optimisation and validation). Everything is done except frame-rate measurement on real devices.

| Sprint | State | Evidence |
| --- | --- | --- |
| 0 Foundation | Done | Type check, lint and build are clean; the scene renders |
| 1 3D prototype | Done | Inspected in rendered frames |
| 2 Core gameplay | Done | Simulation tests and browser tests |
| 3 Tricks and scoring | Done | Simulation tests and browser tests |
| 4 UI and mobile | Done | Browser tests with keyboard and emulated multitouch |
| 5 Validation | **Partly** | Race finishes, build and offline install work. 60 / 30 FPS targets **not measured** |

## Test report

Run in headless Chromium with software rendering.

- **Simulation, 24 tests:** track continuity, steering, braking, jump, slide, ramps, rails, collisions, bail and recovery, each trick, no double payment, combo rules, 3-2-1 countdown, complete race.
- **Browser, 5 scenarios on the production build:** every key; pause freezes the clock; restart; a complete race (autopilot, 111 s); best score and settings survive a reload; failing and retrying; steering + sliding + jumping with three fingers; every touch button; no overlapping controls; portrait; manifest; loading offline; no console errors.

## Not verified

- **Frame rate on real hardware.** The test machine has no GPU. Draw-call and triangle counts are in the architecture notes, but they are not frame rates.
- **A physical Android phone.** Touch was tested by emulation in Chromium.
- **How it sounds.** The audio code runs without errors, but nobody has listened to it yet.
- **Safari and Firefox.**
- **The Capacitor APK.** Configuration only.

## Known limitations

- Puddle reflections assume a flat plane near the rider, so distant ones drift slightly on bends.
- Cars do not brake or steer around the rider.
- React Three Fiber logs a `THREE.Clock` deprecation warning. It is harmless and comes from the library.
- `npm audit` reports 4 moderate findings in development dependencies.

## Bugs found and fixed

| Problem | Cause | Fix |
| --- | --- | --- |
| Held keys carried into the next run | Input was not cleared on reset | Cleared in `GameWorld.reset`, with a test |
| Picture squashed on the menu and on Low | `setViewOffset` overwrites the camera's aspect | Offset expressed in units that keep the aspect |
| Backflip possible on flat ground | Animation as short as a normal jump | Lengthened to 1.15 s |
| Results panel covered the rider | Camera centred on the rider | Rider is framed to the right |
| Grass rendered almost black | Normals flipped on back faces | Blades lit like the ground |
| Cars passed through cones | No car-to-cone test | Cars knock them over, with a test |
