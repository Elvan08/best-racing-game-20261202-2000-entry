// The screenshot scenes behind ?shot=race|countdown|drift|finish. Each one
// runs the real race forward from a fresh start with the AI driver at the
// player's wheel, so the frame is what a real race looks like — the cover is
// caught on lap two in traffic, the drift scene is caught mid-slide at the
// hairpin with the handbrake held on purpose, and the finish scene runs the
// whole race to the results table. A fixed seed makes every frame repeatable.

import { STEP } from './config.js';
import { aiControl } from './cars.js';
import { createRace, stepRace } from './race.js';
import { SCREEN_RACE, SCREEN_RESULTS } from './render.js';

const MAX_STEPS = 60 * 240;

function playerAutopilot(state) {
  return aiControl(state.player, state.track, state.player.raceDist, STEP);
}

function stepScene(state, control) {
  return stepRace(state, control || playerAutopilot(state), STEP);
}

/** Run the countdown out and race until `until(state)` says stop. */
function runUntil(state, until) {
  let steps = 0;
  while (steps < MAX_STEPS) {
    stepScene(state);
    steps += 1;
    if (state.phase !== 'countdown' && until(state)) break;
  }
  return state;
}

/**
 * Stage the named scene on a fresh race and return the screen to draw.
 * 'race' (the cover): lap two, in traffic, speed up.
 * 'countdown': the grid under a big 2, engines silent.
 * 'drift': the player sliding through the hairpin, smoke off the rear tyres.
 * 'finish': the results table after a full race.
 */
export function stageShot(name, seed) {
  const state = createRace(seed);
  if (name === 'countdown') {
    // 1.05 s into the countdown: the 2 is up, the grid is set.
    for (let i = 0; i < Math.round(1.05 / STEP); i += 1) stepScene(state, idleControl());
    return { state, screen: SCREEN_RACE };
  }
  if (name === 'drift') {
    runUntil(state, (s) => hairpinApproach(s));
    // Hold the handbrake and keep the throttle in for half a second of slide.
    const control = playerAutopilot(state);
    control.handbrake = true;
    control.throttle = 1;
    for (let i = 0; i < Math.round(0.42 / STEP); i += 1) stepScene(state, control);
    return { state, screen: SCREEN_RACE };
  }
  if (name === 'finish') {
    runUntil(state, (s) => s.phase === 'finished');
    // Let the field run in behind the results table, so most rows hold a time.
    runUntil(state, (s) => s.cars.filter((c) => c.finished).length >= 4 || s.finishAge > 7);
    return { state, screen: SCREEN_RESULTS };
  }
  // The cover: lap two, flat out on the bottom straight under the volcano,
  // with the field in frame and the speed readout up where it belongs.
  runUntil(state, (s) => {
    const p = s.player;
    return p.lap >= 2 && p.y > 515 && p.x > 380 && p.x < 900 && Math.hypot(p.vx, p.vy) > 232;
  });
  return { state, screen: SCREEN_RACE };
}

function idleControl() {
  return { throttle: 0, brake: 0, steer: 0, handbrake: false };
}

/** True when the player is closing on the hairpin fast, slide about to start. */
function hairpinApproach(state) {
  const player = state.player;
  if (player.lap < 1 || state.phase !== 'running') return false;
  const proj = state.track.project(player.x, player.y, player.hint);
  const k = Math.abs(state.track.curvature[proj.index]);
  const speed = Math.abs(player.vx * state.track.tangents[proj.index].x + player.vy * state.track.tangents[proj.index].y);
  // The hairpin is the sharpest curve on the lap, on the east side.
  return k > 0.0095 && player.x > 900 && speed > 150;
}
