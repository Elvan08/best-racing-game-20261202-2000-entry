// Cars: one physics step shared by the player and the AI, the AI driver that
// steers by pure pursuit along the centreline and brakes to the track's corner
// speed profile, and circle collisions between cars. A car's controls are
// always the same four numbers — throttle, brake, steer, handbrake — whoever
// (or whatever) is driving it.

import { CAR, ENTRANTS } from './config.js';

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

/** A fresh car on its grid slot, carrying the entrant's paint, style and pace. */
export function createCar(track, entrantIndex, gridIndex) {
  const entrant = ENTRANTS[entrantIndex];
  const slot = track.gridSlot(gridIndex);
  return {
    entrant,
    isPlayer: entrantIndex === 0,
    x: slot.x,
    y: slot.y,
    angle: slot.angle,
    vx: 0,
    vy: 0,
    steerVisual: 0,
    drifting: false,
    offroad: false,
    surface: 'track',
    hint: track.project(slot.x, slot.y, track.startIndex).index,
    lastS: slot.s,
    raceDist: slot.s - track.startS,
    lap: 1,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    finished: false,
    finishMs: 0,
    position: gridIndex + 1,
    // AI temperament, fixed per car so a field keeps its character all race.
    lane: (entrantIndex % 3 - 1) * 13 + (entrantIndex % 2) * 5,
    wobble: entrantIndex * 1.7,
    sparkCooldown: 0,
  };
}

/** Speed along the car's nose, in px/s (negative when reversing). */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

/**
 * Advance one car by dt under its controls. Velocity is split into forward and
 * lateral parts in the car's own frame: the engine pushes the forward part,
 * grip bleeds the lateral part away — and the handbrake is what happens when
 * grip lets go on purpose.
 */
export function stepCar(car, control, dt, surface) {
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  let fwd = car.vx * cos + car.vy * sin;
  let lat = -car.vx * sin + car.vy * cos;

  const onAsh = surface === 'ash';
  const onShoulder = surface === 'shoulder';
  const drifting = control.handbrake && fwd > 60;

  // Steering bites harder the faster the car goes, up to a point, and the
  // handbrake swings the nose half as fast again while the tail steps out.
  const speedFactor = Math.min(1, Math.abs(fwd) / 90);
  const steerRate = drifting ? CAR.driftSteerRate : CAR.steerRate;
  const steerAuthority = steerRate * speedFactor * (fwd < 0 ? -1 : 1);
  car.angle += control.steer * steerAuthority * dt * (onAsh ? 0.72 : 1);
  car.steerVisual += (control.steer - car.steerVisual) * Math.min(1, dt * 10);

  const ncos = Math.cos(car.angle);
  const nsin = Math.sin(car.angle);
  // Re-express the same velocity in the turned frame: turning the car without
  // turning its velocity is what makes the tail slide.
  const keptFwd = car.vx * ncos + car.vy * nsin;
  const keptLat = -car.vx * nsin + car.vy * ncos;
  fwd = keptFwd;
  lat = keptLat;

  if (control.throttle > 0 && fwd < CAR.topSpeed) fwd += CAR.accel * control.throttle * dt * (drifting ? 0.35 : 1);
  if (control.brake > 0) {
    if (fwd > 12) fwd -= CAR.brake * control.brake * dt;
    else fwd = Math.max(-CAR.reverseSpeed, fwd - CAR.accel * 0.7 * control.brake * dt);
  }

  const grip = drifting ? CAR.driftGrip : onAsh ? CAR.offroadGrip : onShoulder ? CAR.shoulderGrip : CAR.grip;
  lat *= Math.exp(-grip * dt);

  fwd -= fwd * CAR.drag * dt * 0.12;
  fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), CAR.rollDrag * dt * (onAsh ? 6 : 1));
  if (onAsh && fwd > CAR.offroadTopSpeed) fwd = Math.max(CAR.offroadTopSpeed, fwd - 700 * dt);
  if (onShoulder && fwd > CAR.shoulderTopSpeed) fwd = Math.max(CAR.shoulderTopSpeed, fwd - 500 * dt);

  car.vx = ncos * fwd - nsin * lat;
  car.vy = nsin * fwd + ncos * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.drifting = drifting && Math.abs(lat) > 42;
  car.offroad = onAsh;
  car.surface = surface;
  return { fwd, lat };
}

/**
 * The AI driver: pure pursuit of a lookahead point on its lane, throttle and
 * brake set by the corner speed profile read a braking-distance ahead, and a
 * rubber band on its top speed that tightens or loosens with its gap to the
 * player, so the field stays close for a whole race without ever teleporting.
 */
export function aiControl(car, track, raceDistOfPlayer, dt) {
  const proj = track.project(car.x, car.y, car.hint);
  const speed = Math.abs(forwardSpeed(car));
  const look = 30 + speed * 0.52;
  const wobble = Math.sin(car.raceDist * 0.004 + car.wobble) * 5;
  let lane = car.lane + wobble;

  // Give a slower car ahead a car's width of room instead of a push.
  let blocked = false;
  let aheadSpeed = Infinity;
  for (const other of aiControl.field) {
    if (other === car || other.finished) continue;
    const gap = other.raceDist - car.raceDist;
    if (gap > 4 && gap < 44) {
      const sideGap = other.side - proj.side;
      if (Math.abs(sideGap) < 16) {
        blocked = true;
        aheadSpeed = Math.abs(forwardSpeed(other));
        lane += sideGap >= 0 ? -20 : 20;
      }
    }
  }

  const target = track.pointAt(proj.s + look);
  const tx = target.x + target.nx * lane;
  const ty = target.y + target.ny * lane;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = Math.max(-1, Math.min(1, wrapAngle(desired - car.angle) * 2.4));

  const aheadIndex = track.project(car.x + Math.cos(car.angle) * look, car.y + Math.sin(car.angle) * look, proj.index).index;
  const profileSpeed = track.profile[aheadIndex] * car.entrant.nerve;
  const gapToPlayer = raceDistOfPlayer - car.raceDist;
  const rubber = Math.max(0.93, Math.min(1.055, 1 + gapToPlayer * 0.000045));
  const topSpeed = CAR.topSpeed * car.entrant.pace * rubber;
  const targetSpeed = Math.min(profileSpeed, topSpeed);

  let throttle = 0;
  let brake = 0;
  if (speed < targetSpeed - 6) throttle = 1;
  else if (speed > targetSpeed + 10) brake = Math.min(1, (speed - targetSpeed) / 60);
  if (blocked && speed > aheadSpeed + 26) brake = Math.max(brake, 0.55);

  // A handbrake flick into the hairpin when it arrives fast and turned: the AI
  // drifts the same corner the player learns to drift.
  const hairpin = Math.abs(track.curvature[proj.index]) > 0.011 && speed > 205;
  return { throttle, brake, steer, handbrake: hairpin && Math.abs(steer) > 0.72 };
}
aiControl.field = [];

/**
 * Push overlapping cars apart and trade a little speed; returns the impact
 * speed of the hardest contact this step, so the caller can spark and thud.
 */
export function collideCars(cars, dt) {
  let impact = 0;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = CAR.radius * 2 - 3;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.62;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
        impact = Math.max(impact, -rel);
      }
    }
  }
  for (const car of cars) car.sparkCooldown = Math.max(0, car.sparkCooldown - dt);
  return impact;
}
