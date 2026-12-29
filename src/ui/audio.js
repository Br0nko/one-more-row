import { MAX_VOLUME, settings } from './settings.js';

// Gemeinsamer Tonausgang. Die meisten Browser erlauben Ton erst nach einer Eingabe.
// unlock() versucht es gleich beim Laden und dann bei jeder Eingabe noch einmal.
export const audio = { ctx: null, effects: null, music: null, noise: null };

const loudness = (volume) => (volume / MAX_VOLUME) ** 2 * 0.8;

export function createNoise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function updateVolumes() {
  if (!audio.ctx) return;
  audio.effects.gain.value = loudness(settings.effectsVolume);
  audio.music.gain.value = loudness(settings.musicVolume);
}

/** Beim Laden und bei jeder Eingabe aufrufen: iOS hält den Ton nach Unterbrechungen an. */
export function unlock() {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  if (!audio.ctx) {
    const ctx = new Context();
    const limiter = ctx.createDynamicsCompressor();
    limiter.connect(ctx.destination);
    audio.ctx = ctx;
    audio.effects = ctx.createGain();
    audio.music = ctx.createGain();
    audio.effects.connect(limiter);
    audio.music.connect(limiter);
    audio.noise = createNoise(ctx);
    updateVolumes();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend().catch(() => {});
      else ctx.resume().catch(() => {});
    });
  }
  if (document.hidden) audio.ctx.suspend().catch(() => {});
  else if (audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {});
}
