// CPU height field. The GPU reads it as a texture and the flowers float on the same numbers.
import { DataTexture, RGBAFormat, HalfFloatType, LinearFilter, DataUtils } from 'three';
import { WAVES } from './shaders.js';
const CELL = .058, half = DataUtils.toHalfFloat;
export class Water {
  constructor(hx, hz) {
    this.hx = hx; this.hz = hz; this.nx = Math.round(2 * hx / CELL); this.nz = Math.round(2 * hz / CELL);
    const n = this.nx * this.nz; this.h = new Float32Array(n); this.v = new Float32Array(n); this.out = new Float32Array(n); this.foam = new Float32Array(n);
    this.data = new Uint16Array(n * 4); this.time = 0;
    this.tex = new DataTexture(this.data, this.nx, this.nz, RGBAFormat, HalfFloatType); this.tex.minFilter = this.tex.magFilter = LinearFilter;
    this.whirl = { x: 0, z: 0, s: 0 }; this.dx = 2 * hx / this.nx; this.dz = 2 * hz / this.nz;
  }
  each(x, z, r, f) {
    const { nx, nz } = this, cx = (x + this.hx) / this.dx - .5, cz = (z + this.hz) / this.dz - .5, k = r / this.dx;
    for (let j = Math.max(0, Math.ceil(cz - k)); j <= Math.min(nz - 1, cz + k); j++) for (let i = Math.max(0, Math.ceil(cx - k)); i <= Math.min(nx - 1, cx + k); i++)
      { const d = ((i - cx) ** 2 + (j - cz) ** 2) / (k * k); if (d < 1) f(j * nx + i, d, (i - cx) * this.dx, (j - cz) * this.dz); }
  }
  poke(x, z, r, a, foam = 0) { // velocity impulse with near-zero net volume
    this.each(x, z, r * 2.4, (k, d) => { const q = d * 5.76; this.v[k] += a * (1 - q) * Math.exp(-q); this.foam[k] = Math.min(1, this.foam[k] + foam * Math.exp(-q)); });
  }
  step(dt) {
    const { nx, nz, h, v, foam } = this; this.time += dt;
    const k = 2.9 / (this.dx * this.dz) * dt, damp = Math.exp(-.95 * dt), fd = Math.exp(-1.1 * dt);
    for (let j = 0; j < nz; j++) { const u = j ? -nx : 0, d = j < nz - 1 ? nx : 0;
      for (let i = 0; i < nx; i++) { const q = j * nx + i, c = h[q];
        v[q] = (v[q] + k * (h[i ? q - 1 : q] + h[i < nx - 1 ? q + 1 : q] + h[q + u] + h[q + d] - 4 * c)) * damp; } }
    for (let q = 0; q < h.length; q++) { h[q] = Math.max(-.3, Math.min(.3, (h[q] + v[q] * dt) * .9992)); foam[q] *= fd; }
  }
  pack(flowers) {
    const { nx, nz, out, data, foam, whirl: w, time } = this; out.set(this.h);
    for (const f of flowers) if (f.dip > .01) this.each(f.x, f.z, f.R * 1.9, (k, d) => { out[k] -= f.dip * .075 * Math.exp(-d * 5); });
    if (w.s > .005) this.each(w.x, w.z, 2.9, (k, d, x, z) => {
      const r = Math.hypot(x, z), fade = (1 - d) * (1 - d), a = Math.atan2(z, x);
      out[k] += w.s * fade * (-.52 / (1 + (r / .36) ** 2) + .030 * Math.sin(2 * a + 5.5 * Math.log(r + .12) - time * 5) * Math.min(1, r * 2));
      const arm = Math.max(0, Math.sin(2 * a + 5.5 * Math.log(r + .12) - time * 5 - .8));
      foam[k] = Math.max(foam[k], w.s * fade * arm ** 4 * .62 * Math.min(1, r * 2.5)); });
    const ix = .5 / this.dx, iz = .5 / this.dz;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, o = q * 4;
      data[o] = half(out[q]); data[o + 1] = half((out[i < nx - 1 ? q + 1 : q] - out[i ? q - 1 : q]) * ix);
      data[o + 2] = half((out[j < nz - 1 ? q + nx : q] - out[j ? q - nx : q]) * iz); data[o + 3] = half(foam[q]); }
    this.tex.needsUpdate = true;
  }
  at(x, z) { // height and slope under a flower (without its own dimple)
    const { nx, nz, h } = this, i = Math.max(1, Math.min(nx - 2, Math.round((x + this.hx) / this.dx - .5))), j = Math.max(1, Math.min(nz - 2, Math.round((z + this.hz) / this.dz - .5))), q = j * nx + i;
    let y = h[q], sx = (h[q + 1] - h[q - 1]) * .5 / this.dx, sz = (h[q + nx] - h[q - nx]) * .5 / this.dz;
    for (const [a, b, k, amp, om] of WAVES) { const p = k * (a * x + b * z) + this.time * om; y += amp * Math.sin(p); sx += amp * k * a * Math.cos(p); sz += amp * k * b * Math.cos(p); }
    const w = this.whirl; if (w.s > .005) { const ax = x - w.x, az = z - w.z, r = Math.hypot(ax, az), d = r / 2.9;
      if (d < 1) { const f = (1 - d * d) ** 2, den = 1 + (r / .36) ** 2; y -= w.s * f * .52 / den; const s = w.s * f * 1.04 / (.1296 * den * den); sx += s * ax; sz += s * az; } }
    return [y, sx, sz];
  }
}
