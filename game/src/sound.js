// VOIDPULSE — sound, synthesized live with WebAudio: no audio files, no
// network, nothing to load. Every effect is a short oscillator or noise
// burst, so the game stays silent until the first click or keypress unlocks
// the audio context, and M toggles it off entirely.

let audio = null;
let muted = false;

/** True once the context exists and is not muted. */
export function soundOn() {
  return audio !== null && !muted;
}

export function setMuted(value) {
  muted = value;
}

/** Create (or resume) the context on a user gesture. Safe to call often. */
export function unlockAudio() {
  try {
    if (!audio) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio = new Ctx();
    }
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

function tone(freq, dur, type, gain, slideTo) {
  if (!soundOn()) return;
  try {
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(amp);
    amp.connect(audio.destination);
    osc.start(now);
    osc.stop(now + dur);
  } catch {
    // A missing or blocked context is not a game error.
  }
}

function noise(dur, gain, lowpass) {
  if (!soundOn()) return;
  try {
    const now = audio.currentTime;
    const len = Math.max(1, Math.floor(audio.sampleRate * dur));
    const buffer = audio.createBuffer(1, len, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.createBufferSource();
    src.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const amp = audio.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(audio.destination);
    src.start(now);
  } catch {
    // As above: silence is acceptable, a crash is not.
  }
}

/** Play the frame's events. Called once per rendered frame, at most. */
export function playEvents(events) {
  if (events.shots > 0) tone(880, 0.06, 'square', 0.05, 520);
  if (events.kills > 0) {
    noise(0.16, 0.16, 2400);
    tone(220, 0.14, 'triangle', 0.1, 60);
  }
  if (events.rams > 0) tone(160, 0.2, 'sawtooth', 0.12, 40);
  if (events.grazes > 0) tone(1320, 0.12, 'sine', 0.09, 1760);
  if (events.dashes > 0) noise(0.12, 0.08, 5200);
  if (events.hits > 0) {
    noise(0.3, 0.22, 1400);
    tone(140, 0.3, 'sawtooth', 0.14, 50);
  }
  if (events.waveClear) {
    tone(523, 0.12, 'triangle', 0.1);
    setTimeout(() => tone(659, 0.12, 'triangle', 0.1), 110);
    setTimeout(() => tone(784, 0.2, 'triangle', 0.12), 220);
  }
  if (events.gameOver) {
    tone(392, 0.25, 'triangle', 0.12, 196);
    setTimeout(() => tone(262, 0.4, 'triangle', 0.12, 131), 240);
  }
}
