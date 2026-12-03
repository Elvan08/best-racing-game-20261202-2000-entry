// The race itself: a countdown, three laps for six cars, and a finish. This
// owns the clock, lap timing, positions and the results table; the main loop
// feeds it the player's controls each step and reads events back for sound
// and announcements.

import { RACE, STEP } from './config.js';
import { createTrack } from './track.js';
import { aiControl, collideCars, createCar, forwardSpeed, stepCar } from './cars.js';
import { createEffects, emitSmoke, emitSparks, emitStreak, stepEffects } from './effects.js';
import { createRandom } from './random.js';

export const EVENT_COUNT = 1;
export const EVENT_LAP = 2;
export const EVENT_PLAYER_FINISH = 4;
export const EVENT_CONTACT = 8;

const COUNTDOWN_SECONDS = 3.2;

export function createRace(seed) {
  const track = createTrack();
  const next = createRandom(seed);
  const cars = [];
  for (let i = 0; i < RACE.cars; i += 1) cars.push(createCar(track, i, i));
  aiControl.field = cars;
  for (const car of cars) {
    const proj = track.project(car.x, car.y, car.hint);
    car.hint = proj.index;
    car.side = proj.side;
  }

  const state = {
    track,
    cars,
    player: cars[0],
    fx: createEffects(),
    phase: 'countdown',
    countdownT: 0,
    lastCount: 4,
    goAge: 0,
    raceMs: 0,
    finishAge: 0,
    results: null,
    next,
  };
  return state;
}

/** The big number the countdown shows: 3, 2, 1, then 0 for GO. */
export function countdownNumber(state) {
  if (state.phase !== 'countdown') return 0;
  const left = COUNTDOWN_SECONDS - state.countdownT;
  if (left > 2.2) return 3;
  if (left > 1.2) return 2;
  if (left > 0.2) return 1;
  return 0;
}

function updateProgress(state, car, dt) {
  const track = state.track;
  const proj = track.project(car.x, car.y, car.hint);
  car.hint = proj.index;
  car.side = proj.side;
  car.surfaceNow = proj.dist;
  let delta = proj.s - car.lastS;
  if (delta < -track.totalLength / 2) delta += track.totalLength;
  if (delta > track.totalLength / 2) delta -= track.totalLength;
  car.raceDist += delta;
  car.lastS = proj.s;

  if (!car.finished && car.raceDist >= RACE.laps * track.totalLength) {
    car.finished = true;
    car.finishMs = state.raceMs;
    car.lap = RACE.laps;
    if (car.isPlayer) {
      car.lastLapMs = state.raceMs - car.lapStart;
      if (!car.bestLapMs || car.lastLapMs < car.bestLapMs) car.bestLapMs = car.lastLapMs;
    }
    return true;
  }
  const lap = Math.max(1, Math.min(RACE.laps, Math.floor(car.raceDist / track.totalLength) + 1));
  if (lap > car.lap) {
    car.lap = lap;
    if (car.isPlayer) {
      car.lastLapMs = state.raceMs - car.lapStart;
      if (!car.bestLapMs || car.lastLapMs < car.bestLapMs) car.bestLapMs = car.lastLapMs;
      car.lapStart = state.raceMs;
      return 'lap';
    }
  }
  return false;
}

function rankCars(state) {
  const order = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishMs - b.finishMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceDist - a.raceDist;
  });
  order.forEach((car, i) => {
    car.position = i + 1;
  });
  return order;
}

/** Advance the race one fixed step; returns the event bitmask for this step. */
export function stepRace(state, playerControl, dt = STEP) {
  let events = 0;
  const track = state.track;

  if (state.phase === 'countdown') {
    state.countdownT += dt;
    const num = countdownNumber(state);
    if (num !== state.lastCount) {
      state.lastCount = num;
      events |= EVENT_COUNT;
    }
    if (state.countdownT >= COUNTDOWN_SECONDS) {
      state.phase = 'running';
      state.goAge = 0;
      for (const car of state.cars) car.lapStart = 0;
    }
    stepEffects(state.fx, dt);
    return events;
  }

  if (state.phase === 'running') state.goAge += dt;
  if (state.phase === 'finished') {
    // The race is decided, but the field still runs to the line behind the
    // results table: unfinished AI cars keep racing and their rows fill in
    // as they cross, while the player's car coasts to a stop.
    state.finishAge += dt;
    state.raceMs += dt * 1000;
    for (const car of state.cars) {
      if (car.finished) continue;
      const control = car.isPlayer ? { throttle: 0, brake: 0.4, steer: 0, handbrake: false } : aiControl(car, track, state.player.raceDist, dt);
      const pre = track.project(car.x, car.y, car.hint);
      stepCar(car, control, dt, track.surfaceAt(pre.dist));
      if (updateProgress(state, car, dt) === true && state.results) {
        // Rebuild the table in true finish order: a late finisher belongs
        // above the cars still on track, wherever it sat at the snapshot.
        state.results = rankCars(state).map((c) => ({
          name: c.entrant.name,
          paint: c.entrant.paint,
          isPlayer: c.isPlayer,
          finishMs: c.finished ? c.finishMs : 0,
          raceDist: c.raceDist,
        }));
      }
    }
    collideCars(state.cars, dt);
    stepEffects(state.fx, dt);
    return events;
  }

  state.raceMs += dt * 1000;
  const playerDist = state.player.raceDist;

  for (const car of state.cars) {
    if (car.finished) continue;
    const control = car.isPlayer ? playerControl : aiControl(car, track, playerDist, dt);
    const pre = track.project(car.x, car.y, car.hint);
    const surface = track.surfaceAt(pre.dist);
    stepCar(car, control, dt, surface);
    const outcome = updateProgress(state, car, dt);
    if (outcome === 'lap' && car.isPlayer) events |= EVENT_LAP;
    if (outcome === true && car.isPlayer) events |= EVENT_PLAYER_FINISH;
    if (car.drifting) emitSmoke(state.fx, car, state.next);
    emitStreak(state.fx, car, state.next);
  }

  const impact = collideCars(state.cars, dt);
  if (impact > 55) {
    events |= EVENT_CONTACT;
    outer: for (let i = 0; i < state.cars.length; i += 1) {
      for (let j = i + 1; j < state.cars.length; j += 1) {
        const a = state.cars[i];
        const b = state.cars[j];
        if (Math.hypot(b.x - a.x, b.y - a.y) < 30 && a.sparkCooldown <= 0) {
          emitSparks(state.fx, (a.x + b.x) / 2, (a.y + b.y) / 2, state.next, impact);
          a.sparkCooldown = 0.25;
          break outer;
        }
      }
    }
  }

  rankCars(state);

  if (state.player.finished) {
    state.phase = 'finished';
    state.finishAge = 0;
    state.results = rankCars(state).map((car) => ({
      name: car.entrant.name,
      paint: car.entrant.paint,
      isPlayer: car.isPlayer,
      finishMs: car.finished ? car.finishMs : 0,
      raceDist: car.raceDist,
    }));
  }

  stepEffects(state.fx, dt);
  return events;
}

/** The player's current lap time in ms (0 before the first lap starts). */
export function currentLapMs(state) {
  if (state.phase === 'countdown') return 0;
  return state.raceMs - state.player.lapStart;
}

/** Milliseconds to a clock string: 1:23.4 (or 23.4 under a minute). */
export function formatMs(ms) {
  if (!ms || ms <= 0) return '--:--.-';
  const total = Math.floor(ms / 100) / 10;
  const minutes = Math.floor(total / 60);
  const seconds = total - minutes * 60;
  const secText = seconds.toFixed(1).padStart(4, '0');
  return minutes > 0 ? `${minutes}:${secText}` : secText;
}

export { forwardSpeed };
