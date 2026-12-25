/** SOUND CONTRACT. Sounds are synthesised with the Web Audio API; no files. */

/** UI sounds and game sounds have separate toggles. */
export const SOUND_GROUPS = {
  tap: 'ui',
  correct: 'ui',
  ok: 'ui',
  mistake: 'ui',
  celebrate: 'ui',
  deal: 'game',
  flip: 'game',
  chip: 'game',
  win: 'game',
  check: 'game',
  fold: 'game',
  turn: 'game',
} as const;
export type SoundName = keyof typeof SOUND_GROUPS;
export type SoundGroup = (typeof SOUND_GROUPS)[SoundName];

export interface SoundSettings {
  enabled: boolean;
  /** 0..1 */
  volume: number;
  ui: boolean;
  game: boolean;
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = { enabled: true, volume: 0.4, ui: true, game: true };

export interface SoundApi {
  /** Never throws. Silent before the first user gesture, when muted, or without Web Audio. */
  play(name: SoundName, options?: { delayMs?: number }): void;
  configure(settings: SoundSettings): void;
  /** Adds the first-gesture listeners that unlock audio (needed on iOS). Returns a cleanup function. */
  install(target?: EventTarget): () => void;
}
