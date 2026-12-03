// Sound, all synthesized with WebAudio — no audio files. A two-oscillator
// engine whose pitch follows the player's speed, noise through a band filter
// for drift, and small square-wave jingles for the countdown, laps and the
// finish. Everything is created lazily on the first user gesture, and every
// call is safe before that (it just stays silent).

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let driftGain = null;
  let muted = false;

  function ensure() {
    if (ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc2 = ctx.createOscillator();
    engineFilter = ctx.createBiquadFilter();
    engineGain = ctx.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc2.type = 'square';
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();

    // Drift noise: a looping buffer of white noise through a bandpass.
    const len = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 880;
    band.Q.value = 0.8;
    driftGain = ctx.createGain();
    driftGain.gain.value = 0;
    noise.connect(band);
    band.connect(driftGain);
    driftGain.connect(ctx.destination);
    noise.start();
  }

  function beep(freq, seconds, type, gain, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  return {
    /** Call from a click or keypress: unlocks the context. */
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    /** Follow the player's car: pitch and load from speed and throttle. */
    engine(speedRatio, throttle, racing) {
      if (!ctx) return;
      const target = muted || !racing ? 0 : 0.028 + throttle * 0.03;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.09);
      const hz = 52 + speedRatio * 165;
      engineOsc.frequency.setTargetAtTime(hz, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(hz * 0.5 + 3, ctx.currentTime, 0.06);
      engineFilter.frequency.setTargetAtTime(320 + speedRatio * 950, ctx.currentTime, 0.1);
    },
    /** Screech while the player's car is drifting at speed. */
    drift(on) {
      if (!ctx) return;
      driftGain.gain.setTargetAtTime(muted || !on ? 0 : 0.055, ctx.currentTime, 0.05);
    },
    countdown(final) {
      beep(final ? 880 : 440, final ? 0.42 : 0.14, 'square', 0.12);
    },
    lapJingle() {
      beep(660, 0.1, 'triangle', 0.14);
      beep(990, 0.16, 'triangle', 0.14, 0.09);
    },
    finishFanfare() {
      beep(523, 0.12, 'triangle', 0.15);
      beep(659, 0.12, 'triangle', 0.15, 0.11);
      beep(784, 0.12, 'triangle', 0.15, 0.22);
      beep(1046, 0.3, 'triangle', 0.16, 0.33);
    },
    thud() {
      beep(82, 0.12, 'sine', 0.22);
    },
    /** A bright metallic tick layered on the thud when cars trade paint. */
    scrape() {
      beep(1240, 0.05, 'sawtooth', 0.045);
      beep(760, 0.07, 'sawtooth', 0.035, 0.02);
    },
    toggleMute() {
      muted = !muted;
      if (ctx && muted) {
        engineGain.gain.value = 0;
        driftGain.gain.value = 0;
      }
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
