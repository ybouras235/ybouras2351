import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, MeshToonMaterial, Quaternion, Vector3 } from 'three';
import { GameConfig } from '../GameConfig';
import { world } from '../GameLoop';
import { clamp, damp, lerp, smoothstep } from '../math';
import { track, type Frame } from '../environment/Track';
import { MIRROR_LAYER } from '../render/mirror';
import { PAL } from '../render/palette';
import { toonRamp } from '../render/textures';
import {
  DECK_Y, WHEELS, boardGeometry, handGeometry, headGeometry, inked, inkMaterial, limbGeometry, pelvisGeometry, riderMaterial, shoeGeometry, torsoGeometry, wheelGeometry,
} from './models';
import { KEYS, POSES, type Pose } from './pose';

const THIGH = 0.37, SHIN = 0.37, UPPER = 0.25, FORE = 0.25, SPINE = 0.44;
const TAIL = 9;
const DOWN = new Vector3(0, -1, 0), UP = new Vector3(0, 1, 0);

function buildRider(outlines: boolean) {
  const mat = riderMaterial(), ink = outlines ? inkMaterial() : null;
  const part = (g: BufferGeometry) => inked(g, mat, ink);
  const thigh = limbGeometry(THIGH, 0.088, 0.066, PAL.pants), shin = limbGeometry(SHIN, 0.066, 0.05, PAL.pants, { from: 0.8, color: PAL.jacketBand, r: 0.05 });
  const upper = limbGeometry(UPPER, 0.062, 0.05, PAL.jacket), fore = limbGeometry(FORE, 0.05, 0.04, PAL.jacket, { from: 0.72, color: PAL.jacketBand, r: 0.043 });
  const p = {
    root: new Group(), lean: new Group(), body: new Group(), flip: new Group(),
    board: part(boardGeometry()), wheels: WHEELS.map(([x, z]) => { const w = part(wheelGeometry()); w.position.set(x, 0.047, z); return w; }),
    torso: part(torsoGeometry()), pelvis: part(pelvisGeometry()), head: part(headGeometry()),
    legs: [part(thigh), part(shin), part(thigh), part(shin)], arms: [part(upper), part(fore), part(upper), part(fore)],
    hands: [part(handGeometry()), part(handGeometry())], feet: [part(shoeGeometry()), part(shoeGeometry())],
    scarf: new Mesh(new BufferGeometry(), new MeshToonMaterial({ color: PAL.scarf, side: DoubleSide, gradientMap: toonRamp() })),
    blob: new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: '#1b2047', transparent: true, opacity: 0.4, depthWrite: false })),
  };
  const sg = p.scarf.geometry, idx: number[] = [];
  sg.setAttribute('position', new BufferAttribute(new Float32Array((TAIL + 1) * 6), 3));
  for (let i = 0; i < TAIL; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  sg.setIndex(idx);
  p.scarf.frustumCulled = false; p.scarf.castShadow = true; p.scarf.layers.enable(MIRROR_LAYER);
  const disc: number[] = [0, 0, 0], di: number[] = [];
  for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; disc.push(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.52); if (i < 20) di.push(0, i + 2, i + 1); }
  p.blob.geometry.setAttribute('position', new BufferAttribute(new Float32Array(disc), 3)); p.blob.geometry.setIndex(di);
  p.board.add(...p.wheels);
  p.body.add(p.torso, p.pelvis, p.head, ...p.legs, ...p.arms, ...p.hands, ...p.feet, p.scarf);
  p.flip.add(p.board, p.body);
  p.lean.add(p.flip);
  p.root.add(p.lean);
  p.root.rotation.order = 'YXZ';
  p.board.rotation.order = 'YXZ';
  return p;
}

const v = Array.from({ length: 16 }, () => new Vector3());
const m4 = new Matrix4(), q0 = new Quaternion();

/** Two-bone IK: place `a`/`b` from `from` to `to`, bending toward `pole`. Returns the reached end point in `end`. */
function reach(a: Group, b: Group, la: number, lb: number, from: Vector3, to: Vector3, pole: Vector3, end: Vector3) {
  const dir = v[13].copy(to).sub(from), dist = clamp(dir.length(), 0.08, (la + lb) * 0.998);
  dir.normalize();
  const along = (la * la - lb * lb + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, la * la - along * along));
  const bend = v[14].copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  const mid = v[15].copy(from).addScaledVector(dir, along).addScaledVector(bend, h);
  end.copy(from).addScaledVector(dir, dist);
  a.position.copy(from);
  a.quaternion.setFromUnitVectors(DOWN, bend.copy(mid).sub(from).normalize());
  b.position.copy(mid);
  b.quaternion.setFromUnitVectors(DOWN, bend.copy(end).sub(mid).normalize());
}

export function Skateboarder({ outlines, blobShadow }: { outlines: boolean; blobShadow: boolean }) {
  const r = useMemo(() => buildRider(outlines), [outlines]);
  const st = useRef({ pose: { ...POSES.ride } as Pose, goal: { ...POSES.ride } as Pose, f: {} as Frame, roll: 0, pitch: 0, lean: 0, lag: 0 }).current;

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1), p = world.player, t = world.clock;
    const f = track.frame(p.s, st.f), pos = track.point(p.s, p.d, p.h);

    r.root.position.set(pos.x, pos.y, pos.z);
    // Nose follows the slope on the ground and the flight path in the air.
    const climb = p.grounded ? (p.onRamp && p.speed > 1 ? Math.atan(p.vy / p.speed) : 0) : clamp(p.vy * 0.045, -0.3, 0.4);
    st.pitch = damp(st.pitch, climb, 14, dt);
    r.root.rotation.set(-Math.atan(f.slope) + st.pitch, -f.heading - p.yaw, p.grounded ? -Math.atan(f.bank) : 0);

    const turn = p.steer * clamp(p.speed / 14, 0, 1);
    st.lean = damp(st.lean, p.bailed ? 0 : p.sliding ? p.slideDir * 0.34 : turn * (p.grounded ? 0.36 : 0.16), 9, dt);
    r.lean.rotation.z = -st.lean;

    // --- pose selection ---
    const goal = st.goal, tr = world.tricks.current, k = world.tricks.progress;
    const mix = (to: Pose, w: number) => { for (const key of KEYS) goal[key] = lerp(goal[key], to[key], w); };
    Object.assign(goal, POSES.ride);
    mix(POSES.tuck, p.tuck * (1 - Math.abs(p.steer) * 0.5));
    mix(POSES.brake, p.brake);
    if (p.sliding) mix(p.slideDir > 0 ? POSES.slideRight : POSES.slideLeft, 1);
    if (!p.grounded) { mix(POSES.air, 1); if (tr === 'kickflip' || tr === 'heelflip') mix(POSES.trick, 1); else if (tr) mix(POSES.grab, 1); }
    mix(POSES.crouch, p.landing / GameConfig.player.landStabilise);
    if (world.mode === 'idle' && world.result?.outcome === 'finished') mix(POSES.cheer, 1);
    if (p.bailed) mix(POSES.flail, 1);
    goal.roll += st.lean * 0.4;
    goal.headYaw -= p.steer * 0.35 + clamp(f.kappa * 9, -0.2, 0.2);
    // Rolling vibration and breathing.
    if (p.grounded) goal.hipY += Math.sin(t * 2.1) * 0.008 + Math.sin(t * 31) * 0.004 * clamp(p.speed / 20, 0, 1);
    goal.ly += Math.sin(t * 1.7) * 0.03; goal.ry += Math.sin(t * 1.9 + 1) * 0.03;
    if (p.penalty > 0) { const w = p.penalty * Math.sin(t * 28); goal.roll += w * 0.3; goal.ly += w * 0.3; goal.ry -= w * 0.3; }
    for (const key of KEYS) st.pose[key] = damp(st.pose[key], goal[key], p.grounded ? 13 : 18, dt);
    const o = st.pose;

    // --- tricks ---
    const e = smoothstep(0, 1, k), def = tr ? GameConfig.tricks[tr] : null;
    const spin = def ? def.spin * e * Math.PI * 2 : 0;
    r.flip.rotation.set(0, 0, 0); r.flip.position.set(0, 0, 0);
    if (def?.pitch) {
      const a = e * Math.PI * 2, c = 0.55;
      r.flip.rotation.x = a;
      r.flip.position.set(0, c - Math.cos(a) * c, -Math.sin(a) * c);
    }
    r.board.position.set(0, 0, 0);
    r.board.rotation.set(0, -p.slideAngle + spin, 0);
    if (def?.flip) {
      const a = def.flip * e * Math.PI * 2;
      r.board.rotation.z = a;
      // Flip about the deck rather than the wheels' contact line.
      r.board.position.set(Math.sin(a) * DECK_Y, DECK_Y - Math.cos(a) * DECK_Y, 0);
    }
    const bodyYaw = -p.slideAngle * 0.72 + spin;
    r.body.rotation.set(0, bodyYaw, 0); r.body.position.set(0, 0, 0);

    // --- bail: tumble, then lie still ---
    if (p.bailed) {
      const age = GameConfig.collision.bailTime - p.bailTimer, a = Math.min(age / 0.95, 1), roll = (1 - (1 - a) ** 2) * (Math.PI * 2 - Math.PI / 2 * 0.96);
      const c = lerp(0.6, 0.16, smoothstep(0.35, 1, a));
      r.body.rotation.set(-roll, 0, 0);
      r.body.position.set(0, c - Math.cos(roll) * 0.6 + Math.sin(a * Math.PI) * 0.5, Math.sin(roll) * 0.6);
      r.board.rotation.set(0, age * 5 * Math.exp(-age), Math.min(age * 9, Math.PI));
      r.board.position.set(1.1 * (1 - Math.exp(-3 * age)), Math.abs(Math.sin(Math.min(age * 4, Math.PI))) * 0.5 + 0.12 * Math.min(1, age * 3), -1.8 * (1 - Math.exp(-2 * age)));
    }
    r.root.visible = !(p.invuln > 0 && world.mode === 'racing' && Math.floor(t * 11) % 2 === 0);

    // --- skeleton (body space) ---
    const hipYaw = o.hipYaw, chest = hipYaw + o.twist;
    const fwd = v[0].set(-Math.sin(chest), 0, -Math.cos(chest)), right = v[1].set(Math.cos(chest), 0, -Math.sin(chest));
    const hip = v[2].set(o.hipX, o.hipY + DECK_Y, o.hipZ);
    const spine = v[3].copy(UP).multiplyScalar(Math.cos(o.pitch)).addScaledVector(fwd, Math.sin(o.pitch)).addScaledVector(v[4].set(1, 0, 0), Math.sin(o.roll)).normalize();
    const side = v[4].copy(right).addScaledVector(spine, -right.dot(spine)).normalize(), back = v[5].crossVectors(side, spine);
    r.torso.position.copy(hip);
    r.torso.quaternion.setFromRotationMatrix(m4.makeBasis(side, spine, back));
    r.pelvis.position.copy(hip).addScaledVector(spine, -0.04);
    r.pelvis.rotation.set(0, hipYaw, 0);

    const neck = v[6].copy(hip).addScaledVector(spine, 0.5);
    r.head.position.copy(neck);
    r.head.rotation.set(-o.headPitch - st.pitch * 0.5 - o.pitch * 0.12, o.headYaw + p.slideAngle * 0.55, -o.roll * 0.3, 'YXZ');

    const shoulders = v[7].copy(hip).addScaledVector(spine, SPINE - 0.03);
    const hipR = v[8].set(Math.cos(hipYaw), 0, -Math.sin(hipYaw)), hipF = v[9].set(-Math.sin(hipYaw), 0, -Math.cos(hipYaw));
    for (let i = 0; i < 2; i++) {
      const sgn = i ? 1 : -1;
      const sh = v[10].copy(shoulders).addScaledVector(side, sgn * 0.175);
      const hand = v[11].set(i ? o.rx : o.lx, i ? o.ry : o.ly, i ? o.rz : o.lz).add(sh);
      // Elbows drop and trail.
      const pole = v[12].set(sgn * 0.3, -1, 0.5);
      reach(r.arms[i * 2], r.arms[i * 2 + 1], UPPER, FORE, sh, hand, pole, r.hands[i].position);
      r.hands[i].quaternion.copy(r.arms[i * 2 + 1].quaternion);

      // Left foot leads. Feet stay bolted to the deck even when the body turns less than the board.
      const hp = v[10].copy(hip).addScaledVector(hipR, sgn * 0.085).addScaledVector(UP, -0.06);
      const boardTwist = -p.slideAngle * 0.28, z = (i ? 1 : -1) * o.stance;
      const ankle = v[11].set(Math.sin(boardTwist) * z, DECK_Y + 0.085 + o.lift * (i ? 0.8 : 1), Math.cos(boardTwist) * z);
      const knee = v[12].copy(hipF).addScaledVector(v[13].set(0, 0, sgn), 0.45);
      reach(r.legs[i * 2], r.legs[i * 2 + 1], THIGH, SHIN, hp, ankle, knee, r.feet[i].position);
      r.feet[i].rotation.set(0, (i ? -1.5 : -1.0) + boardTwist, 0);
    }

    for (const w of r.wheels) w.rotation.x -= (p.speed * (p.sliding ? 0.25 : 1) * dt) / 0.047 * 0.35;

    // --- scarf: streams against the direction of travel, lazier when slow ---
    const flow = clamp(p.speed / 22, 0.12, 1), sp = r.scarf.geometry.attributes.position as BufferAttribute;
    st.lag = damp(st.lag, p.steer * 0.5 + p.slideAngle * 0.25, 4, dt);
    const wind = v[10].set(-st.lag, -0.22 - (1 - flow) * 1.1 - p.vy * 0.05, 1).normalize().applyQuaternion(q0.copy(r.body.quaternion).invert());
    const base = v[11].copy(neck).addScaledVector(back, 0.07).addScaledVector(UP, -0.01);
    for (let i = 0; i <= TAIL; i++) {
      const u = i / TAIL, len = u * 0.72, wv = Math.sin(t * 15 - u * 7) * 0.09 * u * (0.4 + flow), wy = Math.sin(t * 11 - u * 6 + 1) * 0.06 * u;
      const x = base.x + wind.x * len + wv, y = base.y + wind.y * len + wy, z = base.z + wind.z * len, hw = lerp(0.035, 0.062, u);
      sp.setXYZ(i * 2, x, y + hw, z); sp.setXYZ(i * 2 + 1, x + 0.02, y - hw, z);
    }
    sp.needsUpdate = true;
    r.scarf.geometry.computeVertexNormals();

    r.blob.visible = blobShadow && r.root.visible;
    if (blobShadow) {
      const g = track.point(p.s, p.d, 0.03);
      r.blob.position.set(g.x, g.y, g.z); r.blob.rotation.copy(r.root.rotation);
      r.blob.scale.setScalar(1 / (1 + p.h * 0.5));
    }
  });
  return <><primitive object={r.root} /><primitive object={r.blob} /></>;
}
