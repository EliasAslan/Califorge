// Warm acoustic audio chimes, soft tactile clicks, and optional haptics.
// Rest alerts keep their own settings so interface feedback can be muted independently.
import { loadSettings } from './storage.js';

let audioContext = null;
const waveCache = new WeakMap();
let lastTickSoundAt = 0;

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  try {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioContext = audioContext || new AudioContextCtor();
    if (audioContext.state === 'suspended') {
      const resume = audioContext.resume();
      resume?.catch?.(() => {});
    }
    return audioContext;
  } catch {
    return null;
  }
};

// Pre-warm AudioContext on the first pointerdown so visual, audio, and haptic
// feedback land on the exact same frame with zero autoplay-resume latency.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pointerdown', () => { getAudioContext(); }, { once: true, passive: true });
}

// Build reusable acoustic PeriodicWaves per AudioContext so a single oscillator
// carries warm wooden/chime overtones without spawning extra nodes.
const getAcousticWave = (context, timbre) => {
  if (typeof context.createPeriodicWave !== 'function') return null;
  let cache = waveCache.get(context);
  if (!cache) {
    cache = {};
    waveCache.set(context, cache);
  }
  if (cache[timbre]) return cache[timbre];

  const harmonics = timbre === 'woodblock'
    ? [0, 1, 0.34, 0.14, 0.045, 0.015]
    : timbre === 'tactile'
      ? [0, 1, 0.22, 0.08]
      : [0, 1, 0.24, 0.065, 0.024, 0.008]; // warm marimba/kalimba chime

  const real = new Float32Array(harmonics.length);
  const imag = new Float32Array(harmonics);
  try {
    cache[timbre] = context.createPeriodicWave(real, imag, { disableNormalization: false });
    return cache[timbre];
  } catch {
    return null;
  }
};

const playTones = (notes) => {
  const context = getAudioContext();
  if (!context) return;
  try {
    const startAt = context.currentTime;
    const hasFilter = typeof context.createBiquadFilter === 'function';

    notes.forEach(({
      frequency,
      endFrequency = null,
      delay = 0,
      duration = 0.14,
      attack = 0.007,
      volume = 0.045,
      type = 'sine',
      timbre = 'marimba',
      cutoff = 2400,
    }) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = startAt + delay;
      const peakAt = start + Math.min(attack, duration * 0.35);
      const end = start + duration;

      const wave = timbre && typeof oscillator.setPeriodicWave === 'function'
        ? getAcousticWave(context, timbre)
        : null;
      if (wave) oscillator.setPeriodicWave(wave);
      else oscillator.type = type;

      oscillator.frequency.setValueAtTime(frequency, start);
      if (endFrequency && typeof oscillator.frequency.exponentialRampToValueAtTime === 'function') {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, endFrequency), end);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), peakAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      if (hasFilter) {
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(cutoff, start);
        if (typeof filter.frequency.exponentialRampToValueAtTime === 'function') {
          filter.frequency.exponentialRampToValueAtTime(Math.max(320, cutoff * 0.42), end);
        }
        filter.Q.setValueAtTime(0.7, start);
        oscillator.connect(filter);
        filter.connect(gain);
      } else {
        oscillator.connect(gain);
      }

      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(end + 0.015);
    });
  } catch {
    // Audio is an enhancement; unsupported or blocked audio stays silent.
  }
};

// Subtle, restrained acoustic chimes + whisper-quiet mechanical detent clicks
// so tactile controls feel crisp even on devices without navigator.vibrate.
const UI_CUES = {
  tick: [
    { frequency: 680, endFrequency: 310, duration: 0.015, attack: 0.002, volume: 0.016, timbre: 'tactile', cutoff: 1450 },
  ],
  selection: [
    { frequency: 540, endFrequency: 280, duration: 0.02, attack: 0.002, volume: 0.02, timbre: 'tactile', cutoff: 1550 },
  ],
  check: [
    { frequency: 440, endFrequency: 240, duration: 0.032, attack: 0.004, volume: 0.034, timbre: 'woodblock', cutoff: 1600 },
  ],
  confirm: [
    { frequency: 587.3, duration: 0.09, attack: 0.006, volume: 0.032, timbre: 'marimba', cutoff: 2050 },
    { frequency: 784.0, delay: 0.055, duration: 0.14, attack: 0.006, volume: 0.036, timbre: 'marimba', cutoff: 2200 },
  ],
  setComplete: [
    { frequency: 587.3, duration: 0.11, attack: 0.006, volume: 0.038, timbre: 'marimba', cutoff: 2100 },
    { frequency: 880.0, delay: 0.065, duration: 0.18, attack: 0.006, volume: 0.042, timbre: 'marimba', cutoff: 2300 },
  ],
  workoutStart: [
    { frequency: 523.25, duration: 0.11, attack: 0.007, volume: 0.036, timbre: 'marimba', cutoff: 2000 },
    { frequency: 659.25, delay: 0.075, duration: 0.17, attack: 0.007, volume: 0.04, timbre: 'marimba', cutoff: 2250 },
  ],
  workoutFinish: [
    { frequency: 523.25, duration: 0.13, attack: 0.007, volume: 0.038, timbre: 'marimba', cutoff: 2100 },
    { frequency: 659.25, delay: 0.08, duration: 0.15, attack: 0.007, volume: 0.042, timbre: 'marimba', cutoff: 2250 },
    { frequency: 783.99, delay: 0.16, duration: 0.26, attack: 0.008, volume: 0.046, timbre: 'marimba', cutoff: 2400 },
  ],
};

export const HAPTIC_INTENSITIES = [
  { id: 'off', label: 'Off', scale: 0 },
  { id: 'light', label: 'Light', scale: 0.6 },
  { id: 'medium', label: 'Med', scale: 1 },
  { id: 'strong', label: 'Strong', scale: 1.75 },
];

const HAPTIC_CUES = {
  tick: [8],
  selection: [10],
  check: [12],
  confirm: [14],
  stepComplete: [16, 30, 22],
  setComplete: [18, 35, 12],
  pr: [22, 35, 26, 35, 42],
  workoutStart: [18, 35, 24],
  workoutFinish: [35, 45, 30, 60, 70],
};

export const getHapticIntensity = () => {
  const id = loadSettings().hapticIntensity;
  return HAPTIC_INTENSITIES.some((item) => item.id === id) ? id : 'medium';
};

const scaleHapticPattern = (pattern, intensityId) => {
  const level = HAPTIC_INTENSITIES.find((item) => item.id === intensityId) || HAPTIC_INTENSITIES[2];
  if (!level || level.scale <= 0) return null;
  if (level.scale === 1) return pattern;
  return pattern.map((ms, index) => (index % 2 === 0 ? Math.max(4, Math.round(ms * level.scale)) : ms));
};

export const playUiSound = (cue = 'selection') => {
  if (!loadSettings().interfaceSound) return;
  if (cue === 'tick') {
    const now = Date.now();
    if (now - lastTickSoundAt < 28) return;
    lastTickSoundAt = now;
  }
  const notes = UI_CUES[cue];
  if (notes) playTones(notes);
};

export const previewUiSound = (cue = 'setComplete') => {
  const notes = UI_CUES[cue] || UI_CUES.setComplete;
  playTones(notes);
};

export const haptic = (cue = 'selection', intensityOverride = null) => {
  const settings = loadSettings();
  if (!intensityOverride && !settings.interfaceHaptics) return;
  const basePattern = HAPTIC_CUES[cue] || HAPTIC_CUES.selection;
  const pattern = scaleHapticPattern(basePattern, intensityOverride || getHapticIntensity());
  if (!pattern) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration is unavailable on some devices and browsers.
  }
};

export const previewHaptic = (intensityId, cue = 'confirm') => {
  if (intensityId === 'off') return;
  haptic(cue, intensityId);
};

export const triggerFeedback = (cue = 'selection') => {
  haptic(cue);
  playUiSound(cue);
};

// Rest alerts retain their independent sound and vibration preferences.
// Browsers cannot set vibration intensity; stronger cues use longer pulse patterns.

// Selectable rest-countdown cues. 'basic' is the built-in warm woodblock & chime
// sequence; 'race' plays the race-start MP3 (short beeps + long "go" beep,
// ~3s total) starting at 3 seconds remaining so the "go" lands on 0.
export const COUNTDOWN_SOUNDS = [
  {
    id: 'basic',
    label: 'Warm chime',
    description: 'Warm acoustic woodblock ticks for the final 5 seconds, then a resonant chime when rest ends.',
  },
  {
    id: 'race',
    label: 'Race start beeps',
    description: 'Race-style short beeps with a long "go" beep in the final 3 seconds. The "go" replaces the rest-over chime.',
  },
];

export const RACE_BEEPS_URL = '/sounds/race-start-beeps.mp3';
export const NOTIFICATION_URL = '/sounds/notification.mp3';

const getCountdownSoundId = () => {
  const id = loadSettings().restCountdownSound;
  return COUNTDOWN_SOUNDS.some((sound) => sound.id === id) ? id : 'basic';
};

// Plays a bundled MP3 file. Returns silently where HTML audio is unavailable
// (e.g. Node-based verification scripts) or playback is blocked.
const fileAudioCache = new Map();
const playFileSound = (url) => {
  try {
    const AudioCtor = typeof window !== 'undefined' ? window.Audio : undefined;
    if (!AudioCtor) return;
    let audio = fileAudioCache.get(url);
    if (!audio) {
      audio = new AudioCtor(url);
      audio.preload = 'auto';
      fileAudioCache.set(url, audio);
    }
    audio.currentTime = 0;
    const result = audio.play();
    result?.catch?.(() => {});
  } catch {
    // Audio is an enhancement; unsupported or blocked audio stays silent.
  }
};

export const playRestCountdownSound = (secondsRemaining) => {
  if (!loadSettings().restSound) return;
  if (getCountdownSoundId() === 'race') {
    // One full race-start sequence covers 3-2-1-go; tick beeps are skipped.
    if (secondsRemaining === 3) playFileSound(RACE_BEEPS_URL);
    return;
  }
  // Resonant acoustic woodblock taps: audible on phone speakers without square-wave harshness.
  const volume = secondsRemaining >= 5 ? 0.16 : secondsRemaining === 4 ? 0.21 : 0.27;
  const frequency = secondsRemaining >= 5 ? 523.25 : secondsRemaining === 4 ? 587.33 : 659.25;
  playTones([{
    frequency,
    endFrequency: frequency * 0.94,
    duration: 0.1,
    attack: 0.004,
    volume,
    type: 'triangle',
    timbre: 'woodblock',
    cutoff: 2900,
  }]);
};

// Audition a countdown cue without touching the restSound master toggle, so
// users can compare options in Settings before committing to one.
export const previewRestCountdownSound = (soundId) => {
  const id = COUNTDOWN_SOUNDS.some((sound) => sound.id === soundId) ? soundId : getCountdownSoundId();
  if (id === 'race') {
    playFileSound(RACE_BEEPS_URL);
    return;
  }
  // Short demo of the escalating warm acoustic ticks (5/4/3 compressed to ~0.9s).
  playTones([
    { frequency: 523.25, endFrequency: 492, duration: 0.1, attack: 0.004, volume: 0.16, type: 'triangle', timbre: 'woodblock', cutoff: 2700 },
    { frequency: 587.33, endFrequency: 552, delay: 0.28, duration: 0.1, attack: 0.004, volume: 0.21, type: 'triangle', timbre: 'woodblock', cutoff: 2900 },
    { frequency: 659.25, endFrequency: 620, delay: 0.56, duration: 0.12, attack: 0.004, volume: 0.27, type: 'triangle', timbre: 'woodblock', cutoff: 3100 },
  ]);
};

// Notification sound for the planned-session reminder. Gated by the
// "Workout notifications" setting; the OS notification itself uses the
// system sound, while this MP3 plays when the app is open.
export const playNotificationSound = () => {
  if (!loadSettings().notifications) return;
  playFileSound(NOTIFICATION_URL);
};

// Audition the reminder sound from Settings, bypassing the toggle.
export const previewNotificationSound = () => {
  playFileSound(NOTIFICATION_URL);
};

export const playRestCompleteSound = () => {
  if (!loadSettings().restSound) return;
  // The race-start file ends with its own long "go" beep at 0, so the extra
  // chime would double the signal. Vibration still fires from the callers.
  if (getCountdownSoundId() === 'race') return;
  // Clean three-note rest-complete chime at balanced volume.
  playTones([
    { frequency: 587.33, duration: 0.16, attack: 0.006, volume: 0.15, type: 'triangle', timbre: 'marimba', cutoff: 2500 },
    { frequency: 739.99, delay: 0.1, duration: 0.18, attack: 0.006, volume: 0.17, type: 'triangle', timbre: 'marimba', cutoff: 2650 },
    { frequency: 880.0, delay: 0.2, duration: 0.3, attack: 0.007, volume: 0.2, type: 'triangle', timbre: 'marimba', cutoff: 2800 },
  ]);
};

export const vibrate = (pattern = [120, 60, 120]) => {
  if (!loadSettings().restVibration) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration is unavailable on some devices and browsers.
  }
};
