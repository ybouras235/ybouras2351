/** Every gameplay number lives here. Units: metres, seconds, radians, m/s. */
export const GameConfig = {
  sim: { maxStep: 1 / 90, maxFrame: 0.1 },

  player: {
    startS: 12,
    startD: 2.2,
    baseAccel: 5.2,
    /** Terminal speed when rolling / when tucking (accelerate held), before slope is added. */
    cruiseSpeed: 20,
    tuckSpeed: 26.5,
    /** Extra terminal speed per unit of slope (0.06 = 6 % grade). */
    slopeSpeed: 32,
    brakeDecel: 11,
    minRollSpeed: 2.5,
    turnRateSlow: 1.5,
    turnRateFast: 0.72,
    turnFastSpeed: 30,
    steerResponse: 9,
    /** Share of the road's own curvature the board follows by itself. 1 = on rails. */
    roadAssist: 0.7,
    yawRecentre: 1.7,
    maxYaw: 0.62,
    airSteer: 0.3,
    gravity: 15,
    jumpVelocity: 7.1,
    jumpBuffer: 0.14,
    landStabilise: 0.28,
    hardLandVelocity: 8.5,
  },

  slide: {
    minSpeed: 7,
    boardAngle: 1.2,
    turnBoost: 1.75,
    decel: 3.4,
    floorSpeed: 9,
    minScoredTime: 0.4,
    maxScoredTime: 2.5,
  },

  road: {
    halfWidth: 5,
    shoulder: 6,
    railOffset: 6.35,
    grassDrag: 9,
    grassSpeed: 8,
    limit: 8.2,
  },

  collision: {
    playerHalfWidth: 0.32,
    playerHalfLength: 0.4,
    coneSlow: 0.72,
    railSlow: 0.8,
    railBailSpeed: 7,
    penaltyTime: 0.7,
    penaltyControl: 0.45,
    bailTime: 1.9,
    respawnSpeed: 7,
    invulnerable: 2.2,
    maxBails: 5,
    nearMiss: 1.35,
  },

  /** `time` is how long the animation takes; landing before `commit` of it is a failed trick. */
  tricks: {
    ollie: { label: 'Ollie', points: 100, time: 0, flip: 0, spin: 0, pitch: 0 },
    kickflip: { label: 'Kickflip', points: 250, time: 0.5, flip: 1, spin: 0, pitch: 0 },
    heelflip: { label: 'Heelflip', points: 250, time: 0.5, flip: -1, spin: 0, pitch: 0 },
    spin360: { label: '360', points: 350, time: 0.72, flip: 0, spin: 1, pitch: 0 },
    backflip: { label: 'Backflip', points: 600, time: 1.15, flip: 0, spin: 0, pitch: 1 },
  },
  trickCommit: 0.85,

  score: {
    slide: 150,
    landing: 50,
    bigAir: 150,
    bigAirTime: 1.25,
    overObstacle: 200,
    overCar: 500,
    closeCall: 100,
    finish: 1000,
    /** Points per second under par. */
    timeBonus: 40,
    parTime: 130,
    minOllieAir: 0.5,
    comboWindow: 3.6,
    maxMultiplier: 5,
    /** Repeating the trick you just did is worth this fraction each time and does not grow the combo. */
    repeatFactor: 0.5,
  },

  race: { countdown: 3.2 },

  camera: {
    back: 3.5,
    height: 1.5,
    lookAhead: 9,
    fovSlow: 58,
    fovFast: 80,
    roll: 0.2,
  },
};

export type TrickId = keyof typeof GameConfig.tricks;
