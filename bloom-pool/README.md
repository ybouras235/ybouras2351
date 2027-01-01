# Bloom Pool

Interactive 3D flower pool. Open `dist/bloom-pool.html` directly in a browser: it is one offline file.

- Build: `npm install && npm run build`
- Keys: `1`-`4` drop a flower, `T` touch, `L` lift, `S` swirl, `C` clear, `M` sound
- `src/shaders.js` water, stone and petals; `src/flowers.js` flower geometry; `src/water.js` wave simulation; `src/main.js` physics, input, camera

Includes three.js (MIT), Gilda Display and Figtree (SIL OFL 1.1). Flowers, textures and sounds are generated in code.
