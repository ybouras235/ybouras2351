// Procedural flower geometry: petals are bent parametric sheets, all merged per species.
import { BufferGeometry, BufferAttribute, Color } from 'three';

class Mesh {
  constructor() { this.p = []; this.a = []; this.i = []; }
  sheet(nu, nv, f) {
    const b = this.p.length / 3;
    for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) { const r = f(u / nu, v / nv); this.p.push(...r[0]); this.a.push(...r[1]); }
    for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
      const k = b + v * (nu + 1) + u; this.i.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2);
    }
  }
  tube(path, rad, part, seg = 10) {
    this.sheet(6, seg, (u, v) => {
      const c = path(v), d = path(Math.min(1, v + .01)), e = path(Math.max(0, v - .01));
      let t = [d[0] - e[0], d[1] - e[1], d[2] - e[2]]; const l = Math.hypot(...t) || 1; t = t.map(x => x / l);
      const ref = Math.abs(t[1]) > .8 ? [1, 0, 0] : [0, 1, 0];
      let s = [t[1] * ref[2] - t[2] * ref[1], t[2] * ref[0] - t[0] * ref[2], t[0] * ref[1] - t[1] * ref[0]]; const m = Math.hypot(...s); s = s.map(x => x / m);
      const w = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
      const a = u * Math.PI * 2, r = rad(v), cs = Math.cos(a) * r, sn = -Math.sin(a) * r;
      return [[0, 1, 2].map(k => c[k] + s[k] * cs + w[k] * sn), [v, u, part, 0]];
    });
  }
  ball(c, r, part, sy = 1) {
    this.sheet(6, 4, (u, v) => { const a = -u * Math.PI * 2, b = v * Math.PI, s = Math.sin(b) * r;
      return [[c[0] + Math.cos(a) * s, c[1] - Math.cos(b) * r * sy, c[2] + Math.sin(a) * s], [v, u, part, 0]]; });
  }
  done() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('aP', new BufferAttribute(new Float32Array(this.a), 4));
    g.setIndex(this.i); g.computeVertexNormals(); return g;
  }
}

function petals(m, n, o) {
  for (let k = 0; k < n; k++) {
    const th = (k / n) * Math.PI * 2 + (o.off || 0), rnd = (k * .618 + .17) % 1;
    const dx = Math.cos(th), dz = Math.sin(th), L = o.len * (.96 + .08 * rnd);
    m.sheet(o.nu || 14, o.nv || 16, (uu, t) => {
      const u = uu * 2 - 1, w = o.width(t) * u, r = .025 + L * o.reach(t) * (1 - .0 * u * u);
      // outer edge is rounded by pulling the corners back
      const back = (o.round || 0) * u * u * t * t, ruf = (o.ruffle || 0) * Math.sin(u * 7 + rnd * 9 + t * 3) * t * t * t * (.35 + Math.abs(u));
      const y = o.rise(t) + (o.cup || 0) * u * u * (1 - t * .5) * t + (o.twist || 0) * u * (t * .8 + .2) + ruf - (o.keel || 0) * (1 - Math.min(1, Math.abs(u) * 3)) * t * (1 - t);
      const sw = w + (o.sweep || 0) * t * t, rr = r - back;
      return [[dx * rr - dz * sw, y, dz * rr + dx * sw], [t, u, 0, rnd]];
    });
  }
}
const calyx = (m, r, h) => m.tube(t => [0, -h + h * 1.05 * t, 0], t => r * (.25 + .75 * Math.sqrt(t)), 1, 5);

function hibiscus(bright) {
  const m = new Mesh();
  petals(m, 5, { len: bright ? .60 : .64, width: t => .035 + .315 * Math.pow(Math.sin(Math.min(1, t * .80 + .02) * Math.PI * .70), 1.25), reach: t => t,
    rise: t => .24 * Math.sin(t * 1.9) - .07 * t * t * t, cup: .045, twist: .072, ruffle: .036, round: .10, sweep: .05, keel: .015, nu: 18, nv: 18 });
  const P = t => [.10 * t * t + .01, .02 + .42 * t, .05 * t * t];
  m.tube(P, t => .020 - .008 * t, 2, 10);
  for (let i = 0; i < 34; i++) { const t = .42 + .5 * i / 34, a = i * 2.4, c = P(t), l = .045 + .012 * Math.sin(i * 5);
    m.ball([c[0] + Math.cos(a) * l, c[1] + .012, c[2] + Math.sin(a) * l], .0125, 3); }
  for (let i = 0; i < 5; i++) { const a = i * 1.2566, c = P(1); m.tube(t => [c[0] + Math.cos(a) * .045 * t, c[1] + .04 * t, c[2] + Math.sin(a) * .045 * t], () => .004, 2, 2); m.ball([c[0] + Math.cos(a) * .046, c[1] + .043, c[2] + Math.sin(a) * .046], .014, 2); }
  calyx(m, .055, .12); return m.done();
}
function lily() {
  const m = new Mesh();
  const o = { len: .74, width: t => .022 + .135 * Math.pow(Math.sin(Math.pow(t, .82) * Math.PI), .8) * (1 - .18 * t), reach: t => Math.sin(t * 1.62) * .98,
    rise: t => .30 * Math.sin(Math.min(1, t * 1.25) * 1.75) * (1 - .0 * t) - .17 * Math.pow(t, 3.2), cup: .09, ruffle: .016, keel: .035, nu: 12, nv: 22 };
  petals(m, 3, { ...o, width: t => o.width(t) * .84, len: .76 });
  const base = m.p.length; petals(m, 3, { ...o, off: Math.PI / 3, width: t => o.width(t) * 1.22 });
  for (let i = base + 1; i < m.p.length; i += 3) m.p[i] += .018;
  for (let i = 0; i < 6; i++) { const a = i * 1.0472 + .3, c = Math.cos(a), s = Math.sin(a), q = t => [c * .25 * t * t, .03 + .40 * t, s * .25 * t * t];
    m.tube(q, () => .006, 1, 7); const e = q(1); m.tube(t => [e[0] - s * .05 * (t * 2 - 1), e[1] + .006, e[2] + c * .05 * (t * 2 - 1)], t => .017 * Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)), 4, 6); }
  m.tube(t => [.03 * t, .03 + .46 * t, .02 * t], t => .009 + .008 * t * t * t, 1, 6); m.ball([.03, .495, .02], .022, 1, .7);
  calyx(m, .04, .1); return m.done();
}
function plumeria() {
  const m = new Mesh();
  petals(m, 5, { len: .50, width: t => .035 + .205 * Math.pow(Math.sin(Math.pow(t, 1.05) * 2.30), .85), reach: t => t, rise: t => .19 * Math.sin(t * 1.8) - .02 * t * t,
    cup: .035, twist: .085, round: .16, sweep: .07, nu: 14, nv: 16 });
  calyx(m, .03, .1); return m.done();
}

export const SPECIES = [
  { id: 'hibiscus', name: 'Hibiscus', geo: () => hibiscus(false), R: .60, scale: .98, tip: '#f9b4c0', mid: '#f48aa2', throat: '#a80f3d', glow: [1.05, .62, .62], mark: [.34, 0, 0, .13] },
  { id: 'bright', name: 'Bright', label: 'Bright hibiscus', geo: () => hibiscus(true), R: .56, scale: .98, tip: '#ff5a2e', mid: '#f7321f', throat: '#8c0626', glow: [1.15, .48, .25], mark: [.25, 0, 0, .18] },
  { id: 'lily', name: 'Lily', geo: lily, R: .66, scale: .96, tip: '#fff4f4', mid: '#fbd3de', throat: '#d4477c', glow: [.80, .72, .62], mark: [.06, .55, .85, .05] },
  { id: 'plumeria', name: 'Plumeria', geo: plumeria, R: .47, scale: 1.02, tip: '#fffaf0', mid: '#fff1cf', throat: '#ffb21c', glow: [.85, .74, .5], mark: [.50, 0, 0, .03] },
].map(s => ({ ...s, tip: new Color(s.tip), mid: new Color(s.mid), throat: new Color(s.throat) }));
