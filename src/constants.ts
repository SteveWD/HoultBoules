// World units: stylised (≈ 23cm per unit). y increases up the pitch.
export const PITCH_W = 4.5;
export const PITCH_L = 10;

export const BOULE_R = 0.16;
export const JACK_R = 0.075;
export const CM_PER_UNIT = 23.4;

export const CIRCLE = { x: PITCH_W / 2, y: 0.9, r: 0.38 };

/** Rolling deceleration on gravel (units/s²). */
export const FRICTION = 1.6;
/** Air time per unit of launch speed (s). */
export const AIR_K = 0.06;
/** Fraction of speed kept on landing. */
export const LAND_KEEP = 0.8;
/** Lateral acceleration from full spin (units/s²). */
export const SPIN_ACCEL = 0.16;
export const RESTITUTION = 0.82;

/** Flick: target distance per unit of finger speed (world units/s). */
export const FLICK_K = 0.45;
export const MAX_DIST = 12;
export const MIN_DIST = 0.6;

export const BOULES_PER_SIDE = 4;
export const WIN_SCORE = 13;

/** Valid jack distance from the circle. */
export const JACK_MIN = 4.5;
export const JACK_MAX = 8.5;
export const JACK_SIDE_MARGIN = 0.4;
