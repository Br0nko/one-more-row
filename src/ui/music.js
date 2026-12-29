import { audio } from './audio.js';
import { createInstruments } from './instruments.js';
import { audibleTracks, compileSong, STEPS_PER_BAR, STEPS_PER_BEAT, stepsUntil } from './sequencer.js';

const LOOKAHEAD = 0.15; // s, so weit wird vorausgeplant
const TICK = 30; // ms
const FADE_IN = 0.8; // s, damit neue Spuren nicht hereinplatzen
const DUCK_TIME = 2.2; // s
const TONE = { menu: { cutoff: 420, gain: 0.6 }, game: { cutoff: 16000, gain: 1 } };

/**
 * Spielt ein Stück in Schleife. Alle Spuren laufen immer mit, nur ihre Lautstärke
 * ändert sich; so bleiben sie im Takt. Die Zeit kommt von der Audio-Uhr.
 */
export function createMusic(songData) {
  let data = songData;
  let song = compileSong(songData);
  let nodes = null;
  let timer = 0;
  let step = 0;
  let nextTime = 0; // Audio-Zeit von `step`
  let mode = 'menu';
  let combo = 0;
  let manual = null;
  let audible = {};

  function build() {
    const { ctx } = audio;
    const duck = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.connect(duck).connect(audio.music);
    nodes = { duck, filter, instruments: createInstruments(ctx, filter, audio.noise) };
    filter.frequency.value = TONE[mode].cutoff;
    duck.gain.value = TONE[mode].gain;
  }

  function hold(param) {
    const now = audio.ctx.currentTime;
    const { value } = param;
    param.cancelScheduledValues(now);
    param.setValueAtTime(value, now);
    return now;
  }

  /** Neue Spuren steigen zum nächsten Schlag ein, andere klingen zum Taktende aus. */
  function mix() {
    if (!nodes) return;
    const wanted = manual ?? audibleTracks(song.layers, { mode, combo });
    for (const [name, on] of Object.entries(wanted)) {
      if (audible[name] === on) continue;
      audible[name] = on;
      const { gain } = nodes.instruments.outputs[name];
      const now = hold(gain);
      const wait = stepsUntil(step, on ? STEPS_PER_BEAT : STEPS_PER_BAR) * song.stepTime;
      const at = Math.max(now + 0.01, nextTime + wait);
      if (on) {
        gain.setValueAtTime(gain.value, at);
        gain.linearRampToValueAtTime(1, at + FADE_IN);
      } else {
        gain.linearRampToValueAtTime(0, Math.max(at, now + 0.2));
      }
    }
  }

  function schedule() {
    const { ctx } = audio;
    if (ctx.state !== 'running') return;
    // Nach einer langen Pause nicht nachholen, sondern ab jetzt weiterspielen
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + LOOKAHEAD) {
      for (const [name, steps] of Object.entries(song.tracks)) {
        for (const event of steps[step]) nodes.instruments.play(name, event, nextTime, song.stepTime);
      }
      step = (step + 1) % song.steps;
      nextTime += song.stepTime;
    }
  }

  return {
    get playing() { return timer !== 0; },
    get bar() { return Math.floor(step / STEPS_PER_BAR); },

    /** Braucht einen freigeschalteten Ton, siehe unlock(). Mehrfach aufrufen schadet nicht. */
    start() {
      if (timer || !audio.ctx) return;
      if (!nodes) build();
      step = 0;
      nextTime = audio.ctx.currentTime + 0.1;
      timer = setInterval(schedule, TICK);
      mix();
    },

    stop() {
      clearInterval(timer);
      timer = 0;
      if (!nodes) return;
      for (const { gain } of Object.values(nodes.instruments.outputs)) {
        hold(gain);
        gain.linearRampToValueAtTime(0, audio.ctx.currentTime + 0.05);
      }
      audible = {};
    },

    /** Wechselt das Stück und beginnt es von vorn. */
    setSong(next) {
      if (next === data) return;
      data = next;
      song = compileSong(next);
      step = 0;
      if (audio.ctx) nextTime = audio.ctx.currentTime + 0.2;
      mix();
    },

    setCombo(next) {
      combo = next;
      mix();
    },

    /** 'menu': nur gedämpfter Bass, 'game': Spuren nach Combo. */
    setMode(next) {
      if (mode === next) return;
      mode = next;
      if (!nodes) return;
      const { cutoff, gain } = TONE[mode];
      const now = hold(nodes.filter.frequency);
      nodes.filter.frequency.exponentialRampToValueAtTime(cutoff, now + 0.4);
      hold(nodes.duck.gain);
      nodes.duck.gain.linearRampToValueAtTime(gain, now + 0.4);
      mix();
    },

    /** Kurz leiser, damit Sieg- und Niederlagenklang durchkommen. */
    duck() {
      if (!nodes) return;
      const now = hold(nodes.duck.gain);
      nodes.duck.gain.linearRampToValueAtTime(0.2, now + 0.1);
      nodes.duck.gain.setValueAtTime(0.2, now + DUCK_TIME);
      nodes.duck.gain.linearRampToValueAtTime(TONE[mode].gain, now + DUCK_TIME + 0.8);
    },

    /** Für die Hörseite: Spuren von Hand schalten, null = wieder nach Combo. */
    setManual(tracks) {
      manual = tracks;
      mix();
    },
  };
}
