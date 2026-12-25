/** Turns the coach's numbers into one or two plain sentences per option. The words always follow the grade. */
import type { Numbers, OptionNumbers } from './evaluateOptions';
import type { BoardTexture, HandReading, PostflopChoice, PostflopSituation } from './types';

interface Context {
  spot: PostflopSituation;
  hand: HandReading;
  texture: BoardTexture;
  numbers: Numbers;
  /** The real size of the bet as a fraction of the pot, when it isn't exactly the option's. */
  betSize?: number;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const DOING: Record<PostflopChoice, string> = {
  fold: 'folding',
  check: 'checking',
  call: 'calling',
  b33: 'a 33% bet',
  b50: 'a 50% bet',
  b75: 'a 75% bet',
  b100: 'a pot-sized bet',
  raise: 'raising',
  allin: 'going all-in',
};
const SIZE: Partial<Record<PostflopChoice, number>> = { b33: 0.33, b50: 0.5, b75: 0.75, b100: 1 };

export function explain(option: OptionNumbers, ctx: Context): string {
  switch (option.choice) {
    case 'fold':
      return explainFold(option, ctx);
    case 'call':
      return explainCall(option, ctx);
    case 'check':
      return explainCheck(option, ctx);
    case 'allin':
      return explainAllIn(option, ctx);
    case 'raise':
      return explainRaise(option, ctx);
    default:
      return explainBet(option, ctx);
  }
}

/** Why raw equity isn't the whole story before the river. */
function shortfall({ spot, hand }: Context): string {
  if (hand.group === 'air') return `with nothing made${spot.heroInPosition ? '' : ' and out of position'} you rarely get to showdown`;
  return `${spot.heroInPosition ? '' : 'out of position '}you'll often have to fold to the next bet`;
}

const river = ({ spot }: Context) => spot.street === 'river';
const isDraw = ({ hand }: Context) => hand.outs > 0;

function price({ numbers }: Context): string {
  return `You have ${pct(numbers.equity)} equity and need ${pct(numbers.potOdds!)} to call`;
}
/** Equity minus pot odds in whole points, as shown. */
const margin = ({ numbers }: Context) => Math.round(numbers.equity * 100) - Math.round(numbers.potOdds! * 100);

function explainFold({ result }: OptionNumbers, ctx: Context): string {
  const { numbers, hand } = ctx;
  const extra = margin(ctx);
  if (numbers.best === 'fold') {
    if (extra < 0) return `${price(ctx)}: not enough, so fold.`;
    if (river(ctx)) return `${price(ctx)}: about break-even, so folding is fine.`;
    return `${price(ctx)}, but ${shortfall(ctx)}. Folding is right.`;
  }
  const better = numbers.best === 'raise' || numbers.best === 'allin' ? 'raise' : 'call';
  if (result === 'correct') return `${price(ctx)}: so close that folding costs nothing.`;
  if (result === 'mixed') {
    if (extra > 8) return `${price(ctx)}. A fold is OK because ${shortfall(ctx)}, but ${DOING[better]} makes a little more.`;
    return `${price(ctx)}. Folding is OK but a little tight: ${DOING[better]} makes slightly more.`;
  }
  if (extra <= 3 && isDraw(ctx)) return `${price(ctx)}, and when you hit your draw you can win more chips later. Don't fold, ${better}.`;
  if (extra <= 3 && hand.group === 'monster') return `${hand.label} is too strong to fold, even in a close spot. ${capitalize(better)}.`;
  return `${price(ctx)}: folding gives up too much. ${capitalize(better)} instead.`;
}

function explainCall({ result, ev }: OptionNumbers, ctx: Context): string {
  const { numbers, hand } = ctx;
  const extra = margin(ctx);
  const { best } = numbers;
  if (best === 'fold') {
    if (result === 'correct') return `${price(ctx)}: about break-even, so calling and folding are both fine.`;
    const why = extra < 0 ? (result === 'mixed' ? 'slightly too little' : 'not enough') : river(ctx) ? 'just short of a good call' : `but ${shortfall(ctx)}`;
    if (result === 'mixed') return `${price(ctx)}${extra < 0 ? ': ' : ', '}${why}. Folding is a little better.`;
    return `${price(ctx)}${extra < 0 ? ': ' : ', '}${why}. Fold instead.`;
  }
  if (best === 'call') {
    if (extra < 0) return ev > 0 && isDraw(ctx) ? `${price(ctx)}, but when your draw hits you can win more chips later. Calling is fine.` : `${price(ctx)}: close, but calling is fine.`;
    if (extra <= 4) return `${price(ctx)}: just enough for a call.`;
    if (extra <= 15) return `${price(ctx)}: a call is fine.`;
    return `${price(ctx)}: a clear call.`;
  }
  const raise = best === 'allin' ? 'going all-in' : 'raising';
  const strong = hand.group === 'monster' || hand.group === 'overpair';
  if (result === 'correct') {
    if (strong) return `${price(ctx)}. Calling hides your strength and is fine, though ${raise} wins slightly more on average.`;
    return `${price(ctx)}: calling is fine. ${capitalize(raise)} is good too, because villain folds often.`;
  }
  const raised = numbers.options.find((o) => o.choice === best)!;
  if (strong) return `Calling is OK with ${pct(numbers.equity)} equity, but ${raise} gets more money in: you still have ${pct(raised.equityWhenCalled!)} when called.`;
  if (result === 'mixed' && extra < 0) return `${price(ctx)}, but hitting your hand can win more chips later, so calling is OK. ${capitalize(raise)} is better: villain folds about ${pct(raised.foldFrequency!)} of the time.`;
  if (result === 'mixed') return `${price(ctx)}, so calling is OK. ${capitalize(raise)} is better: villain folds about ${pct(raised.foldFrequency!)} of the time.`;
  return `${price(ctx)}: too little for just a call. ${capitalize(raise)} is better, because villain folds about ${pct(raised.foldFrequency!)} of the time.`;
}

function explainRaise(o: OptionNumbers, ctx: Context): string {
  const { hand, numbers } = ctx;
  const { best } = numbers;
  const called = o.equityWhenCalled!;
  const numbersText = `villain folds about ${pct(o.foldFrequency!)} of the time and you have ${pct(called)} equity when called`;
  const word = o.choice === 'allin' ? 'go all-in' : 'raise';
  if (o.result === 'correct') {
    if (called >= 0.5) return `${capitalize(word)} for value: you still have ${pct(called)} equity when villain continues.`;
    return `A good bluff with a draw: ${numbersText}.`;
  }
  if (o.result === 'mixed') {
    if (called >= 0.5) return `Raising is OK: ${numbersText}. ${capitalize(DOING[best])} is a little better and keeps weaker hands in.`;
    if (hand.group === 'monster' || hand.group === 'overpair' || hand.group === 'topPair') return `Raising is OK, but better hands continue: ${numbersText}. ${capitalize(DOING[best])} is a little better.`;
    return `Raising is OK as a bluff now and then: ${numbersText}. ${capitalize(DOING[best])} is a little better.`;
  }
  if (best === 'fold') return `You have only ${pct(called)} equity when this raise gets called, and villain doesn't fold often enough. Fold instead.`;
  if (called >= 0.5) return `One pair doesn't want a huge pot: a raise folds out the bluffs you beat. ${capitalize(DOING[best])} is better.`;
  if (hand.group === 'air' || hand.group === 'weakDraw' || hand.group === 'strongDraw') return `You have only ${pct(called)} equity when this raise gets called. ${capitalize(DOING[best])} is better.`;
  if (called >= 0.45) return `A raise folds out hands you beat and leaves you about even when called (${pct(called)} equity). ${capitalize(DOING[best])} is better and keeps the bluffs in.`;
  return `Mostly better hands continue: you have only ${pct(called)} equity when called. ${capitalize(DOING[best])} is better and keeps the bluffs in.`;
}

function explainAllIn(o: OptionNumbers, ctx: Context): string {
  const { spot, numbers } = ctx;
  if (spot.toCall > 0 && !spot.options.some((x) => x.choice === 'raise')) return explainRaise(o, ctx);
  const risk = Math.min(spot.heroStack, spot.villainStack + spot.villainBet - spot.heroBet);
  const called = o.equityWhenCalled!;
  if (o.result !== 'mistake') {
    if (called >= 0.5) return `Going all-in ${o.result === 'correct' ? 'works' : 'is OK'} here: you have ${pct(called)} equity even against the hands that call.${o.result === 'mixed' ? ` ${capitalize(DOING[numbers.best])} gets called more often.` : ''}`;
    return `Going all-in ${o.result === 'correct' ? 'works' : 'is OK'} as a bluff: villain folds about ${pct(o.foldFrequency!)} of the time.`;
  }
  const chips = (x: number) => `${Math.round(x * 10) / 10}bb`;
  const instead = `${capitalize(DOING[numbers.best])} is better.`;
  if (called >= 0.5) {
    if (o.foldFrequency! > 0.75) return `Too big: villain folds about ${pct(o.foldFrequency!)} of the time, so your strong hand rarely gets paid. ${instead}`;
    return `Too big: you risk ${chips(risk)} to win ${chips(spot.pot)}, and villain folds weaker hands that would call a normal bet. ${instead}`;
  }
  return `You risk ${chips(risk)} to win ${chips(spot.pot)}, and when villain calls you have only ${pct(called)} equity. ${instead}`;
}

function explainCheck(o: OptionNumbers, ctx: Context): string {
  const { spot, hand, numbers } = ctx;
  const { equity, best } = numbers;
  const last = river(ctx);
  const half = numbers.options.find((x) => x.choice === 'b50') ?? numbers.options.find((x) => x.choice !== 'check')!;
  const bet = numbers.options.find((x) => x.choice === best)!;
  const strong = equity >= 0.5 && (hand.group === 'monster' || hand.group === 'overpair' || hand.group === 'topPair');

  if (hand.label === 'Playing the board') return equity > 0.25 ? 'You are playing the board, so a bet only gets called when you are beaten or split. Check.' : checkWeak();
  if (o.result === 'mistake') {
    return `With ${pct(equity)} equity you want chips in the pot. ${capitalize(DOING[best])} is better: you still have ${pct(bet.equityWhenCalled!)} equity when called.`;
  }
  if (o.result === 'mixed') {
    if (strong) return `Checking ${!last && hand.group !== 'topPair' ? 'to trap is OK' : 'is OK'}, but ${DOING[best]} earns more: you have ${pct(bet.equityWhenCalled!)} equity when called.`;
    return `Checking is OK, but ${DOING[best]} does better: villain folds about ${pct(bet.foldFrequency!)} of the time${bet.equityWhenCalled! >= 0.15 ? ` and you have ${pct(bet.equityWhenCalled!)} equity when called` : ''}.`;
  }
  const tail = best === 'check' ? '' : ` ${capitalize(DOING[best])} is just as good.`;
  if (hand.group === 'strongDraw' || hand.group === 'weakDraw') {
    return `Checking is fine: ${spot.heroInPosition ? 'you see the next card for free' : 'you keep the pot small'} with ${pct(equity)} equity.${tail}`;
  }
  if (equity >= 0.4) return `You have ${pct(equity)} equity, but only ${pct(half.equityWhenCalled!)} when ${DOING[half.choice]} gets called. Checking ${last ? 'gets you a cheap showdown' : 'keeps the pot small'}.${tail}`;
  return checkWeak() + tail;

  function checkWeak(): string {
    if (equity >= 0.15) return `You have ${pct(equity)} equity, which can win for free when nobody bets. A bet mostly gets called by better hands, so checking is fine.`;
    return `You have only ${pct(equity)} equity and villain folds about ${pct(half.foldFrequency!)} of the time to ${DOING[half.choice]}: giving up is fine.`;
  }
}

function explainBet(o: OptionNumbers, ctx: Context): string {
  const { hand, texture, numbers } = ctx;
  const { equity, best } = numbers;
  const size = ctx.betSize ?? SIZE[o.choice]!;
  const folds = o.foldFrequency!;
  const called = o.equityWhenCalled!;
  const last = river(ctx);
  const draw = isDraw(ctx);
  const value = called >= 0.5;
  /** Folds a bluff of this size needs when it never wins after a call. */
  const needed = size / (1 + size);

  if (o.result === 'correct') {
    if (value) return `Bet for value: you have ${pct(equity)} equity, and still ${pct(called)} when villain calls.`;
    if (draw) return `A good bluff with a draw: villain folds about ${pct(folds)} of the time and you have ${pct(called)} equity when called.`;
    if (Math.round(folds * 100) >= Math.round(needed * 100)) {
      const backup = called >= 0.1 ? `, and you still have ${pct(called)} equity when called` : '';
      return `This bet needs ${pct(needed)} folds to break even and gets about ${pct(folds)}${backup}.${best === 'check' ? ' Checking is just as good.' : ''}`;
    }
    return `Villain folds about ${pct(folds)} of the time and you have ${pct(called)} equity when called: enough for a bet.${best === 'check' ? ' Checking is just as good.' : ''}`;
  }

  const other = numbers.options.find((x) => x.choice === best)!;
  if (best === 'check') {
    if (hand.label === 'Playing the board') return 'You are playing the board: worse hands fold and nobody who splits with you does. Check.';
    if (o.result === 'mixed') {
      if (called < 0.1) return `Bluffing is OK now and then: it needs ${pct(needed)} folds and gets about ${pct(folds)}. Checking is a little better.`;
      if (value) return `Betting is OK, but ${pct(called)} equity when called makes it thin. Checking is a little better.`;
      return `Betting is OK, but you have only ${pct(called)} equity when called. Checking is a little better.`;
    }
    if (equity >= 0.15) return `Worse hands fold and better ones call: your equity drops from ${pct(equity)} to ${pct(called)} when this bet gets called. Check instead.`;
    if (Math.round(folds * 100) < Math.round(needed * 100)) return `This bet needs ${pct(needed)} folds to break even and gets only about ${pct(folds)}. You have ${pct(called)} equity when called. Check instead.`;
    return `Villain folds about ${pct(folds)} of the time, but you have only ${pct(called)} equity when called${last ? '' : " and those hands won't fold easily later"}. Check instead.`;
  }

  const bigger = size > (SIZE[best] ?? 9);
  const say = (why: string) => (o.result === 'mixed' ? `OK, but ${why}` : `Too ${bigger ? 'big' : 'small'}: ${why}`);
  const better = capitalize(DOING[best]);
  if (bigger) {
    if (value && !last && texture.wetness === 'dry') return say(`on a dry board few hands can call this much. ${better} is better.`);
    if (value) return say(`you have ${pct(called)} equity when this size gets called, against ${pct(other.equityWhenCalled!)} for ${DOING[best]}. The smaller size is better.`);
    return say(`it costs more and you have only ${pct(called)} equity when called. ${better} does the job for less.`);
  }
  if (value && !last && texture.wetness !== 'dry') return say(`draws get a cheap card. ${better} makes them pay.`);
  if (value) return say(`${DOING[best]} wins more when villain calls, and you still have ${pct(other.equityWhenCalled!)} equity then.`);
  return say(`this size makes villain fold only ${pct(folds)} of the time. ${better} gets ${pct(other.foldFrequency!)}.`);
}
