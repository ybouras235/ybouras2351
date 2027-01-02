import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, Shape, Vector3 } from 'three';
import { at, merge, paint } from '../render/geo';
import { noise2 } from '../math';
import { RAMPS, type RampDef } from './layout';

const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => at(paint(new BoxGeometry(w, h, d), c), x, y, z, rx, ry, rz);
const cyl = (r0: number, r1: number, h: number, c: string, x = 0, y = 0, z = 0, rx = 0, rz = 0, seg = 10) => at(paint(new CylinderGeometry(r1, r0, h, seg), c), x, y, z, rx, 0, rz);

/** Utility pole: 9 m, cross-arms along x. */
export const poleGeometry = () => merge([
  cyl(0.15, 0.11, 9.6, '#39405f', 0, 4.3),
  box(2.3, 0.11, 0.11, '#454d70', 0, 8.5, 0.1), box(1.7, 0.1, 0.1, '#454d70', 0, 7.7, 0.1),
  ...[-1.05, -0.5, 0.5, 1.05].map((x) => cyl(0.05, 0.04, 0.2, '#dfe7f5', x, 8.65, 0.1)),
  cyl(0.24, 0.24, 0.72, '#8f9ab8', 0.38, 6.8, 0),
]);

export const postGeometry = () => merge([
  box(0.13, 0.95, 0.07, '#f7f8fc', 0, 0.42), box(0.135, 0.16, 0.075, '#ff6a2b', 0, 0.78), box(0.11, 0.06, 0.09, '#2a3158', 0, 0.62),
]);

/** One 2 m guardrail bay, running along z. */
export const railGeometry = () => merge([
  box(0.06, 0.14, 2.06, '#8fa6e0', 0, 0.68), box(0.06, 0.14, 2.06, '#6d86cc', 0, 0.5), box(0.03, 0.08, 2.06, '#4f64a8', 0.01, 0.59),
  box(0.11, 0.95, 0.11, '#5a6ead', 0.07, 0.24),
]);

/** Yellow bend marker; arrows point to +x. Faces +z. */
export function chevronGeometry() {
  const parts = [cyl(0.045, 0.045, 1.6, '#aab4cc', 0, 0.6), box(1.15, 0.95, 0.06, '#ffc61f', 0, 1.6), box(1.22, 1.02, 0.03, '#22284a', 0, 1.6, -0.02)];
  for (const x of [-0.24, 0.2]) {
    const s = new Shape();
    s.moveTo(-0.16, 0.33); s.lineTo(0.04, 0.33); s.lineTo(0.24, 0); s.lineTo(0.04, -0.33); s.lineTo(-0.16, -0.33); s.lineTo(0.04, 0);
    parts.push(at(paint(new ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), '#22284a'), x, 1.6, 0.03));
  }
  return merge(parts);
}

export const coneGeometry = () => merge([
  box(0.46, 0.05, 0.46, '#e8431f', 0, 0.025),
  cyl(0.18, 0.13, 0.2, '#ff5a26', 0, 0.15, 0, 0, 0, 14), cyl(0.13, 0.085, 0.19, '#fff6ea', 0, 0.345, 0, 0, 0, 14), cyl(0.085, 0.03, 0.26, '#ff5a26', 0, 0.57, 0, 0, 0, 14),
]);

export function barrierGeometry() {
  const parts = [
    box(0.07, 0.95, 0.07, '#5d678c', -0.85, 0.47), box(0.07, 0.95, 0.07, '#5d678c', 0.85, 0.47),
    box(0.1, 0.06, 0.7, '#5d678c', -0.85, 0.03), box(0.1, 0.06, 0.7, '#5d678c', 0.85, 0.03),
    at(paint(new CylinderGeometry(0.07, 0.07, 0.1, 10), '#ffb92e'), -0.85, 1.02, 0), at(paint(new CylinderGeometry(0.07, 0.07, 0.1, 10), '#ffb92e'), 0.85, 1.02, 0),
  ];
  for (const y of [0.42, 0.76]) {
    parts.push(box(2.1, 0.24, 0.06, '#fdf7ee', 0, y));
    for (let i = 0; i < 5; i++) parts.push(box(0.21, 0.245, 0.07, '#ff4b2b', -0.84 + i * 0.42, y));
  }
  return merge(parts);
}

export function rockGeometry(seed = 3) {
  const g = new IcosahedronGeometry(0.72, 2), p = g.attributes.position, v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.78 + 0.5 * noise2(v.x * 2.2 + seed * 9 + 20, v.y * 2.2 + v.z * 1.7 + 20);
    p.setXYZ(i, v.x * k * 1.05, Math.max(-0.15, v.y * k * 0.95 + 0.2), v.z * k);
  }
  g.computeVertexNormals();
  return paint(g, '#a39db4');
}

/** Kicker ramp: matches rampAt()'s profile, entry at z = 0 running to -z. */
export function rampGeometry(r: RampDef): BufferGeometry {
  const s = new Shape(), N = 14, y = (t: number) => r.height * (0.35 * t + 0.65 * t * t);
  s.moveTo(0, -0.1);
  for (let i = 0; i <= N; i++) s.lineTo((i / N) * r.len, y(i / N) + 0.015);
  s.lineTo(r.len, -0.1);
  const body = new ExtrudeGeometry(s, { depth: r.halfWidth * 2, bevelEnabled: false, curveSegments: 1 });
  body.translate(0, 0, -r.halfWidth).rotateY(Math.PI / 2);
  const parts = [paint(body, '#e9b077')];
  const slab = (t0: number, t1: number, x: number, w: number, c: string, lift: number) => {
    const len = (t1 - t0) * r.len, a = Math.atan2(y(t1) - y(t0), len), m = (t0 + t1) / 2;
    return box(w, 0.012, Math.hypot(len, y(t1) - y(t0)), c, x, (y(t0) + y(t1)) / 2 + lift, -m * r.len, a);
  };
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N;
    parts.push(slab(t0, t1, -r.halfWidth + 0.12, 0.24, '#19c2b5', 0.022), slab(t0, t1, r.halfWidth - 0.12, 0.24, '#19c2b5', 0.022));
    if (i % 5 < 2) parts.push(slab(t0, t1, 0, r.halfWidth * 0.9, '#ff5a36', 0.022));
  }
  return merge(parts);
}
export const rampGeometries = () => RAMPS.map(rampGeometry);

/** Boxy fastback, original design. Nose toward -z. */
export function carGeometry(body: string, roof: string) {
  const side = (pts: number[][], width: number, color: string, bevel = 0.05) => {
    const s = new Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    const g = new ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
    return paint(g.translate(0, 0, -(width - bevel * 2) / 2).rotateY(Math.PI / 2), color);
  };
  const parts = [
    side([[-2.0, 0.34], [-2.05, 0.72], [-1.75, 0.88], [0.55, 0.9], [1.9, 0.82], [2.02, 0.68], [1.98, 0.34]], 1.72, body),
    side([[-1.5, 0.88], [-0.85, 1.28], [0.1, 1.3], [0.78, 0.9]], 1.44, '#27365e', 0.04),
    side([[-0.95, 1.27], [-0.8, 1.33], [0.05, 1.34], [0.16, 1.28]], 1.4, roof, 0.03),
    box(1.74, 0.1, 4.06, '#2b3052', 0, 0.36),
    box(1.5, 0.18, 0.06, '#232948', 0, 0.63, -2.05), box(1.5, 0.14, 0.06, '#232948', 0, 0.64, 2.06),
  ];
  for (const x of [-0.58, 0.58]) {
    parts.push(at(paint(new CylinderGeometry(0.12, 0.12, 0.08, 14), '#fffbe0'), x, 0.64, -2.07, Math.PI / 2), box(0.34, 0.1, 0.08, '#ff3b3b', x, 0.64, 2.08));
  }
  for (const x of [-0.8, 0.8]) for (const z of [-1.25, 1.22]) {
    parts.push(cyl(0.33, 0.33, 0.24, '#1f2340', x, 0.33, z, 0, Math.PI / 2, 18), cyl(0.18, 0.18, 0.26, '#d5dcea', x, 0.33, z, 0, Math.PI / 2, 12));
  }
  return merge(parts);
}

/** Gantry over the road: posts at +-6.9 m. The banner texture is applied separately. */
export const gantryGeometry = () => merge([
  cyl(0.18, 0.18, 6.2, '#2b3566', -6.9, 3.0), cyl(0.18, 0.18, 6.2, '#2b3566', 6.9, 3.0),
  box(14.2, 0.16, 0.5, '#2b3566', 0, 6.1), box(14.2, 0.16, 0.5, '#2b3566', 0, 4.55),
  at(paint(new ConeGeometry(0.28, 0.5, 10), '#ff5a36'), -6.9, 6.35, 0), at(paint(new ConeGeometry(0.28, 0.5, 10), '#ff5a36'), 6.9, 6.35, 0),
]);
