// Sound: everything is synthesised with WebAudio — no audio files, no
// network. Engine hum, pickup blips, boost whoosh, countdown beeps and a
// finish fanfare, all from oscillators and filtered noise.
export function makeAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    engineOsc: null,
    engineGain: null,
    engineFilter: null,
  };

  function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return true;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.4;
      audio.master.connect(audio.ctx.destination);
      // Engine: a sawtooth through a low-pass, pitch follows speed.
      audio.engineOsc = audio.ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc.frequency.value = 60;
      audio.engineFilter = audio.ctx.createBiquadFilter();
      audio.engineFilter.type = 'lowpass';
      audio.engineFilter.frequency.value = 320;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(audio.engineFilter);
      audio.engineFilter.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ensure() || audio.muted) return;
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when = 0) {
    if (!ensure() || audio.muted) return;
    const t0 = audio.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = audio.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(audio.master);
    src.start(t0);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.4;
      return audio.muted;
    },
    get muted() {
      return audio.muted;
    },
    setEngine(speedRatio, boosting) {
      if (!audio.ctx || audio.muted) {
        if (audio.engineGain) audio.engineGain.gain.value = 0;
        return;
      }
      audio.engineOsc.frequency.value = 55 + speedRatio * 165 + (boosting ? 40 : 0);
      audio.engineFilter.frequency.value = 280 + speedRatio * 900;
      audio.engineGain.gain.value = 0.05 + speedRatio * 0.05;
    },
    count(final) {
      tone(final ? 880 : 440, final ? 0.4 : 0.16, 'square', 0.16, 0, final ? 1320 : null);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.2);
      tone(990, 0.12, 'sine', 0.2, 0.07);
    },
    boost() {
      noise(0.5, 0.3, 1400);
      tone(220, 0.45, 'sawtooth', 0.12, 0, 880);
    },
    shell() {
      noise(0.18, 0.22, 2600);
      tone(900, 0.14, 'square', 0.1, 0, 300);
    },
    hit() {
      tone(160, 0.3, 'square', 0.22, 0, 60);
      noise(0.25, 0.25, 500);
    },
    shield() {
      tone(520, 0.16, 'sine', 0.18, 0, 780);
      tone(780, 0.2, 'sine', 0.16, 0.1);
    },
    blocked() {
      tone(300, 0.1, 'triangle', 0.2);
      tone(300, 0.1, 'triangle', 0.18, 0.09);
    },
    oil() {
      tone(400, 0.2, 'sine', 0.15, 0, 140);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.2, i * 0.13));
    },
    click() {
      tone(700, 0.06, 'sine', 0.14);
    },
  };
}
