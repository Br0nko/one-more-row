import { audio } from './audio.js';
import { igniteMidi, midiToFreq, stepMidi } from './sequencer.js';
import { settings } from './settings.js';

// Effektklänge, alle erzeugt. Tonhöhen passen zu a-Moll, der Tonart der Musik.
const A4 = 69;

const ready = () => audio.ctx?.state === 'running' && settings.effectsVolume > 0;

function envelope(start, duration, gain) {
  const node = audio.ctx.createGain();
  node.gain.setValueAtTime(gain, start);
  node.gain.exponentialRampToValueAtTime(0.001, start + duration);
  node.connect(audio.effects);
  return node;
}

function tone(freq, duration, { type = 'square', gain = 0.15, to = freq, delay = 0 } = {}) {
  if (!ready()) return;
  const start = audio.ctx.currentTime + delay;
  const osc = audio.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  osc.connect(envelope(start, duration, gain));
  osc.start(start);
  osc.stop(start + duration);
}

function noise(duration, { gain = 0.3, cutoff = 800 } = {}) {
  if (!ready()) return;
  const start = audio.ctx.currentTime;
  const source = audio.ctx.createBufferSource();
  source.buffer = audio.noise;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  source.connect(filter).connect(envelope(start, duration, gain));
  source.start(start);
  source.stop(start + duration);
}

const note = (n) => midiToFreq(A4 + n); // Halbtöne über A4

export const sound = {
  move: () => tone(220, 0.03, { gain: 0.1 }),
  lower: () => tone(165, 0.03, { gain: 0.09 }),
  rotate: () => tone(330, 0.05, { gain: 0.1, to: 440 }),
  hold: () => {
    tone(note(0), 0.06, { gain: 0.1 });
    tone(note(7), 0.08, { gain: 0.1, delay: 0.06 });
  },
  reject: () => tone(110, 0.07, { gain: 0.12 }),
  /** Ein rostiger Stein will sich drehen. */
  rust: () => {
    tone(note(-17), 0.12, { type: 'sawtooth', gain: 0.1, to: note(-14) });
    noise(0.1, { gain: 0.12, cutoff: 2600 });
  },
  /** Knopf in einem Menü. */
  tap: () => tone(note(-12), 0.035, { gain: 0.07 }),
  buy: () => [0, 7].forEach((n, i) => tone(note(n), 0.09, { type: 'triangle', gain: 0.3, delay: i * 0.06 })),
  reroll: () => [0, 3, 7, 3].forEach((n, i) => tone(note(n - 12), 0.05, { gain: 0.09, delay: i * 0.045 })),
  land: () => {
    tone(140, 0.14, { type: 'sine', gain: 0.65, to: 45 });
    noise(0.07, { gain: 0.35, cutoff: 600 });
  },
  /** Jeder Block klingt höher; eine Combo beginnt höher. */
  ignite: (index, count, combo) => tone(midiToFreq(igniteMidi(index, count, combo)), 0.07, { gain: 0.1 }),
  copy: () => [0, 5, 12].forEach((n, i) => tone(note(n), 0.08, { type: 'triangle', gain: 0.25, delay: i * 0.05 })),
  sand: () => noise(0.28, { gain: 0.18, cutoff: 3500 }),
  blast: () => {
    tone(110, 0.35, { type: 'sine', gain: 0.9, to: 30 });
    noise(0.35, { gain: 0.6, cutoff: 1400 });
  },
  coin: () => [12, 19].forEach((n, i) => tone(note(n), 0.12, { gain: 0.16, delay: 0.12 + i * 0.07 })),
  fuse: () => {
    tone(note(-5), 0.22, { type: 'sawtooth', gain: 0.18, to: note(-24) });
    noise(0.12, { gain: 0.2, cutoff: 5000 });
  },
  /** Das Licht geht aus. */
  dark: () => tone(note(0), 0.4, { type: 'triangle', gain: 0.3, to: note(-31) }),
  /** Die Decke sinkt um eine Reihe. */
  press: () => {
    tone(note(-24), 0.3, { type: 'sawtooth', gain: 0.24, to: note(-29) });
    noise(0.18, { gain: 0.35, cutoff: 700 });
  },
  /** Erfolg: kurzer Tusch, darüber ein Funkeln. */
  award: () => {
    [[0, 0], [0, 0.1], [7, 0.2], [12, 0.3]].forEach(([n, delay], i) => tone(note(n), i === 3 ? 0.4 : 0.09, { gain: 0.17, delay }));
    [24, 27, 31].forEach((n, i) => tone(note(n), 0.12, { type: 'triangle', gain: 0.14, delay: 0.42 + i * 0.07 }));
  },
  /** Neue Inhalte: vier weiche Töne aufwärts. */
  unlock: () => [0, 3, 7, 12].forEach((n, i) => tone(note(n), 0.16, { type: 'triangle', gain: 0.25, delay: 0.04 + i * 0.08 })),
  /** Eindrehen und Leergeräumt: die seltenen Glanzstücke. */
  special: () => [0, 7, 12, 19].forEach((n, i) => tone(note(n), 0.14, { type: 'triangle', gain: 0.3, delay: i * 0.04 })),
  step: (index) => tone(midiToFreq(stepMidi(index)), 0.14, { type: 'triangle', gain: 0.3 }),
  impact: (tier) => {
    tone(180, 0.25 + tier * 0.1, { type: 'sine', gain: 0.9, to: 35 });
    noise(0.12 + tier * 0.12, { gain: 0.35 + tier * 0.1, cutoff: 900 + tier * 1200 });
    [0, 7, 12, 15].slice(0, tier + 1).forEach((n, i) => {
      tone(note(n), 0.2 + tier * 0.05, { gain: 0.08, delay: i * 0.05 });
    });
  },
  /** Ein Boss zerfällt. */
  defeat: () => {
    tone(note(0), 0.45, { type: 'sawtooth', gain: 0.3, to: note(-24) });
    noise(0.4, { gain: 0.8, cutoff: 2200 });
  },
  // Beide beginnen, wenn der Aufprall davor verklungen ist
  won: () => [3, 7, 10, 15, 19].forEach((n, i) => tone(note(n), 0.24, { gain: 0.26, delay: 0.12 + i * 0.1 })),
  lost: () => [0, -2, -4, -5].forEach((n, i) => tone(note(n - 12), 0.3, { gain: 0.24, delay: 0.12 + i * 0.16 })),
};
