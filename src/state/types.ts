import type { DealingMode } from '../poker/dealer';
import type { HistoryRecord } from '../poker/history';
import type { Position } from '../poker/positions';
import type { SpotType } from '../poker/spots';

export interface Settings {
  /** Spot types included in "Start training". */
  spotTypes: SpotType[];
  /** Hero positions included in "Start training". */
  positions: Position[];
  dealing: DealingMode;
  fourColorDeck: boolean;
}

/** Everything saved on the device (and exported/imported as JSON). */
export interface AppData {
  version: 1;
  settings: Settings;
  history: HistoryRecord[];
  rating: number;
  bestStreak: number;
}
