export type QualityId = 'low' | 'medium' | 'high';

export interface Quality {
  /** Upper bound on device pixel ratio. */
  dpr: number;
  shadowMap: number;
  /** Height in px of the puddle mirror pass; 0 falls back to reflecting only the painted sky. */
  mirror: number;
  trees: number;
  grass: number;
  /** Metres of scenery kept ahead of the rider. */
  drawDistance: number;
  outlines: boolean;
}

export const QUALITY: Record<QualityId, Quality> = {
  low: { dpr: 1, shadowMap: 0, mirror: 0, trees: 0.45, grass: 0.25, drawDistance: 320, outlines: false },
  medium: { dpr: 1.5, shadowMap: 1024, mirror: 256, trees: 0.55, grass: 0.45, drawDistance: 420, outlines: true },
  high: { dpr: 2, shadowMap: 2048, mirror: 512, trees: 1, grass: 1, drawDistance: 700, outlines: true },
};
