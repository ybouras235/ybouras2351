/** A rider pose. Hands are offsets from the shoulders, hips/feet are in board space; y up, -z forward, +x right. */
export interface Pose {
  hipX: number; hipY: number; hipZ: number;
  /** Direction the hips face, relative to travel (negative = right). */
  hipYaw: number;
  /** Extra shoulder rotation back toward travel. */
  twist: number;
  pitch: number; roll: number;
  headYaw: number; headPitch: number;
  lx: number; ly: number; lz: number;
  rx: number; ry: number; rz: number;
  /** Feet lift off the deck, and stance half-width. */
  lift: number; stance: number;
}

const ride: Pose = {
  hipX: -0.1, hipY: 0.74, hipZ: 0.04, hipYaw: -1.05, twist: 0.72, pitch: 0.5, roll: 0, headYaw: 0, headPitch: 0.05,
  lx: -0.42, ly: -0.02, lz: -0.1, rx: 0.43, ry: 0.02, rz: 0.08, lift: 0, stance: 0.27,
};
export const POSES = {
  ride,
  tuck: { ...ride, hipY: 0.56, hipX: -0.14, pitch: 1.02, twist: 0.85, headPitch: -0.35, lx: -0.1, ly: -0.3, lz: 0.32, rx: 0.12, ry: -0.3, rz: 0.34, stance: 0.25 },
  brake: { ...ride, hipY: 0.84, pitch: 0.16, twist: 0.5, lx: -0.46, ly: 0.16, lz: 0.02, rx: 0.46, ry: 0.14, rz: 0.12 },
  /** Deep slide: low, leaning hard into the turn, inside hand reaching for the road. */
  slideRight: { ...ride, hipX: 0.1, hipY: 0.54, pitch: 0.5, roll: 0.42, twist: 0.5, lx: -0.34, ly: 0.32, lz: -0.06, rx: 0.24, ry: -0.44, rz: 0.06, stance: 0.33 },
  slideLeft: { ...ride, hipX: -0.16, hipY: 0.54, pitch: 0.5, roll: -0.42, twist: 0.5, lx: -0.24, ly: -0.44, lz: 0.02, rx: 0.34, ry: 0.32, rz: 0.04, stance: 0.33 },
  crouch: { ...ride, hipY: 0.52, pitch: 0.8, lx: -0.3, ly: -0.3, lz: 0.12, rx: 0.3, ry: -0.3, rz: 0.16 },
  air: { ...ride, hipY: 0.66, pitch: 0.46, lx: -0.38, ly: 0.28, lz: -0.08, rx: 0.42, ry: 0.24, rz: 0.08, stance: 0.25 },
  trick: { ...ride, hipY: 0.84, pitch: 0.34, lx: -0.42, ly: 0.2, lz: -0.1, rx: 0.36, ry: 0.36, rz: 0.06, lift: 0.27, stance: 0.24 },
  grab: { ...ride, hipY: 0.56, pitch: 0.95, twist: 0.3, lx: -0.1, ly: -0.38, lz: -0.05, rx: 0.1, ry: -0.42, rz: 0.1, stance: 0.22 },
  cheer: { ...ride, hipY: 0.86, pitch: 0.02, twist: 0.7, lx: -0.24, ly: 0.44, lz: 0, rx: 0.24, ry: 0.44, rz: 0 },
  flail: { ...ride, hipY: 0.72, hipYaw: -0.4, twist: 0.2, pitch: 0.2, lx: -0.4, ly: 0.25, lz: -0.2, rx: 0.36, ry: 0.3, rz: 0.2, lift: 0.1, stance: 0.34 },
} satisfies Record<string, Pose>;

export const KEYS = Object.keys(ride) as (keyof Pose)[];
