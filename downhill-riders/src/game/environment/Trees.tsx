import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Group, InstancedMesh, Object3D, type BufferGeometry, type Material } from 'three';
import { noise2, rng } from '../math';
import { bushGeometry, foliageMaterial, grassGeometry, grassMaterial, oakGeometry, pineGeometry, wind } from '../render/foliage';
import { MIRROR_LAYER } from '../render/mirror';
import type { Quality } from '../render/quality';
import { world } from '../GameLoop';
import { track } from './Track';
import { fieldHeight, groundHeight } from './terrainData';

interface Item { x: number; y: number; z: number; s: number; scale: number; rot: number; tint: Color }
const CHUNK = 130;

/** Instanced per stretch of road, so that culling is a handful of bounds checks. */
function instances(items: Item[], geo: BufferGeometry, mat: Material, opts: { shadow: boolean; mirror: boolean }) {
  const g = new Group(), buckets = new Map<number, Item[]>(), o = new Object3D();
  for (const it of items) { const k = Math.floor(it.s / CHUNK); (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(it); }
  for (const [k, list] of buckets) {
    const m = new InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z); o.rotation.set(0, it.rot, 0); o.scale.setScalar(it.scale);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, it.tint);
    });
    m.castShadow = opts.shadow; m.receiveShadow = false;
    m.userData.mirror = opts.mirror;
    m.userData.s = k * CHUNK;
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}

function scatter(seed: number, count: number, minD: number, maxD: number, cluster: number, bias = 1.6): Item[] {
  const r = rng(seed), out: Item[] = [];
  for (let i = 0; i < count; i++) {
    const s = track.start + 10 + r() * (track.end + 150 - track.start), side = r() < 0.56 ? -1 : 1;
    const d = minD + (maxD - minD) * r() ** bias;
    const keep = r(), rot = r() * 6.28, sc = r(), tint = r();
    const over = Math.max(0, s - track.end), f = track.frame(s);
    const p = track.point(s, d * side);
    p.x += Math.sin(f.heading) * over; p.z -= Math.cos(f.heading) * over;
    if (cluster && noise2(p.x * 0.03 + 50, p.z * 0.03) < cluster * keep) continue;
    const near = track.nearest(p.x, p.z).dist;
    if (near < minD - 0.3) continue; // another bend passes here
    const y = near < 17 ? groundHeight(p.x, p.z) + 0.05 : fieldHeight(p.x, p.z);
    if (y < 2.8) continue;
    out.push({ x: p.x, y, z: p.z, s, scale: 0.75 + sc * 0.55, rot, tint: new Color().setHSL(0.27 + tint * 0.06, 0.25, 0.86 + tint * 0.1) });
  }
  return out;
}

export function Trees({ quality }: { quality: Quality }) {
  const group = useMemo(() => {
    const g = new Group(), leaf = foliageMaterial(), shadow = quality.shadowMap > 0, q = quality.trees;
    const blades = grassMaterial();
    g.add(
      instances(scatter(1, 850 * q, 11.5, 150, 0.9), pineGeometry(3), leaf, { shadow, mirror: true }),
      instances(scatter(2, 750 * q, 12, 170, 0.9), pineGeometry(8), leaf, { shadow, mirror: true }),
      instances(scatter(3, 760 * q, 13, 160, 1.0), oakGeometry(4), leaf, { shadow, mirror: true }),
      instances(scatter(4, 1400 * q, 9.6, 90, 1.0, 2.2), bushGeometry(6), leaf, { shadow: false, mirror: true }),
      instances(scatter(5, 20000 * quality.grass, 6.4, 26, 0.7, 2.2), grassGeometry(7), blades, { shadow: false, mirror: false }),
    );
    return g;
  }, [quality]);
  useEffect(() => () => group.traverse((m) => { if (m instanceof InstancedMesh) { m.geometry.dispose(); m.dispose(); } }), [group]);

  useFrame(() => {
    wind.value = world.clock;
    for (const kind of group.children) for (const m of kind.children) {
      const ahead = m.userData.s - world.player.s;
      m.visible = ahead < quality.drawDistance && ahead > -CHUNK - 60;
      // Reflections and shadows are only legible nearby.
      if (m.userData.mirror) { if (ahead < 150) m.layers.enable(MIRROR_LAYER); else m.layers.disable(MIRROR_LAYER); }
    }
  });
  return <primitive object={group} />;
}
