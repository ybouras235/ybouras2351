import {
  CanvasTexture, ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RedFormat,
  RepeatWrapping, RGBAFormat, SRGBColorSpace, type Texture,
} from 'three';
import { clamp, fbm, lerp, noise2, rng, smoothstep } from '../math';
import { track } from '../environment/Track';

const once = <T,>(fn: () => T) => { let v: T | undefined; return () => (v ??= fn()); };

/** Tileable noise: R broad, G medium, B fine grain, A streaky (stretched along v). */
export const noiseTexture = once((): Texture => {
  const N = 256, px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    px[i] = fbm(u * 4, v * 4, 4, 4) * 255;
    px[i + 1] = fbm(u * 16 + 0.5, v * 16, 3, 16) * 255;
    px[i + 2] = noise2(u * 128, v * 128, 128) * 255;
    px[i + 3] = fbmStreak(u, v) * 255;
  }
  const t = new DataTexture(px, N, N, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
});
/** Anisotropic tileable noise: 32 cells across, 4 along. */
function fbmStreak(u: number, v: number) {
  const layer = (cx: number, cy: number) => {
    const x = u * cx, y = v * cy, xi = Math.floor(x), yi = Math.floor(y);
    const f = (a: number, b: number) => noise2(((a % cx) + cx) % cx + 0.0001, ((b % cy) + cy) % cy + 100 * cx, 0);
    const s = (t: number) => t * t * (3 - 2 * t), tx = s(x - xi), ty = s(y - yi);
    return lerp(lerp(f(xi, yi), f(xi + 1, yi), tx), lerp(f(xi, yi + 1), f(xi + 1, yi + 1), tx), ty);
  };
  return layer(16, 2) * 0.5 + layer(32, 4) * 0.3 + layer(64, 8) * 0.2;
}

/** Puddle mask across the road (x: d -6..6) and along it (y: 1 m per texel). */
export const wetTexture = once((): Texture => {
  const W = 32, H = track.n, px = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    px[y * W + x] = track.wetness(track.start + y, ((x + 0.5) / W) * 12 - 6) * 255;
  }
  const t = new DataTexture(px, W, H, RedFormat);
  t.unpackAlignment = 1;
  t.magFilter = t.minFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
});

/** Three-tone ramp for cel shading. */
export const toonRamp = once((): Texture => {
  const t = new DataTexture(new Uint8Array([70, 175, 255]), 3, 1, RedFormat);
  t.unpackAlignment = 1;
  t.magFilter = t.minFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
});

/** One brush-dab cluster of leaves; its centre is opaque so solid parts can share the material. */
export const leafTexture = once((): Texture => {
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!, r = rng(5);
  // White RGB everywhere so mip-mapping never bleeds a dark fringe into the edges.
  g.fillStyle = 'rgba(255,255,255,0.004)'; g.fillRect(0, 0, N, N);
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(N / 2, N / 2, N * 0.24, 0, 7); g.fill();
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283, d = N * (0.14 + 0.25 * Math.sqrt(r()));
    g.save();
    g.translate(N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d);
    g.rotate(a + (r() - 0.5) * 1.6);
    g.beginPath(); g.ellipse(0, 0, N * (0.06 + r() * 0.05), N * (0.028 + r() * 0.02), 0, 0, 7); g.fill();
    g.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
});

export const SKY = { azSpan: Math.PI, elMin: -0.07, elMax: 0.95 };

/**
 * Painted cumulus and far ridgelines, as an azimuth/elevation strip covering
 * 180 degrees (it repeats once behind you). Clouds are piles of spheres
 * rasterised into a depth buffer, then lit in three flat tones.
 */
export const cloudTexture = once((): Texture => {
  const W = 4096, H = 1024;
  const z = new Float32Array(W * H).fill(-1);
  const nx = new Int8Array(W * H), ny = new Int8Array(W * H), shade = new Uint8Array(W * H);
  const r = rng(11);
  const yOf = (el: number) => H - ((el - SKY.elMin) / (SKY.elMax - SKY.elMin)) * H;

  const puff = (cx: number, cy: number, cz: number, rad: number, bottom: number) => {
    const x0 = Math.floor(cx - rad), x1 = Math.ceil(cx + rad);
    const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(H - 1, Math.ceil(cy + rad));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rad, dy = (y - cy) / rad;
      const q = dx * dx + dy * dy;
      if (q >= 1) continue;
      const dz = Math.sqrt(1 - q), depth = cz + dz * rad;
      const i = y * W + (((x % W) + W) % W);
      if (depth <= z[i]) continue;
      z[i] = depth;
      nx[i] = dx * 127; ny[i] = -dy * 127;
      shade[i] = clamp((bottom - y) / 130, 0, 1) * 255;
    }
  };
  /** A lump, then smaller lumps budding around its upper rim: the cauliflower edge of a cumulus. */
  const bud = (cx: number, cy: number, cz: number, rad: number, depth: number, bottom: number) => {
    puff(cx, cy, cz, rad, bottom);
    if (depth === 0 || rad < 5) return;
    const n = 6 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.02 + 0.96 * r()), k = 0.62 + r() * 0.38;
      bud(cx + Math.cos(a) * rad * k, cy + Math.sin(a) * rad * k * 0.95, cz + rad * (0.1 + r() * 0.5), rad * (0.3 + r() * 0.24), depth - 1, bottom);
    }
  };
  const tower = (x: number, base: number, w: number, h: number) => {
    const n = Math.round(8 + h / 22 + w / 30);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const spread = w * (1 - t ** 1.4 * 0.82);
      const rad = lerp(w * 0.27, w * 0.17, t) * (0.8 + r() * 0.45);
      bud(x + (r() * 2 - 1) * spread * 0.6, base - t * h * (0.85 + r() * 0.15) - rad * 0.2, (1 - t) * 50 + r() * 30, rad, 2, base);
    }
  };
  const horizon = yOf(0.035);
  // Low continuous bank, then the thunderheads, then scattered fair-weather puffs.
  for (let x = 0; x < W; x += 105) tower(x + r() * 70, horizon + 14, 75 + r() * 65, 26 + r() * 75);
  for (const [x, w, h] of [[260, 300, 320], [800, 200, 190], [1230, 340, 400], [1700, 180, 150], [2080, 310, 330], [2500, 220, 210], [2930, 370, 430], [3380, 190, 170], [3740, 320, 340]]) {
    tower(x, horizon + 10, w, h);
  }
  for (let i = 0; i < 12; i++) {
    const s = 9 + r() * 20, x = r() * W, y = yOf(0.42 + r() * 0.34);
    for (let j = 0; j < 4; j++) bud(x + (j - 1.5) * s * 1.1, y + r() * 5, 0, s * (0.5 + r() * 0.5), 1, y + s);
  }

  const img = new ImageData(W, H), px = img.data;
  const L = [-0.5, 0.72, 0.48];
  const tones = [[118, 158, 214], [176, 205, 240], [228, 240, 252], [255, 255, 255]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (z[i] < 0) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 255; continue; }
    const a = nx[i] / 127, b = ny[i] / 127, c = Math.sqrt(Math.max(0, 1 - a * a - b * b));
    const wob = (noise2(x * 0.06, y * 0.06) - 0.5) * 0.3;
    const lit = (a * L[0] + b * L[1] + c * L[2]) * 0.72 + (shade[i] / 255) * 0.46 + wob;
    const t = smoothstep(0.14, 0.24, lit) + smoothstep(0.38, 0.47, lit) + smoothstep(0.6, 0.7, lit);
    const k = Math.min(2, Math.floor(t)), f = t - k;
    for (let n = 0; n < 3; n++) px[i * 4 + n] = lerp(tones[k][n], tones[k + 1][n], f);
    px[i * 4 + 3] = 255;
  }
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.putImageData(img, 0, 0);

  // Aerial haze eats the cloud bases.
  const haze = g.createLinearGradient(0, yOf(0.2), 0, yOf(0.0));
  haze.addColorStop(0, 'rgba(178,217,244,0)'); haze.addColorStop(1, 'rgba(178,217,244,0.9)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = haze; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';

  // Ridgelines across the bay, far to near.
  const ridges: [number, number, string, string][] = [
    [0.05, 0.05, '#a3cbe9', '#b9dcf2'], [0.034, 0.034, '#79b0d6', '#a2d0ea'], [0.018, 0.026, '#5197b4', '#8cc6df'],
  ];
  ridges.forEach(([lift, amp, top, bottom], k) => {
    const grad = g.createLinearGradient(0, yOf(lift + amp), 0, yOf(-0.02));
    grad.addColorStop(0, top); grad.addColorStop(1, bottom);
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 3) {
      const u = x / W;
      const ridge = fbm(u * 12 + 9, k * 7.7, 5, 0), wrapFade = smoothstep(0, 0.05, u) * (1 - smoothstep(0.95, 1, u));
      g.lineTo(x, yOf(lift - 0.02 + amp * 1.9 * (lerp(0.45, ridge, wrapFade) - 0.28)));
    }
    g.lineTo(W, H); g.fill();
  });

  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping; t.wrapT = ClampToEdgeWrapping;
  t.minFilter = LinearFilter; t.generateMipmaps = false;
  return t;
});
