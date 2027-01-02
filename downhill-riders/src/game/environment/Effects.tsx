import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry } from 'three';
import { world } from '../GameLoop';
import { clamp } from '../math';
import { track } from './Track';

const MAX = 260, LINES = 26;
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; g: number }
const o = new Object3D(), c = new Color();

/** Slide smoke, puddle spray, crash debris, finish confetti and wind lines: two draw calls in total. */
export function Effects() {
  const { puffs, lines, pool, wind } = useMemo(() => {
    const puffs = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial(), MAX);
    const lines = new InstancedMesh(new PlaneGeometry(0.014, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false, side: 2 }), LINES);
    for (const m of [puffs, lines]) { m.frustumCulled = false; m.instanceMatrix.setUsage(DynamicDrawUsage); }
    o.scale.setScalar(0); o.updateMatrix();
    for (let i = 0; i < MAX; i++) { puffs.setMatrixAt(i, o.matrix); puffs.setColorAt(i, c.set('#fff')); }
    return {
      puffs, lines,
      pool: Array.from({ length: MAX }, (): P => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, g: 0 })),
      wind: Array.from({ length: LINES }, () => ({ s: -999, d: 0, h: 0, len: 1 })),
    };
  }, []);
  const next = useRef(0), owed = useRef(0);

  const spawn = useMemo(() => (x: number, y: number, z: number, vx: number, vy: number, vz: number, max: number, size: number, g: number, color: string) => {
    const i = next.current = (next.current + 1) % MAX;
    Object.assign(pool[i], { x, y, z, vx, vy, vz, life: max, max, size, g });
    puffs.setColorAt(i, c.set(color));
    puffs.instanceColor!.needsUpdate = true;
  }, [pool, puffs]);

  useEffect(() => world.on((e) => {
    const p = world.player, a = track.point(p.s, p.d, p.h);
    const burst = (n: number, colors: string[], v: number, up: number, size: number, life: number, g: number) => {
      for (let i = 0; i < n; i++) { const t = Math.random() * 6.28, r = Math.random() * v; spawn(a.x, a.y + 0.15, a.z, Math.cos(t) * r, up * (0.4 + Math.random()), Math.sin(t) * r - p.speed * 0.4, life * (0.6 + Math.random() * 0.6), size * (0.5 + Math.random()), g, colors[i % colors.length]); }
    };
    if (e.type === 'land') burst(track.wetness(p.s, p.d) > 0.5 ? 22 : 9, track.wetness(p.s, p.d) > 0.5 ? ['#ffffff', '#a8d8f8'] : ['#d6d3e2', '#b9b6c9'], 2.6, 1.6, 0.06, 0.45, 5);
    if (e.type === 'bail') burst(26, ['#e4e1ee', '#ffd23e', '#b9b6c9'], 4, 2.6, 0.1, 0.8, 5);
    if (e.type === 'hit') burst(10, ['#ffd23e', '#ffffff'], 3, 2, 0.05, 0.4, 8);
    if (e.type === 'finish') for (let i = 0; i < 150; i++) {
      const q = track.point(p.s + 6 + Math.random() * 22, (Math.random() - 0.5) * 12, 3 + Math.random() * 5);
      spawn(q.x, q.y, q.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 2.5 + Math.random() * 2.5, 0.07, 1.6, ['#ff5a36', '#ffd23e', '#19c2b5', '#ffffff'][i % 4]);
    }
  }), [spawn]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), p = world.player;
    const wet = !p.onGrass && track.wetness(p.s, p.d) > 0.5;
    const active = world.mode !== 'countdown' && p.grounded && !p.bailed && p.speed > 5;
    const rate = !active ? 0 : p.sliding ? 120 : wet ? 75 : p.onGrass ? 40 : 0;
    owed.current = Math.min(owed.current + rate * dt, 12);
    const f = track.frame(p.s), rx = Math.cos(f.heading), rz = Math.sin(f.heading), fx = Math.sin(f.heading), fz = -Math.cos(f.heading);
    while (owed.current >= 1) {
      owed.current--;
      const side = p.sliding ? -p.slideDir : Math.random() < 0.5 ? -1 : 1;
      const a = track.point(p.s + (Math.random() - 0.5) * 0.6, p.d + side * 0.12, 0.05);
      const out = side * (wet ? 1.2 + Math.random() * 2.4 : 0.4 + Math.random()), fwdV = p.speed * (wet ? 0.45 : 0.3);
      spawn(a.x, a.y, a.z, rx * out + fx * fwdV, wet ? 1 + Math.random() * 1.9 : 0.5 + Math.random() * 0.7, rz * out + fz * fwdV, wet ? 0.38 : 0.5,
        wet ? 0.02 + Math.random() * 0.03 : p.onGrass ? 0.02 + Math.random() * 0.03 : 0.04 + Math.random() * 0.06, wet ? 8 : -0.6, wet ? (Math.random() < 0.5 ? '#ffffff' : '#9fd4f7') : p.onGrass ? '#7cc544' : '#dedbe8');
    }
    pool.forEach((q, i) => {
      if (q.life <= 0) return;
      q.life -= dt; q.vy -= q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const t = Math.max(0, q.life / q.max);
      o.position.set(q.x, q.y, q.z); o.rotation.set(q.life * 7, q.life * 5, 0);
      o.scale.setScalar(q.size * Math.sin(Math.min(1, (1 - t) * 4 + 0.25) * 1.57) * Math.sqrt(t));
      o.updateMatrix(); puffs.setMatrixAt(i, o.matrix);
    });
    puffs.instanceMatrix.needsUpdate = true;

    const rush = clamp((p.speed - 20) / 7, 0, 1);
    lines.visible = rush > 0.02;
    (lines.material as MeshBasicMaterial).opacity = rush * 0.42;
    wind.forEach((w, i) => {
      if (w.s < p.s - 4 || w.s > p.s + 60) {
        const a = Math.random() * Math.PI, r = 2.6 + Math.random() * 3.4;
        w.s = p.s + 14 + Math.random() * 42; w.d = Math.cos(a) * r; w.h = 0.5 + Math.sin(a) * r * 0.8; w.len = 1.4 + Math.random() * 2.4;
      }
      w.s -= 9 * dt;
      const g = track.frame(w.s), q = track.point(w.s, p.d + w.d, w.h);
      o.position.set(q.x, q.y, q.z); o.rotation.set(-g.slope, -g.heading, 0, 'YXZ'); o.scale.set(1, 1, w.len);
      o.updateMatrix(); lines.setMatrixAt(i, o.matrix);
    });
    lines.instanceMatrix.needsUpdate = true;
  });
  return <><primitive object={puffs} /><primitive object={lines} /></>;
}
