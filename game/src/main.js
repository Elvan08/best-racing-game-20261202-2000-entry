// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens: title,
// race (with its countdown), paused and results.
//
// ?seed=N fixes the race. ?shot=race|countdown|drift|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_LAP_KEY, STEP } from './config.js';
import { createRace, countdownNumber, currentLapMs, stepRace, EVENT_CONTACT, EVENT_COUNT, EVENT_LAP, EVENT_PLAYER_FINISH } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { forwardSpeed } from './cars.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBestLap() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_LAP_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBestLap(value) {
  try {
    window.localStorage.setItem(BEST_LAP_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, seed);
  let painted = 0;
  function paint() {
    renderer.draw(scene.state, scene.screen, readBestLap(), countdownNumber(scene.state));
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let state = createRace(seed);
  let screen = SCREEN_TITLE;
  let bestLap = readBestLap();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    state = createRace(Math.floor(Math.random() * 4294967296));
    accumulator = 0;
    screen = SCREEN_RACE;
    announce('Countdown. Three laps of the Ember Ring.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      announce(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_RESULTS) startRace();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_RACE;
    } else if (actions & ACTION_PAUSE && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_RACE;
      announce('Racing.');
    }
  }

  function step() {
    const control = input.control(state.player);
    const events = stepRace(state, control);
    const num = countdownNumber(state);
    if (events & EVENT_COUNT) {
      audio.countdown(num === 0);
      announce(num === 0 ? 'Go!' : String(num));
    }
    if (events & EVENT_LAP) {
      audio.lapJingle();
      announce(`Lap ${state.player.lap} of 3.`);
      if (state.player.bestLapMs && state.player.bestLapMs < (bestLap || Infinity)) {
        bestLap = state.player.bestLapMs;
        saveBestLap(bestLap);
      }
    }
    if (events & EVENT_CONTACT) {
      audio.thud();
      audio.scrape();
    }
    if (events & EVENT_PLAYER_FINISH) {
      audio.finishFanfare();
      screen = SCREEN_RESULTS;
      announce(`Finished. Position ${state.player.position} of 6.`);
      if (state.player.bestLapMs && state.player.bestLapMs < (bestLap || Infinity)) {
        bestLap = state.player.bestLapMs;
        saveBestLap(bestLap);
      }
    }
    const speedRatio = Math.min(1, Math.abs(forwardSpeed(state.player)) / 335);
    audio.engine(speedRatio, control.throttle, screen === SCREEN_RACE);
    audio.drift(state.player.drifting);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_RACE) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_RACE) {
          accumulator = 0;
          break;
        }
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(state, screen, bestLap, countdownNumber(state));
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE && state.phase === 'running') {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Ring. Press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
