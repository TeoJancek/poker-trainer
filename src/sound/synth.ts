/** Turns recipes into Web Audio nodes. Works on live and offline contexts. */
import type { Layer, Recipe } from './recipes';

/** Nothing above this gets through (two filters in series, −24 dB per octave). */
export const LOWPASS_HZ = 4500;
const NOISE_SECONDS = 1;
/** Every layer ends with a short straight fade to exactly 0, so stopping it never clicks. */
const RELEASE = 0.006;

/** Slider position (0..1) to gain. Loudness is not linear, so the low half of the slider stays usable. */
export function volumeToGain(volume: number): number {
  return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) ** 1.5 : 0;
}

export interface Bus {
  /** Sounds connect here. */
  input: AudioNode;
  /** Its gain is the user's volume. */
  master: GainNode;
  noise: AudioBuffer;
}

/** Shared output: sounds → gentle compressor → low-pass → volume → speakers. */
export function createBus(ctx: BaseAudioContext, volume: number, random: () => number = Math.random): Bus {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 10;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.12;

  const lowpass = [ctx.createBiquadFilter(), ctx.createBiquadFilter()];
  for (const filter of lowpass) {
    filter.type = 'lowpass';
    filter.frequency.value = LOWPASS_HZ;
    filter.Q.value = -3; // dB: no bump at the cutoff
  }

  const master = ctx.createGain();
  master.gain.value = volumeToGain(volume);
  limiter.connect(lowpass[0]);
  lowpass[0].connect(lowpass[1]);
  lowpass[1].connect(master);
  master.connect(ctx.destination);

  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
  return { input: limiter, master, noise };
}

function scheduleLayer(ctx: BaseAudioContext, bus: Bus, out: AudioNode, layer: Layer, start: number, pitch: number, random: () => number): void {
  const t0 = start + layer.at;
  const end = t0 + layer.dur;
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, t0);
  envelope.gain.linearRampToValueAtTime(layer.gain, t0 + layer.attack);
  envelope.gain.exponentialRampToValueAtTime(layer.gain * 0.01, end - RELEASE);
  envelope.gain.linearRampToValueAtTime(0, end);
  envelope.connect(out);

  const glide = (param: AudioParam) => {
    param.setValueAtTime(layer.freq * pitch, t0);
    if (layer.to) param.exponentialRampToValueAtTime(layer.to * pitch, end);
  };

  if (layer.kind === 'tone') {
    const osc = ctx.createOscillator();
    osc.type = layer.wave;
    glide(osc.frequency);
    osc.connect(envelope);
    osc.start(t0);
    osc.stop(end + 0.01);
    return;
  }
  const source = ctx.createBufferSource();
  source.buffer = bus.noise;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = layer.q;
  glide(band.frequency);
  source.connect(band);
  band.connect(envelope);
  source.start(t0, random() * (NOISE_SECONDS - layer.dur - 0.02)); // a different piece of noise each time
  source.stop(end + 0.01);
}

/** Schedule one sound at `start` (context time). Disconnect the returned node to silence it. */
export function scheduleRecipe(ctx: BaseAudioContext, bus: Bus, recipe: Recipe, start: number, random: () => number = Math.random): GainNode {
  const vary = (amount: number) => 1 + (random() * 2 - 1) * amount;
  const out = ctx.createGain();
  out.gain.value = vary(recipe.gainVary);
  out.connect(bus.input);
  const pitch = vary(recipe.pitchVary); // the same for all layers, so notes stay in tune with each other
  for (const layer of recipe.layers) scheduleLayer(ctx, bus, out, layer, start, pitch, random);
  return out;
}
