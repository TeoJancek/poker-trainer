// @vitest-environment happy-dom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameAction } from '../../engine/types';
import { decodeActions, handState, viewOf } from '../../play/table';
import type { HandRecord, LiveGrade } from '../../play/types';
import { PlayScreen } from '../../screens/Play';
import { defaultData } from '../../state/persistence';
import { dealPlayHand, getAppData, leavePlay, replaceAll, savePlayHand, startPlay, updateSettings } from '../../state/store';

const GRADE: LiveGrade = { result: 'correct', basis: 'equity', best: 'Call', explanation: 'Fine.', cost: 0, equity: 0.4, potOdds: 0.3 };
/** Bots check or call, unless a test says otherwise. */
let bot: (hand: HandRecord) => GameAction;
let coach: (hand: HandRecord, index: number) => Promise<LiveGrade | null>;
const asked = { bot: 0, coach: 0 };

vi.mock('../../play/client', () => ({
  askBot: async (hand: HandRecord) => {
    asked.bot++;
    return bot(hand);
  },
  askCoach: (hand: HandRecord, index: number) => {
    asked.coach++;
    return coach(hand, index);
  },
}));

const passive = (hand: HandRecord): GameAction => ({ type: viewOf(hand, handState(hand)).legal.canCheck ? 'check' : 'call' });
const folds = (hand: HandRecord): GameAction => ({ type: viewOf(hand, handState(hand)).legal.canCheck ? 'check' : 'fold' });

let root: Root | null;
let page: HTMLElement;

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** In small steps, so every render in between happens. */
async function until(done: () => boolean, what: string) {
  for (let i = 0; i < 600; i++) {
    if (done()) return;
    await wait(50);
  }
  throw new Error(`Never happened: ${what}. On screen: ${page.textContent}`);
}
const button = (name: RegExp) => [...page.querySelectorAll<HTMLButtonElement>('button')].find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent ?? '') && !b.disabled);
async function tap(name: RegExp, times = 1) {
  const target = button(name);
  if (!target) throw new Error(`No ${name} on screen: ${page.textContent}`);
  await act(async () => {
    for (let i = 0; i < times; i++) target.click();
  });
}
/** Button seats that put hero on the button, or first to act: then hero always has a turn, facing a blind. */
const HERO_BUTTON = 0;
const HERO_FIRST = 3;
const PASSIVE = /^(Check|Call)/;
const heroTurn = async () => {
  await until(() => button(PASSIVE) !== undefined, 'hero’s turn');
  await wait(250); // taps right after the turn starts are ignored
};
const play = () => getAppData().play;
const heroActions = (hand: HandRecord) =>
  decodeActions(hand.actions).filter((_, i) => handState({ ...hand, actions: hand.actions.split(' ').slice(0, i).join(' ') }).toAct === 0).length;

/** A new cash table with the button on the given seat before the first deal; the seats are random otherwise. */
function sitDown(button: number) {
  startPlay('cash');
  replaceAll({ ...getAppData(), play: { ...play(), cash: { ...play().cash!, button } } });
}

async function open(game = 'cash') {
  page = document.body.appendChild(document.createElement('main'));
  root = createRoot(page);
  await act(async () => {
    window.location.hash = `#/play?game=${game}`;
    window.dispatchEvent(new Event('hashchange'));
  });
  await act(async () =>
    root!.render(
      <StrictMode>
        <PlayScreen />
      </StrictMode>,
    ),
  );
}
async function close() {
  await act(async () => root?.unmount());
  root = null;
  page.remove();
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  asked.bot = asked.coach = 0;
  bot = passive;
  coach = async () => GRADE;
  replaceAll(defaultData());
});
afterEach(async () => {
  if (root) await close();
  vi.useRealTimers();
});

describe('the table', () => {
  it('sits down once and deals once, also with StrictMode’s double effects', async () => {
    await open();
    expect(play().cash).toMatchObject({ hands: 0 });
    expect(play().cashLog).toEqual([]);
    const { hand } = play().cash!;
    expect(hand).toBeDefined();
    await heroTurn();
    expect(play().cash!.hand!.id).toBe(hand!.id);
  });

  it('goes to the hub for a game it doesn’t know', async () => {
    await open('omaha');
    expect(window.location.hash).toContain('section=play');
    expect(play()).toEqual(defaultData().play);
  });

  it('a double tap acts once, and a tap right after the turn starts does nothing', async () => {
    await open();
    await until(() => button(PASSIVE) !== undefined, 'hero’s turn');
    await tap(PASSIVE);
    expect(play().cash!.hand!.decisions).toHaveLength(0);
    await wait(250);
    const before = play().cash!.hand!.actions;
    await tap(PASSIVE, 2);
    const { actions } = play().cash!.hand!;
    expect(actions.split(' ').filter(Boolean)).toHaveLength(before.split(' ').filter(Boolean).length + 1);
  });

  it('plays a whole hand, books it once with every grade, and deals the next one by itself', async () => {
    await open();
    const first = play().cash!.hand!.id;
    for (let i = 0; i < 8 && play().cash!.hands === 0; i++) {
      await until(() => button(PASSIVE) !== undefined || play().cash!.hands === 1, 'a turn or the end');
      if (play().cash!.hands === 1) break;
      await wait(250);
      await tap(PASSIVE);
    }
    expect(play().cash!.hands).toBe(1);
    expect(play().hands).toHaveLength(1);
    const [done] = play().hands;
    expect(done.id).toBe(first);
    expect(done.decisions).toHaveLength(heroActions(done));
    expect(play().cash!.hand).toBeUndefined();
    // The result stays until the next hand.
    expect(page.textContent).toMatch(/wins?|Split pot/);
    await until(() => play().cash!.hand !== undefined, 'the next hand');
    expect(play().cash!.hand!.id).not.toBe(first);
    expect(play().hands).toHaveLength(1);
  });

  it('waits for the coach before booking, and goes on when a decision can’t be judged', async () => {
    let answer: (grade: LiveGrade | null) => void = () => {};
    coach = () => new Promise((resolve) => (answer = resolve));
    bot = folds;
    sitDown(HERO_FIRST);
    await open();
    await heroTurn();
    await tap(/^(Raise to|Bet)/);
    await until(() => page.textContent!.includes('wins') || page.textContent!.includes('You win'), 'the result');
    await wait(6000);
    expect(play().cash!.hands).toBe(0);
    await act(async () => answer(null));
    expect(play().cash!.hands).toBe(1);
    expect(play().hands[0].decisions).toEqual([]);
  });

  it('a reload in the middle of a hand continues it, and asks for a missing grade again', async () => {
    coach = () => new Promise(() => {});
    await open();
    await heroTurn();
    await tap(PASSIVE);
    const saved = play().cash!.hand!;
    await close();
    expect(play().cash!.hand).toBe(saved);
    coach = async () => GRADE;
    await open();
    await wait(0);
    expect(play().cash!.hand!.id).toBe(saved.id);
    expect(play().cash!.hand!.actions.startsWith(saved.actions)).toBe(true);
    expect(play().cash!.hand!.decisions).toHaveLength(1);
    await heroTurn();
    expect(play().cash!.hand!.id).toBe(saved.id);
  });

  it('does nothing any more after leaving the screen', async () => {
    await open();
    await wait(100);
    await close();
    const before = getAppData();
    await wait(20_000);
    expect(getAppData()).toBe(before);
  });

  it('skips to the end after a fold without any delay, and shows the result', async () => {
    updateSettings({ play: { speed: 'normal', coach: true } });
    bot = (hand) => (hand.actions.includes('r') ? passive(hand) : { type: 'raise', to: 300 });
    sitDown(HERO_BUTTON); // so somebody has raised before the first decision
    await open();
    await heroTurn();
    await tap(/^Fold/);
    await tap(/^Skip/);
    await wait(0);
    await wait(0);
    expect(play().cash!.hands).toBe(1);
    expect(page.textContent).toMatch(/wins|Split pot/);
    await wait(1000);
    expect(play().cash!.hand).toBeUndefined(); // still on the table for a moment
  });

  it('follows another tab: its hand replaces ours, and a table left there closes here', async () => {
    sitDown(HERO_FIRST);
    await open();
    await heroTurn();
    const mine = play().cash!.hand!;
    await act(async () => savePlayHand({ ...mine, actions: `${mine.actions} f`.trim() }));
    await wait(0);
    expect(button(PASSIVE)).toBeUndefined();
    await act(async () => leavePlay('cash'));
    await act(async () => window.dispatchEvent(new Event('hashchange')));
    expect(window.location.hash).toContain('section=play');
    expect(play().cash).toBeUndefined();
  });

  it('stops dealing while the grade is open, and goes on after it', async () => {
    coach = async () => ({ ...GRADE, result: 'mistake', explanation: 'Too loose.' });
    bot = folds;
    sitDown(HERO_FIRST);
    await open();
    await heroTurn();
    await tap(/^(Raise to|Bet)/);
    await until(() => play().cash!.hands === 1, 'the end of the hand');
    await tap(/Mistake/);
    expect(page.textContent).toContain('Too loose.');
    await wait(30_000);
    expect(play().cash!.hand).toBeUndefined();
    await tap(/^Back to the table/);
    await until(() => play().cash!.hand !== undefined, 'the next hand');
  });

  it('broke: a rebuy brings 100bb and the next hand', async () => {
    startPlay('cash');
    const cash = play().cash!;
    replaceAll({ ...getAppData(), play: { ...play(), cash: { ...cash, seats: cash.seats.map((s, i) => (i ? s : { ...s, stack: 0 })) } } });
    await open();
    expect(play().cash!.hand).toBeUndefined();
    await tap(/^Rebuy/);
    await wait(0);
    expect(play().cash).toMatchObject({ bought: 20_000, hand: { seats: expect.arrayContaining([expect.objectContaining({ id: 'hero', stack: 10_000 })]) } });
  });

  it('shows the place when the Sit & Go is over, and starts a new one', async () => {
    startPlay('sng');
    const sng = play().sng!;
    const ended = { ...sng, hands: 30, place: 2, seats: sng.seats.map((s, i) => ({ ...s, stack: i === 1 ? 9000 : 0 })) };
    replaceAll({ ...getAppData(), play: { ...play(), sng: ended } });
    await open('sng');
    expect(page.textContent).toContain('2nd of 6');
    await tap(/^Play again/);
    await wait(0);
    expect(play().sng).toMatchObject({ hands: 0 });
    expect(play().sng!.id).not.toBe(sng.id);
    dealPlayHand('sng');
    expect(play().sng!.hand).toBeDefined();
  });

  it('leaving a cash table books the session and shows how it went', async () => {
    bot = folds;
    sitDown(HERO_FIRST);
    await open();
    await heroTurn();
    await tap(/^(Raise to|Bet)/);
    await until(() => play().cash!.hands === 1, 'the end of the hand');
    await tap(/^Table settings/);
    await tap(/^Leave table/);
    expect(play().cash).toBeUndefined();
    expect(play().cashLog).toMatchObject([{ hands: 1 }]);
    expect(page.textContent).toContain('You left with a profit');
    expect(page.querySelector('a[href*="/hands?session="]')).not.toBeNull();
  });
});
