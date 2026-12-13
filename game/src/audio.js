// Synthesised sound: no audio files, no network, just oscillators shaped
// into footsteps, chimes and alarms. The context is created on the first
// user gesture (browser policy) and every cue is a short envelope so a
// burst of pickups never turns into a wall of noise.

let context = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (muted) return null;
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, seconds, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

// One cue per game event name (state.js emits these); unknown events are
// silent, so adding a mechanic never breaks the soundscape.
export function playCue(eventType) {
  if (muted) return;
  switch (eventType) {
    case 'gem': tone(1180, 0.16, { type: 'triangle', gain: 0.1 }); tone(1760, 0.2, { delay: 0.05, gain: 0.07 }); break;
    case 'key': [659, 880, 1318].forEach((f, i) => tone(f, 0.24, { type: 'triangle', delay: i * 0.09, gain: 0.11 })); break;
    case 'exitOpen': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, { type: 'triangle', delay: i * 0.11, gain: 0.1 })); break;
    case 'tool': tone(880, 0.22, { slideTo: 1320, type: 'triangle', gain: 0.1 }); break;
    case 'trap': tone(220, 0.28, { type: 'sawtooth', slideTo: 90, gain: 0.09 }); break;
    case 'hurt': tone(330, 0.4, { type: 'square', slideTo: 110, gain: 0.08 }); break;
    case 'bump': tone(140, 0.07, { type: 'triangle', gain: 0.05 }); break;
    case 'levelComplete':
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.5, { type: 'triangle', delay: i * 0.12, gain: 0.11 }));
      break;
    case 'gameOver': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.55, { type: 'triangle', delay: i * 0.18, gain: 0.1 })); break;
    default: break;
  }
}

export function footstep() {
  tone(190 + Math.random() * 40, 0.05, { type: 'triangle', gain: 0.018 });
}
