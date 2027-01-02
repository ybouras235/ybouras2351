import { clamp, fbm, lerp, smoothstep } from '../math';

/** len in metres, turn in degrees (+ right), slope in percent grade. */
interface Segment { len: number; turn: number; slope: number }

/**
 * The course. Each segment is a curvature profile; integrating them yields a
 * curvature-continuous centreline, so bends ease in and out like a real road
 * rather than kinking at control points.
 */
export const SEGMENTS: Segment[] = [
  { len: 130, turn: 0, slope: 6 },
  { len: 100, turn: 24, slope: 5 },
  { len: 120, turn: -46, slope: 5 },
  { len: 100, turn: 0, slope: 4 },
  { len: 105, turn: 80, slope: 5 },
  { len: 75, turn: 0, slope: 6 },
  { len: 135, turn: -88, slope: 5 },
  { len: 130, turn: 0, slope: 4 },
  { len: 105, turn: 55, slope: 5 },
  { len: 105, turn: -70, slope: 6 },
  { len: 90, turn: 60, slope: 4 },
  { len: 140, turn: 0, slope: 4 },
  { len: 100, turn: -74, slope: 5 },
  { len: 125, turn: 84, slope: 6 },
  { len: 160, turn: 0, slope: 7 },
  { len: 120, turn: -50, slope: 5 },
  { len: 100, turn: 70, slope: 4 },
  { len: 105, turn: -76, slope: 5 },
  { len: 120, turn: 0, slope: 4 },
  { len: 130, turn: 60, slope: 5 },
  { len: 100, turn: -50, slope: 4 },
  { len: 170, turn: 20, slope: 3 },
];
const RUNOUT = 260;
const LEADIN = 60;
const START_Y = 138;

export interface Frame {
  x: number; y: number; z: number;
  /** 0 looks down -z, positive turns right. */
  heading: number;
  slope: number;
  bank: number;
  kappa: number;
}

export class Track {
  /** Distance at which the race ends. */
  readonly finish: number;
  /** Last valid distance (run-out past the line). */
  readonly end: number;
  /** First valid distance (road behind the start). */
  readonly start = -LEADIN;
  readonly n: number;
  private xs: Float64Array; private ys: Float64Array; private zs: Float64Array;
  private hs: Float64Array; private ks: Float64Array; private gs: Float64Array;

  constructor() {
    this.finish = SEGMENTS.reduce((a, s) => a + s.len, 0);
    this.end = this.finish + RUNOUT;
    const n = (this.n = this.end - this.start + 1);
    this.xs = new Float64Array(n); this.ys = new Float64Array(n); this.zs = new Float64Array(n);
    this.hs = new Float64Array(n); this.ks = new Float64Array(n); this.gs = new Float64Array(n);

    const rawSlope = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const s = this.start + i;
      const { seg, t } = this.segmentAt(s);
      // Trapezoid eased over the first and last 30 %; its mean is 0.7.
      const shape = smoothstep(0, 0.3, t) * (1 - smoothstep(0.7, 1, t));
      this.ks[i] = ((seg.turn * Math.PI) / 180 / seg.len / 0.7) * shape;
      rawSlope[i] = seg.slope / 100;
    }
    for (let i = 0; i < n; i++) {
      let sum = 0, c = 0;
      for (let j = Math.max(0, i - 25); j <= Math.min(n - 1, i + 25); j++) { sum += rawSlope[j]; c++; }
      this.gs[i] = sum / c;
    }
    let x = 0, y = START_Y, z = 0, h = 0;
    for (let i = 0; i < n; i++) {
      this.xs[i] = x; this.ys[i] = y; this.zs[i] = z; this.hs[i] = h;
      const mid = h + this.ks[i] / 2;
      x += Math.sin(mid); z -= Math.cos(mid); y -= this.gs[i]; h += this.ks[i];
    }
  }

  private segmentAt(s: number) {
    if (s < 0) return { seg: SEGMENTS[0], t: 0 };
    for (const seg of SEGMENTS) {
      if (s < seg.len) return { seg, t: s / seg.len };
      s -= seg.len;
    }
    return { seg: { len: RUNOUT, turn: 0, slope: 1.2 }, t: s / RUNOUT };
  }

  frame(s: number, out: Frame = {} as Frame): Frame {
    const f = clamp(s - this.start, 0, this.n - 1.001);
    const i = Math.floor(f), t = f - i, j = i + 1;
    out.x = lerp(this.xs[i], this.xs[j], t);
    out.y = lerp(this.ys[i], this.ys[j], t);
    out.z = lerp(this.zs[i], this.zs[j], t);
    out.heading = lerp(this.hs[i], this.hs[j], t);
    out.kappa = lerp(this.ks[i], this.ks[j], t);
    out.slope = lerp(this.gs[i], this.gs[j], t);
    out.bank = clamp(out.kappa * 3.2, -0.075, 0.075);
    return out;
  }

  /** World position of a point `d` metres right of the centreline, `h` above the surface. */
  point(s: number, d: number, h = 0, out: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }) {
    const f = this.frame(s, tmp);
    out.x = f.x + Math.cos(f.heading) * d;
    out.z = f.z + Math.sin(f.heading) * d;
    out.y = f.y - d * f.bank + h;
    return out;
  }

  /** Nearest centreline distance to a world point. z always decreases along the course, which makes this cheap. */
  nearest(x: number, z: number) {
    let lo = 0, hi = this.n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (this.zs[m] > z) lo = m; else hi = m;
    }
    let best = Infinity, bi = lo;
    const from = Math.max(0, lo - 150), to = Math.min(this.n - 1, lo + 150);
    for (let i = from; i <= to; i += 6) {
      const q = (this.xs[i] - x) ** 2 + (this.zs[i] - z) ** 2;
      if (q < best) { best = q; bi = i; }
    }
    for (let i = Math.max(0, bi - 6); i <= Math.min(this.n - 1, bi + 6); i++) {
      const q = (this.xs[i] - x) ** 2 + (this.zs[i] - z) ** 2;
      if (q < best) { best = q; bi = i; }
    }
    const h = this.hs[bi];
    const side = Math.sign((x - this.xs[bi]) * Math.cos(h) + (z - this.zs[bi]) * Math.sin(h)) || 1;
    return { s: this.start + bi, dist: Math.sqrt(best), side };
  }

  /** Standing water, 0..1. Shared by the road texture and the splash/particle code. */
  wetness(s: number, d: number) {
    if (s < 4) return 0;
    const patch = smoothstep(0.5, 0.62, fbm(s * 0.021 + 7.3, 3.1, 2));
    const shape = fbm(d * 0.22 + 40, s * 0.055, 3);
    return smoothstep(0.47, 0.56, shape * 0.72 + patch * 0.24);
  }
}
const tmp = {} as Frame;

export const track = new Track();

/** Guardrails stand on the outside of every real bend. */
const RAIL_KAPPA = 0.0085;
const railFlags = (() => {
  const make = (side: number) => {
    const raw = new Uint8Array(track.n), out = new Uint8Array(track.n);
    for (let i = 0; i < track.n; i++) raw[i] = track.frame(track.start + i).kappa * -side > RAIL_KAPPA ? 1 : 0;
    for (let i = 0; i < track.n; i++) if (raw[i]) out.fill(1, Math.max(0, i - 10), Math.min(track.n, i + 16));
    return out;
  };
  return { left: make(-1), right: make(1) };
})();

export const hasRail = (s: number, side: number) => {
  const i = Math.round(s - track.start);
  return (side < 0 ? railFlags.left : railFlags.right)[i] === 1;
};
