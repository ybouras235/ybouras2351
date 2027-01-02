import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial,
  MeshToonMaterial, Object3D, PlaneGeometry, SRGBColorSpace, type Material,
} from 'three';
import { toonRamp } from '../render/textures';
import { MIRROR_LAYER } from '../render/mirror';
import { world } from '../GameLoop';
import { hasRail, track } from './Track';
import { RAMPS, type ObstacleKind } from './layout';
import { groundHeight } from './terrainData';
import {
  barrierGeometry, carGeometry, chevronGeometry, coneGeometry, gantryGeometry, poleGeometry, postGeometry, railGeometry, rampGeometries, rockGeometry,
} from './props';

const o = new Object3D();
o.rotation.order = 'YXZ';
/** Stand an object on the road surface (or the verge beyond it), facing down the course. */
function place(obj: Object3D, s: number, d: number, yaw = 0, tilt = true) {
  const f = track.frame(s), p = track.point(s, d);
  if (Math.abs(d) > 9) p.y = groundHeight(p.x, p.z);
  obj.position.set(p.x, p.y, p.z);
  obj.rotation.set(tilt ? -Math.atan(f.slope) : 0, -f.heading + yaw, tilt ? -Math.atan(f.bank) : 0, 'YXZ');
  return obj;
}

function inst(geo: BufferGeometry, mat: Material, list: { s: number; d: number; yaw?: number; tilt?: boolean }[], shadow: boolean) {
  const g = new Group(), chunks = new Map<number, typeof list>();
  for (const it of list) { const k = Math.floor(it.s / 180); (chunks.get(k) ?? chunks.set(k, []).get(k)!).push(it); }
  for (const c of chunks.values()) {
    const m = new InstancedMesh(geo, mat, c.length);
    c.forEach((it, i) => { place(o, it.s, it.d, it.yaw, it.tilt); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = shadow; m.layers.enable(MIRROR_LAYER);
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}

function wires(pts: { s: number; d: number }[]) {
  const pos: number[] = [], a = new Matrix4(), b = new Matrix4(), N = 9;
  for (let i = 0; i + 1 < pts.length; i++) {
    place(o, pts[i].s, pts[i].d, 0, false); o.updateMatrix(); a.copy(o.matrix);
    place(o, pts[i + 1].s, pts[i + 1].d, 0, false); o.updateMatrix(); b.copy(o.matrix);
    for (const x of [-1.05, -0.5, 0.5, 1.05]) {
      const p = o.position.clone().set(x, 8.75, 0.1).applyMatrix4(a), q = p.clone().set(x, 8.75, 0.1).applyMatrix4(b);
      let last = p;
      for (let k = 1; k <= N; k++) {
        const t = k / N, c = p.clone().lerp(q, t);
        c.y -= 4 * 1.1 * t * (1 - t);
        pos.push(last.x, last.y, last.z, c.x, c.y, c.z);
        last = c;
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  return new LineSegments(g, new LineBasicMaterial({ color: '#2b335c' }));
}

function banner(text: string, chequer: boolean) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 112;
  const g = c.getContext('2d')!;
  g.fillStyle = chequer ? '#fff' : '#ff5a36'; g.fillRect(0, 0, 1024, 112);
  if (chequer) { g.fillStyle = '#1a1f3d'; for (let y = 0; y < 4; y++) for (let x = 0; x < 37; x++) if ((x + y) % 2) g.fillRect(x * 28, y * 28, 28, 28); }
  g.font = '900 78px "Archivo Variable", "Arial Black", sans-serif';
  const w = g.measureText(text).width;
  if (chequer) { g.fillStyle = '#ff5a36'; g.fillRect(512 - w / 2 - 40, 0, w + 80, 112); }
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 60);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Fixed roadside furniture: poles, wires, posts, rails, bend markers, ramps, gantries. */
export function Roadside({ shadow }: { shadow: boolean }) {
  const group = useMemo(() => {
    const g = new Group(), mat = new MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
    const poles: { s: number; d: number; tilt: boolean }[] = [], posts = [], rails = [], chev = [];
    for (let s = -40; s < track.end; s += 42) poles.push({ s, d: 10.4, tilt: false });
    for (let s = -50; s < track.end; s += 14) for (const side of [-1, 1]) if (!hasRail(s, side)) posts.push({ s, d: side * 6.7 });
    for (let s = track.start; s < track.end; s += 2) for (const side of [-1, 1]) if (hasRail(s, side)) rails.push({ s: s + 1, d: side * 6.55, yaw: side < 0 ? Math.PI : 0 });
    for (let s = 20; s < track.finish; s += 11) {
      const k = track.frame(s).kappa;
      // Boards on the outside of tight bends, turned to face oncoming riders, arrows into the turn.
      if (Math.abs(k) > 0.0125) chev.push({ s, d: -Math.sign(k) * 7.6, yaw: 0, dir: Math.sign(k) });
    }
    g.add(inst(poleGeometry(), mat, poles, shadow), inst(postGeometry(), mat, posts, false), inst(railGeometry(), mat, rails, shadow));
    const right = chevronGeometry(), left = chevronGeometry().rotateZ(0);
    const p = left.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i));
    // Mirrored triangles need their winding restored.
    for (const name of ['position', 'normal', 'color']) {
      const a = left.attributes[name] as BufferAttribute, t = [0, 0, 0];
      for (let i = 0; i < a.count; i += 3) for (let c = 0; c < 3; c++) { t[c] = a.getComponent(i + 1, c); a.setComponent(i + 1, c, a.getComponent(i + 2, c)); a.setComponent(i + 2, c, t[c]); }
    }
    left.computeVertexNormals();
    g.add(inst(right, mat, chev.filter((c) => c.dir > 0), false), inst(left, mat, chev.filter((c) => c.dir < 0), false));
    g.add(wires(poles));
    rampGeometries().forEach((geo, i) => {
      const m = new Mesh(geo, mat);
      m.castShadow = shadow; m.receiveShadow = true; m.layers.enable(MIRROR_LAYER);
      g.add(place(m, RAMPS[i].s, RAMPS[i].d));
    });
    for (const [s, text, chequer] of [[15, 'DOWNHILL RIDERS', false], [track.finish, 'FINISH', true]] as const) {
      const gate = new Group(), m = new Mesh(gantryGeometry(), mat);
      m.castShadow = shadow; m.layers.enable(MIRROR_LAYER);
      const cloth = new Mesh(new PlaneGeometry(13.6, 1.48), new MeshBasicMaterial({ map: banner(text, chequer), side: DoubleSide }));
      cloth.position.set(0, 5.32, 0.28); cloth.layers.enable(MIRROR_LAYER);
      gate.add(m, cloth);
      g.add(place(gate, s, 0, 0, false));
    }
    return g;
  }, [shadow]);
  return <primitive object={group} />;
}

const KINDS: ObstacleKind[] = ['cone', 'barrier', 'rock'];
const PAINTS: [string, string][] = [['#e8c45a', '#c99f35'], ['#3fb8b0', '#f4f6ff'], ['#f4f6ff', '#ff5a36']];

/** Gameplay obstacles and traffic, driven by the collision system's state. */
export function Obstacles({ shadow }: { shadow: boolean }) {
  const parts = useMemo(() => {
    const mat = new MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
    const geos = { cone: coneGeometry(), barrier: barrierGeometry(), rock: rockGeometry() };
    const g = new Group();
    const meshes = KINDS.map((k) => {
      const m = new InstancedMesh(geos[k], mat, world.collision.obstacles.filter((x) => x.kind === k).length);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.castShadow = shadow; m.frustumCulled = false; m.layers.enable(MIRROR_LAYER);
      g.add(m);
      return m;
    });
    const paints = PAINTS.map((p) => carGeometry(...p));
    const cars = world.collision.cars.map((c) => {
      const m = new Mesh(paints[c.paint], mat);
      m.castShadow = shadow; m.layers.enable(MIRROR_LAYER); m.visible = false;
      g.add(m);
      return m;
    });
    return { g, meshes, cars };
  }, [shadow]);
  const hidden = useRef(new Matrix4().makeScale(0, 0, 0));

  useFrame(() => {
    const n = [0, 0, 0];
    for (const ob of world.collision.obstacles) {
      const k = KINDS.indexOf(ob.kind), m = parts.meshes[k], i = n[k]++;
      const rel = ob.s - world.player.s;
      if (rel < -25 || rel > 420) { m.setMatrixAt(i, hidden.current); continue; }
      if (ob.hitAge < 0) place(o, ob.s, ob.d, ob.kind === 'rock' ? ob.s : 0);
      else {
        // Knocked cones tumble up the road and off to the side.
        const t = ob.hitAge, v = ob.hitSpeed * 0.7;
        const along = (v * (1 - Math.exp(-1.6 * t))) / 1.6, h = Math.max(0, 4.2 * t - 7 * t * t), spin = Math.min(t, 1) * 9;
        place(o, ob.s + along, ob.d + ob.hitDir * 2.2 * (1 - Math.exp(-1.4 * t)));
        o.position.y += h + 0.16; o.rotation.x -= Math.PI / 2 + (1 - Math.min(t, 1)) * 5; o.rotation.y += spin * ob.hitDir;
      }
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    for (const m of parts.meshes) m.instanceMatrix.needsUpdate = true;
    world.collision.cars.forEach((c, i) => {
      const m = parts.cars[i];
      const shown = !c.passed && Math.abs(c.pos - world.player.s) < 300;
      m.visible = shown;
      if (shown) place(m, c.pos, c.d, c.v < 0 ? Math.PI : 0);
    });
  });
  return <primitive object={parts.g} />;
}
