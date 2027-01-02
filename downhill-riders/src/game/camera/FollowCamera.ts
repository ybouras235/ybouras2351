import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { GameConfig } from '../GameConfig';
import type { GameWorld } from '../GameLoop';
import { clamp, damp, lerp, smoothstep } from '../math';
import { track, type Frame } from '../environment/Track';
import { rampAt } from '../environment/layout';

const C = GameConfig.camera;
const look = new Vector3(), fwd = new Vector3();

/**
 * Chase camera that lives in road space. Its position is always a point above
 * the road behind the rider, so it cannot end up inside a hillside.
 */
export class FollowCamera {
  sensitivity = 1;
  private d = 0; private h = 0; private aim = 0; private roll = 0; private fov = C.fovSlow; private back = C.back;
  private shake = 0;
  private f = {} as Frame;
  private q = { x: 0, y: 0, z: 0 };

  kick(amount: number) { this.shake = Math.max(this.shake, amount); }

  snap(w: GameWorld) { const p = w.player; this.d = p.d; this.h = p.h; this.aim = p.d; this.roll = 0; this.shake = 0; }

  update(cam: PerspectiveCamera, w: GameWorld, dt: number, time: number) {
    const p = w.player, k = this.sensitivity;
    const fast = smoothstep(8, GameConfig.player.tuckSpeed, p.speed);
    this.d = damp(this.d, p.d - Math.sin(p.yaw) * 1.4, 5.5 * k, dt);
    this.aim = damp(this.aim, p.d + p.yaw * 7, 5 * k, dt);
    this.h = damp(this.h, p.h, p.h > this.h ? 5 : 8, dt);
    this.back = damp(this.back, C.back + fast * 0.5 + (p.grounded ? 0 : 0.5), 3, dt);
    this.shake = Math.max(0, this.shake - dt * 1.9);

    const menu = w.mode === 'attract' || w.mode === 'idle';
    const swing = menu ? Math.sin(time * 0.16) * 0.5 + (w.mode === 'idle' ? 0.35 : 0) : 0;
    const back = this.back * Math.cos(swing), lateral = Math.sin(swing) * this.back;
    const cd = clamp(this.d * 0.94 + lateral, -5.6, 5.6);
    const floor = rampAt(p.s - back, cd)?.h ?? 0;
    const height = Math.max(C.height + this.h * 0.62, floor + 0.9);
    const pos = track.point(p.s - back, cd, height, this.q);
    cam.position.set(pos.x, pos.y, pos.z);

    const ahead = track.point(p.s + C.lookAhead, lerp(this.aim, 0, 0.25), 0.9 + this.h * 0.75, this.q);
    look.set(ahead.x, ahead.y, ahead.z);
    if (menu) { const near = track.point(p.s, p.d, 0.95 + p.h, this.q); look.lerp(fwd.set(near.x, near.y, near.z), 0.93); }

    // Bank into bends: road curvature plus the rider's own carving.
    const f = track.frame(p.s + 5, this.f);
    const g = (f.kappa * p.speed * 1.5 + p.steer * 0.42 + (p.sliding ? p.slideDir * 0.35 : 0)) * C.roll;
    this.roll = damp(this.roll, clamp(g, -0.24, 0.24) * clamp(p.speed / 12, 0, 1), 3.4 * k, dt);

    const s = this.shake * this.shake * 0.16;
    cam.position.y += Math.sin(time * 47) * s; cam.position.x += Math.sin(time * 39 + 1) * s;
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.rotateZ(-this.roll + Math.sin(time * 41) * s * 0.25);

    // Portrait phones get a taller field of view so the road stays readable.
    const narrow = clamp(1.25 - cam.aspect, 0, 0.8) * 22;
    this.fov = damp(this.fov, lerp(C.fovSlow, C.fovFast, fast) + narrow, 3, dt);
    // Keep the rider beside the menu column instead of underneath it.
    if (menu && cam.aspect > 1.2) {
      // In units that preserve the aspect ratio, which setViewOffset overwrites.
      const W = cam.aspect * 100;
      cam.setViewOffset(W, 100, W * -0.24, 0, W, 100);
    } else if (cam.view?.enabled) cam.clearViewOffset();
    if (Math.abs(cam.fov - this.fov) > 0.01) cam.fov = MathUtils.clamp(this.fov, 40, 105);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
