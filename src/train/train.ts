/**
 * The Train hub without its looks: the sections, what each one can deal, and the sessions to resume.
 * A section only opens its picker. A drill opens from a link that names it: Start, Resume, or a coach link.
 */
import { dealingForMode, drillForMode, MODE_INFO, TRAINING_MODES, type TrainingMode } from '../poker/modes';
import type { DealingMode } from '../poker/dealer';
import { drillLabel, drillToParams, type DrillConfig } from '../poker/drill';
import { DEFAULT_DEPTH, DEPTHS, isDepth, type Depth } from '../poker/sizes';
import { SPOT_TYPES, SPOT_TYPE_LABELS, spotTypesAt, type SpotType } from '../poker/spots';
import { postflopDrillLabel, postflopDrillToParams } from '../postflop/drill';
import { MATCHUPS, POSTFLOP_DRILLS, type Matchup, type PostflopDrill, type PostflopDrillConfig, type PostflopSnapshot } from '../postflop/types';
import { PLAY_GAMES, type PlayGame } from '../play/types';
import { href } from '../router';
import type { AppData, Settings, TrainerSnapshot } from '../state/types';

/** In the order they're shown. */
export const TRAIN_SECTIONS = ['preflop', 'postflop', 'play'] as const;
export type TrainSection = (typeof TRAIN_SECTIONS)[number];

export const QUICK_DRILLS = {
  RFI: { label: 'RFI', description: 'Folded to you: open or fold', spotTypes: ['RFI'] },
  vsOpen: { label: 'vs Open', description: 'Fold, call or 3-bet a raise', spotTypes: ['vsOpen'] },
  bbDefense: { label: 'BB Defense', description: 'Defend your big blind', spotTypes: ['bbDefense'] },
  vs3bet: { label: 'vs 3-bet', description: 'Your open got re-raised', spotTypes: ['vs3bet'] },
  vsAllin: { label: 'vs All-in', description: 'Someone is all-in: call or fold', spotTypes: ['vsAllin'] },
  limpers: { label: 'vs Limpers', description: 'Iso-raise, limp behind or fold', spotTypes: ['vsLimp', 'bbVsLimp'] },
  squeeze: { label: 'Squeeze', description: 'A raise and a call before you', spotTypes: ['squeeze'] },
  fourBets: { label: '4-bets', description: 'Facing a 4-bet, or cold 4-betting', spotTypes: ['vs4bet', 'cold4bet'] },
  mixed: { label: 'Mixed', description: 'Every spot, shuffled', spotTypes: [...SPOT_TYPES] },
} satisfies Record<string, { label: string; description: string; spotTypes: SpotType[] }>;
export type QuickDrill = keyof typeof QUICK_DRILLS;
export const QUICK_DRILL_IDS = Object.keys(QUICK_DRILLS) as QuickDrill[];

/** Mixed has every spot of its depth; the others exist where their spots do. */
const existsAt = (id: QuickDrill, stack: Depth) => id === 'mixed' || QUICK_DRILLS[id].spotTypes.some((t) => spotTypesAt(stack).includes(t));
export const quickDrillsAt = (stack: Depth): QuickDrill[] => QUICK_DRILL_IDS.filter((id) => existsAt(id, stack));

/** What a quick drill is about at a depth: with a short stack the answers are different ones. */
export function quickDrillText(id: QuickDrill, stack: Depth): string {
  if (id === 'RFI' && stack === 15) return 'Folded to you: raise, all-in or fold';
  if (id === 'RFI' && stack === 10) return 'Folded to you: all-in or fold';
  if (id === 'vsOpen' && stack === 25) return 'Fold, call, 3-bet or go all-in';
  if (id === 'vsOpen' && stack === 15) return 'Fold, call or go all-in';
  return QUICK_DRILLS[id].description;
}

/** What a mode deals at a depth. */
export function modeText(mode: TrainingMode, stack: Depth): string {
  if (stack === DEFAULT_DEPTH || mode === 'custom') return MODE_INFO[mode].description;
  const names = drillForMode(mode, { spotTypes: [], positions: [] }, stack).spotTypes.map((t) => SPOT_TYPE_LABELS[t]).join(', ');
  if (mode === 'beginner') return `${names}: clear-cut hands only, simple explanations.`;
  return mode === 'standard' ? `${names}. Mixed hands included.` : `Every spot with ${stack}bb, focused on close decisions.`;
}

/** What's picked in each section. Saved with the settings, so it's pre-selected next time. */
export interface TrainChoices {
  /** The section that was open last. */
  section: TrainSection;
  /** 'mode' = the training mode in `settings.mode`. */
  preflop: 'mode' | QuickDrill;
  /** Stack depth of the preflop drills and of the range viewer. */
  stack: Depth;
  postflop: { drill: PostflopDrill | 'mixed'; matchups: Matchup[] };
  play: PlayGame;
}

export const DEFAULT_TRAIN_CHOICES: TrainChoices = { section: 'preflop', preflop: 'mode', stack: DEFAULT_DEPTH, postflop: { drill: 'mixed', matchups: [] }, play: 'cash' };

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);

/** Validate saved choices; anything unknown becomes the default. */
export function parseTrainChoices(raw: unknown): TrainChoices {
  const d = DEFAULT_TRAIN_CHOICES;
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const post = (typeof r.postflop === 'object' && r.postflop !== null ? r.postflop : {}) as Record<string, unknown>;
  return {
    section: oneOf(TRAIN_SECTIONS, r.section) ? r.section : d.section,
    preflop: r.preflop === 'mode' || oneOf(QUICK_DRILL_IDS, r.preflop) ? r.preflop : d.preflop,
    stack: isDepth(r.stack) ? r.stack : d.stack,
    postflop: {
      drill: oneOf(POSTFLOP_DRILLS, post.drill) ? post.drill : d.postflop.drill,
      matchups: Array.isArray(post.matchups) ? MATCHUPS.filter((m) => (post.matchups as unknown[]).includes(m)) : [],
    },
    play: oneOf(PLAY_GAMES, r.play) ? r.play : d.play,
  };
}

// ───────────── Links ─────────────

/** The picker of a section. `pick` pre-selects a drill there without starting it. */
export const hubHref = (section: TrainSection, pick?: QuickDrill | PostflopDrill | 'mixed' | PlayGame): string => href('/train', { section, ...(pick ? { pick } : {}) });

/** What `pick` in a hub link selects, or null when the section doesn't know it. */
export function pickedChoices(choices: TrainChoices, section: TrainSection, pick: string | null): TrainChoices | null {
  if (section === 'preflop' && oneOf(QUICK_DRILL_IDS, pick)) {
    // A drill your depth doesn't have brings its own.
    const stack = existsAt(pick, choices.stack) ? choices.stack : DEPTHS.find((d) => existsAt(pick, d))!;
    return { ...choices, section, preflop: pick, stack };
  }
  if (section === 'postflop' && (pick === 'mixed' || oneOf(POSTFLOP_DRILLS, pick))) return { ...choices, section, postflop: { ...choices.postflop, drill: pick } };
  if (section === 'play' && oneOf(PLAY_GAMES, pick)) return { ...choices, section, play: pick };
  return null;
}

// ───────────── Preflop ─────────────

/** The pick that counts at the chosen depth. A quick drill that doesn't exist there waits until you're back at one that has it. */
export const preflopChoice = ({ preflop, stack }: TrainChoices): TrainChoices['preflop'] => (preflop === 'mode' || existsAt(preflop, stack) ? preflop : 'mode');

export function preflopDrill(settings: Settings): DrillConfig {
  const { stack } = settings.train;
  const preflop = preflopChoice(settings.train);
  if (preflop === 'mode') return drillForMode(settings.mode, settings, stack);
  const { label } = QUICK_DRILLS[preflop];
  const spotTypes: SpotType[] = preflop === 'mixed' ? spotTypesAt(stack) : [...QUICK_DRILLS[preflop].spotTypes];
  // Mixed and single spot types get their name from drillLabel.
  return { spotTypes, positions: [], ...(stack === DEFAULT_DEPTH ? {} : { stack }), ...(spotTypes.length === 2 && preflop !== 'mixed' ? { label } : {}) };
}

export function preflopHref(settings: Settings): string {
  const { stack } = settings.train;
  const short: Record<string, string> = stack === DEFAULT_DEPTH ? {} : { stack: String(stack) };
  return preflopChoice(settings.train) === 'mode' ? href('/train', { mode: settings.mode, ...short }) : href('/train', drillToParams(preflopDrill(settings)));
}

/** Modes may have their own way of dealing; every other drill uses your preference. */
export function dealingForDrill(drill: DrillConfig, settings: Settings): DealingMode {
  const key = trainerKey(drill);
  const mode = TRAINING_MODES.find((m) => drill.label === MODE_INFO[m].label && trainerKey(drillForMode(m, settings, drill.stack)) === key);
  return mode ? dealingForMode(mode, settings.dealing) : settings.dealing;
}

// ───────────── Postflop ─────────────

export function postflopDrillFor({ postflop: { drill, matchups } }: TrainChoices): PostflopDrillConfig {
  // Every matchup picked is the same as no filter.
  return { drills: drill === 'mixed' ? [] : [drill], matchups: matchups.length === MATCHUPS.length ? [] : matchups };
}

/** Link to a postflop drill. Always names one (without parameters it would be the picker). */
export function postflopHref(drill: PostflopDrillConfig): string {
  const params = postflopDrillToParams(drill);
  return href('/postflop', Object.keys(params).length > 0 ? params : { start: '1' });
}

// ───────────── Play ─────────────

/** The table: opens the session in progress, or starts one. */
export const playHref = (game: PlayGame): string => href('/play', { game });

// ───────────── Sessions in progress ─────────────

/** Sessions are saved per drill, under its config as JSON. */
export const trainerKey = (drill: DrillConfig): string => JSON.stringify(drill);
export const postflopKey = (drill: PostflopDrillConfig): string => JSON.stringify(drill);

export interface OpenSession<T> {
  snapshot: T;
  label: string;
  hands: number;
  /** 0..100, null before the first answer. */
  accuracy: number | null;
}

function open<T extends TrainerSnapshot | PostflopSnapshot>(snapshot: T | undefined, label: (key: string) => string): OpenSession<T> | null {
  if (!snapshot) return null;
  try {
    const { hands, score } = snapshot;
    return { snapshot, label: label(snapshot.key), hands, accuracy: hands ? Math.round((score / hands) * 100) : null };
  } catch {
    return null; // a damaged key
  }
}

/** Newest first. A session you only looked at counts when there's nothing else to go back to. */
function openAll<T extends TrainerSnapshot | PostflopSnapshot>(sessions: Record<string, T>, label: (key: string) => string): OpenSession<T>[] {
  const all = Object.values(sessions)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((s) => open(s, label))
    .filter((s) => s !== null);
  const played = all.filter((s) => s.hands > 0);
  return played.length ? played : all.slice(0, 1);
}

/** "Standard · 25bb"; exact spots have the depth in their title. */
const preflopLabel = (key: string) => {
  const drill = JSON.parse(key) as DrillConfig;
  const label = drillLabel(drill);
  return drill.stack && !label.endsWith('bb') ? `${label} · ${drill.stack}bb` : label;
};
const postflopLabel = (key: string) => postflopDrillLabel(JSON.parse(key) as PostflopDrillConfig);

/** The sessions to resume in a section, the one you played last first. */
export const openPreflopSessions = (data: AppData) => openAll(data.trainer, preflopLabel);
export const openPostflopSessions = (data: AppData) => openAll(data.postflop.sessions, postflopLabel);
/** Links to one of them; they show the picker once that session has ended. */
export const preflopResumeHref = (key: string): string => href('/train', { resume: key });
export const postflopResumeHref = (key: string): string => href('/postflop', { resume: key });
/** The saved session of one drill. */
export const preflopSessionOf = (data: AppData, drill: DrillConfig) => open(data.trainer[trainerKey(drill)], preflopLabel);
export const postflopSessionOf = (data: AppData, drill: PostflopDrillConfig) => open(data.postflop.sessions[postflopKey(drill)], postflopLabel);
