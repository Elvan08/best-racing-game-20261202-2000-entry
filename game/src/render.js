// Rendering: the whole circuit is painted once to an offscreen canvas (ash
// field, volcano, road, kerbs, start line) and blitted each frame; cars,
// particles and the HUD draw over it. The HUD lives in the corners, off the
// road: lap and standings top-left and top-right, the big speed readout
// bottom-right, lap times bottom-left.

import { CAR, FIELD, KMH, PALETTE, RACE, TRACK } from './config.js';
import { VOLCANO } from './track.js';
import { createRandom } from './random.js';
import { forwardSpeed } from './cars.js';
import { formatMs } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

function drawStaticScene(track) {
  const c = document.createElement('canvas');
  c.width = FIELD.width;
  c.height = FIELD.height;
  const g = c.getContext('2d');
  const next = createRandom(20261202);

  // Ash field: near-black volcanic ground with soft lighter patches and a
  // scatter of dark rocks, all kept low-contrast so the road reads first.
  g.fillStyle = PALETTE.ash;
  g.fillRect(0, 0, FIELD.width, FIELD.height);
  for (let i = 0; i < 46; i += 1) {
    const x = next() * FIELD.width;
    const y = next() * FIELD.height;
    const r = 40 + next() * 130;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(64,44,24,0.20)');
    grad.addColorStop(1, 'rgba(64,44,24,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 260; i += 1) {
    g.beginPath();
    g.arc(next() * FIELD.width, next() * FIELD.height, 1 + next() * 2.6, 0, Math.PI * 2);
    g.fill();
  }
  // Faint lava cracks in the ash, away from the road.
  g.strokeStyle = 'rgba(255,90,0,0.16)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 12; i += 1) {
    let x = next() * FIELD.width;
    let y = next() * FIELD.height;
    if (Math.hypot(x - VOLCANO.x, y - VOLCANO.y) < VOLCANO.cone + 130) continue;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k += 1) {
      x += (next() - 0.5) * 54;
      y += (next() - 0.5) * 54;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  drawVolcano(g, next);
  drawTrack(g, track);
  return c;
}

function drawVolcano(g, next) {
  const { x, y, crater, cone } = VOLCANO;
  // The cone: a broad dark mound with a lighter south face.
  let grad = g.createRadialGradient(x, y, crater * 0.4, x, y, cone);
  grad.addColorStop(0, '#4a3220');
  grad.addColorStop(0.55, PALETTE.cone);
  grad.addColorStop(1, 'rgba(32,20,12,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, cone, 0, Math.PI * 2);
  g.fill();
  // Rocky shading: short dark strokes down the cone.
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = 3;
  for (let i = 0; i < 40; i += 1) {
    const a = next() * Math.PI * 2;
    const r0 = crater + 8 + next() * 20;
    const r1 = r0 + 18 + next() * 30;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    g.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    g.stroke();
  }
  // Lava flows: three bright tongues running a short way down the cone.
  for (const a of [0.7, 2.5, 4.4]) {
    const x0 = x + Math.cos(a) * (crater - 6);
    const y0 = y + Math.sin(a) * (crater - 6);
    const x1 = x + Math.cos(a) * (crater + 44);
    const y1 = y + Math.sin(a) * (crater + 44);
    g.strokeStyle = PALETTE.crater;
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.strokeStyle = PALETTE.lava;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
  // The crater lake: layered glow, bright heart.
  grad = g.createRadialGradient(x, y, 2, x, y, crater);
  grad.addColorStop(0, PALETTE.lavaCore);
  grad.addColorStop(0.45, PALETTE.lava);
  grad.addColorStop(0.8, PALETTE.crater);
  grad.addColorStop(1, '#a82e00');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, crater, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,176,58,0.5)';
  g.lineWidth = 3;
  g.stroke();
  // Dark crust islands floating on the lava.
  g.fillStyle = 'rgba(40,16,4,0.85)';
  for (let i = 0; i < 7; i += 1) {
    const a = next() * Math.PI * 2;
    const r = next() * crater * 0.62;
    g.beginPath();
    g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 5 + next() * 11, 0, Math.PI * 2);
    g.fill();
  }
}

function pathOf(g, track) {
  const pts = track.samples;
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
}

function drawTrack(g, track) {
  // Lava-rock shoulder, then white edge lines, then the asphalt itself.
  pathOf(g, track);
  g.strokeStyle = PALETTE.shoulder;
  g.lineWidth = TRACK.shoulderHalf * 2;
  g.lineJoin = 'round';
  g.stroke();
  pathOf(g, track);
  g.strokeStyle = PALETTE.asphaltEdge;
  g.lineWidth = TRACK.asphaltHalf * 2 + 4;
  g.stroke();
  pathOf(g, track);
  g.strokeStyle = PALETTE.asphalt;
  g.lineWidth = TRACK.asphaltHalf * 2;
  g.stroke();

  // Faint tyre-darkened racing band down the middle of the road.
  pathOf(g, track);
  g.strokeStyle = 'rgba(0,0,0,0.13)';
  g.lineWidth = TRACK.asphaltHalf * 1.15;
  g.stroke();

  drawKerbs(g, track);
  drawStartLine(g, track);
  drawDirectionChevrons(g, track);
}

function drawKerbs(g, track) {
  // Red/white kerb blocks on the outside of the sharpest corners, found from
  // the curvature the speed profile already measured.
  const n = track.sampleCount;
  const step = 6;
  for (let i = 0; i < n; i += step) {
    const k = Math.abs(track.curvature[i]);
    if (k < 0.0088) continue;
    const p = track.samples[i];
    const t = track.tangents[i];
    const turn = Math.sign(track.curvature[i]) || 1;
    // Outside of the corner is against the turn direction.
    const ox = -t.y * -turn;
    const oy = t.x * -turn;
    const cx = p.x + ox * (TRACK.asphaltHalf + 3);
    const cy = p.y + oy * (TRACK.asphaltHalf + 3);
    g.save();
    g.translate(cx, cy);
    g.rotate(Math.atan2(t.y, t.x));
    g.fillStyle = (i / step) % 2 < 1 ? PALETTE.kerbRed : PALETTE.kerbWhite;
    g.fillRect(-8, -4.5, 16, 9);
    g.restore();
  }
}

function drawStartLine(g, track) {
  const p = track.pointAt(track.startS);
  const rows = 2;
  const cols = 8;
  const cell = (TRACK.asphaltHalf * 2) / cols;
  g.save();
  g.translate(p.x, p.y);
  g.rotate(Math.atan2(p.ty, p.tx));
  for (let r = 0; r < rows; r += 1) {
    for (let col = 0; col < cols; col += 1) {
      g.fillStyle = (r + col) % 2 === 0 ? '#f2f0ea' : '#14161a';
      g.fillRect(-cell + r * cell, -TRACK.asphaltHalf + col * cell, cell, cell);
    }
  }
  g.restore();
}

function drawDirectionChevrons(g, track) {
  g.fillStyle = 'rgba(255,255,255,0.20)';
  for (let i = 0; i < 5; i += 1) {
    const s = (track.totalLength / 5) * i + track.totalLength * 0.1;
    const p = track.pointAt(s);
    g.save();
    g.translate(p.x, p.y);
    g.rotate(Math.atan2(p.ty, p.tx));
    g.beginPath();
    g.moveTo(10, 0);
    g.lineTo(-6, -9);
    g.lineTo(-2, 0);
    g.lineTo(-6, 9);
    g.closePath();
    g.fill();
    g.restore();
  }
}

function drawCar(g, car) {
  const { length, width } = CAR;
  g.save();
  g.translate(car.x, car.y);
  g.rotate(car.angle);
  // Shadow.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(1.5, 3, length * 0.52, width * 0.62, 0, 0, Math.PI * 2);
  g.fill();
  // Wheels.
  g.fillStyle = '#0b0b0d';
  const wy = width / 2 - 1;
  for (const [wx, wySign] of [[length * 0.3, -1], [length * 0.3, 1], [-length * 0.3, -1], [-length * 0.3, 1]]) {
    g.save();
    g.translate(wx, wySign * wy);
    if (wx > 0) g.rotate(car.steerVisual * 0.42);
    g.fillRect(-4.5, -2, 9, 4);
    g.restore();
  }
  // Body: the silhouettes differ by entrant style.
  g.fillStyle = car.entrant.paint;
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.lineWidth = 1.4;
  roundRect(g, -length / 2, -width / 2, length, width, 5);
  g.fill();
  g.stroke();
  const style = car.entrant.style;
  if (style === 'wing') {
    g.fillStyle = car.entrant.trim;
    g.fillRect(-length / 2 - 2, -width / 2 - 1.5, 5, width + 3);
  }
  if (style === 'stripe') {
    g.fillStyle = car.entrant.trim;
    g.fillRect(-length / 2 + 3, -2.2, length - 6, 4.4);
  }
  if (style === 'dome') {
    g.fillStyle = car.entrant.trim;
    g.beginPath();
    g.ellipse(-1, 0, 7.5, 5.4, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Nose wedge and windshield.
  g.fillStyle = 'rgba(255,255,255,0.20)';
  g.beginPath();
  g.moveTo(length / 2, 0);
  g.lineTo(length * 0.18, -width * 0.3);
  g.lineTo(length * 0.18, width * 0.3);
  g.closePath();
  g.fill();
  g.fillStyle = '#10151d';
  g.beginPath();
  g.ellipse(1.5, 0, 5.6, 4.6, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // The player's marker: a small ember chevron floating over the car.
  if (car.isPlayer) {
    g.save();
    g.translate(car.x, car.y - 26);
    g.fillStyle = PALETTE.hudAccent;
    g.beginPath();
    g.moveTo(0, 6);
    g.lineTo(-7, -4);
    g.lineTo(7, -4);
    g.closePath();
    g.fill();
    g.restore();
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawParticles(g, fx) {
  for (const p of fx.list) {
    const fade = 1 - p.life / p.ttl;
    if (p.kind === 'smoke') {
      g.fillStyle = PALETTE.smoke + (0.34 * fade).toFixed(3) + ')';
      g.beginPath();
      g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      g.fill();
    } else if (p.kind === 'spark') {
      g.strokeStyle = PALETTE.spark;
      g.globalAlpha = fade;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      g.stroke();
      g.globalAlpha = 1;
    } else if (p.kind === 'streak') {
      g.strokeStyle = 'rgba(255,255,255,' + (0.20 * fade).toFixed(3) + ')';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x - Math.cos(p.angle) * p.size, p.y - Math.sin(p.angle) * p.size);
      g.stroke();
    }
  }
}

function panel(g, x, y, w, h) {
  g.fillStyle = PALETTE.hudPanel;
  roundRect(g, x, y, w, h, 10);
  g.fill();
}

function drawHud(g, state, bestLapMs) {
  const player = state.player;
  g.textBaseline = 'alphabetic';
  // Lap, top-left.
  panel(g, 18, 16, 176, 62);
  g.fillStyle = PALETTE.hudText;
  g.font = '800 30px Arial, sans-serif';
  g.textAlign = 'left';
  g.fillText(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 32, 56);
  // Position, top-right.
  panel(g, FIELD.width - 150, 16, 132, 62);
  g.textAlign = 'right';
  g.fillStyle = PALETTE.hudAccent;
  g.font = '800 32px Arial, sans-serif';
  g.fillText(`P${player.position}`, FIELD.width - 58, 57);
  g.fillStyle = PALETTE.hudText;
  g.font = '800 20px Arial, sans-serif';
  g.fillText(`/${RACE.cars}`, FIELD.width - 32, 57);
  // Standings, under the lap panel.
  const rows = [...state.cars].sort((a, b) => a.position - b.position);
  panel(g, 18, 88, 176, 8 + rows.length * 21);
  g.font = '700 14px Arial, sans-serif';
  rows.forEach((car, i) => {
    const y = 88 + 22 + i * 21;
    g.fillStyle = car.entrant.paint;
    g.fillRect(30, y - 10, 12, 12);
    g.fillStyle = car.isPlayer ? PALETTE.hudAccent : PALETTE.hudText;
    g.textAlign = 'left';
    const gap = car.isPlayer || state.phase === 'countdown'
      ? ''
      : gapText(state, car);
    g.fillText(`${car.position}. ${car.entrant.name} ${gap}`, 50, y);
  });
  // Lap times, bottom-left.
  panel(g, 18, FIELD.height - 76, 218, 60);
  g.fillStyle = PALETTE.hudText;
  g.font = '700 16px Arial, sans-serif';
  g.textAlign = 'left';
  g.fillText(`TIME ${formatMs(state.raceMs)}`, 32, FIELD.height - 50);
  g.fillText(`BEST ${formatMs(bestLapMs || player.bestLapMs)}`, 32, FIELD.height - 28);
  // Speed, bottom-right: the big number.
  const kmh = Math.round(Math.abs(forwardSpeed(player)) * KMH);
  panel(g, FIELD.width - 218, FIELD.height - 96, 200, 80);
  g.textAlign = 'right';
  g.fillStyle = PALETTE.hudText;
  g.font = '800 52px Arial, sans-serif';
  g.fillText(String(kmh), FIELD.width - 62, FIELD.height - 36);
  g.font = '700 15px Arial, sans-serif';
  g.fillStyle = PALETTE.hudAccent;
  g.fillText('km/h', FIELD.width - 32, FIELD.height - 36);
  if (player.drifting) {
    g.fillStyle = PALETTE.hudAccent;
    g.font = '800 17px Arial, sans-serif';
    g.fillText('DRIFT!', FIELD.width - 32, FIELD.height - 106);
  }
}

function gapText(state, car) {
  const diff = state.player.raceDist - car.raceDist;
  const seconds = Math.abs(diff) / 265;
  if (car.position < state.player.position) return `+${seconds.toFixed(1)}`;
  return `-${seconds.toFixed(1)}`;
}

function drawCountdown(g, state, number) {
  g.fillStyle = 'rgba(8,5,3,0.25)';
  g.fillRect(0, 0, FIELD.width, FIELD.height);
  g.textAlign = 'center';
  g.fillStyle = PALETTE.hudAccent;
  g.font = '800 26px Arial, sans-serif';
  g.fillText('EMBER RING — VOLCANO CIRCUIT GP', FIELD.width / 2, 120);
  const scale = number === 0 ? 1.25 : 1 + Math.max(0, 0.3 - state.countdownT % 1) * 0.4;
  g.save();
  g.translate(FIELD.width / 2, FIELD.height / 2 - 30);
  g.scale(scale, scale);
  g.fillStyle = number === 0 ? '#7dff6a' : '#ffffff';
  g.font = '900 170px Arial, sans-serif';
  g.fillText(number === 0 ? 'GO!' : String(number), 0, 60);
  g.restore();
}

function drawTitle(g, state, bestLapMs) {
  drawSceneBase(g, state);
  g.fillStyle = 'rgba(8,5,3,0.45)';
  g.fillRect(0, 0, FIELD.width, FIELD.height);
  g.textAlign = 'center';
  g.fillStyle = PALETTE.hudAccent;
  g.font = '900 64px Arial, sans-serif';
  g.fillText('EMBER RING', FIELD.width / 2, 128);
  g.fillStyle = PALETTE.hudText;
  g.font = '800 25px Arial, sans-serif';
  g.fillText('VOLCANO CIRCUIT GP', FIELD.width / 2, 164);
  g.font = '600 19px Arial, sans-serif';
  g.fillText('Three laps around a live volcano. Six cars. One hairpin you will respect.', FIELD.width / 2, 208);
  g.font = '700 21px Arial, sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('Press ENTER or click to race', FIELD.width / 2, FIELD.height - 118);
  g.font = '600 16px Arial, sans-serif';
  g.fillStyle = PALETTE.hudText;
  g.fillText('Arrows / WASD drive · SPACE handbrake — hold it into a corner to drift · P pause · M sound', FIELD.width / 2, FIELD.height - 86);
  if (bestLapMs) {
    g.fillText(`Your best lap here: ${formatMs(bestLapMs)}`, FIELD.width / 2, FIELD.height - 58);
  }
}

function drawResults(g, state) {
  // The caller has already painted the scene; this adds the shade and table.
  g.fillStyle = 'rgba(8,5,3,0.55)';
  g.fillRect(0, 0, FIELD.width, FIELD.height);
  const playerPos = state.player.position;
  g.textAlign = 'center';
  g.fillStyle = PALETTE.hudAccent;
  g.font = '900 46px Arial, sans-serif';
  g.fillText(playerPos === 1 ? 'YOU WIN THE EMBER RING' : `FINISH — P${playerPos} OF ${RACE.cars}`, FIELD.width / 2, 108);
  const results = state.results || [];
  const w = 560;
  const x = (FIELD.width - w) / 2;
  panel(g, x, 140, w, 52 + results.length * 44);
  g.font = '800 19px Arial, sans-serif';
  results.forEach((row, i) => {
    const y = 140 + 42 + i * 44;
    g.fillStyle = row.paint;
    g.fillRect(x + 24, y - 15, 16, 16);
    g.fillStyle = row.isPlayer ? PALETTE.hudAccent : PALETTE.hudText;
    g.textAlign = 'left';
    g.fillText(`${i + 1}.  ${row.name}`, x + 54, y);
    g.textAlign = 'right';
    g.fillText(row.finishMs ? formatMs(row.finishMs) : 'on track', x + w - 26, y);
  });
  const best = state.player.bestLapMs;
  g.textAlign = 'center';
  g.fillStyle = PALETTE.hudText;
  g.font = '700 19px Arial, sans-serif';
  g.fillText(`Your best lap: ${formatMs(best)}`, FIELD.width / 2, 140 + 52 + results.length * 44 + 42);
  g.font = '600 16px Arial, sans-serif';
  g.fillText('Press ENTER to race again', FIELD.width / 2, 140 + 52 + results.length * 44 + 72);
}

let staticScene = null;

function drawSceneBase(g, state) {
  if (!staticScene) staticScene = drawStaticScene(state.track);
  // Camera micro-shake: a whisper of offset that grows with the player's speed.
  const speed = Math.abs(forwardSpeed(state.player));
  const shake = state.phase === 'running' ? Math.min(3.2, speed * 0.006) : 0;
  const t = performance.now() / 16;
  g.save();
  g.translate(Math.sin(t * 1.7) * shake, Math.cos(t * 2.3) * shake);
  g.drawImage(staticScene, 0, 0);
  for (const car of state.cars) drawCar(g, car);
  drawParticles(g, state.fx);
  g.restore();
}

/** Create the renderer: the field is scaled to fit the window and centred. */
export function createRenderer(canvas) {
  const g = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  function resize() {
    const width = canvas.clientWidth || FIELD.width;
    const height = canvas.clientHeight || FIELD.height;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();
  return {
    draw(state, screen, bestLapMs, countdown) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#0d0906';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      if (screen === SCREEN_TITLE) {
        drawTitle(g, state, bestLapMs);
        return;
      }
      drawSceneBase(g, state);
      drawHud(g, state, bestLapMs);
      if (screen === SCREEN_PAUSED) {
        g.fillStyle = 'rgba(8,5,3,0.5)';
        g.fillRect(0, 0, FIELD.width, FIELD.height);
        g.fillStyle = '#ffffff';
        g.font = '900 54px Arial, sans-serif';
        g.textAlign = 'center';
        g.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2);
      }
      if (state.phase === 'countdown') drawCountdown(g, state, countdown);
      else if (state.goAge > 0 && state.goAge < 0.8 && screen === SCREEN_RACE) drawCountdown(g, state, 0);
      if (screen === SCREEN_RESULTS) drawResults(g, state);
    },
  };
}
