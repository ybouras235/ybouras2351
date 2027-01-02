import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Flat-colour a geometry and normalise its attributes so that anything can be merged with anything. */
export function paint(g: BufferGeometry, color: string, uv = false): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  const c = new Color(color), n = out.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  out.setAttribute('color', new BufferAttribute(a, 3));
  if (!uv) out.deleteAttribute('uv');
  return out;
}

export function at(g: BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) {
  return g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(s, s, s)));
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts);
  if (!g) throw new Error('merge: incompatible geometries');
  return g;
}
