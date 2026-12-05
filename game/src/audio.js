// audio.js — fully synthesized sound: a slow harbor-hymn pad, scan
// pings, discovery chimes, docking bells and storm rumble. No files,
// no network; the AudioContext wakes on the first player gesture.

let context = null;
let masterGain = null;
let padNodes = null;
let muted = false;

export function ensureAudioStarted() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  masterGain = context.createGain();
  masterGain.gain.value = muted ? 0 : 0.5;
  masterGain.connect(context.destination);
  startHarborHymnPad();
  return context;
}

export function toggleAudioMuted() {
  muted = !muted;
  if (masterGain && context) {
    masterGain.gain.setTargetAtTime(muted ? 0 : 0.5, context.currentTime, 0.05);
  }
  return muted;
}

export function isAudioMuted() {
  return muted;
}

function playTone({ frequency, endFrequency, duration, type = 'sine', volume = 0.16, delay = 0 }) {
  if (!context || muted) return;
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(masterGain);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

// A slow two-chord pad in D — the sound of a lit harbor at night.
function startHarborHymnPad() {
  if (!context || padNodes) return;
  const padGain = context.createGain();
  padGain.gain.value = 0.045;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 720;
  padGain.connect(filter).connect(masterGain);
  const chord = [146.83, 220.0, 293.66, 369.99]; // D3 A3 D4 F#4
  const oscillators = chord.map((frequency, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = index < 2 ? 'triangle' : 'sine';
    oscillator.frequency.value = frequency;
    oscillator.detune.value = index * 3 - 4;
    oscillator.connect(padGain);
    oscillator.start();
    return oscillator;
  });
  // Breathing LFO on the filter so the pad feels like a tide.
  const lfo = context.createOscillator();
  const lfoGain = context.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 260;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();
  padNodes = { oscillators, lfo };
}

export function playScanPing() {
  ensureAudioStarted();
  playTone({ frequency: 880, endFrequency: 1560, duration: 0.55, type: 'sine', volume: 0.14 });
  playTone({ frequency: 1320, endFrequency: 2093, duration: 0.7, type: 'sine', volume: 0.07, delay: 0.12 });
}

export function playDiscoveryChime() {
  ensureAudioStarted();
  [587.33, 739.99, 880.0, 1174.66].forEach((frequency, index) => {
    playTone({ frequency, duration: 0.85, type: 'triangle', volume: 0.15, delay: index * 0.11 });
  });
}

export function playChartFanfare() {
  ensureAudioStarted();
  [293.66, 440.0, 587.33, 739.99, 880.0].forEach((frequency, index) => {
    playTone({ frequency, duration: 1.1, type: 'triangle', volume: 0.17, delay: index * 0.13 });
  });
}

export function playHarborBell() {
  ensureAudioStarted();
  playTone({ frequency: 392, duration: 1.6, type: 'sine', volume: 0.2 });
  playTone({ frequency: 587.33, duration: 1.3, type: 'sine', volume: 0.1, delay: 0.02 });
  playTone({ frequency: 784, duration: 0.9, type: 'sine', volume: 0.06, delay: 0.04 });
}

export function playHullGroan() {
  ensureAudioStarted();
  playTone({ frequency: 92, endFrequency: 54, duration: 0.5, type: 'sawtooth', volume: 0.1 });
}

export function playThrustTick() {
  if (!context || muted) return;
  playTone({ frequency: 64 + Math.random() * 18, duration: 0.09, type: 'triangle', volume: 0.035 });
}

export function playRoverSurveyBeep() {
  ensureAudioStarted();
  playTone({ frequency: 1046.5, duration: 0.16, type: 'square', volume: 0.05 });
  playTone({ frequency: 1568, duration: 0.22, type: 'square', volume: 0.045, delay: 0.14 });
}

export function playRefitClank() {
  ensureAudioStarted();
  playTone({ frequency: 220, endFrequency: 147, duration: 0.28, type: 'square', volume: 0.07 });
  playTone({ frequency: 659.25, duration: 0.4, type: 'triangle', volume: 0.1, delay: 0.09 });
}
