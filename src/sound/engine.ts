/**
 * Plays the recipes, and deals with browsers' audio rules: the AudioContext is only created and resumed inside
 * a user gesture, and sounds that can't be heard right now are dropped, never kept for later.
 */
import { RECIPES, recipeDuration } from './recipes';
import { createBus, scheduleRecipe, volumeToGain, type Bus } from './synth';
import { DEFAULT_SOUND_SETTINGS, SOUND_GROUPS, type SoundApi, type SoundName, type SoundSettings } from './types';

/** iOS doesn't accept every one of these as a gesture, so we keep trying until the context really runs. */
const GESTURES = ['pointerdown', 'touchend', 'keydown', 'click'] as const;
const LISTENER_OPTIONS = { capture: true, passive: true };
/** Sounds playing or scheduled at once; more than this is only noise. */
const MAX_ACTIVE = 24;
const MAX_DELAY_MS = 5000;

interface ActiveSound {
  name: SoundName;
  start: number;
  /** Context time after which it's silent and no longer blocks a repeat. */
  until: number;
  out: AudioNode;
}

function audioContextClass(): typeof AudioContext | undefined {
  const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return g.AudioContext ?? g.webkitAudioContext;
}

const isHidden = () => typeof document !== 'undefined' && document.hidden;

const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** True inside (or just after) a tap, click or key press. False when the browser can't tell. */
const isInGesture = () => typeof navigator !== 'undefined' && navigator.userActivation?.isActive === true;

/** iOS: respect the mute switch, and mix with the user's music instead of stopping it. */
function setAmbientSession(): void {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
  } catch {
    // only a nicety
  }
}

export function createSoundEngine(): SoundApi {
  let settings: SoundSettings = DEFAULT_SOUND_SETTINGS;
  let ctx: AudioContext | null = null;
  let bus: Bus | null = null;
  let active: ActiveSound[] = [];
  let target: EventTarget | null = null;
  let armed = false;

  const groupsOn = () => settings.enabled && (settings.ui || settings.game);
  const audible = () => groupsOn() && volumeToGain(settings.volume) > 0;

  function setArmed(next: boolean): void {
    if (!target || next === armed) return;
    armed = next;
    for (const type of GESTURES) {
      if (next) target.addEventListener(type, unlock, LISTENER_OPTIONS);
      else target.removeEventListener(type, unlock, LISTENER_OPTIONS);
    }
  }

  /** Listen for a gesture exactly while sound is wanted but the context isn't running (yet, or any more). */
  function syncListeners(): void {
    setArmed(audible() && !!audioContextClass() && ctx?.state !== 'running');
  }

  function cancel(match: (sound: ActiveSound) => boolean): void {
    active = active.filter((sound) => {
      if (!match(sound)) return true;
      sound.out.disconnect();
      return false;
    });
  }

  function suspend(): void {
    cancel(() => true); // or they would be heard late, on resume
    if (ctx?.state === 'running') ctx.suspend().catch(() => {});
  }

  /** Must be called from a user gesture. */
  function unlock(): void {
    if (!audible() || isHidden()) return;
    try {
      if (!ctx || ctx.state === 'closed') {
        const Context = audioContextClass();
        if (!Context) return;
        setAmbientSession();
        active = [];
        const created = new Context();
        bus = createBus(created, settings.volume);
        ctx = created;
        ctx.addEventListener('statechange', syncListeners);
      }
      // Also when 'interrupted' (iOS, after a call or in the background).
      if (ctx.state !== 'running') ctx.resume().then(syncListeners, () => {});
    } catch {
      // Audio is unavailable right now: stay silent and try again on the next gesture.
    }
    syncListeners();
  }

  function onVisibilityChange(): void {
    if (isHidden()) suspend();
    syncListeners();
  }

  return {
    play(name, options) {
      try {
        if (!settings.enabled || !settings[SOUND_GROUPS[name]] || !audible() || isHidden()) return;
        if (!ctx || !bus || ctx.state !== 'running') return;
        if (name === 'celebrate' && prefersReducedMotion()) return;

        const recipe = RECIPES[name];
        const now = ctx.currentTime;
        const delay = Math.min(MAX_DELAY_MS, Math.max(0, options?.delayMs ?? 0)) / 1000;
        const start = now + delay;
        cancel((s) => s.until < now);
        if (active.length >= MAX_ACTIVE || active.some((s) => s.name === name && Math.abs(s.start - start) < recipe.gap)) return;

        const out = scheduleRecipe(ctx, bus, recipe, start);
        // The extra 0.1 s lets the compressor's short look-ahead play out.
        active.push({ name, start, until: start + Math.max(recipe.gap, recipeDuration(recipe) + 0.1), out });
      } catch {
        // A sound is never worth an error.
      }
    },

    configure(next) {
      settings = next;
      try {
        if (ctx && bus) bus.master.gain.setTargetAtTime(volumeToGain(next.volume), ctx.currentTime, 0.015);
        if (!groupsOn()) suspend();
        else cancel((s) => !next[SOUND_GROUPS[s.name]]);
        // Switching sound on is itself a tap: use it, so the next sound is already heard.
        if (target && ctx?.state !== 'running' && isInGesture()) unlock();
      } catch {
        // see play()
      }
      syncListeners();
    },

    install(on = typeof window !== 'undefined' ? window : undefined) {
      if (!on) return () => {};
      setArmed(false); // only one target at a time
      target = on;
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange);
      syncListeners();
      return () => {
        if (target !== on) return;
        setArmed(false);
        target = null;
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
        suspend();
      };
    },
  };
}
