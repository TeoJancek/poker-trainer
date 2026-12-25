/**
 * The coach after the flop. In this order:
 *  - A hand that matches a question of the postflop trainer gets that question's grade (drillSpot.ts).
 *  - When a call ends the betting, only the price and the equity count.
 *  - Heads-up: the trainer's model (postflop/evaluateOptions.ts) with ranges read from this hand and the player's style.
 *  - More players: every option is priced against all ranges at once, with simple rules on top: bluff less, bet for
 *    value with better hands, raise only with the best ones.
 */
import type { TableView } from '../bots/types';
import { evaluate7 } from '../engine/evaluator';
import type { GameAction } from '../engine/types';
import type { LiveGrade } from '../play/types';
import type { Result } from '../poker/grading';
import { isInPositionPostflop } from '../poker/positions';
import { analyze } from '../postflop/analyze';
import { equityByCombo, evaluateOptions, realisation } from '../postflop/evaluateOptions';
import { explain } from '../postflop/explain';
import { seedFrom, seededRng } from '../postflop/random';
import { readBoard, readHand } from '../postflop/reading';
import type { HandReading, PostflopChoice, PostflopOption, PostflopSituation, PostflopStreet } from '../postflop/types';
import { drillSpot } from './drillSpot';
import { COMBO_A, COMBO_B } from './hands';
import { chartPositions } from './preflopLine';
import { gradeOptions, priceOf, prizeMargin, prizeNote, tell, type PricedOption } from './priced';
import { readTable, styledDefence } from './ranges';
import { dealOut, priceBet, shareOf, type Answer } from './sample';
import { actionText, allInTo, atMost, atTheTable, capitalize, costOf, money, pct, sized } from './text';

/** Bets of this share of what can be lost count as all-in, like the buttons do (`sized`). */
const NEARLY_ALL = 0.8;
const FRACTION = { b33: 0.33, b50: 0.5, b75: 0.75, b100: 1 } as const;
type BetChoice = keyof typeof FRACTION;
const isBet = (c: PostflopChoice): c is BetChoice => c in FRACTION;
const wagers = (a: GameAction): a is GameAction & { to: number } => a.type === 'bet' || a.type === 'raise';
const seedOf = (view: TableView) => seedFrom(`${view.hole.join()}:${view.board.join()}:${view.events.length}:${view.pot}`);

export function gradePostflop(view: TableView, action: GameAction): LiveGrade {
  const opponents = view.players.filter((p) => p.seat !== view.seat && !p.folded);
  const drill = drillSpot(view, action);
  if (!drill) return gradeLive(view, action, opponents);
  const drilled = gradeDrill(view, action, drill.id, drill.choice);
  // The drills are about a solid opponent. Against a nit or a station the answer can be another one, and then it's no training.
  const style = view.styles[opponents[0].seat];
  if (style !== 'nit' && style !== 'station') return drilled;
  const live = gradeLive(view, action, opponents);
  return live.result === drilled.result ? { ...live, training: drilled.training } : live;
}

function gradeLive(view: TableView, action: GameAction, opponents: TableView['players']): LiveGrade {
  const { call } = view.legal;
  if (call && (call.allIn || !view.legal.raise) && (call.allIn || opponents.every((p) => p.allIn))) return gradeCall(view, action);
  return opponents.length === 1 ? gradeHeadsUp(view, action, opponents[0].seat) : gradeMultiway(view, action);
}

/** The highest bet hero faces on this street. */
const facingBet = (view: TableView) => Math.max(...view.players.map((p) => p.streetBet));
/** The most hero can put at risk on this street: their own stack or the deepest opponent's. */
const reachOf = (view: TableView) => Math.min(allInTo(view), Math.max(...view.players.filter((p) => p.seat !== view.seat && !p.folded).map((p) => p.streetBet + p.stack)));

/** A drill choice as the button that does it here. */
function choiceText(view: TableView, choice: PostflopChoice): string {
  if (choice === 'fold' || choice === 'check' || choice === 'call') return capitalize(choice);
  const to = choice === 'allin' ? Infinity : choice === 'raise' ? 3 * facingBet(view) : FRACTION[choice as BetChoice] * view.pot;
  const action = sized(view, to);
  return action ? actionText(view, action) : 'Call';
}

// ───────────── Drills ─────────────

function gradeDrill(view: TableView, action: GameAction, id: string, choice: PostflopChoice): LiveGrade {
  const analysis = analyze(id);
  const option = analysis.options.find((o) => o.choice === choice)!;
  const top = Math.max(...analysis.options.map((o) => o.ev));
  return {
    result: option.result,
    basis: 'postflop',
    best: choice === analysis.best ? actionText(view, action) : choiceText(view, analysis.best),
    explanation: atTheTable(view, option.explanation),
    cost: costOf(option.result, top - option.ev),
    equity: analysis.equity,
    ...(analysis.potOdds === undefined ? {} : { potOdds: analysis.potOdds }),
    hand: analysis.hand.label,
    training: { kind: 'postflop', scenarioId: id, choice, best: analysis.best, group: analysis.hand.group, result: option.result, equity: analysis.equity },
  };
}

// ───────────── A call that ends the betting ─────────────

/** On the river: no two cards beat hero. */
function unbeatable({ hole, board }: TableView): boolean {
  if (board.length < 5) return false;
  const [a, b, c, d, e] = board;
  const mine = evaluate7(hole[0], hole[1], a, b, c, d, e);
  const known = [...hole, ...board];
  return COMBO_A.every((x, i) => known.includes(x) || known.includes(COMBO_B[i]) || evaluate7(x, COMBO_B[i], a, b, c, d, e) <= mine);
}

function gradeCall(view: TableView, action: GameAction): LiveGrade {
  const random = seededRng(seedOf(view));
  const ranges = readTable(view).ranges.flatMap((r, seat) => (r && seat !== view.seat ? [r] : []));
  const equity = ranges.length === 1 ? equityByCombo(view.hole, view.board, ranges[0], random).total : shareOf(dealOut(view.hole, view.board, ranges, 10_000, random));
  const { call, pot, need } = priceOf(view);
  const margin = prizeMargin(view);
  const ev = (equity - margin) * (pot + call) - call;
  const options: PricedOption[] = [
    // The best possible hand is never a fold, also when the board gives it to everyone.
    { move: 'fold', ev: 0, text: 'Fold', ...(ev > 0 && unbeatable(view) ? { limit: 'mistake' as const } : {}) },
    { move: 'call', ev, text: 'Call' },
  ];
  const taken = options[action.type === 'fold' ? 0 : 1];
  const { best, result } = gradeOptions(options, taken, pot + call);
  const note = prizeNote(view, margin, equity, need);
  return {
    result,
    basis: 'equity',
    best: best.text,
    explanation: tell({ taken, best, result, equity, need, open: false, note }),
    cost: costOf(result, Math.abs(ev) / view.bigBlind),
    equity,
    potOdds: need,
    hand: readHand(view.hole, view.board).label,
  };
}

// ───────────── Heads-up ─────────────

function situation(view: TableView, villainSeat: number): PostflopSituation {
  const bb = view.bigBlind;
  const me = view.players[view.seat];
  const villain = view.players[villainSeat];
  const positions = chartPositions(view);
  const { pot, call } = priceOf(view);
  const heroBet = me.streetBet / bb;
  const villainBet = Math.min(villain.streetBet, me.streetBet + me.stack) / bb;
  const heroStack = me.stack / bb;
  const allIn = reachOf(view) / bb;
  const total = pot / bb;
  const options: PostflopOption[] = [];
  const add = (choice: PostflopChoice, label: string, to: number) => options.push({ choice, label, to, adds: Math.max(0, to - heroBet) });
  if (call > 0) {
    add('fold', 'Fold', 0);
    add('call', 'Call', heroBet + call / bb);
    if (view.legal.raise) {
      if (3 * villainBet < NEARLY_ALL * allIn) add('raise', 'Raise', 3 * villainBet);
      add('allin', 'All-in', allIn);
    }
  } else {
    add('check', 'Check', 0);
    if (view.legal.bet || view.legal.raise) {
      for (const [choice, size] of Object.entries(FRACTION) as [BetChoice, number][]) if (size * total < NEARLY_ALL * allIn) add(choice, choice, Math.max(1, size * total));
      add('allin', 'All-in', allIn);
    }
  }
  return {
    street: view.street as PostflopStreet,
    hero: positions[view.seat],
    villain: positions[villainSeat],
    heroInPosition: isInPositionPostflop(positions[view.seat], positions[villainSeat]),
    pot: total,
    potBeforeStreet: total - heroBet - villainBet,
    heroStack,
    villainStack: villain.stack / bb,
    heroBet,
    villainBet,
    toCall: call / bb,
    options,
  };
}

function gradeHeadsUp(view: TableView, action: GameAction, villainSeat: number): LiveGrade {
  const random = seededRng(seedOf(view));
  const reading = readTable(view);
  const strengths = reading.strengths();
  const hand = readHand(view.hole, view.board);
  const texture = readBoard(view.board);
  const spot = situation(view, villainSeat);
  const bb = view.bigBlind;

  // Which option hero's action counts as. Its real size is used in the numbers.
  let choice: PostflopChoice = wagers(action) ? 'allin' : action.type;
  let ratio = 0;
  if (wagers(action) && action.to < NEARLY_ALL * reachOf(view)) {
    ratio = action.to / bb / spot.pot;
    const near = spot.options.filter((o) => (spot.toCall > 0 ? o.choice === 'raise' : isBet(o.choice)));
    if (near.length) {
      const picked = near.reduce((a, b) => (Math.abs(Math.log(action.to / bb / b.to)) < Math.abs(Math.log(action.to / bb / a.to)) ? b : a));
      choice = picked.choice;
      picked.to = action.to / bb;
      picked.adds = picked.to - spot.heroBet;
    }
  }
  const style = view.styles[villainSeat];
  const numbers = evaluateOptions(view.hole, view.board, spot, { hero: reading.ranges[view.seat]!, villain: reading.ranges[villainSeat]!, heroStrength: strengths[view.seat]!, villainStrength: strengths[villainSeat]! }, hand, texture, random, (range, strength, place, risk, pot) => {
    const { continues, raising } = styledDefence(range, strength, place, risk, pot, style, 1);
    return { continues, raises: raising };
  });
  const option = numbers.options.find((o) => o.choice === choice)!;
  const { foldFrequency = 0, equityWhenCalled = 1 } = option;
  const top = Math.max(...numbers.options.map((o) => o.ev));
  let result = option.result;
  let explanation = explain(option, { spot, hand, texture, numbers, ...(isBet(choice) ? { betSize: ratio } : {}) });
  if (isBet(choice) && ratio > 1.3) {
    // No drill has overbets: judged by the numbers, and never more than OK.
    result = atMost(result, 'mixed');
    const instead = numbers.best === choice ? 'A pot-sized bet does the same for less' : `${choiceText(view, numbers.best)} is ${result === 'mixed' ? 'a little ' : ''}better`;
    explanation = `This bet is ${pct(ratio)} of the pot. Villain folds about ${pct(foldFrequency)} of the time and you have ${pct(equityWhenCalled)} equity when called. ${instead}.`;
  } else if (choice === 'raise' && wagers(action) && action.to > 5 * spot.villainBet * bb) {
    if (result === 'correct') explanation += ` About ${money(view, 3 * spot.villainBet * bb)} is enough, though.`;
    result = atMost(result, 'mixed');
  }
  if (choice === 'allin' && spot.toCall === 0 && result !== 'mistake' && equityWhenCalled < 0.5 && foldFrequency < 0.3) {
    // Not a bluff, just the last few chips.
    explanation = `You have only ${money(view, reachOf(view) - spot.heroBet * bb)} left to bet into ${money(view, view.pot)}: villain folds about ${pct(foldFrequency)} of the time and you have ${pct(equityWhenCalled)} equity when called.${numbers.best === choice ? '' : ` ${choiceText(view, numbers.best)} is a little better.`}`;
  }
  if (result !== 'correct' && choiceText(view, numbers.best) === actionText(view, action)) {
    // Two options that are the same button at this stack.
    result = 'correct';
    explanation = explain(numbers.options.find((o) => o.choice === numbers.best)!, { spot, hand, texture, numbers });
  }
  const same = numbers.best === choice && result === 'correct';
  return {
    result,
    basis: 'postflop',
    best: same ? actionText(view, action) : choiceText(view, numbers.best),
    explanation: atTheTable(view, explanation),
    cost: costOf(result, top - option.ev),
    equity: numbers.equity,
    ...(numbers.potOdds === undefined ? {} : { potOdds: numbers.potOdds }),
    hand: hand.label,
  };
}

// ───────────── Three or more players ─────────────

function gradeMultiway(view: TableView, action: GameAction): LiveGrade {
  const random = seededRng(seedOf(view));
  const street = view.street as PostflopStreet;
  const reading = readTable(view);
  const strengths = reading.strengths();
  const place = { street, wetness: readBoard(view.board).wetness };
  const hand = readHand(view.hole, view.board);
  const opponents = view.players.filter((p) => p.seat !== view.seat && !p.folded);
  const ranges = opponents.map((p) => reading.ranges[p.seat]!);
  const deals = dealOut(view.hole, view.board, ranges, 5000, random);
  const equity = shareOf(deals);
  const { call, pot, need } = priceOf(view);
  const me = view.players[view.seat];
  const positions = chartPositions(view);
  const last = opponents.every((p) => p.allIn || isInPositionPostflop(positions[view.seat], positions[p.seat]));
  const real = street === 'river' ? 1 : Math.min(1.05, realisation(street, hand.group, last) * 0.97);
  const draw = hand.group === 'strongDraw' && street !== 'river';
  /** Later streets: strong hands and big draws win more than the pot. */
  const later = street === 'river' ? 0 : street === 'flop' ? 0.2 : 0.12;
  const extra = (share: number) => later * Math.max(0, 2 * share - 1) * pot;

  const wager = (to: number, text: string): PricedOption => {
    const risk = Math.min(to, reachOf(view)) - me.streetBet;
    const answers = opponents.map((p, i): Answer => {
      const matched = Math.min(to, p.streetBet + p.stack);
      const price = Math.max(0, matched - p.streetBet);
      const continues = price === 0 ? new Float64Array(ranges[i].n).fill(1) : styledDefence(ranges[i], strengths[p.seat]!, place, risk, pot, view.styles[p.seat], opponents.length).continues;
      return { continues, price, risk: Math.max(0, matched - me.streetBet) };
    });
    const allIn = risk >= 0.9 * (reachOf(view) - me.streetBet);
    const bet = priceBet(deals, answers, pot, allIn ? 1 : real, random);
    return { move: call > 0 ? 'raise' : 'bet', ev: bet.ev + extra(bet.equityWhenCalled), text, folds: bet.folds, called: bet.equityWhenCalled, limit: betLimit(hand, call > 0, risk / pot, bet.equityWhenCalled, opponents.length) };
  };

  const options: PricedOption[] = [];
  if (call > 0) {
    options.push({ move: 'fold', ev: 0, text: 'Fold', ...(hand.group === 'monster' && equity > need + 0.05 ? { limit: 'mistake' as const } : {}) });
    const ev = equity * real * (pot + call) - call + extra(equity) + (draw ? 0.08 * pot : 0);
    // A call that makes money is never a mistake, even when raising is better.
    options.push({ move: 'call', ev, text: 'Call', ...(ev > 0.02 * pot ? { floor: 'mixed' as const } : {}) });
  } else {
    options.push({ move: 'check', ev: equity * Math.min(real, 1) * pot + extra(equity) * 0.8, text: 'Check', ...(hand.group === 'monster' || hand.group === 'overpair' ? {} : { floor: 'mixed' as const }) });
  }
  const sizes = call > 0 ? [3 * facingBet(view)] : [0.33 * pot, 0.5 * pot, 0.75 * pot];
  if (reachOf(view) - me.streetBet <= 1.2 * (pot + call)) sizes.push(Infinity);
  const seen = new Set<string>();
  for (const to of sizes) {
    const bet = sized(view, to);
    if (!bet || !wagers(bet) || seen.has(actionText(view, bet))) continue;
    seen.add(actionText(view, bet));
    options.push(wager(bet.to, actionText(view, bet)));
  }
  let taken: PricedOption | undefined;
  if (wagers(action)) {
    const text = actionText(view, action);
    taken = options.find((o) => o.text === text);
    if (!taken) options.push((taken = wager(action.to, text)));
  } else taken = options.find((o) => o.move === action.type);

  const graded = gradeOptions(options, taken!, call > 0 ? pot + call : pot);
  const { best } = graded;
  // A value bet of a normal size is good, also when the model likes another one a little more.
  const normal = wagers(action) && call === 0 && action.to >= 0.4 * pot && action.to <= 1.1 * pot;
  const result = normal && best.move === 'bet' && taken!.limit === 'correct' && taken!.called! >= 0.5 ? 'correct' : graded.result;
  return {
    result,
    basis: 'equity',
    best: result === 'correct' && best.move === taken!.move ? actionText(view, action) : best.text,
    explanation: tell({ taken: taken!, best, result, equity, need, open: street !== 'river', draw }),
    cost: costOf(result, (best.ev - taken!.ev) / view.bigBlind),
    equity,
    ...(call > 0 ? { potOdds: need } : {}),
    hand: hand.label,
  };
}

/** The best grade a bet or raise can get with several players in. `size` = chips at risk as a share of the pot. */
function betLimit({ group }: HandReading, raise: boolean, size: number, called: number, opponents: number): Result {
  if (size > 1.5) return group === 'monster' && called >= 0.6 ? 'mixed' : 'mistake';
  if (group === 'monster') return called >= 0.45 ? 'correct' : 'mixed';
  if (raise) return group === 'overpair' || group === 'topPair' ? (called >= 0.5 ? 'correct' : 'mistake') : group === 'strongDraw' ? 'mixed' : 'mistake';
  if (group === 'overpair' || group === 'topPair') return called >= 0.45 ? 'correct' : 'mixed';
  if (group === 'strongDraw') return 'correct';
  if (group === 'weakPair') return size > 0.6 ? 'mistake' : 'mixed';
  // Somebody nearly always has something.
  return opponents > 2 || size > 0.6 ? 'mistake' : 'mixed';
}

