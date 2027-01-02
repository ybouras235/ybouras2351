# Downhill Riders

**Ride fast. Slide hard. Master the road.** A cel-shaded 3D downhill skateboarding game for desktop and Android browsers.

![Gameplay](docs/media/gameplay.png)

## Run it

Needs Node 20.19+ or 22.12+.

```bash
cd downhill-riders
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run build` then `npm run preview` | Production build with PWA, served on port 4173 |
| `npm run build:embed` | Same game without the service worker, for Capacitor or sandboxed hosts |
| `npm run check` | Type check, lint, simulation tests, build |
| `npm run test:e2e` | Browser tests against `dist/`; needs Playwright with Chromium |

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | A / D or ← → | Left thumb |
| Tuck (accelerate) | W or ↑ | Push the stick up |
| Brake | S or ↓ | Brake, or pull the stick down |
| Jump | Space | Jump |
| Slide (hold) | Shift | Slide |
| Kickflip, in the air | E | Flip |
| Heelflip | steer left + E | steer left + Flip |
| 360, in the air | Q | Spin |
| Backflip (needs a ramp) | brake + Q | brake + Spin |
| Pause | Esc | Pause button |

Keys go by physical position. On an AZERTY keyboard the letter cluster is ZQSD, and spin is the key labelled A.

Chain *different* moves within 3.6 s to raise the multiplier (up to ×5). Landing mid-trick is a bail, and five bails end the run.

## Test on an Android phone

**Same Wi-Fi, quickest:** run `npm run dev`, then open the "Network" address it prints in Chrome on the phone.

**As an installed app:** service workers need HTTPS, so host `dist/` on any static HTTPS host, or forward a port over USB:

```bash
npm run build && npm run preview
adb reverse tcp:4173 tcp:4173     # then open http://localhost:4173 on the phone
```

In Chrome, choose ⋮ → *Add to Home screen*. It opens full screen, in landscape, and works offline.

**As an APK (prepared, not yet built):** `capacitor.config.json` is in place.

```bash
npm install @capacitor/core @capacitor/android && npm install -D @capacitor/cli
npm run build:embed
npx cap add android && npx cap sync && npx cap open android
```

## More

[Game design](docs/GAME_DESIGN.md) · [Architecture](docs/TECHNICAL_ARCHITECTURE.md) · [Roadmap](docs/DEVELOPMENT_ROADMAP.md) · [Status and test report](DEVELOPMENT_STATUS.md)
