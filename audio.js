/* G.E.N.I.S — moteur audio partagé : sons d'interface synthétiques, courts et discrets. */
let ctx = null;
let lastCueAt = -Infinity;

export function audioContext() {
  if (!ctx) { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return null; ctx = new C(); }
  return ctx;
}

/** À appeler lors d'un geste utilisateur : iOS/Android n'autorisent la lecture audio qu'après une interaction. */
export async function unlockAudio() {
  const c = audioContext();
  try {
    if (c) {
      if (c.state === 'suspended') await c.resume();
      const s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, 22050);
      s.connect(c.destination);
      s.start(0);
    }
  } catch {}
  try { const u = new SpeechSynthesisUtterance(''); u.volume = 0; speechSynthesis.speak(u); } catch {}
}

/**
 * Petits signaux façon interface embarquée : aucune boucle ni ambiance permanente.
 * Le niveau reste volontairement bas ; volume suit le réglage général de la voix.
 */
const CUES = {
  listening:    { level: 0.024, notes: [[660, 0, 0.075], [880, 0.085, 0.085]] },
  standby:      { level: 0.020, notes: [[784, 0, 0.065], [523, 0.075, 0.080]] },
  tap:          { level: 0.011, notes: [[740, 0, 0.045]] },
  accept:       { level: 0.019, notes: [[587, 0, 0.055], [784, 0.065, 0.070]] },
  reject:       { level: 0.017, notes: [[392, 0, 0.075], [330, 0.085, 0.085]] },
  notification: { level: 0.020, notes: [[587, 0, 0.065], [740, 0.080, 0.075]] },
  success:      { level: 0.019, notes: [[523, 0, 0.065], [659, 0.075, 0.065], [784, 0.150, 0.075]] },
  error:        { level: 0.017, notes: [[370, 0, 0.085], [311, 0.095, 0.090]] }
};

const clampVolume = value => Math.max(0, Math.min(1, Number.isFinite(Number(value)) ? Number(value) : 1));

export function playCue(kind = 'tap', volume = 1) {
  const c = audioContext(), cue = CUES[kind];
  if (!c || c.state !== 'running' || !cue) return;

  const now = c.currentTime;
  // Évite les rafales si plusieurs gestes ou événements sont détectés presque simultanément.
  if (now - lastCueAt < 0.045) return;
  lastCueAt = now;

  const peak = cue.level * clampVolume(volume);
  if (!peak) return;

  for (const [frequency, offset, duration] of cue.notes) {
    const start = now + offset;
    const oscillator = c.createOscillator();
    const filter = c.createBiquadFilter();
    const envelope = c.createGain();

    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency * 0.985, start);
    oscillator.frequency.exponentialRampToValueAtTime(frequency, start + 0.025);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1750, start);
    filter.Q.setValueAtTime(0.45, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(peak, start + 0.009);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    oscillator.connect(filter).connect(envelope).connect(c.destination);
    oscillator.onended = () => {
      try { oscillator.disconnect(); filter.disconnect(); envelope.disconnect(); } catch {}
    };
    oscillator.start(start);
    oscillator.stop(start + duration + 0.015);
  }
}

/** Compatibilité avec les notifications déjà en place. */
export function chime(kind = 'info') {
  playCue(kind === 'success' ? 'success' : kind === 'error' ? 'error' : 'notification');
}

export function makeAnalyser(fft = 256) {
  const c = audioContext();
  if (!c) return null;
  const a = c.createAnalyser();
  a.fftSize = fft;
  a.smoothingTimeConstant = 0.78;
  return a;
}
