// Particles: drift smoke, scrape sparks and speed streaks. One pooled system
// the race feeds with events (a car drifting, a contact, sheer speed) and the
// renderer drains each frame. Nothing here touches the simulation.
import { CAR } from './config.js';

const MAX_PARTICLES = 420;

/** Create the empty particle pool. */
export function createEffects() {
  return { list: [] };
}

function spawn(fx, p) {
  if (fx.list.length >= MAX_PARTICLES) fx.list.shift();
  fx.list.push(p);
}

/** A puff of tyre smoke at a drifting car's rear wheels. */
export function emitSmoke(fx, car, next) {
  const back = -CAR.length * 0.32;
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  for (const sideSign of [-1, 1]) {
    spawn(fx, {
      kind: 'smoke',
      x: car.x + cos * back - sin * sideSign * 6 + (next() - 0.5) * 4,
      y: car.y + sin * back + cos * sideSign * 6 + (next() - 0.5) * 4,
      vx: -car.vx * 0.12 + (next() - 0.5) * 14,
      vy: -car.vy * 0.12 + (next() - 0.5) * 14,
      life: 0,
      ttl: 0.55 + next() * 0.4,
      size: 5 + next() * 6,
    });
  }
}

/** A fan of sparks where two cars traded paint. */
export function emitSparks(fx, x, y, next, strength) {
  const count = Math.min(14, 4 + Math.floor(strength / 9));
  for (let i = 0; i < count; i += 1) {
    const a = next() * Math.PI * 2;
    const sp = 40 + next() * 130;
    spawn(fx, {
      kind: 'spark',
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0,
      ttl: 0.22 + next() * 0.25,
      size: 1.6,
    });
  }
}

/** A short speed streak behind a fast car, opposite its motion. */
export function emitStreak(fx, car, next) {
  const speed = Math.hypot(car.vx, car.vy);
  if (speed < 235) return;
  const ux = car.vx / speed;
  const uy = car.vy / speed;
  spawn(fx, {
    kind: 'streak',
    x: car.x - ux * 20 + (next() - 0.5) * 16,
    y: car.y - uy * 20 + (next() - 0.5) * 16,
    vx: -ux * 60,
    vy: -uy * 60,
    life: 0,
    ttl: 0.16,
    size: 12 + speed * 0.05,
    angle: Math.atan2(uy, ux),
  });
}

/** Age every particle and drop the dead; smoke grows and slows as it fades. */
export function stepEffects(fx, dt) {
  const list = fx.list;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.life += dt;
    if (p.life >= p.ttl) {
      list.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'smoke') {
      p.size += 15 * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }
    if (p.kind === 'spark') {
      p.vx *= 0.9;
      p.vy = p.vy * 0.9 + 190 * dt;
    }
  }
}
