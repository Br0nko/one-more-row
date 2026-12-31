import { midiToFreq } from './sequencer.js';

// Lautstärke der Spuren zueinander
const LEVELS = { bass: 0.4, drums: 0.5, arp: 0.17, melody: 0.11 };
// Tiefpass in Hz: Arpeggio und Melodie sollen begleiten und nicht stechen
const SOFTEN = { arp: 1800, melody: 1300 };
const SILENCE = 0.0001;

/** Pulswelle mit einstellbarer Breite, der typische Chiptune-Klang. */
function pulseWave(ctx, duty) {
  const size = 32;
  const real = new Float32Array(size);
  const imag = new Float32Array(size);
  for (let n = 1; n < size; n++) {
    real[n] = (2 / (n * Math.PI)) * Math.sin(2 * Math.PI * n * duty);
    imag[n] = (2 / (n * Math.PI)) * (1 - Math.cos(2 * Math.PI * n * duty));
  }
  return ctx.createPeriodicWave(real, imag);
}

/** Baut die Spuren in einen (Offline-)AudioContext. outputs[name].gain blendet eine Spur. */
export function createInstruments(ctx, destination, noise) {
  const outputs = {};
  for (const name of Object.keys(LEVELS)) {
    outputs[name] = ctx.createGain();
    outputs[name].gain.value = 0;
    if (SOFTEN[name]) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = SOFTEN[name];
      outputs[name].connect(filter).connect(destination);
    } else outputs[name].connect(destination);
  }
  const thin = pulseWave(ctx, 0.125);
  const square = pulseWave(ctx, 0.5);

  function voice(track, wave, midi, time, duration, { attack = 0.005, sustain = 0.6, vibrato = false } = {}) {
    const osc = ctx.createOscillator();
    if (typeof wave === 'string') osc.type = wave;
    else osc.setPeriodicWave(wave);
    osc.frequency.value = midiToFreq(midi);
    const env = ctx.createGain();
    const level = LEVELS[track];
    const end = time + duration;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(level, time + attack);
    env.gain.linearRampToValueAtTime(level * sustain, end - 0.02);
    env.gain.linearRampToValueAtTime(0, end);
    osc.connect(env).connect(outputs[track]);
    if (vibrato && duration > 0.35) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 5.5;
      depth.gain.setValueAtTime(0, time + 0.2);
      depth.gain.linearRampToValueAtTime(12, end); // Cent
      lfo.connect(depth).connect(osc.detune);
      lfo.start(time);
      lfo.stop(end);
    }
    osc.start(time);
    osc.stop(end);
  }

  function burst(time, duration, gain, type, frequency) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain * LEVELS.drums, time);
    env.gain.exponentialRampToValueAtTime(SILENCE, time + duration);
    source.connect(filter).connect(env).connect(outputs.drums);
    source.start(time);
    source.stop(time + duration);
  }

  function kick(time) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.11);
    env.gain.setValueAtTime(LEVELS.drums, time);
    env.gain.exponentialRampToValueAtTime(SILENCE, time + 0.16);
    osc.connect(env).connect(outputs.drums);
    osc.start(time);
    osc.stop(time + 0.16);
  }

  return {
    outputs,
    play(track, event, time, stepTime) {
      const duration = event.length * stepTime;
      if (track === 'bass') voice('bass', 'triangle', event.midi, time, duration * 0.9, { sustain: 0.8 });
      else if (track === 'arp') voice('arp', thin, event.midi, time, duration * 0.8, { sustain: 0.3 });
      else if (track === 'melody') voice('melody', square, event.midi, time, duration * 0.92, { attack: 0.02, vibrato: true });
      else if (event.drum === 'k') kick(time);
      else if (event.drum === 's') burst(time, 0.16, 1.4, 'bandpass', 1800);
      else burst(time, 0.05, 0.5, 'highpass', 7000);
    },
  };
}
