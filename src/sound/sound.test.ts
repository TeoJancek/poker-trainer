import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSoundEngine } from './engine';
import { RECIPES, recipeDuration } from './recipes';
import { LOWPASS_HZ, volumeToGain } from './synth';
import { DEFAULT_SOUND_SETTINGS, SOUND_GROUPS, type SoundName, type SoundSettings } from './types';

const NAMES = Object.keys(SOUND_GROUPS) as SoundName[];

class FakeParam {
  value = 0;
  setValueAtTime(v: number) {
    this.value = v;
  }
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
  setTargetAtTime(v: number) {
    this.value = v;
  }
}

class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  threshold = new FakeParam();
  knee = new FakeParam();
  ratio = new FakeParam();
  attack = new FakeParam();
  release = new FakeParam();
  outputs: FakeNode[] = [];
  connect(to: FakeNode) {
    this.outputs.push(to);
  }
  disconnect() {
    this.outputs = [];
  }
}

class FakeSource extends FakeNode {
  startedAt = -1;
  start(t: number) {
    this.startedAt = t;
  }
  stop() {}
}

class FakeContext extends EventTarget {
  static all: FakeContext[] = [];
  /** Set to false to imitate a browser that doesn't accept the gesture. */
  static allowResume = true;
  state = 'suspended';
  currentTime = 10;
  sampleRate = 8000;
  destination = new FakeNode();
  gains: FakeNode[] = [];
  sources: FakeSource[] = [];
  constructor() {
    super();
    FakeContext.all.push(this);
  }
  setState(state: string) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
  async resume() {
    if (FakeContext.allowResume) this.setState('running');
  }
  async suspend() {
    this.setState('suspended');
  }
  createGain() {
    const node = new FakeNode();
    this.gains.push(node);
    return node;
  }
  createBiquadFilter() {
    return new FakeNode();
  }
  createDynamicsCompressor() {
    return new FakeNode();
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  private source() {
    const node = new FakeSource();
    this.sources.push(node);
    return node;
  }
  createOscillator() {
    return this.source();
  }
  createBufferSource() {
    return this.source();
  }
  /** The first gain node made is the master volume. */
  get master() {
    return this.gains[0];
  }
}

class FakeDocument extends EventTarget {
  hidden = false;
  setHidden(hidden: boolean) {
    this.hidden = hidden;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

const settings = (patch: Partial<SoundSettings> = {}): SoundSettings => ({ ...DEFAULT_SOUND_SETTINGS, ...patch });

let page: EventTarget;
let doc: FakeDocument;

function setup(patch: Partial<SoundSettings> = {}) {
  const engine = createSoundEngine();
  engine.configure(settings(patch));
  const uninstall = engine.install(page);
  return { engine, uninstall };
}
const gesture = (type = 'pointerdown') => page.dispatchEvent(new Event(type));
const context = () => FakeContext.all[0];
/** Plays one sound; true when it reached the audio context. */
function heard(engine: { play(name: SoundName): void }, name: SoundName): boolean {
  const before = context()?.sources.length ?? 0;
  engine.play(name);
  return (context()?.sources.length ?? 0) > before;
}

beforeEach(() => {
  FakeContext.all = [];
  FakeContext.allowResume = true;
  page = new EventTarget();
  doc = new FakeDocument();
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('document', doc);
});
afterEach(() => vi.unstubAllGlobals());

describe('recipes', () => {
  it.each(NAMES)('%s is short, soft and click-free', (name) => {
    const recipe = RECIPES[name];
    expect(recipe.layers.length).toBeGreaterThan(0);
    expect(recipeDuration(recipe)).toBeLessThanOrEqual(name === 'celebrate' ? 0.45 : 0.3);
    for (const layer of recipe.layers) {
      expect(layer.attack).toBeGreaterThanOrEqual(0.002);
      expect(layer.dur).toBeGreaterThan(layer.attack + 0.006);
      expect(layer.gain).toBeLessThanOrEqual(0.35);
      expect(Math.max(layer.freq, layer.to ?? 0)).toBeLessThan(LOWPASS_HZ);
    }
  });
});

describe('unlocking', () => {
  it('creates nothing before the first gesture and does not keep earlier sounds', () => {
    const { engine } = setup();
    engine.play('deal');
    expect(FakeContext.all).toHaveLength(0);
    gesture();
    expect(context().sources).toHaveLength(0);
    expect(heard(engine, 'deal')).toBe(true);
  });

  it.each(['pointerdown', 'touchend', 'keydown', 'click'])('unlocks on %s', (type) => {
    const { engine } = setup();
    gesture(type);
    expect(heard(engine, 'tap')).toBe(true);
  });

  it('keeps trying until the context runs, then removes its listeners', async () => {
    const { engine } = setup();
    const remove = vi.spyOn(page, 'removeEventListener');
    FakeContext.allowResume = false;
    gesture('pointerdown');
    await Promise.resolve();
    expect(remove).not.toHaveBeenCalled();
    expect(heard(engine, 'tap')).toBe(false);

    FakeContext.allowResume = true;
    gesture('touchend');
    expect(remove).toHaveBeenCalledTimes(4);
    expect(FakeContext.all).toHaveLength(1);
    expect(heard(engine, 'tap')).toBe(true);
  });

  it('starts again on the next gesture after an interruption', () => {
    const { engine } = setup();
    gesture();
    context().setState('interrupted');
    expect(heard(engine, 'chip')).toBe(false);
    gesture('touchend');
    expect(FakeContext.all).toHaveLength(1);
    expect(heard(engine, 'chip')).toBe(true);
  });

  it('suspends while the page is hidden and drops what was still scheduled', () => {
    const { engine } = setup();
    gesture();
    engine.play('deal', { delayMs: 200 });
    const scheduled = context().gains.find((g) => g !== context().master && g.outputs.some((o) => !context().gains.includes(o)));
    expect(scheduled).toBeDefined();
    doc.setHidden(true);
    expect(context().state).toBe('suspended');
    expect(scheduled?.outputs).toHaveLength(0);
    gesture();
    expect(context().state).toBe('suspended');

    doc.setHidden(false);
    expect(context().state).toBe('suspended');
    gesture();
    expect(heard(engine, 'deal')).toBe(true);
  });

  it('stops listening after cleanup, and can be installed again', () => {
    const { engine, uninstall } = setup();
    uninstall();
    gesture();
    expect(FakeContext.all).toHaveLength(0);
    engine.install(page);
    gesture();
    expect(heard(engine, 'tap')).toBe(true);
  });

  it('falls back to webkitAudioContext', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', FakeContext);
    const { engine } = setup();
    gesture();
    expect(heard(engine, 'tap')).toBe(true);
  });

  it('asks for an ambient audio session (respects the mute switch, keeps music playing)', () => {
    const audioSession = { type: 'auto' };
    vi.stubGlobal('navigator', { audioSession });
    setup();
    expect(audioSession.type).toBe('auto');
    gesture();
    expect(audioSession.type).toBe('ambient');
  });
});

describe('settings', () => {
  it('creates no context while all sound is off', () => {
    for (const patch of [{ enabled: false }, { volume: 0 }, { ui: false, game: false }]) setup(patch);
    gesture();
    expect(FakeContext.all).toHaveLength(0);
  });

  it('works on the next gesture after sound is switched on', () => {
    const { engine } = setup({ enabled: false });
    gesture();
    engine.configure(settings());
    gesture();
    expect(heard(engine, 'tap')).toBe(true);
  });

  it('uses the tap that switches sound on', () => {
    vi.stubGlobal('navigator', { userActivation: { isActive: true } });
    const { engine } = setup({ enabled: false });
    engine.configure(settings());
    expect(heard(engine, 'tap')).toBe(true);
  });

  it.each(NAMES)('%s follows the toggle of its group', (name) => {
    const { engine } = setup();
    gesture();
    const group = SOUND_GROUPS[name];
    engine.configure(settings({ [group]: false }));
    expect(heard(engine, name)).toBe(false);
    engine.configure(settings({ ui: false, game: false, [group]: true }));
    expect(heard(engine, name)).toBe(true);
  });

  it('applies the volume, also to a running context', () => {
    const { engine } = setup({ volume: 0.5 });
    gesture();
    expect(context().master.gain.value).toBeCloseTo(volumeToGain(0.5));
    engine.configure(settings({ volume: 1 }));
    expect(context().master.gain.value).toBe(1);
  });

  it('is silent at volume 0 and when switched off', () => {
    const { engine } = setup();
    gesture();
    engine.configure(settings({ volume: 0 }));
    expect(context().master.gain.value).toBe(0);
    expect(heard(engine, 'chip')).toBe(false);
    engine.configure(settings({ enabled: false }));
    expect(context().state).toBe('suspended');
    expect(heard(engine, 'chip')).toBe(false);
  });

  it('maps odd volumes to a safe gain', () => {
    expect([-1, 0, 1, 7, NaN].map(volumeToGain)).toEqual([0, 0, 1, 1, 0]);
  });
});

describe('playing', () => {
  it('drops repeats in a burst but not other sounds or later ones', () => {
    const { engine } = setup();
    gesture();
    expect(heard(engine, 'chip')).toBe(true);
    expect(heard(engine, 'chip')).toBe(false);
    expect(heard(engine, 'deal')).toBe(true);
    context().currentTime += 0.2;
    expect(heard(engine, 'chip')).toBe(true);
  });

  it('plays a staggered deal, each card at its own time', () => {
    const { engine } = setup();
    gesture();
    for (let i = 0; i < 12; i++) engine.play('deal', { delayMs: i * 70 });
    expect(context().sources).toHaveLength(12 * RECIPES.deal.layers.length);
    expect(context().sources[RECIPES.deal.layers.length].startedAt).toBeCloseTo(10.07);
  });

  it('skips the celebration with reduced motion, and only that', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { engine } = setup();
    gesture();
    expect(heard(engine, 'celebrate')).toBe(false);
    expect(heard(engine, 'correct')).toBe(true);
  });
});

describe('without Web Audio', () => {
  it('never throws', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('document', undefined);
    const { engine, uninstall } = setup();
    expect(() => {
      gesture();
      NAMES.forEach((name) => engine.play(name));
      engine.configure(settings({ enabled: false }));
      uninstall();
      createSoundEngine().install()();
    }).not.toThrow();
  });

  it('survives a context that cannot be created', () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('no audio device');
        }
      },
    );
    const { engine } = setup();
    expect(() => {
      gesture();
      engine.play('tap');
    }).not.toThrow();
  });
});
