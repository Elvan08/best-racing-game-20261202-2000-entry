// The circuit: a closed Catmull-Rom spline through hand-placed control points —
// a long bottom straight under the volcano, a tight hairpin spiked into the east
// shoulder, a fast northern sweep and a kink on the west descent. Everything the
// rest of the game needs to know about the road is precomputed here: samples
// along the centreline, arc lengths, curvature, a corner speed profile for the
// AI, surface tests and progress projection.

import { CAR, TRACK } from './config.js';

/**
 * Control points of the centreline, in driving order: east along the bottom
 * straight, up and back through the hairpin, west across the north, down the
 * west side and home. The volcano crater sits in the middle of the infield.
 */
const CONTROL_POINTS = [
  [398, 592], [700, 600], [938, 568], [1046, 514], [1108, 452], [1066, 356],
  [954, 324], [868, 208], [712, 140], [520, 130], [408, 158], [338, 240],
  [302, 358], [318, 488], [350, 556],
];

/** Samples per control-point segment: 15 segments make 720 samples. */
const SAMPLES_PER_SEGMENT = 48;

/** The volcano the circuit rings: centre and crater radius, for the renderer. */
export const VOLCANO = { x: 648, y: 356, crater: 96, cone: 168 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/**
 * Build the track: dense centreline samples with tangents, cumulative arc
 * length, smoothed curvature, the AI corner-speed profile, and the start line
 * with its grid slots behind it on the bottom straight.
 */
export function createTrack() {
  const points = CONTROL_POINTS.map(([x, y]) => ({ x, y }));
  const count = points.length;
  const samples = [];
  for (let seg = 0; seg < count; seg += 1) {
    const p0 = points[(seg + count - 1) % count];
    const p1 = points[seg];
    const p2 = points[(seg + 1) % count];
    const p3 = points[(seg + 2) % count];
    for (let i = 0; i < SAMPLES_PER_SEGMENT; i += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, i / SAMPLES_PER_SEGMENT));
    }
  }
  const n = samples.length;
  const lengths = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    lengths[i + 1] = lengths[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const totalLength = lengths[n];

  const tangents = samples.map((s, i) => {
    const b = samples[(i + 1) % n];
    const d = Math.hypot(b.x - s.x, b.y - s.y) || 1;
    return { x: (b.x - s.x) / d, y: (b.y - s.y) / d };
  });

  // Curvature: the heading change per pixel at each sample, smoothed so single
  // spline wobbles do not become phantom corners for the speed profile.
  const rawCurve = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = tangents[(i + n - 1) % n];
    const b = tangents[(i + 1) % n];
    const cross = a.x * b.y - a.y * b.x;
    const dot = a.x * b.x + a.y * b.y;
    const segLen = (lengths[i + 1] - lengths[i]) || 1;
    rawCurve[i] = Math.atan2(cross, dot) / segLen;
  }
  const curvature = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let sum = 0;
    for (let k = -4; k <= 4; k += 1) sum += rawCurve[(i + k + n) % n];
    curvature[i] = sum / 9;
  }

  // Corner speed profile: the fastest speed that holds each sample's corner,
  // then a backward pass so braking finishes before the corner, and a forward
  // pass so acceleration out of it is honest. The AI reads this; the player
  // finds the same limits by feel.
  const LAT_ACCEL = 255;
  const profile = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const k = Math.abs(curvature[i]);
    profile[i] = k < 1e-5 ? CAR.topSpeed : Math.min(CAR.topSpeed, Math.sqrt(LAT_ACCEL / k));
  }
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = n - 1; i >= 0; i -= 1) {
      const j = (i + 1) % n;
      const d = lengths[i + 1] - lengths[i];
      const allowed = Math.sqrt(profile[j] * profile[j] + 2 * CAR.brake * 0.82 * d);
      if (allowed < profile[i]) profile[i] = allowed;
    }
    for (let i = 0; i < n; i += 1) {
      const j = (i + n - 1) % n;
      const d = lengths[i + 1] - lengths[i];
      const allowed = Math.sqrt(profile[j] * profile[j] + 2 * CAR.accel * 0.9 * d);
      if (allowed < profile[i]) profile[i] = allowed;
    }
  }

  // The start line sits on the bottom straight, where the centreline crosses
  // x = 560 heading east; the grid queues behind it, against the driving direction.
  let startIndex = 0;
  let bestDx = Infinity;
  for (let i = 0; i < n; i += 1) {
    if (samples[i].y > 540 && tangents[i].x > 0.8) {
      const dx = Math.abs(samples[i].x - 560);
      if (dx < bestDx) { bestDx = dx; startIndex = i; }
    }
  }

  function wrapIndex(i) {
    return ((i % n) + n) % n;
  }

  /** The sample index nearest to arc length s (which may run past either end). */
  function indexAt(s) {
    let wrapped = s % totalLength;
    if (wrapped < 0) wrapped += totalLength;
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid] <= wrapped) lo = mid + 1;
      else hi = mid;
    }
    return wrapIndex(lo - 1);
  }

  /** The centreline point, tangent and normal at arc length s. */
  function pointAt(s) {
    const i = indexAt(s);
    const j = wrapIndex(i + 1);
    const segLen = lengths[i + 1] - lengths[i];
    let wrapped = s % totalLength;
    if (wrapped < 0) wrapped += totalLength;
    const f = segLen > 0 ? (wrapped - lengths[i]) / segLen : 0;
    const a = samples[i];
    const b = samples[j];
    const tan = tangents[i];
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      tx: tan.x,
      ty: tan.y,
      nx: -tan.y,
      ny: tan.x,
      index: i,
    };
  }

  /**
   * Project a world point onto the centreline, searching a window around the
   * caller's last index so a moving car is cheap to track. Returns the sample
   * index, the signed distance off the centreline and the arc length there.
   */
  function project(x, y, hint) {
    let best = hint;
    let bestD2 = Infinity;
    for (let k = -48; k <= 48; k += 1) {
      const i = wrapIndex(hint + k);
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    const p = samples[best];
    const tan = tangents[best];
    const side = (x - p.x) * -tan.y + (y - p.y) * tan.x;
    return { index: best, dist: Math.sqrt(bestD2), side, s: lengths[best] };
  }

  /** What surface a point rests on: 'track', 'shoulder' (the lava-rock rim) or 'ash'. */
  function surfaceAt(dist) {
    if (dist <= TRACK.asphaltHalf) return 'track';
    if (dist <= TRACK.shoulderHalf) return 'shoulder';
    return 'ash';
  }

  /** The grid slot for grid position i: two columns behind the start line. */
  function gridSlot(i) {
    const back = 34 + Math.floor(i / 2) * 38;
    const side = i % 2 === 0 ? -17 : 17;
    const s = lengths[startIndex] - back;
    const p = pointAt(s);
    return {
      x: p.x + p.nx * side,
      y: p.y + p.ny * side,
      angle: Math.atan2(p.ty, p.tx),
      s,
    };
  }

  return {
    samples,
    tangents,
    curvature,
    profile,
    totalLength,
    startIndex,
    startS: lengths[startIndex],
    pointAt,
    project,
    surfaceAt,
    gridSlot,
    sampleCount: n,
  };
}
