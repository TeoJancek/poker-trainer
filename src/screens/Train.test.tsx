// @vitest-environment happy-dom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultData } from '../state/persistence';
import { getAppData, replaceAll } from '../state/store';
import { useRoute } from '../router';
import { PostflopScreen } from './Postflop';
import { TrainerScreen } from './Trainer';

// Grading runs in a worker, which the test browser doesn't have; dealing doesn't need it.
vi.mock('../postflop/client', () => ({ cachedAnalysis: () => undefined, analyzeScenario: () => new Promise(() => {}) }));

function Screens(): ReactNode {
  const { path } = useRoute();
  return path === '/train' ? <TrainerScreen /> : path === '/postflop' ? <PostflopScreen /> : <p>elsewhere</p>;
}

let root: Root;
let page: HTMLElement;

async function go(hash: string) {
  await act(async () => {
    window.location.hash = hash;
    window.dispatchEvent(new Event('hashchange'));
  });
}
const button = (name: string | RegExp, role = 'button, a, [role=radio]') =>
  [...page.querySelectorAll<HTMLElement>(role)].find((b) => (typeof name === 'string' ? (b.textContent ?? '').trim() === name : name.test(b.getAttribute('aria-label') ?? b.textContent ?? '')));
async function tap(name: string | RegExp) {
  const target = button(name);
  if (!target) throw new Error(`No "${String(name)}" on screen: ${page.textContent}`);
  await act(async () => {
    target.click();
    window.dispatchEvent(new Event('hashchange'));
  });
}
const heading = () => page.querySelector('h1')?.textContent;
/** A question on screen has decision buttons. */
const inDrill = () => page.querySelector('[data-sound=own]') !== null;
const sessions = () => [Object.keys(getAppData().trainer).length, Object.keys(getAppData().postflop.sessions).length];
const picked = () => [...page.querySelectorAll('[role=radio][aria-checked=true]')].map((r) => r.querySelector('.text-heading')?.textContent ?? r.textContent);

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.scrollTo = () => {};
  replaceAll(defaultData());
  page = document.body.appendChild(document.createElement('main'));
  root = createRoot(page);
  await go('#/train');
  await act(async () => root.render(<Screens />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  page.remove();
});

describe('Train sections', () => {
  it('opens on the preflop picker, and switching sections never starts a drill', async () => {
    expect(heading()).toBe('Preflop');
    for (const section of ['Postflop', 'Preflop', 'Postflop', 'Preflop']) {
      await tap(section);
      expect(heading()).toBe(section);
      expect(inDrill()).toBe(false);
    }
    expect(sessions()).toEqual([0, 0]);
  });

  it('opens the picker, not a drill, when you switch in the middle of one', async () => {
    await tap('Start');
    expect(inDrill()).toBe(true);
    await tap('Postflop');
    expect([heading(), inDrill()]).toEqual(['Postflop', false]);
    await tap('Start');
    expect(inDrill()).toBe(true);
    await tap('Preflop');
    expect([heading(), inDrill()]).toEqual(['Preflop', false]);
    expect(sessions()).toEqual([1, 1]);
  });

  it('starts a drill only on Start, never when you pick one', async () => {
    await tap(/^Squeeze/);
    await tap(/^Advanced/);
    await tap(/^Squeeze/);
    expect([inDrill(), sessions()]).toEqual([false, [0, 0]]);
    await tap('Start');
    expect(inDrill()).toBe(true);
    expect(Object.keys(getAppData().trainer)).toEqual(['{"spotTypes":["squeeze"],"positions":[]}']);
  });

  it('remembers the section and what was picked in each', async () => {
    await tap(/^4-bets/);
    await tap('Postflop');
    await tap(/^Turn/);
    await go('#/');
    await go('#/train');
    expect(heading()).toBe('Postflop');
    expect(picked()).toEqual(['Postflop', 'Turn']);
    await tap('Preflop');
    expect(picked()).toEqual(['Preflop', '4-bets']);
  });

  it('a link can pick a drill without starting it, and choosing another one then sticks', async () => {
    await go('#/train?section=postflop&pick=river');
    expect([heading(), picked()[1], inDrill()]).toEqual(['Postflop', 'River', false]);
    await tap(/^C-bet/);
    expect(picked()[1]).toBe('C-bet');
  });

  it('#/postflop without a drill is the picker too', async () => {
    await go('#/postflop');
    expect([heading(), inDrill()]).toEqual(['Postflop', false]);
  });
});

describe('Resume', () => {
  it('brings back the same hand in each section, and only there', async () => {
    expect(button(/^Resume/)).toBeUndefined();
    await tap(/^RFI/);
    await tap('Start');
    await tap(/^(Fold|Raise)/);
    const preflop = Object.values(getAppData().trainer)[0];
    expect(preflop.hands).toBe(1);

    await tap('Postflop');
    expect(button(/^Resume/)).toBeUndefined();
    await tap('Start');
    const postflop = Object.values(getAppData().postflop.sessions)[0];

    await tap('Preflop');
    expect(page.textContent).toContain('In progressRFI1 hand');
    expect(inDrill()).toBe(false);
    await tap('Resume');
    expect(page.textContent).toContain('1 hand');
    expect(Object.values(getAppData().trainer)[0]).toEqual(preflop);

    await tap('Postflop');
    await tap('Resume');
    expect(inDrill()).toBe(true);
    expect(Object.values(getAppData().postflop.sessions)[0]).toEqual(postflop);
  });

  it('Start begins a new session, and End forgets one but keeps its answers', async () => {
    await tap('Start');
    await tap(/^Fold/);
    await tap('Preflop');
    await go('#/train');
    await tap('Start');
    expect(Object.values(getAppData().trainer)[0]).toMatchObject({ hands: 0 });
    await go('#/train');
    await tap(/^End the/);
    expect(button(/^Resume/)).toBeUndefined();
    expect(getAppData().history).toHaveLength(1);
  });

  it('a resume link without a session shows the picker', async () => {
    await go('#/train?resume=1');
    expect([heading(), inDrill()]).toEqual(['Preflop', false]);
    await go('#/postflop?resume=1');
    expect([heading(), inDrill()]).toEqual(['Postflop', false]);
  });
});
