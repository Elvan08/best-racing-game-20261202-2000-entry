// Tuning and palette for EMBER RING — Volcano Circuit GP: every number the physics,
// the AI and the renderer share lives here, so one edit re-tunes the whole game.

/** The fixed simulation step, in seconds: the world always advances in these. */
export const STEP = 1 / 60;

/** Logical canvas size: the whole circuit fits this one screen, start to finish. */
export const FIELD = { width: 1280, height: 720 };

/** Race shape: three laps, six cars, the player plus five AI rivals. */
export const RACE = { laps: 3, cars: 6 };

/** localStorage key for the player's best lap, kept between visits. */
export const BEST_LAP_KEY = 'ember-ring-best-lap-ms';

/**
 * Car physics, in pixels and seconds. Top speed is about 345 px/s (shown as
 * ~300 km/h); the drift numbers are what make the handbrake worth pulling:
 * grip collapses, the nose swings faster, and the engine stops pushing.
 */
export const CAR = {
  length: 34,
  width: 17,
  radius: 14,
  topSpeed: 335,
  reverseSpeed: 95,
  accel: 265,
  brake: 430,
  drag: 0.55,
  rollDrag: 1.1,
  grip: 9.5,
  driftGrip: 2.1,
  steerRate: 2.75,
  driftSteerRate: 4.3,
  shoulderGrip: 6.5,
  offroadGrip: 4.2,
  offroadDrag: 2.6,
  offroadTopSpeed: 148,
  shoulderTopSpeed: 252,
};

/** Track cross-section, in pixels from the centreline out. */
export const TRACK = {
  asphaltHalf: 48,
  shoulderHalf: 59,
};

/** Display scale: pixel speed to the km/h the HUD shows. */
export const KMH = 0.87;

/**
 * The six entrants. Each has a paint, a body style the renderer tells apart by
 * silhouette (wing, stripe, dome or plain), a name, and for the AI a pace and a
 * nerve: pace scales its top speed, nerve how late it brakes for corners.
 */
export const ENTRANTS = [
  { name: 'YOU', paint: '#ff7a1a', trim: '#ffffff', style: 'stripe', pace: 1, nerve: 1 },
  { name: 'VEX', paint: '#19c2b8', trim: '#083b38', style: 'wing', pace: 0.985, nerve: 0.97 },
  { name: 'MIRA', paint: '#8b5cf6', trim: '#ffffff', style: 'dome', pace: 0.972, nerve: 1.02 },
  { name: 'SOL', paint: '#f5c518', trim: '#7a2d0e', style: 'plain', pace: 0.958, nerve: 0.94 },
  { name: 'ASH', paint: '#e8e6df', trim: '#d43a2f', style: 'wing', pace: 0.966, nerve: 1 },
  { name: 'NOX', paint: '#3f6fd8', trim: '#0d1b3a', style: 'stripe', pace: 0.949, nerve: 0.92 },
];

/** Colours of the volcano, the ash field and the road. */
export const PALETTE = {
  ash: '#181008',
  ashLight: '#241a10',
  rock: '#2c1e12',
  cone: '#33241a',
  coneDark: '#20140c',
  crater: '#ff5a00',
  lava: '#ffb03a',
  lavaCore: '#ffe9a8',
  shoulder: '#4a2c1c',
  asphalt: '#33373d',
  asphaltEdge: '#cfd3d8',
  kerbRed: '#c93b2e',
  kerbWhite: '#e8e6df',
  smoke: 'rgba(216,210,200,',
  spark: '#ffcf5e',
  hudPanel: 'rgba(10,8,6,0.55)',
  hudText: '#f5efe4',
  hudAccent: '#ffb03a',
};
