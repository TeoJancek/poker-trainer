/** The app's single sound instance. */
import { createSoundEngine } from './engine';
import type { SoundApi } from './types';

export const sound: SoundApi = createSoundEngine();
