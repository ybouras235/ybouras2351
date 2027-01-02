import { GameConfig } from '../GameConfig';
import { clamp, damp, lerp } from '../math';
import { hasRail, track, type Frame } from '../environment/Track';
import { rampAt } from '../environment/layout';
import type { Emit } from '../events';
import type { InputState } from './input';
import type { TrickSystem } from './TrickSystem';
import type { ScoreSystem } from '../systems/ScoreSystem';

const P = GameConfig.player, SL = GameConfig.slide, R = GameConfig.road, K = GameConfig.collision;

/**
 * Arcade rider in road space: s along the course, d to the right, h above the
 * surface. Working in road space is what keeps the board glued to the road at
 * any speed, and makes every collision test a 2D box check.
 */
export class PlayerController {
  s = P.startS; d = P.startD; h = 0;
  speed = 0;
  /** Travel direction relative to the road. */
  yaw = 0;
  vy = 0;
  grounded = true;
  steer = 0;
  tuck = 0;
  brake = 0;

  sliding = false;
  slideDir = 1;
  slideTime = 0;
  /** Smoothed board angle, for rendering. */
  slideAngle = 0;

  bailed = false;
  bailTimer = 0;
  bails = 0;
  invuln = 0;
  penalty = 0;
  landing = 0;
  onGrass = false;
  onRamp = false;
  sensitivity = 1;
  private jumpBuffer = 0;
  private frame = {} as Frame;

  constructor(private tricks: TrickSystem, private score: ScoreSystem, private emit: Emit) {}

  get control() { return this.penalty > 0 ? K.penaltyControl : 1; }

  update(dt: number, input: InputState) {
    this.penalty = Math.max(0, this.penalty - dt);
    this.landing = Math.max(0, this.landing - dt);
    if (this.bailed) return this.updateBail(dt);
    this.invuln = Math.max(0, this.invuln - dt);

    const f = track.frame(this.s, this.frame);
    this.updateSpeed(dt, input, f);
    this.updateSteering(dt, input, f);
    this.move(dt, f);
    this.updateVertical(dt, input);
    this.updateEdges(dt);
  }

  private updateSpeed(dt: number, input: InputState, f: Frame) {
    this.tuck = damp(this.tuck, this.grounded && !this.sliding ? input.throttle : 0, 7, dt);
    this.brake = damp(this.brake, this.grounded ? input.brake : 0, 9, dt);
    if (!this.grounded) return;
    if (input.brake > 0.1) {
      this.speed = Math.max(0, this.speed - P.brakeDecel * input.brake * dt);
    } else if (this.sliding) {
      if (this.speed > SL.floorSpeed) this.speed -= SL.decel * dt;
    } else {
      const top = lerp(P.cruiseSpeed, P.tuckSpeed, input.throttle) + (f.slope - 0.05) * P.slopeSpeed;
      const accel = P.baseAccel * (1 + 0.5 * input.throttle) * (1 - (this.speed / top) ** 2);
      this.speed = Math.max(this.speed + Math.max(accel, -4) * dt, Math.min(this.speed, P.minRollSpeed));
    }
    if (this.onGrass && this.speed > R.grassSpeed) this.speed -= R.grassDrag * dt;
  }

  private updateSteering(dt: number, input: InputState, f: Frame) {
    this.steer = damp(this.steer, clamp(input.steer, -1, 1), P.steerResponse, dt);
    const canSlide = this.grounded && this.speed > SL.minSpeed && !this.onRamp;
    if (input.slide && canSlide && !this.sliding) {
      this.sliding = true;
      this.slideTime = 0;
      this.slideDir = Math.sign(Math.abs(input.steer) > 0.15 ? input.steer : f.kappa) || this.slideDir;
      this.emit({ type: 'slideStart' });
    } else if (this.sliding && (!input.slide || !canSlide)) this.endSlide(true);
    if (this.sliding) this.slideTime += dt;
    this.slideAngle = damp(this.slideAngle, this.sliding ? this.slideDir * SL.boardAngle : 0, this.sliding ? 12 : 9, dt);

    let rate = lerp(P.turnRateSlow, P.turnRateFast, clamp(this.speed / P.turnFastSpeed, 0, 1)) * this.sensitivity * this.control;
    if (this.sliding) rate *= SL.turnBoost;
    if (!this.grounded) rate *= P.airSteer;
    // Turning in place is not a thing on a skateboard.
    rate *= clamp(this.speed / 4, 0, 1);
    this.yaw += this.steer * rate * dt;
    // The road turns beneath us; the assist covers most, not all, of it.
    const assist = this.grounded ? P.roadAssist : 1;
    this.yaw -= f.kappa * this.speed * (1 - assist) * dt;
    this.yaw -= this.yaw * P.yawRecentre * (1 - 0.65 * Math.abs(this.steer)) * dt;
    this.yaw = clamp(this.yaw, -P.maxYaw, P.maxYaw);
  }

  private move(dt: number, f: Frame) {
    this.s += ((this.speed * Math.cos(this.yaw)) / Math.max(0.5, 1 - f.kappa * this.d)) * dt;
    this.d += this.speed * Math.sin(this.yaw) * dt;
  }

  private updateVertical(dt: number, input: InputState) {
    this.jumpBuffer = input.jump ? P.jumpBuffer : Math.max(0, this.jumpBuffer - dt);
    input.jump = false;
    const ramp = rampAt(this.s, this.d);
    const floor = ramp?.h ?? 0;

    if (this.grounded) {
      // Rolling in from the side of a ramp: a bump, not a teleport.
      if (floor - this.h > 0.3) {
        this.hit('ramp', 0.7);
        this.s -= 0.5; this.d += Math.sin(this.yaw) > 0 ? -0.5 : 0.5;
        return;
      }
      const leftRamp = this.onRamp && !ramp && this.h > 0.25;
      const jump = this.jumpBuffer > 0;
      if (leftRamp || jump) {
        const lift = ramp ? ramp.slope * this.speed : leftRamp ? this.vy : 0;
        this.endSlide(true);
        this.vy = Math.min(lift, 6) * (jump ? 0.55 : 1) + (jump ? P.jumpVelocity : 0);
        this.jumpBuffer = 0;
        this.grounded = false;
        this.onRamp = false;
        this.tricks.takeOff();
        this.emit({ type: 'jump', ramp: lift > 0 });
      } else {
        this.h = floor;
        this.onRamp = !!ramp;
        this.vy = ramp ? ramp.slope * this.speed : 0;
      }
      input.spin = input.flip = false;
      return;
    }

    if (input.flip) this.tricks.request(input.steer < -0.4 ? 'heelflip' : 'kickflip');
    if (input.spin) this.tricks.request(input.brake > 0.4 ? 'backflip' : 'spin360');
    input.spin = input.flip = false;

    this.vy -= P.gravity * dt;
    this.h += this.vy * dt;
    this.tricks.update(dt);
    if (this.h <= floor && this.vy <= (ramp ? ramp.slope * this.speed : 0)) this.touchDown(floor);
  }

  private touchDown(floor: number) {
    const hard = this.vy < -P.hardLandVelocity;
    const airTime = this.tricks.airTime;
    this.h = floor; this.vy = 0;
    this.grounded = true;
    if (!this.tricks.land()) return this.bail('Landed mid-trick');
    this.landing = P.landStabilise;
    if (hard) this.speed *= 0.94;
    this.emit({ type: 'land', hard, airTime });
  }

  private updateEdges(dt: number) {
    const side = Math.sign(this.d), a = Math.abs(this.d);
    this.onGrass = this.grounded && a > R.shoulder;
    if (a > R.railOffset - 0.3 && this.h < 0.9 && hasRail(this.s, side)) {
      const into = this.speed * Math.sin(this.yaw) * side;
      this.d = side * (R.railOffset - 0.32);
      if (into > K.railBailSpeed && this.invuln <= 0) return this.bail('Guardrail');
      if (into > 0.4) {
        this.yaw = -side * Math.max(0.05, Math.abs(this.yaw) * 0.35);
        if (into > 1.2) this.hit('rail', K.railSlow);
      }
      return;
    }
    // Open verge: the slope shepherds the rider back before the trees.
    if (a > R.limit - 1) this.yaw = damp(this.yaw, -side * 0.25, 6, dt);
    if (a > R.limit) this.d = side * R.limit;
  }

  endSlide(pay: boolean) {
    if (!this.sliding) return;
    this.sliding = false;
    this.emit({ type: 'slideEnd' });
    if (pay && this.slideTime >= SL.minScoredTime) {
      const t = Math.min(this.slideTime, SL.maxScoredTime);
      this.score.award([{ key: 'slide', label: this.slideTime > 1.6 ? 'Long slide' : 'Slide', points: GameConfig.score.slide * t }]);
    }
    this.slideTime = 0;
  }

  /** A stumble: lose speed and some control, lose the combo, keep riding. */
  hit(what: string, slow: number) {
    this.speed *= slow;
    this.penalty = K.penaltyTime;
    this.endSlide(false);
    this.score.break();
    this.emit({ type: 'hit', what });
  }

  bail(reason: string) {
    if (this.bailed || this.invuln > 0) return;
    this.bailed = true;
    this.bailTimer = K.bailTime;
    this.bails++;
    this.endSlide(false);
    this.tricks.cancel();
    this.score.break();
    this.onRamp = false;
    this.emit({ type: 'bail', reason, left: K.maxBails - this.bails });
  }

  private updateBail(dt: number) {
    this.speed = Math.max(0, this.speed - 16 * dt);
    this.s += this.speed * 0.6 * dt;
    this.slideAngle = damp(this.slideAngle, 0, 6, dt);
    this.h = Math.max(0, this.h + (this.vy -= P.gravity * dt) * dt);
    if (this.h === 0) this.vy = 0;
    this.bailTimer -= dt;
    if (this.bailTimer > 0 || this.bails >= K.maxBails) return;
    this.bailed = false;
    this.grounded = true;
    this.h = 0; this.vy = 0; this.yaw = 0; this.steer = 0;
    this.s += 2.5;
    while (rampAt(this.s, this.d)) this.s += 1;
    this.d = clamp(this.d, -3, 3);
    this.speed = K.respawnSpeed;
    this.invuln = K.invulnerable;
    this.emit({ type: 'respawn' });
  }
}
