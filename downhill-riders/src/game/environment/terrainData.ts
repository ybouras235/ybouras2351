import { clamp, fbm, lerp, smoothstep } from '../math';
import { track } from './Track';

export const CELL = 7;
const MARGIN_LEFT = 380, MARGIN_RIGHT = 360, MARGIN_END = 260;

/** Ground height. Left of the road climbs into the mountain, right of it falls away to the sea at y = 0. */
export function groundHeight(x: number, z: number): number {
  const n = track.nearest(x, z);
  const f = track.frame(n.s);
  const d = n.dist * n.side;
  const near = f.y - clamp(d, -9, 9) * f.bank - 0.12;
  if (n.dist < 7) return near;
  // Away from the road, use the height at this latitude: it has no crease where two bends are equally close.
  const wide = heightAtZ(z);
  const base = lerp(near, wide, smoothstep(16, 60, n.dist));
  const out = smoothstep(7, 26, n.dist);
  const rough = (fbm(x * 0.018, z * 0.018, 4) - 0.5) * 2;
  const away = smoothstep(0, 220, n.s < track.start + 2 ? 0 : n.s > track.end - 2 ? n.dist : 0);
  let h: number;
  if (n.side < 0) {
    const steep = 0.12 + 0.42 * fbm(x * 0.006 + 30, z * 0.006, 2);
    h = base + Math.max(0, n.dist - 8) * steep * out + rough * 9 * out
      + smoothstep(90, 340, n.dist) * 120 * fbm(x * 0.005, z * 0.005 + 9, 4);
    h = lerp(h, -10, away);
  } else {
    const shore = 130 + 190 * fbm(z * 0.0035 + 4, 2.2, 2);
    const knoll = smoothstep(0.52, 0.72, fbm(x * 0.01 + 80, z * 0.01, 2)) * smoothstep(9, 34, n.dist) * 11;
    h = base + rough * 5 * out + knoll - Math.max(0, n.dist - 9) * 0.07;
    h = lerp(h, -14, Math.max(away, smoothstep(26, shore, n.dist) ** 0.85));
  }
  return h;
}

const zTable = (() => {
  const last = track.frame(track.end), first = track.frame(track.start);
  const size = Math.ceil(first.z - last.z) + 1, out = new Float32Array(size);
  let s = track.start;
  for (let i = 0; i < size; i++) {
    while (s < track.end && track.frame(s).z > first.z - i) s += 1;
    out[i] = track.frame(s).y;
  }
  return { out, z0: first.z };
})();
const heightAtZ = (z: number) => zTable.out[clamp(Math.round(zTable.z0 - z), 0, zTable.out.length - 1)];

/** The terrain heightfield, world aligned. */
export const field = (() => {
  let minX = Infinity, maxX = -Infinity;
  for (let s = track.start; s < track.end; s += 5) { const f = track.frame(s); minX = Math.min(minX, f.x); maxX = Math.max(maxX, f.x); }
  const x0 = minX - MARGIN_LEFT, z0 = track.frame(track.end).z - MARGIN_END;
  const nx = Math.ceil((maxX + MARGIN_RIGHT - x0) / CELL) + 1;
  const nz = Math.ceil((track.frame(track.start).z + 120 - z0) / CELL) + 1;
  const h = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * CELL, z = z0 + j * CELL;
    const dist = track.nearest(x, z).dist;
    // Under the road ribbon the field ducks out of sight; the ribbon carries its own verge.
    h[j * nx + i] = groundHeight(x, z) - 2.2 * (1 - smoothstep(11, 17, dist));
  }
  return { x0, z0, nx, nz, h };
})();

export function fieldHeight(x: number, z: number) {
  const fx = clamp((x - field.x0) / CELL, 0, field.nx - 1.001), fz = clamp((z - field.z0) / CELL, 0, field.nz - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * field.nx + i;
  return lerp(lerp(field.h[k], field.h[k + 1], u), lerp(field.h[k + field.nx], field.h[k + field.nx + 1], u), v);
}
