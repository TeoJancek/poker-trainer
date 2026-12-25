/**
 * What each sound is made of: short layers of filtered noise (cards, clicks) and soft tones (chips, notes).
 * Everything is far below 6 kHz, and nothing relies on lows alone, because phone speakers barely play them.
 */
import type { SoundName } from './types';

interface LayerBase {
  /** Seconds after the start of the sound. */
  at: number;
  /** Seconds until the layer is completely silent. */
  dur: number;
  /** Seconds of fade-in. Short = click, long = swish. */
  attack: number;
  /** Peak level, 0..1. */
  gain: number;
  /** Hz: the pitch of a tone, the centre of a noise band. */
  freq: number;
  /** Glide to this frequency by the end of the layer. */
  to?: number;
}
export interface ToneLayer extends LayerBase {
  kind: 'tone';
  wave: 'sine' | 'triangle';
}
export interface NoiseLayer extends LayerBase {
  kind: 'noise';
  /** Width of the noise band: low = airy, high = more pitched. */
  q: number;
}
export type Layer = ToneLayer | NoiseLayer;

export interface Recipe {
  layers: Layer[];
  /** Random pitch change per play, ± this fraction. Tiny for notes (they must stay in tune), larger for cards and chips. */
  pitchVary: number;
  /** Random level change per play, ± this fraction. */
  gainVary: number;
  /** Seconds that must separate two starts of this sound; closer ones are dropped. */
  gap: number;
}

const tone = (freq: number, at: number, dur: number, gain: number, extra: Partial<ToneLayer> = {}): ToneLayer => ({
  kind: 'tone',
  wave: 'sine',
  attack: 0.008,
  freq,
  at,
  dur,
  gain,
  ...extra,
});

const noise = (freq: number, at: number, dur: number, gain: number, extra: Partial<NoiseLayer> = {}): NoiseLayer => ({
  kind: 'noise',
  q: 0.8,
  attack: 0.003,
  freq,
  at,
  dur,
  gain,
  ...extra,
});

/** A soft clay click: two short partials that aren't in tune with each other. */
const click = (at: number, gain: number, pitch = 1): Layer[] => [
  tone(1650 * pitch, at, 0.045, gain, { attack: 0.002 }),
  tone(2580 * pitch, at, 0.028, gain * 0.45, { attack: 0.002 }),
  noise(2200, at, 0.014, gain * 0.5, { attack: 0.002 }),
];

/** A fingertip on felt. */
const knock = (at: number, gain: number): Layer[] => [
  tone(330, at, 0.085, gain, { to: 190, attack: 0.003 }),
  noise(700, at, 0.03, gain * 0.8, { attack: 0.002 }),
];

/** A note with a quiet octave on top, so it stays warm but is still heard on a phone. */
const note = (freq: number, at: number, dur: number, gain: number, attack = 0.01): Layer[] => [
  tone(freq, at, dur, gain, { attack }),
  tone(freq * 2, at, dur * 0.6, gain * 0.16, { attack }),
];

export const RECIPES: Record<SoundName, Recipe> = {
  // ── UI ──
  tap: { layers: [tone(980, 0, 0.03, 0.07, { to: 720, attack: 0.003 })], pitchVary: 0.03, gainVary: 0.12, gap: 0.06 },
  correct: { layers: [...note(587.33, 0, 0.16, 0.2), ...note(880, 0.085, 0.21, 0.2)], pitchVary: 0.004, gainVary: 0.06, gap: 0.15 },
  ok: { layers: note(523.25, 0, 0.2, 0.18, 0.012), pitchVary: 0.004, gainVary: 0.06, gap: 0.15 },
  mistake: {
    layers: [tone(277.18, 0, 0.27, 0.18, { to: 246.94, attack: 0.018 }), tone(554.37, 0, 0.18, 0.06, { to: 493.88, attack: 0.018 })],
    pitchVary: 0.004,
    gainVary: 0.06,
    gap: 0.15,
  },
  celebrate: {
    layers: [...note(523.25, 0, 0.18, 0.14), ...note(659.26, 0.07, 0.18, 0.14), ...note(783.99, 0.14, 0.2, 0.14), ...note(1046.5, 0.21, 0.235, 0.15)],
    pitchVary: 0.003,
    gainVary: 0.05,
    gap: 0.8,
  },

  // ── Game ──
  deal: {
    layers: [noise(1500, 0, 0.12, 0.3, { to: 2700, attack: 0.035 }), tone(420, 0.085, 0.045, 0.1, { to: 260, attack: 0.003 }), noise(1800, 0.085, 0.022, 0.14)],
    pitchVary: 0.07,
    gainVary: 0.14,
    gap: 0.045,
  },
  flip: {
    layers: [noise(2500, 0, 0.065, 0.22, { to: 1700, attack: 0.014 }), noise(2100, 0.05, 0.03, 0.3), tone(520, 0.05, 0.04, 0.09, { to: 330, attack: 0.003 })],
    pitchVary: 0.06,
    gainVary: 0.12,
    gap: 0.045,
  },
  chip: { layers: [...click(0, 0.16), ...click(0.052, 0.12, 1.07), ...click(0.115, 0.08, 0.96)], pitchVary: 0.05, gainVary: 0.12, gap: 0.09 },
  win: {
    layers: [
      noise(1100, 0, 0.24, 0.16, { to: 1700, attack: 0.07 }),
      ...click(0.02, 0.09, 0.95),
      ...click(0.075, 0.12, 1.05),
      ...click(0.12, 0.13),
      ...click(0.175, 0.12, 1.1),
      ...click(0.24, 0.09, 0.98),
    ],
    pitchVary: 0.04,
    gainVary: 0.1,
    gap: 0.25,
  },
  check: { layers: [...knock(0, 0.22), ...knock(0.12, 0.17)], pitchVary: 0.05, gainVary: 0.1, gap: 0.2 },
  fold: { layers: [noise(1700, 0, 0.18, 0.26, { to: 800, attack: 0.045 })], pitchVary: 0.07, gainVary: 0.12, gap: 0.08 },
  turn: { layers: [...note(659.26, 0, 0.24, 0.13, 0.025), tone(440, 0, 0.2, 0.06, { attack: 0.025 })], pitchVary: 0.003, gainVary: 0.05, gap: 0.4 },
};

/** Seconds until every layer is silent. */
export const recipeDuration = (recipe: Recipe): number => Math.max(...recipe.layers.map((l) => l.at + l.dur));
