(function (root, factory) {
  const engine = factory();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  root.PokerEngine = engine;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const RANKS = '23456789TJQKA';
  const SUITS = 'shdc';
  const CATEGORY_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
  const OPEN_THRESHOLDS = {UTG:9,'UTG+1':8.5,'UTG+2':8,'UTG+3':7.5,LJ:7.5,HJ:7,CO:6,BTN:5,SB:6,BB:7};

  function rankValue(rank) { return RANKS.indexOf(rank) + 2; }
  function card(rank, suit) { return rank + suit; }
  function deck() { return [...RANKS].flatMap(r => [...SUITS].map(s => card(r, s))); }

  function compareScores(a, b) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const difference = (a[i] || 0) - (b[i] || 0);
      if (difference) return difference;
    }
    return 0;
  }

  function straightHigh(values) {
    const unique = [...new Set(values)].sort((a, b) => b - a);
    if (unique.includes(14)) unique.push(1);
    for (let i = 0; i <= unique.length - 5; i++) {
      if (unique[i] - unique[i + 4] === 4) return unique[i];
    }
    return 0;
  }

  function scoreFive(cards) {
    if (cards.length !== 5) throw new Error('scoreFive requires exactly five cards');
    const values = cards.map(c => rankValue(c[0])).sort((a, b) => b - a);
    const flush = cards.every(c => c[1] === cards[0][1]);
    const straight = straightHigh(values);
    const counts = new Map();
    values.forEach(v => counts.set(v, (counts.get(v) || 0) + 1));
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);

    if (flush && straight) return [8, straight];
    if (groups[0][1] === 4) return [7, groups[0][0], groups[1][0]];
    if (groups[0][1] === 3 && groups[1][1] === 2) return [6, groups[0][0], groups[1][0]];
    if (flush) return [5, ...values];
    if (straight) return [4, straight];
    if (groups[0][1] === 3) return [3, groups[0][0], ...groups.slice(1).map(g => g[0]).sort((a, b) => b - a)];
    if (groups[0][1] === 2 && groups[1][1] === 2) return [2, Math.max(groups[0][0], groups[1][0]), Math.min(groups[0][0], groups[1][0]), groups[2][0]];
    if (groups[0][1] === 2) return [1, groups[0][0], ...groups.slice(1).map(g => g[0]).sort((a, b) => b - a)];
    return [0, ...values];
  }

  function combinations(items, choose) {
    const result = [];
    function visit(start, picked) {
      if (picked.length === choose) { result.push(picked); return; }
      for (let i = start; i <= items.length - (choose - picked.length); i++) visit(i + 1, [...picked, items[i]]);
    }
    visit(0, []);
    return result;
  }

  function evaluate(cards) {
    if (cards.length < 5 || cards.length > 7) throw new Error('evaluate requires five to seven cards');
    let best = null;
    combinations(cards, 5).forEach(combo => {
      const score = scoreFive(combo);
      if (!best || compareScores(score, best) > 0) best = score;
    });
    return best;
  }

  function describe(cards) {
    const score = evaluate(cards);
    return {category: score[0], name: CATEGORY_NAMES[score[0]], score};
  }

  function handClass(hand) {
    const sorted = [...hand].sort((a, b) => rankValue(b[0]) - rankValue(a[0]));
    if (sorted[0][0] === sorted[1][0]) return sorted[0][0] + sorted[1][0];
    return sorted[0][0] + sorted[1][0] + (sorted[0][1] === sorted[1][1] ? 's' : 'o');
  }

  function chenScore(hand) {
    const sorted = [...hand].sort((a, b) => rankValue(b[0]) - rankValue(a[0]));
    const high = rankValue(sorted[0][0]);
    const low = rankValue(sorted[1][0]);
    const base = {14:10,13:8,12:7,11:6,10:5,9:4.5,8:4,7:3.5,6:3,5:2.5,4:2,3:1.5,2:1}[high];
    if (high === low) return Math.max(5, Math.ceil(base * 2));
    let score = base + (sorted[0][1] === sorted[1][1] ? 2 : 0);
    const gap = high - low - 1;
    score -= gap <= 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
    if (gap <= 1 && high < 12) score += 1;
    return Math.max(0, Math.ceil(score * 2) / 2);
  }

  function openingFrequency(hand, position) {
    const difference = chenScore(hand) - (OPEN_THRESHOLDS[position] ?? 7);
    if (difference >= 2) return 100;
    if (difference <= -2) return 0;
    return Math.round(Math.max(0, Math.min(100, 50 + difference * 25)) / 5) * 5;
  }

  function clamp(value, minimum=0, maximum=100) { return Math.max(minimum, Math.min(maximum, value)); }

  function rangeStrategy(hand, {position='BTN',situation='firstIn',stackBb=100,gameType='cash'}={}) {
    const strength = chenScore(hand);
    const suited = hand[0][1] === hand[1][1];
    const pair = hand[0][0] === hand[1][0];
    const short = stackBb <= 25;
    const deep = stackBb >= 150;
    const tournamentTightening = gameType === 'tournament' ? 4 : 0;
    let raise = 0;
    let call = 0;

    if (situation === 'firstIn') {
      raise = clamp(openingFrequency(hand, position) - tournamentTightening);
    } else if (situation === 'facingOpen') {
      const continueScore = clamp(18 + (strength - 5.5) * 18 - tournamentTightening + (suited ? 5 : 0));
      raise = clamp((strength - 8) * 24 + (pair ? 8 : 0) + (short ? 10 : 0));
      call = clamp(continueScore - raise * .55 + (deep && suited ? 8 : 0));
    } else if (situation === 'facing3bet') {
      const continueScore = clamp((strength - 7) * 22 - tournamentTightening + (suited ? 4 : 0));
      raise = clamp((strength - 10) * 28 + (pair ? 7 : 0) + (short ? 14 : 0));
      call = clamp(continueScore - raise * .65 + (deep && suited ? 10 : 0));
    } else if (situation === 'bbDefense') {
      const defend = clamp(42 + (strength - 4) * 14 + (suited ? 8 : 0) - tournamentTightening);
      raise = clamp((strength - 8) * 18 + (pair ? 5 : 0));
      call = clamp(defend - raise * .5);
    } else if (situation === 'sbVsBb') {
      const play = clamp(openingFrequency(hand, 'BTN') + 8 - tournamentTightening);
      raise = clamp(play * (short ? .9 : .78));
      call = clamp(play - raise);
    }

    raise = Math.round(raise / 5) * 5;
    call = Math.round(Math.min(call, 100 - raise) / 5) * 5;
    const fold = Math.max(0, 100 - raise - call);
    return {raise,call,fold,play:raise + call,primary:[['Raise',raise],['Call',call],['Fold',fold]].sort((a,b) => b[1] - a[1])[0][0]};
  }

  function classCombos(label) {
    const first = label[0];
    const second = label[1];
    if (first === second) {
      const cards = [...SUITS].map(suit => first + suit);
      return combinations(cards, 2);
    }
    if (label[2] === 's') return [...SUITS].map(suit => [first + suit, second + suit]);
    const combos = [];
    for (const firstSuit of SUITS) for (const secondSuit of SUITS) if (firstSuit !== secondSuit) combos.push([first + firstSuit, second + secondSuit]);
    return combos;
  }

  function availableComboCount(label, deadCards=[]) {
    const dead = new Set(deadCards);
    return classCombos(label).filter(combo => combo.every(card => !dead.has(card))).length;
  }

  function positionEdge(hero, villain) {
    if (hero === villain) return 0;
    if (hero === 'BTN') return 1;
    if (villain === 'BTN') return -1;
    if (hero === 'SB') return -1;
    if (villain === 'SB') return 1;
    const postflopOrder = ['BB','UTG','UTG+1','UTG+2','UTG+3','LJ','HJ','CO'];
    return postflopOrder.indexOf(hero) > postflopOrder.indexOf(villain) ? 1 : -1;
  }

  function boardTexture(board) {
    if (!board.length) return {label:'Preflop', wet:false, paired:false};
    const paired = new Set(board.map(c => c[0])).size < board.length;
    const suits = Object.values(board.reduce((a, c) => ({...a, [c[1]]:(a[c[1]] || 0) + 1}), {}));
    const values = [...new Set(board.map(c => rankValue(c[0])))].sort((a, b) => a - b);
    const connected = values.some((v, i) => values.slice(i, i + 4).at(-1) - v <= 4 && values.slice(i, i + 4).length >= 3);
    const wet = Math.max(...suits) >= 2 || connected;
    return {paired, wet, label:paired ? 'Paired' : wet ? 'Dynamic' : 'Dry'};
  }

  function immediateOuts(hand, board) {
    if (board.length >= 5) return 0;
    const known = new Set([...hand, ...board]);
    const current = board.length >= 3 ? evaluate([...hand, ...board])[0] : -1;
    let outs = 0;
    for (const candidate of deck()) {
      if (known.has(candidate)) continue;
      const next = evaluate([...hand, ...board, candidate])[0];
      if (next > current) outs++;
    }
    return outs;
  }

  function seededRandom(seedText) {
    let state = 2166136261;
    for (const char of seedText) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
    return function () {
      state += 0x6D2B79F5;
      let value = state;
      value = Math.imul(value ^ value >>> 15, value | 1);
      value ^= value + Math.imul(value ^ value >>> 7, value | 61);
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }

  function acceptedByRange(hand, style, potType, random, rangeShift=0, allowedClasses=null) {
    if (allowedClasses && allowedClasses.size) return allowedClasses.has(handClass(hand));
    if (style === 'random') return true;
    const styleThreshold = {tight:8,standard:6,loose:4,random:0}[style] ?? 6;
    const potAdjustment = {unopened:-1.5,limped:-1,singleRaised:0,threeBet:2,fourBet:4}[potType] ?? 0;
    const margin = chenScore(hand) - styleThreshold - potAdjustment - rangeShift;
    if (margin >= 2) return true;
    if (margin <= -2) return false;
    return random() < Math.max(.05, Math.min(.95, .5 + margin * .22));
  }

  function takeRandom(array, random) {
    return array.splice(Math.floor(random() * array.length), 1)[0];
  }

  function sampleOpponent(available, style, potType, random, rangeShift=0, allowedClasses=null) {
    if (allowedClasses && allowedClasses.size && allowedClasses.size < 169) {
      const candidates = [];
      for (let first = 0; first < available.length - 1; first++) {
        for (let second = first + 1; second < available.length; second++) {
          if (allowedClasses.has(handClass([available[first], available[second]]))) candidates.push([first, second]);
        }
      }
      if (candidates.length) {
        const [first, second] = candidates[Math.floor(random() * candidates.length)];
        const secondCard = available.splice(second, 1)[0];
        const firstCard = available.splice(first, 1)[0];
        return [firstCard, secondCard];
      }
      throw new Error('No available card combinations remain in the custom range');
    }
    for (let attempt = 0; attempt < 120; attempt++) {
      const firstIndex = Math.floor(random() * available.length);
      let secondIndex = Math.floor(random() * (available.length - 1));
      if (secondIndex >= firstIndex) secondIndex++;
      const hand = [available[firstIndex], available[secondIndex]];
      if (acceptedByRange(hand, style, potType, random, rangeShift, allowedClasses)) {
        return [Math.max(firstIndex, secondIndex), Math.min(firstIndex, secondIndex)].map(i => available.splice(i, 1)[0]).reverse();
      }
    }
    return [takeRandom(available, random), takeRandom(available, random)];
  }

  function simulateDetails({hand, board, opponents=1, style='standard', potType='singleRaised', iterations=3000, seed='', rangeShift=0, allowedClasses=null}) {
    const known = new Set([...hand, ...board]);
    if (known.size !== hand.length + board.length) throw new Error('Cards must be unique');
    const random = seededRandom(seed || [...known].sort().join('') + opponents + style + potType);
    const baseDeck = deck().filter(c => !known.has(c));
    const allowedSet = allowedClasses?.length ? new Set(allowedClasses) : null;
    let share = 0;
    let wins = 0;
    let ties = 0;
    let losses = 0;
    const winsAgainst = {};
    const losesTo = {};
    const opponentCount = Math.max(1, Math.min(5, opponents));
    for (let run = 0; run < iterations; run++) {
      const available = [...baseDeck];
      const villains = [];
      for (let i = 0; i < opponentCount; i++) villains.push(sampleOpponent(available, style, potType, random, rangeShift, allowedSet));
      const runout = [...board];
      while (runout.length < 5) runout.push(takeRandom(available, random));
      const heroScore = evaluate([...hand, ...runout]);
      const villainScores = villains.map(v => evaluate([...v, ...runout]));
      const bestVillain = villainScores.reduce((best, score) => !best || compareScores(score, best) > 0 ? score : best, null);
      const comparison = compareScores(heroScore, bestVillain);
      const closestVillainIndex = villainScores.findIndex(score => compareScores(score, bestVillain) === 0);
      const closestClass = handClass(villains[closestVillainIndex]);
      if (comparison > 0) {
        share += 1;
        wins++;
        winsAgainst[closestClass] = (winsAgainst[closestClass] || 0) + 1;
      } else if (comparison === 0) {
        share += 1 / (1 + villainScores.filter(score => compareScores(score, heroScore) === 0).length);
        ties++;
      } else {
        losses++;
        losesTo[closestClass] = (losesTo[closestClass] || 0) + 1;
      }
    }
    const top = counts => Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(entry => entry[0]);
    return {equity:share / iterations,wins:wins / iterations,ties:ties / iterations,losses:losses / iterations,winsAgainst:top(winsAgainst),losesTo:top(losesTo),iterations};
  }

  function simulateEquity(options) {
    return simulateDetails(options).equity;
  }

  function potOdds(potBeforeBet, bet) {
    return bet > 0 ? bet / (potBeforeBet + bet + bet) : 0;
  }

  function callEV(equity, potBeforeBet, bet, rakePercent=0) {
    if (bet <= 0) return 0;
    const finalPot = potBeforeBet + bet + bet;
    const rake = finalPot * Math.max(0, rakePercent) / 100;
    return equity * (potBeforeBet + bet - rake) - (1 - equity) * bet;
  }

  function trainingDecisionScore(actions, choice, pot=1) {
    const family = action => String(action).split(' ')[0].replace(/\d.*/, '');
    const sorted = [...actions].sort((a,b) => b[1] - a[1]);
    const bestWeight = sorted[0]?.[1] || 0;
    const chosenWeight = actions.find(action => family(action[0]) === choice)?.[1] || 0;
    const regret = Math.max(0,bestWeight - chosenWeight);
    return {bestWeight,chosenWeight,regret,score:Math.max(0,Math.round(100 - regret * 1.25)),evLoss:regret / 100 * Math.max(1,pot)};
  }

  return {
    RANKS, SUITS, CATEGORY_NAMES, OPEN_THRESHOLDS, compareScores, scoreFive, evaluate, describe,
    handClass, chenScore, openingFrequency, rangeStrategy, classCombos, availableComboCount, positionEdge, boardTexture, immediateOuts,
    simulateEquity, simulateDetails, potOdds, callEV, trainingDecisionScore
  };
});
