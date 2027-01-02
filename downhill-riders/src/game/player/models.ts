import {
  BackSide, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, LatheGeometry, Mesh, MeshBasicMaterial, MeshToonMaterial,
  BoxGeometry, Shape, ExtrudeGeometry, SphereGeometry, TorusGeometry, Vector2, type Material,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { at, merge, paint } from '../render/geo';
import { PAL } from '../render/palette';
import { toonRamp } from '../render/textures';
import { MIRROR_LAYER } from '../render/mirror';

export const riderMaterial = () => new MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });

/** Inverted-hull ink line. */
export function inkMaterial() {
  const m = new MeshBasicMaterial({ color: new Color(PAL.ink), side: BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.0085;');
  };
  return m;
}

export function inked(geo: BufferGeometry, mat: Material, ink: Material | null): Group {
  const g = new Group(), m = new Mesh(geo, mat);
  m.castShadow = true;
  m.layers.enable(MIRROR_LAYER);
  g.add(m);
  if (ink) {
    // Welded so the hull has no cracks along hard edges.
    const hull = geo.clone();
    for (const name of Object.keys(hull.attributes)) if (name !== 'position') hull.deleteAttribute(name);
    const welded = mergeVertices(hull, 1e-4);
    welded.computeVertexNormals();
    g.add(new Mesh(welded, ink));
  }
  return g;
}

/** Tapered limb hanging from the origin down -y, with rounded ends. */
export function limbGeometry(len: number, r0: number, r1: number, color: string, cuff?: { from: number; color: string; r?: number }) {
  const pts: Vector2[] = [], N = 5;
  for (let i = 0; i <= N; i++) { const a = (i / N) * (Math.PI / 2); pts.push(new Vector2(Math.cos(Math.PI / 2 - a) * r1, -len - Math.sin(Math.PI / 2 - a) * r1)); }
  for (let i = 0; i <= N; i++) { const a = (i / N) * (Math.PI / 2); pts.push(new Vector2(Math.max(0.0001, Math.cos(a) * r0), Math.sin(a) * r0)); }
  const body = paint(new LatheGeometry(pts, 12), color);
  if (!cuff) return body;
  const r = (cuff.r ?? (r0 + r1) / 2) + 0.008, l = len * (1 - cuff.from) + r1 * 0.6;
  return merge([body, at(paint(new CylinderGeometry(r, r * 0.96, l, 12), cuff.color), 0, -len * cuff.from - l / 2, 0)]);
}

/** Jacket: origin at the hips, +y up the spine, -z chest. */
export function torsoGeometry() {
  const prof: [number, number, number][] = [[-0.07, 0.178, 0.135], [-0.04, 0.184, 0.14], [0.12, 0.158, 0.118], [0.28, 0.18, 0.126], [0.38, 0.192, 0.122], [0.45, 0.165, 0.1], [0.5, 0.075, 0.066], [0.53, 0.05, 0.05]];
  const shell = (from: number, to: number, c: string, grow = 0) => {
    const g = new CylinderGeometry(1, 1, 1, 18, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = from + (p.getY(i) + 0.5) * (to - from);
      let k = 0; while (k < prof.length - 2 && prof[k + 1][0] < y) k++;
      const [y0, w0, d0] = prof[k], [y1, w1, d1] = prof[k + 1], t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
      p.setXYZ(i, p.getX(i) * (w0 + (w1 - w0) * t + grow), y, p.getZ(i) * (d0 + (d1 - d0) * t + grow));
    }
    g.computeVertexNormals();
    return paint(g, c);
  };
  const hood = new SphereGeometry(0.115, 14, 10).scale(1.15, 0.72, 0.8);
  return merge([
    shell(-0.07, 0.53, PAL.jacket), shell(0.25, 0.33, PAL.jacketBand, 0.004), shell(-0.075, -0.035, '#d8432a', 0.006),
    at(paint(hood, '#d8432a'), 0, 0.47, 0.1, 0.5),
    at(paint(new TorusGeometry(0.075, 0.028, 8, 16), PAL.scarf), 0, 0.52, 0, Math.PI / 2),
  ]);
}

export const pelvisGeometry = () => paint(new SphereGeometry(0.15, 14, 10).scale(1.08, 0.86, 0.92), PAL.pants);

/** Head with open-face helmet and bun; origin at the base of the neck, face toward -z. */
export function headGeometry() {
  const c = 0.17;
  return merge([
    at(paint(new CylinderGeometry(0.046, 0.05, 0.12, 10), PAL.skin), 0, 0.03, 0),
    at(paint(new SphereGeometry(0.118, 18, 14).scale(0.94, 1.08, 0.98), PAL.skin), 0, c, 0),
    at(paint(new SphereGeometry(0.127, 18, 14).scale(0.98, 1.02, 0.98), PAL.hair), 0, c - 0.008, 0.018),
    at(paint(new SphereGeometry(0.143, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1, 1.0, 1.1), PAL.helmet), 0, c + 0.022, 0.006, -0.1),
    at(paint(new TorusGeometry(0.14, 0.012, 6, 24).scale(1, 1.1, 1), PAL.ink), 0, c + 0.016, 0.006, Math.PI / 2 - 0.1),
    at(paint(new BoxGeometry(0.05, 0.012, 0.3), PAL.jacketBand), 0, c + 0.163, 0.01, -0.1),
    at(paint(new IcosahedronGeometry(0.058, 2), PAL.hair), 0, c - 0.062, 0.128),
    at(paint(new BoxGeometry(0.024, 0.036, 0.01), PAL.ink), -0.042, c, -0.113), at(paint(new BoxGeometry(0.024, 0.036, 0.01), PAL.ink), 0.042, c, -0.113),
    at(paint(new BoxGeometry(0.04, 0.008, 0.01), '#b05a48'), 0, c - 0.055, -0.108),
  ]);
}

/** Skate shoe, origin at the ankle, toe toward -z. */
export const shoeGeometry = () => merge([
  at(paint(new CapsuleGeometry(0.052, 0.13, 6, 12), PAL.shoe), 0, -0.035, -0.035, Math.PI / 2),
  at(paint(new BoxGeometry(0.098, 0.028, 0.245), PAL.jacket), 0, -0.078, -0.036),
  at(paint(new CylinderGeometry(0.053, 0.056, 0.08, 10), PAL.shoe), 0, 0.01, 0.015),
]);

export const handGeometry = () => paint(new SphereGeometry(0.05, 10, 8).scale(0.9, 1.15, 0.8), PAL.ink);

export const DECK_Y = 0.13;

/** Deck with kicked nose and tail, trucks and graphic; origin on the ground under its centre. */
export function boardGeometry() {
  const L = 0.43, W = 0.118;
  const kick = (g: BufferGeometry) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const e = Math.max(0, Math.abs(p.getZ(i)) - 0.27); p.setY(i, p.getY(i) + e * e * 2.6 + Math.abs(p.getX(i)) ** 2 * 0.6); }
    g.computeVertexNormals();
    return g;
  };
  // A finely sliced box squeezed into the popsicle outline, so there are vertices to bend.
  const deck = (y: number, th: number, grow: number, c: string) => {
    const g = new BoxGeometry(1, th, 1, 6, 1, 28), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i) * 2 * (L + grow), over = Math.max(0, Math.abs(z) - (L - W));
      const w = Math.sqrt(Math.max(0.0004, (W + grow) ** 2 - over * over));
      p.setXYZ(i, p.getX(i) * 2 * w, p.getY(i) + y, z);
    }
    return paint(kick(g), c);
  };
  const bolt = new Shape();
  ([[-0.07, -0.17], [0.045, -0.03], [-0.005, -0.01], [0.07, 0.17], [-0.045, 0.03], [0.005, 0.01]] as const).forEach(([x, y], i) => (i ? bolt.lineTo(x, y) : bolt.moveTo(x, y)));
  const graphic = new ExtrudeGeometry(bolt, { depth: 0.002, bevelEnabled: false });
  const parts = [
    deck(DECK_Y - 0.004, 0.006, -0.004, '#2c2f48'), deck(DECK_Y - 0.014, 0.014, 0, PAL.deck), deck(DECK_Y - 0.023, 0.005, -0.006, '#ffd98a'),
    at(paint(graphic, PAL.deckArt), 0, DECK_Y - 0.027, 0, Math.PI / 2),
  ];
  for (const z of [-0.235, 0.235]) parts.push(
    at(paint(new BoxGeometry(0.07, 0.03, 0.09), PAL.metal), 0, 0.09, z),
    at(paint(new CylinderGeometry(0.014, 0.014, 0.2, 8), PAL.metal), 0, 0.055, z, 0, 0, Math.PI / 2),
  );
  return merge(parts);
}

export const wheelGeometry = () => merge([
  paint(new CylinderGeometry(0.047, 0.047, 0.05, 16).rotateZ(Math.PI / 2), PAL.wheel),
  paint(new CylinderGeometry(0.02, 0.02, 0.054, 8).rotateZ(Math.PI / 2), '#fff6ea'),
  // Off-centre studs make the spin visible.
  at(paint(new BoxGeometry(0.053, 0.014, 0.014), PAL.ink), 0, 0.031, 0), at(paint(new BoxGeometry(0.053, 0.014, 0.014), PAL.ink), 0, -0.031, 0),
]);
export const WHEELS = [[-0.098, -0.235], [0.098, -0.235], [-0.098, 0.235], [0.098, 0.235]];
