import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Euler, IcosahedronGeometry, Matrix4, MeshLambertMaterial, MeshToonMaterial, Quaternion, Vector3,
} from 'three';
import { clamp, rng } from '../math';
import { merge, paint } from './geo';
import { leafTexture, toonRamp } from './textures';

export const wind = { value: 0 };

/** Toon foliage: cards keep their painted normals on both faces and sway with the wind. */
export function foliageMaterial() {
  const m = new MeshToonMaterial({ map: leafTexture(), alphaTest: 0.5, vertexColors: true, side: DoubleSide, gradientMap: toonRamp() });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
          float sway = max(0.0, position.y - 0.8) * 0.012;
          transformed.x += sin(uWind * 1.7 + ph + position.y * 0.5) * sway;
          transformed.z += sin(uWind * 2.3 + ph + position.x) * sway * 0.6;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;');
  };
  return m;
}

const DARK = new Color('#1b6244'), MID = new Color('#3a9a3a'), LIGHT = new Color('#9ad54b');

function clump(r: () => number, c: Vector3, rad: Vector3, cards: number, crownY: number, crownH: number) {
  const parts: BufferGeometry[] = [];
  const colorAt = (n: Vector3, y: number, out: Color, j: number) => {
    const v = clamp(0.5 + n.y * 0.42 + ((y - crownY) / crownH) * 0.28 + j, 0, 1);
    return v < 0.45 ? out.copy(DARK).lerp(MID, v / 0.45) : out.copy(MID).lerp(LIGHT, (v - 0.45) / 0.55);
  };
  const core = new IcosahedronGeometry(0.82, 1);
  core.scale(rad.x, rad.y, rad.z).translate(c.x, c.y, c.z);
  {
    const p = core.attributes.position, colors = new Float32Array(p.count * 3), n = new Vector3(), k = new Color();
    const nor = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      n.set((p.getX(i) - c.x) / rad.x, (p.getY(i) - c.y) / rad.y, (p.getZ(i) - c.z) / rad.z).normalize();
      n.toArray(nor, i * 3);
      colorAt(n, p.getY(i), k, -0.18).toArray(colors, i * 3);
    }
    core.setAttribute('normal', new BufferAttribute(nor, 3));
    core.setAttribute('color', new BufferAttribute(colors, 3));
    core.setAttribute('uv', new BufferAttribute(new Float32Array(p.count * 2).fill(0.5), 2));
    parts.push(core);
  }
  const pos = new Float32Array(cards * 18), nor = new Float32Array(cards * 18), colr = new Float32Array(cards * 18), uv = new Float32Array(cards * 12);
  const quad = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
  const n = new Vector3(), q = new Quaternion(), v = new Vector3(), k = new Color(), m = new Matrix4(), at = new Vector3();
  const size = Math.min(rad.x, rad.y * 1.5) * 0.62;
  for (let i = 0; i < cards; i++) {
    const y = 1 - ((i + 0.5) / cards) * 1.7, a = i * 2.39996 + r() * 0.5, w = Math.sqrt(Math.max(0, 1 - y * y));
    n.set(Math.cos(a) * w, y, Math.sin(a) * w);
    at.set(c.x + n.x * rad.x * 0.88, c.y + n.y * rad.y * 0.88, c.z + n.z * rad.z * 0.88);
    // Tilt each card loosely around the surface normal so silhouettes stay leafy from any side.
    q.setFromUnitVectors(v.set(0, 0, 1), n).multiply(new Quaternion().setFromEuler(new Euler((r() - 0.5) * 1.7, (r() - 0.5) * 1.7, r() * 6.28)));
    m.compose(at, q, v.setScalar(size * (0.8 + r() * 0.5)));
    colorAt(n, at.y, k, (r() - 0.5) * 0.2);
    quad.forEach(([x, yy], j) => {
      v.set(x, yy, 0).applyMatrix4(m).toArray(pos, i * 18 + j * 3);
      n.toArray(nor, i * 18 + j * 3); k.toArray(colr, i * 18 + j * 3);
      uv[i * 12 + j * 2] = (x + 1) / 2; uv[i * 12 + j * 2 + 1] = (yy + 1) / 2;
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('color', new BufferAttribute(colr, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  parts.push(g);
  return parts;
}

function limb(from: Vector3, to: Vector3, r0: number, r1: number, color: string) {
  const len = from.distanceTo(to);
  const g = new CylinderGeometry(r1, r0, len, 7, 1, true).translate(0, len / 2, 0);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate(from.x, from.y, from.z);
  const p = paint(g, color, true);
  (p.attributes.uv as BufferAttribute).array.fill(0.5);
  return p;
}

/** Wind-shaped coastal pine: leaning trunk, flat cloud-like tiers. */
export function pineGeometry(seed: number) {
  const r = rng(seed), parts: BufferGeometry[] = [], H = 8.5;
  const lean = (r() - 0.5) * 1.6, knee = new Vector3(lean * 0.35, H * 0.45, (r() - 0.5) * 0.5), top = new Vector3(lean, H * 0.86, (r() - 0.5) * 0.6);
  parts.push(limb(new Vector3(0, -0.8, 0), knee, 0.34, 0.25, '#6d4536'), limb(knee, top, 0.25, 0.1, '#7c5140'));
  const tiers = [[0.5, 1.9], [0.6, 2.1], [0.7, 1.9], [0.8, 1.6], [0.9, 1.35], [1.0, 1.1]];
  tiers.forEach(([t, w], i) => {
    const a = i * 2.3 + r(), off = i === tiers.length - 1 ? 0 : 1.15 + r() * 0.5;
    const trunk = new Vector3().lerpVectors(knee, top, clamp((t - 0.45) / 0.45, 0, 1));
    const c = new Vector3(trunk.x + Math.cos(a) * off, H * t, trunk.z + Math.sin(a) * off);
    if (off) parts.push(limb(new Vector3(trunk.x, c.y - 0.7, trunk.z), c, 0.09, 0.05, '#6d4536'));
    parts.push(...clump(r, c, new Vector3(w, 0.78 + r() * 0.2, w * 0.92), 24, H * 0.72, H * 0.6));
  });
  return merge(parts);
}

/** Round-crowned broadleaf. */
export function oakGeometry(seed: number) {
  const r = rng(seed), parts: BufferGeometry[] = [];
  parts.push(limb(new Vector3(0, -0.8, 0), new Vector3(0.1, 2.9, 0), 0.34, 0.2, '#6a4a3c'));
  const blobs = [[0, 4.9, 0, 2.1], [1.5, 4, 0.5, 1.5], [-1.4, 4.1, 0.7, 1.55], [0.2, 3.8, -1.5, 1.5], [-0.3, 3.7, 1.5, 1.4], [0.5, 6.2, 0.1, 1.35]];
  for (const [x, y, z, s] of blobs) parts.push(...clump(r, new Vector3(x, y, z), new Vector3(s, s * 0.82, s), 26, 4.6, 4.2));
  return merge(parts);
}

export function bushGeometry(seed: number) {
  const r = rng(seed), parts: BufferGeometry[] = [];
  for (const [x, y, z, s] of [[0, 0.7, 0, 1.15], [1.1, 0.45, 0.2, 0.85], [-1, 0.5, 0.3, 0.9], [0.2, 0.4, 0.9, 0.8]]) {
    parts.push(...clump(r, new Vector3(x, y, z), new Vector3(s, s * 0.8, s), 18, 0.5, 1.8));
  }
  return merge(parts);
}

/** A tuft of tapering blades, dark at the root so it grows out of the painted ground. */
export function grassGeometry(seed: number) {
  const r = rng(seed), pos: number[] = [], colr: number[] = [], nor: number[] = [];
  const root = new Color('#3c9638'), tip = new Color('#a8dc52');
  for (let i = 0; i < 11; i++) {
    const a = r() * 6.28, o = r() * 0.34, h = 0.22 + r() * 0.28, w = 0.03 + r() * 0.022, bend = 0.12 + r() * 0.2, f = r() * 6.28;
    const x = Math.cos(a) * o, z = Math.sin(a) * o, dx = Math.cos(f) * w, dz = Math.sin(f) * w;
    pos.push(x - dx, -0.06, z - dz, x + dx, -0.06, z + dz, x + Math.cos(a) * bend, h, z + Math.sin(a) * bend);
    colr.push(...root.toArray(), ...root.toArray(), ...tip.toArray());
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colr), 3));
  return g;
}

/** Blades lit as if they were the ground they stand on, whichever way they face. */
export function grassMaterial() {
  const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;'); };
  return m;
}
