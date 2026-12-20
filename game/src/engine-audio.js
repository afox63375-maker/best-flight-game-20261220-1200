// engine-audio.js — procedural WebAudio: radial-engine hum tracking the
// throttle, wind rush tracking airspeed, delivery chime, stall buzzer,
// splash thump and a little harbour fanfare. No audio files, mute with M.

export function createEngineAudio() {
  let ctx = null, master = null, engineOsc = null, engineGain = null;
  let windSource = null, windGain = null, muted = false;

  function ensureStarted() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Engine: sawtooth + sub oscillator through a lowpass.
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator();
    sub.type = "triangle";
    sub.frequency.value = 31;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter); sub.connect(filter);
    filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start();
    // Wind: looping filtered noise buffer.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSource = ctx.createBufferSource();
    windSource.buffer = buffer; windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass"; windFilter.frequency.value = 900; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSource.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    windSource.start();
  }

  function tone(freq, start, dur, type = "sine", vol = 0.22) {
    if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    const t = ctx.currentTime + start;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  return {
    start: ensureStarted,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    updateFlightSound(s) {
      if (!ctx) return;
      const flying = s.phase === "flying";
      engineOsc.frequency.value = 52 + s.throttle * 96 + (s.stalled ? Math.sin(performance.now() * 0.03) * 6 : 0);
      engineGain.gain.value = flying ? 0.05 + s.throttle * 0.11 : 0.015;
      windGain.gain.value = flying ? Math.min(0.16, s.speed / 620) : 0.01;
    },
    deliveryChime() { tone(880, 0, 0.35); tone(1318, 0.12, 0.45); },
    stallWarning() { tone(196, 0, 0.22, "square", 0.08); },
    splashThump() { tone(74, 0, 0.4, "triangle", 0.34); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.16, 0.55, "triangle", 0.24)); },
    sadTrombone() { [392, 370, 349, 311].forEach((f, i) => tone(f, i * 0.24, 0.5, "triangle", 0.2)); },
  };
}
