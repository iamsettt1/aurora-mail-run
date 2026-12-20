// audio.js — WebAudio engine hum, wind rush, ring chimes and touchdown thumps.
// No audio files: every sound is synthesised, started on first input, M mutes.

export function createAudio() {
  let ctx = null;
  let engineOsc = null, engineGain = null, windGain = null, windFilter = null;
  let muted = false;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    // Twin-prop drone: two detuned saws through a lowpass, pitch follows throttle.
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 58;
    const engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 87;
    const gain2 = ctx.createGain();
    gain2.gain.value = 0.4;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(gain2);
    gain2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();
    engineOsc.detunePartner = engineOsc2;
    // Wind: looping filtered noise, loudness follows airspeed.
    const noiseLength = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    noise.start();
  }

  function updateEngine(throttle, speedKt, running) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const rpm = running ? 52 + throttle * 74 : 0;
    engineOsc.frequency.setTargetAtTime(Math.max(30, rpm), t, 0.12);
    engineOsc.detunePartner.frequency.setTargetAtTime(Math.max(45, rpm * 1.5), t, 0.12);
    engineGain.gain.setTargetAtTime(running ? 0.028 + throttle * 0.05 : 0, t, 0.15);
    windGain.gain.setTargetAtTime(running ? Math.min(0.11, speedKt / 1600) : 0, t, 0.2);
    windFilter.frequency.setTargetAtTime(420 + speedKt * 6, t, 0.2);
  }

  function tone(freq, seconds, type, gainValue, slideTo) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.05);
  }

  return {
    ensureStarted,
    updateEngine,
    toggleMute() {
      muted = !muted;
      if (ctx && muted) { engineGain.gain.value = 0; windGain.gain.value = 0; }
      return muted;
    },
    get muted() { return muted; },
    ringChime() { tone(880, 0.34, 'sine', 0.16); setTimeout(() => tone(1318, 0.42, 'sine', 0.13), 90); },
    parcelThunk() { tone(120, 0.22, 'sine', 0.24, 55); },
    stallHorn() { tone(392, 0.3, 'square', 0.07); },
    touchdownThump(hard) { tone(hard ? 70 : 95, 0.34, 'sine', hard ? 0.34 : 0.2, 42); },
    crashCrunch() { tone(160, 0.7, 'sawtooth', 0.22, 38); },
    clickUi() { tone(660, 0.08, 'triangle', 0.09); },
  };
}
