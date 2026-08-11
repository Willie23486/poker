(function () {
'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const E = window.PokerEngine;
const ranks = 'AKQJT98765432'.split('');
const suits = ['s','h','d','c'];
const suitSymbols = {s:'♠',h:'♥',d:'♦',c:'♣','♠':'s','♥':'h','♦':'d','♣':'c'};
let lastResult = null;
let activeCardInput = null;
let pickerReturnTarget = null;
let actionHistory = [];
let customRange = new Set();
let trainingSpot = null;
let openSavedSpot = null;
let selectedRangeHand = null;
let rangeZoomLevel = 1;
let trainingRangeContext = null;
let reviewMistakesMode = false;
let trainingSession = loadActiveTrainingGame();
let trainingStreetQueue = [];

const presets = {
  srp:{street:'Flop',hero:'CO',villain:'BB',heroStack:100,villainStack:100,pot:6.5,bet:0,players:2,potType:'singleRaised',opponentStyle:'standard',gameType:'cash',icmPressure:'none',rake:0,ante:0,actions:[{street:'Preflop',actor:'hero',type:'raise',amount:2.5},{street:'Preflop',actor:'villain',type:'call',amount:2.5}],customRange:[],hand:['As','Qs'],board:['Qd','7c','2s']},
  threeBet:{street:'Flop',hero:'BTN',villain:'BB',heroStack:81,villainStack:81,pot:19,bet:0,players:2,potType:'threeBet',opponentStyle:'tight',gameType:'cash',icmPressure:'none',rake:0,ante:0,actions:[{street:'Preflop',actor:'hero',type:'raise',amount:2.5},{street:'Preflop',actor:'villain',type:'raise',amount:9},{street:'Preflop',actor:'hero',type:'call',amount:9}],customRange:[],hand:['Kh','Kc'],board:['As','8d','3c']},
  defend:{street:'Flop',hero:'BB',villain:'BTN',heroStack:93.5,villainStack:93.5,pot:6.5,bet:2,players:2,potType:'singleRaised',opponentStyle:'loose',gameType:'cash',icmPressure:'none',rake:0,ante:0,actions:[{street:'Preflop',actor:'villain',type:'raise',amount:2.5},{street:'Preflop',actor:'hero',type:'call',amount:2.5},{street:'Flop',actor:'hero',type:'check',amount:0},{street:'Flop',actor:'villain',type:'bet',amount:2}],customRange:[],hand:['8c','7c'],board:['9c','6d','2s']},
  river:{street:'River',hero:'BB',villain:'BTN',heroStack:72,villainStack:72,pot:28,bet:20,players:2,potType:'singleRaised',opponentStyle:'standard',gameType:'cash',icmPressure:'none',rake:0,ante:0,actions:[{street:'River',actor:'hero',type:'check',amount:0},{street:'River',actor:'villain',type:'bet',amount:20}],customRange:[],hand:['Ad','Jc'],board:['Jh','8s','5c','3d','Ks']}
};

const trainingTemplates = [
  {category:'preflopOpen',state:{...presets.srp,street:'Preflop',hero:'CO',villain:'BB',heroStack:100,villainStack:100,pot:1.5,bet:0,potType:'unopened',actions:[],hand:['As','Qs'],board:[]}},
  {category:'preflopOpen',state:{...presets.srp,street:'Preflop',hero:'UTG',villain:'BB',heroStack:100,villainStack:100,pot:1.5,bet:0,potType:'unopened',actions:[],hand:['7s','6s'],board:[]}},
  {category:'facingOpen',state:{...presets.srp,street:'Preflop',hero:'CO',villain:'UTG',heroStack:100,villainStack:100,pot:4,bet:2.5,potType:'singleRaised',actions:[],hand:['Ah','Jd'],board:[]}},
  {category:'facingOpen',state:{...presets.srp,street:'Preflop',hero:'BTN',villain:'HJ',heroStack:100,villainStack:100,pot:4,bet:2.5,potType:'singleRaised',actions:[],hand:['8s','7s'],board:[]}},
  {category:'bbDefense',state:{...presets.srp,street:'Preflop',hero:'BB',villain:'BTN',heroStack:100,villainStack:100,pot:4,bet:2.5,potType:'singleRaised',actions:[],hand:['Kh','8h'],board:[]}},
  {category:'threeBet',state:{...presets.threeBet,street:'Preflop',hero:'BTN',villain:'BB',heroStack:100,villainStack:100,pot:12,bet:9,potType:'threeBet',actions:[],hand:['Qs','Qh'],board:[]}},
  {category:'threeBet',state:{...presets.threeBet,street:'Preflop',hero:'CO',villain:'BTN',heroStack:100,villainStack:100,pot:12,bet:9,potType:'threeBet',actions:[],hand:['As','Js'],board:[]}},
  {category:'flopCbet',state:{...presets.srp,heroStack:96.5,villainStack:96.5,hand:['As','Qs'],board:['Qd','7c','2s'],bet:0}},
  {category:'flopCbet',state:{...presets.threeBet,hand:['Kh','Kc'],board:['As','8d','3c'],bet:0}},
  {category:'draws',state:{...presets.defend,hand:['8c','7c'],board:['9c','6d','2s'],bet:2}},
  {category:'draws',state:{...presets.defend,hero:'BTN',villain:'BB',pot:10,bet:5,hand:['Ah','Kh'],board:['Qh','Jh','2c']}},
  {category:'riverBluffCatch',state:{...presets.river}},
  {category:'riverBluffCatch',state:{...presets.river,pot:10,bet:10,hand:['As','Kd'],board:['Qc','Jd','7h','3s','2c'],opponentStyle:'tight'}},
  {category:'shortStack',state:{...presets.srp,street:'Preflop',hero:'BTN',villain:'BB',heroStack:20,villainStack:20,pot:1.5,bet:0,potType:'unopened',gameType:'tournament',hand:['Ah','9h'],board:[],actions:[]}},
  {category:'shortStack',state:{...presets.srp,street:'Preflop',hero:'BB',villain:'BTN',heroStack:20,villainStack:20,pot:4,bet:2.5,potType:'singleRaised',gameType:'tournament',hand:['6s','6d'],board:[],actions:[]}}
];

function normalizeCard(raw) {
  const value = String(raw || '').trim().replace('10','T');
  if (!value) return null;
  const rank = value[0].toUpperCase();
  const suit = suitSymbols[value[1]] || value[1]?.toLowerCase();
  return ranks.includes(rank) && suits.includes(suit) ? rank + suit : null;
}

function displayCard(card) { return card ? card[0] + ({s:'♠',h:'♥',d:'♦',c:'♣'}[card[1]]) : ''; }
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char])); }
function formatMoney(value) { return Number.isFinite(value) ? `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}` : '—'; }
function percent(value) { return `${Math.round(value * 100)}%`; }

function styleCards() {
  $$('.card-inputs input').forEach(input => {
    const card = normalizeCard(input.value);
    if (card) input.value = displayCard(card);
    input.classList.toggle('red', card && ['h','d'].includes(card[1]));
  });
}

function openCardPicker(input) {
  if (input.disabled) return;
  activeCardInput = input;
  pickerReturnTarget = input;
  const current = normalizeCard(input.value);
  const used = new Set($$('.card-inputs input').filter(other => other !== input).map(other => normalizeCard(other.value)).filter(Boolean));
  $('#pickerGrid').innerHTML = suits.map(suit => ranks.map(rank => {
    const card = rank + suit;
    const suitName = {s:'spades',h:'hearts',d:'diamonds',c:'clubs'}[suit];
    return `<button type="button" class="picker-card ${['h','d'].includes(suit) ? 'red' : ''}" data-card="${card}" ${used.has(card) ? 'disabled' : ''} aria-label="${rank} of ${suitName}" ${current === card ? 'aria-current="true"' : ''}>${displayCard(card)}</button>`;
  }).join('')).join('');
  $('#cardPicker').classList.remove('hidden');
  $('#pickerGrid .picker-card:not(:disabled)')?.focus();
}

function closeCardPicker() {
  activeCardInput = null;
  $('#cardPicker').classList.add('hidden');
  pickerReturnTarget?.focus();
  pickerReturnTarget = null;
}

function chooseCard(card) {
  if (!activeCardInput) return;
  activeCardInput.value = displayCard(card);
  styleCards();
  $('#validation').textContent = '';
  closeCardPicker();
}

function getState() {
  const heroStack = +$('#heroStack').value;
  const villainStack = +$('#villainStack').value;
  return {
    street:$('#street').value,
    hero:$('#heroPos').value,
    villain:$('#villainPos').value,
    heroStack,
    villainStack,
    stack:Math.min(heroStack, villainStack),
    pot:+$('#pot').value,
    bet:+$('#bet').value,
    players:+$('#players').value,
    potType:$('#potType').value,
    opponentStyle:$('#opponentStyle').value,
    gameType:$('#gameType').value,
    icmPressure:$('#icmPressure').value,
    rake:+$('#rake').value,
    ante:+$('#ante').value,
    hand:$$('#heroCards input').map(input => normalizeCard(input.value)),
    board:$$('#boardCards input').map(input => normalizeCard(input.value)).filter(Boolean),
    actions:actionHistory.map(action => ({...action})),
    customRange:[...customRange]
  };
}

function validate(state) {
  const needed = {Preflop:0,Flop:3,Turn:4,River:5}[state.street];
  const cards = [...state.hand,...state.board].filter(Boolean);
  if (state.hand.some(card => !card)) return 'Choose both hole cards.';
  if (state.board.length !== needed) return `${state.street} analysis requires ${needed} board card${needed === 1 ? '' : 's'}.`;
  if (new Set(cards).size !== cards.length) return 'The same card cannot appear twice.';
  if (state.hero === state.villain) return 'Choose different positions for you and your opponent.';
  if (!(state.pot > 0) || !(state.heroStack > 0) || !(state.villainStack > 0) || state.bet < 0) return 'Both stacks and the pot must be positive; the bet cannot be negative.';
  if (state.bet > state.stack) return 'The bet cannot exceed the effective stack.';
  if (state.rake < 0 || state.rake > 10 || state.ante < 0) return 'Rake must be between 0% and 10%, and ante cannot be negative.';
  return '';
}

function normalizeMix(actions) {
  const positive = actions.map(([name, weight]) => [name, Math.max(0, weight)]);
  const total = positive.reduce((sum, action) => sum + action[1], 0) || 1;
  const result = positive.map(([name, weight]) => [name, Math.round(weight / total * 100)]);
  result[result.length - 1][1] += 100 - result.reduce((sum, action) => sum + action[1], 0);
  return result.sort((a, b) => b[1] - a[1]);
}

function rangeShiftFromActions(actions) {
  return actions.reduce((shift, action) => {
    if (action.actor !== 'villain') return shift;
    if (action.type === 'raise') return shift + (action.street === 'Preflop' ? 1.3 : .55);
    if (action.type === 'bet') return shift + .35;
    if (action.type === 'call') return shift - .2;
    return shift;
  }, 0);
}

function blockerExplanation(state) {
  if (state.street === 'Preflop') return `${E.handClass(state.hand)} blocks combinations containing ${state.hand.map(card => card[0]).join(' and ')}.`;
  const boardSuits = state.board.reduce((counts, card) => ({...counts,[card[1]]:(counts[card[1]] || 0) + 1}), {});
  const keySuit = Object.entries(boardSuits).sort((a, b) => b[1] - a[1])[0];
  const matching = keySuit ? state.hand.filter(card => card[1] === keySuit[0]) : [];
  if (keySuit && keySuit[1] >= 2 && matching.length) return `${displayCard(matching[0])} removes some flush and flush-draw combinations from the opponent's range.`;
  const pairedRank = state.hand.find(card => state.board.some(boardCard => boardCard[0] === card[0]));
  if (pairedRank) return `Holding ${pairedRank[0]} removes some top-pair, two-pair, and set combinations.`;
  return 'Your cards do not provide a major suit blocker on this board.';
}

function makeRecommendation(state, iterationOverride=null) {
  state = {...state,stack:state.stack ?? Math.min(state.heroStack, state.villainStack),actions:state.actions || [],customRange:state.customRange || []};
  const opponents = Math.max(1, state.players - 1);
  const simulation = E.simulateDetails({
    hand:state.hand,
    board:state.board,
    opponents,
    style:state.opponentStyle,
    potType:state.potType,
    iterations:iterationOverride || (state.players > 3 ? 1800 : 3000),
    seed:JSON.stringify(state) + (iterationOverride || ''),
    rangeShift:rangeShiftFromActions(state.actions || []),
    allowedClasses:state.customRange?.length ? state.customRange : null
  });
  const equity = simulation.equity;
  const required = E.potOdds(state.pot, state.bet);
  const rake = state.gameType === 'cash' ? state.rake : 0;
  const callEv = state.bet > 0 ? E.callEV(equity, state.pot, state.bet, rake) : null;
  const icmPenalty = state.gameType === 'tournament' ? state.bet * ({none:0,medium:.08,high:.18}[state.icmPressure] || 0) : 0;
  const decisionEv = callEv === null ? null : callEv - icmPenalty;
  const potAfterBet = state.pot + state.bet;
  const spr = state.stack / Math.max(.01, potAfterBet);
  const inPosition = E.positionEdge(state.hero, state.villain) > 0;
  const texture = E.boardTexture(state.board);
  const rangeLabel = state.customRange?.length ? `custom ${state.customRange.length}-class` : {tight:'tight',standard:'standard',loose:'loose',random:'unfiltered'}[state.opponentStyle];
  let actions;
  let sizing = '—';
  let made = E.handClass(state.hand);
  let outs = 0;
  let text;

  if (state.street === 'Preflop') {
    const antePressure = Math.min(15, state.ante * state.players / Math.max(1, state.pot) * 18);
    const icmTightening = state.gameType === 'tournament' ? ({none:0,medium:10,high:20}[state.icmPressure] || 0) : 0;
    const openFrequency = Math.max(0, Math.min(100, Math.round((E.openingFrequency(state.hand, state.hero) + antePressure - icmTightening) / 5) * 5));
    if (state.bet <= 0) {
      if (state.hero === 'BB') {
        const raiseWeight = state.potType === 'limped' ? Math.min(75, openFrequency) : 0;
        actions = normalizeMix([['Check', 100 - raiseWeight], ['Raise', raiseWeight]]);
        sizing = actions[0][0] === 'Raise' ? Math.min(state.stack, Math.max(3, state.pot * .8)).toFixed(1) : '—';
        text = state.potType === 'limped' ? `${made} can check for free or isolate the limper.` : 'With no wager entered, the big blind has no call-or-fold decision.';
      } else {
        actions = normalizeMix([['Raise 2.5×', openFrequency], ['Fold', 100 - openFrequency]]);
        sizing = Math.min(state.stack, 2.5).toFixed(1);
        text = `${made} opens about ${openFrequency}% in this baseline ${state.hero} first-in model.`;
      }
    } else {
      const edge = equity - required;
      const raiseWeight = Math.max(3, Math.min(70, (equity - .5) * 170 + (spr < 5 ? 12 : 0)));
      const callWeight = decisionEv > 0 ? Math.max(15, 62 + edge * 90 - raiseWeight / 3) : 8;
      const foldWeight = decisionEv > 0 ? Math.max(2, 25 - edge * 80) : 82;
      actions = normalizeMix([['Raise', raiseWeight], ['Call', callWeight], ['Fold', foldWeight]]);
      sizing = actions[0][0] === 'Raise' ? Math.min(state.stack, Math.max(state.bet * 3, state.pot * .75)).toFixed(1) : '—';
      text = decisionEv >= 0 ? `The simulated range matchup clears the ${percent(required)} price to continue.` : `The range matchup and risk adjustment do not clear the ${percent(required)} price.`;
    }
  } else {
    const madeInfo = E.describe([...state.hand,...state.board]);
    made = madeInfo.name;
    outs = E.immediateOuts(state.hand, state.board);
    if (state.bet > 0) {
      const edge = equity - required;
      const strong = madeInfo.category >= 4 || equity >= .68;
      const raiseWeight = strong ? 58 + Math.min(22, edge * 80) : outs >= 8 && decisionEv > 0 ? 18 : 2;
      const callWeight = decisionEv > 0 ? 58 + Math.min(25, edge * 100) - (strong ? 18 : 0) : 6;
      const foldWeight = decisionEv > 0 ? Math.max(2, 18 - edge * 45) : 78 + Math.min(18, Math.abs(decisionEv) * 5);
      actions = normalizeMix([['Raise', raiseWeight], ['Call', callWeight], ['Fold', foldWeight]]);
      if (actions[0][0] === 'Raise') sizing = Math.min(state.stack, Math.max(state.bet * (spr < 2 ? 2.2 : 3), state.pot * .7)).toFixed(1);
      text = callEv >= 0
        ? `Calling is approximately ${formatMoney(callEv)} units before future-street decisions.`
        : `Calling is approximately ${formatMoney(callEv)} units before future-street decisions.`;
    } else {
      let betWeight = equity >= .7 ? 78 : equity >= .56 ? 58 : outs >= 8 ? 46 : 24;
      betWeight += inPosition ? 4 : -4;
      if (texture.wet && equity < .6) betWeight -= 5;
      actions = normalizeMix([['Bet', betWeight], ['Check', 100 - betWeight]]);
      const betFraction = spr <= 1.5 ? 1 : texture.wet ? .66 : .33;
      sizing = actions[0][0] === 'Bet' ? Math.min(state.stack, state.pot * betFraction).toFixed(1) : '—';
      text = actions[0][0] === 'Bet'
        ? `Your ${percent(equity)} simulated equity supports value and protection against this range.`
        : `Checking keeps the pot controlled while realizing your ${percent(equity)} simulated equity.`;
    }
  }

  const primary = actions[0][0];
  const sizingReason = spr <= 1.5 ? 'Low SPR favors a large size that can efficiently commit strong hands.' : texture.wet ? 'The dynamic board favors a larger size for value and protection.' : 'The dry board allows a smaller size to pressure weak holdings efficiently.';
  return {
    primary,
    actions,
    sizing,
    required:state.bet > 0 ? percent(required) : '—',
    equity:percent(equity),
    equityRaw:equity,
    callEv:callEv === null ? '—' : formatMoney(callEv),
    callEvRaw:callEv,
    spr:spr.toFixed(1),
    score:actions[0][1],
    made,
    texture:texture.label,
    position:inPosition ? 'In position' : 'Out of position',
    draw:state.street === 'Preflop' ? '—' : outs ? `${outs} next-card improvements` : 'No immediate improvement',
    text,
    coach:`Based on a ${rangeLabel} ${state.villain} range in a ${state.potType.replace(/([A-Z])/g, ' $1').toLowerCase()} with ${opponents} opponent${opponents === 1 ? '' : 's'}. Equity comes from a deterministic ${simulation.iterations.toLocaleString()}-deal simulation; action weights are an educational ${state.gameType === 'tournament' ? `${state.icmPressure} ICM-pressure approximation` : 'cash-game model'}, not solver frequencies.`,
    explanations:[
      simulation.losesTo.length ? `Common sampled hands that beat you: ${simulation.losesTo.join(', ')}.` : 'The sampled range rarely finishes ahead of this hand.',
      simulation.winsAgainst.length ? `Common sampled hands you beat: ${simulation.winsAgainst.join(', ')}.` : 'Few weaker combinations survive in the selected range.',
      blockerExplanation(state),
      sizingReason,
      `${state.actions?.length || 0} recorded action${state.actions?.length === 1 ? '' : 's'} shifted the opponent-range estimate ${rangeShiftFromActions(state.actions || []) > 0 ? 'tighter' : rangeShiftFromActions(state.actions || []) < 0 ? 'wider' : 'by no additional amount'}.`
    ]
  };
}

function renderResult(result, state, shouldSave=true) {
  lastResult = {...result,state};
  $('#emptyState').classList.add('hidden');
  $('#resultContent').classList.remove('hidden');
  $('#insightPanel').classList.remove('hidden');
  $('#primaryAction').textContent = result.primary;
  $('#verdictText').textContent = result.text;
  $('#score').textContent = result.score;
  $('#sizing').textContent = result.sizing;
  $('#requiredEquity').textContent = result.required;
  $('#equity').textContent = result.equity;
  $('#callEv').textContent = result.callEv;
  $('#callEv').className = result.callEvRaw > 0 ? 'positive-text' : result.callEvRaw < 0 ? 'negative-text' : '';
  $('#spr').textContent = result.spr;
  $('#frequencyList').innerHTML = result.actions.map(([action, frequency]) => `<div class="frequency-row"><span>${escapeHtml(action)}</span><div class="bar"><i style="width:${frequency}%"></i></div><strong>${frequency}%</strong></div>`).join('');
  $('#factorGrid').innerHTML = `<div class="factor positive"><small>MADE HAND</small><strong>${escapeHtml(result.made)}</strong></div><div class="factor"><small>BOARD</small><strong>${escapeHtml(result.texture)}</strong></div><div class="factor"><small>POSITION</small><strong>${escapeHtml(result.position)}</strong></div><div class="factor ${result.draw !== 'No immediate improvement' && result.draw !== '—' ? 'positive' : ''}"><small>NEXT CARD</small><strong>${escapeHtml(result.draw)}</strong></div>`;
  $('#coachText').textContent = result.coach;
  $('#explanationList').innerHTML = (result.explanations || []).map(item => `<p>${escapeHtml(item)}</p>`).join('');
  $('#modelNote').textContent = 'Showdown equity is simulated. The action mix and model weight are strategic guidance, not equilibrium-solver output.';
  $('#comparisonPanel').classList.add('hidden');
  if (shouldSave) saveHistory(result, state);
}

function historyRecords() {
  try {
    const records = JSON.parse(localStorage.getItem('willieslabs-history') || '[]');
    return Array.isArray(records) ? records.filter(record => record?.id && record?.state && record?.result) : [];
  }
  catch { return []; }
}

function saveHistory(result, state) {
  const history = historyRecords();
  history.unshift({id:`${Date.now()}-${Math.random().toString(16).slice(2)}`,name:'',createdAt:new Date().toISOString(),state,result});
  localStorage.setItem('willieslabs-history', JSON.stringify(history.slice(0, 30)));
  renderHistory();
}

function historyTitle(record) {
  return record.name || `${displayCard(record.state.hand[0])}${displayCard(record.state.hand[1])} · ${record.state.hero} vs ${record.state.villain}`;
}

function showSavedSpot(record) {
  openSavedSpot = record;
  const state = record.state;
  const result = record.result?.actions?.length ? record.result : makeRecommendation(state, 1000);
  $('#savedSpotTitle').textContent = historyTitle(record);
  $('#savedSpotCards').innerHTML = `<div><small>Your cards</small><strong>${state.hand.map(displayCard).join(' ')}</strong></div><div><small>${escapeHtml(state.street)} board</small><strong>${state.board.length ? state.board.map(displayCard).join(' ') : 'Preflop'}</strong></div>`;
  $('#savedSpotAction').textContent = result.primary;
  $('#savedSpotExplanation').textContent = result.text || 'This was the highest-weight action in the saved model result.';
  $('#savedSpotPercentages').innerHTML = result.actions.map(([action, frequency]) => `<div class="frequency-row"><span>${escapeHtml(action)}</span><div class="bar"><i style="width:${frequency}%"></i></div><strong>${frequency}%</strong></div>`).join('');
  $('#savedSpotEquity').textContent = result.equity || '—';
  $('#savedSpotRequired').textContent = result.required || '—';
  $('#savedSpotEv').textContent = result.callEv || '—';
  $('#savedSpotSizing').textContent = result.sizing || '—';
  $('#savedSpotDetails').classList.remove('hidden');
  $('#closeSavedSpot').focus();
}

function closeSavedSpot() {
  $('#savedSpotDetails').classList.add('hidden');
  openSavedSpot = null;
}

function renderHistory() {
  const history = historyRecords();
  $('#historyList').innerHTML = history.length ? history.map(record => `
    <div class="history-item" data-id="${escapeHtml(record.id)}" tabindex="0" role="button" aria-label="Review ${escapeHtml(historyTitle(record))}">
      <div><h3>${escapeHtml(historyTitle(record))}</h3><p>${escapeHtml(record.state.street)} · Pot ${record.state.pot} · ${new Date(record.createdAt).toLocaleString()}${record.tags ? ` · ${escapeHtml(record.tags)}` : ''}</p>${record.note ? `<p class="history-note">${escapeHtml(record.note)}</p>` : ''}</div>
      <strong>${escapeHtml(record.result.primary)}</strong>
      <div class="history-actions"><button data-history-action="review">Review percentages</button><button data-history-action="replay">Replay</button><button data-history-action="duplicate">Duplicate</button><button data-history-action="rename">Rename</button><button data-history-action="note">Notes / tags</button><button data-history-action="copy">Export</button><button data-history-action="delete">Delete</button></div>
    </div>`).join('') : '<div class="history-empty">No saved spots yet. Run an analysis to start your library.</div>';
}

function setState(state) {
  $('#street').value = state.street;
  $('#heroPos').value = state.hero;
  $('#villainPos').value = state.villain;
  $('#heroStack').value = state.heroStack ?? state.stack;
  $('#villainStack').value = state.villainStack ?? state.stack;
  $('#pot').value = state.pot;
  $('#bet').value = state.bet;
  $('#players').value = state.players;
  $('#potType').value = state.potType;
  $('#opponentStyle').value = state.opponentStyle;
  $('#gameType').value = state.gameType;
  $('#icmPressure').value = state.icmPressure || 'none';
  $('#rake').value = state.rake;
  $('#ante').value = state.ante;
  actionHistory = (state.actions || []).map(action => ({...action}));
  customRange = new Set(state.customRange || []);
  $$('#heroCards input').forEach((input, index) => input.value = displayCard(state.hand[index]));
  $$('#boardCards input').forEach((input, index) => input.value = displayCard(state.board[index]));
  updateStreet(false);
  updateGameType();
  updateEffectiveStack();
  updateCustomRangeSummary();
  styleCards();
}

function setPreset(name) { setState(presets[name]); }

function updateStreet(clearExtra=true) {
  const street = $('#street').value;
  const needed = {Preflop:0,Flop:3,Turn:4,River:5}[street];
  $('#boardHint').textContent = needed ? `${needed} cards required on ${street.toLowerCase()}` : 'No community cards are dealt preflop';
  $$('#streetTabs button').forEach(button => button.classList.toggle('active', button.dataset.street === street));
  $('#boardSection').classList.toggle('preflop-board', street === 'Preflop');
  $$('#boardCards input').forEach((input, index) => {
    input.disabled = index >= needed;
    if (clearExtra && index >= needed) input.value = '';
  });
  styleCards();
}

function updateGameType() {
  const cash = $('#gameType').value === 'cash';
  $('#rake').disabled = !cash;
  $('#icmPressure').disabled = cash;
  if (!cash) $('#rake').value = 0;
}

function reset() {
  setState({street:'Flop',hero:'CO',villain:'BB',heroStack:30,villainStack:30,pot:5,bet:5,players:2,potType:'singleRaised',opponentStyle:'standard',gameType:'cash',icmPressure:'none',rake:0,ante:0,actions:[],customRange:[],hand:[null,null],board:[]});
  $('#emptyState').classList.remove('hidden');
  $('#resultContent').classList.add('hidden');
  $('#insightPanel').classList.add('hidden');
  $('#validation').textContent = '';
  lastResult = null;
}

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  setTimeout(() => $('#toast').classList.remove('show'), 1800);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Summary copied'); }
  catch { toast('Copy unavailable'); }
}

function resultSummary(record) {
  const state = record.state;
  const result = record.result || record;
  return `WilliesLabs: ${displayCard(state.hand[0])}${displayCard(state.hand[1])}, ${state.street}, ${state.hero} vs ${state.villain}, pot ${state.pot}, facing ${state.bet}. ${result.actions.map(action => `${action[0]} ${action[1]}%`).join(', ')}. Equity ${result.equity}; required ${result.required}; call EV ${result.callEv}. Educational range model, not solver output.`;
}

function renderRange() {
  const position = $('#rangePosition').value;
  const situation = $('#rangeSituation').value;
  const stackBb = 100;
  const gameType = 'cash';
  const deadCards = [];
  const compare = $('#rangeCompareToggle').checked;
  const compareOptions = {position:$('#comparePosition').value,situation:$('#compareSituation').value,stackBb,gameType};
  const descriptions = {
    firstIn:'First-in opening model. Raise enters the pot; call is intentionally zero.',
    facingOpen:'Continue versus one standard open with a mixture of 3-bets, calls, and folds.',
    facing3bet:'Continue after your open faces a 3-bet. Stack depth materially changes the mix.',
    bbDefense:'Big-blind defense against a standard button open.',
    sbVsBb:'Small-blind strategy when action folds to the blinds.'
  };
  $('#rangeIntro').textContent = `${descriptions[situation]} Click any hand for details.${compare ? ' Cells also show the play-frequency change versus the comparison.' : ''}`;
  $('#rangeSource').textContent = 'Educational baseline model · transparent formula';
  let html = '';
  const rows = [];
  ranks.forEach((rowRank, row) => ranks.forEach((columnRank, column) => {
    let label;
    let hand;
    if (row === column) { label = rowRank + columnRank; hand = [rowRank + 's', columnRank + 'h']; }
    else if (row < column) { label = rowRank + columnRank + 's'; hand = [rowRank + 's', columnRank + 's']; }
    else { label = columnRank + rowRank + 'o'; hand = [columnRank + 's', rowRank + 'h']; }
    const strategy = E.rangeStrategy(hand,{position,situation,stackBb,gameType});
    const comparison = compare ? E.rangeStrategy(hand,compareOptions) : null;
    const delta = comparison ? strategy.play - comparison.play : 0;
    const combos = E.availableComboCount(label, deadCards);
    rows.push({label,hand,strategy,combos});
    const actionClass = strategy.play < 20 ? '' : strategy.call > strategy.raise ? 'mix' : 'open';
    const tip = `${label}: raise ${strategy.raise}%, call ${strategy.call}%, fold ${strategy.fold}% · ${combos} combos`;
    html += `<button type="button" class="range-cell ${actionClass}" data-hand-class="${label}" data-frequency="${strategy.play}" data-tooltip="${tip}" title="${tip}" style="--range-intensity:${(.28 + strategy.play / 139).toFixed(2)}"><b>${label}</b><small>${strategy.play}%</small>${comparison ? `<em class="${delta > 0 ? 'positive-text' : delta < 0 ? 'negative-text' : ''}">${delta > 0 ? '+' : ''}${delta}</em>` : ''}</button>`;
  }));
  $('#rangeMatrix').innerHTML = html;
  $('#rangeMatrix').className = `range-matrix range-zoom-${rangeZoomLevel}`;
  renderRangeStats(rows);
  if (selectedRangeHand) showRangeHandDetail(selectedRangeHand);
}

function renderRangeStats(rows) {
  const totalCombos = rows.reduce((sum,row) => sum + row.combos,0) || 1;
  const weighted = predicate => rows.filter(predicate).reduce((sum,row) => sum + row.combos * row.strategy.play / 100,0);
  const played = weighted(() => true);
  const pairs = weighted(row => row.label.length === 2);
  const suited = weighted(row => row.label.endsWith('s'));
  const broadway = weighted(row => [...row.label.slice(0,2)].every(rank => 'AKQJT'.includes(rank)));
  const connectors = weighted(row => Math.abs(ranks.indexOf(row.label[0]) - ranks.indexOf(row.label[1])) === 1);
  $('#rangeStats').innerHTML = `<div><small>Total range</small><strong>${(played / totalCombos * 100).toFixed(1)}%</strong></div><div><small>Weighted combos</small><strong>${played.toFixed(0)} / ${totalCombos}</strong></div><div><small>Pocket pairs</small><strong>${(pairs / totalCombos * 100).toFixed(1)}%</strong></div><div><small>Suited hands</small><strong>${(suited / totalCombos * 100).toFixed(1)}%</strong></div><div><small>Broadways</small><strong>${(broadway / totalCombos * 100).toFixed(1)}%</strong></div><div><small>Connectors</small><strong>${(connectors / totalCombos * 100).toFixed(1)}%</strong></div>`;
}

function currentRangeStrategy(label) {
  return E.rangeStrategy(classToHand(label),{position:$('#rangePosition').value,situation:$('#rangeSituation').value,stackBb:100,gameType:'cash'});
}

function rangeWhy(label,strategy) {
  const situation = $('#rangeSituation').value;
  const strength = E.chenScore(classToHand(label));
  const suited = label.endsWith('s');
  const pair = label.length === 2;
  const context = {firstIn:'first-in opening range',facingOpen:'continuing range versus an open',facing3bet:'continuing range versus a 3-bet',bbDefense:'big-blind defense',sbVsBb:'blind-versus-blind strategy'}[situation];
  return `${label} scores ${strength} in the baseline preflop model${pair ? ' and benefits from pair value' : suited ? ' with added suited realization' : ''}. It plays ${strategy.play}% in this ${context}; exact rake, sizing, antes, and opponent tendencies can shift the boundary.`;
}

function showRangeHandDetail(label) {
  selectedRangeHand = label;
  const strategy = currentRangeStrategy(label);
  const deadCards = [];
  $('#rangeDetailHand').textContent = label;
  $('#rangeDetailContext').textContent = `${$('#rangePosition').value} · ${$('#rangeSituation option:checked').textContent} · baseline model`;
  $('#rangeDetailActions').innerHTML = [['Raise',strategy.raise],['Call',strategy.call],['Fold',strategy.fold]].map(([action,frequency]) => `<div class="frequency-row"><span>${action}</span><div class="bar"><i style="width:${frequency}%"></i></div><strong>${frequency}%</strong></div>`).join('');
  $('#rangeDetailCombos').textContent = E.availableComboCount(label,deadCards);
  $('#rangeDetailPrimary').textContent = strategy.primary;
  $('#rangeDetailPlay').textContent = `${strategy.play}%`;
  $('#rangeDetailWhy').textContent = rangeWhy(label,strategy);
  $('#rangeHandDetail').classList.remove('hidden');
 }

function rangeHandState(label) {
  const dead = new Set();
  const combo = E.classCombos(label).find(cards => cards.every(card => !dead.has(card)));
  if (!combo) return null;
  const situation = $('#rangeSituation').value;
  const hero = situation === 'bbDefense' ? 'BB' : situation === 'sbVsBb' ? 'SB' : $('#rangePosition').value;
  const villain = hero === 'BB' ? 'BTN' : 'BB';
  const bet = situation === 'facingOpen' ? 2.5 : situation === 'facing3bet' ? 9 : 0;
  const pot = situation === 'facing3bet' ? 12 : situation === 'facingOpen' ? 4 : 1.5;
  const stack = 100;
  return {street:'Preflop',hero,villain,heroStack:stack,villainStack:stack,stack,pot,bet,players:2,potType:situation === 'facing3bet' ? 'threeBet' : situation === 'firstIn' ? 'unopened' : situation === 'sbVsBb' ? 'unopened' : 'singleRaised',opponentStyle:'standard',gameType:'cash',icmPressure:'none',rake:0,ante:0,actions:[],customRange:[],hand:combo,board:[]};
}

function useSelectedRangeHand() {
  if (!selectedRangeHand) return;
  const state = rangeHandState(selectedRangeHand);
  if (!state) return toast('No combinations remain after blockers');
  setState(state);
  $$('.nav-item').find(nav => nav.dataset.view === 'solver').click();
  toast(`${selectedRangeHand} loaded in the decision lab`);
}

function compareSelectedAgainstRange() {
  if (!selectedRangeHand) return;
  const playable = allHandClasses().filter(label => currentRangeStrategy(label).play >= 20);
  const state = rangeHandState(selectedRangeHand);
  if (!state) return toast('No combinations remain after blockers');
  state.customRange = playable;
  setState(state);
  $$('.nav-item').find(nav => nav.dataset.view === 'solver').click();
  toast(`${playable.length} range classes loaded as the opponent range`);
}

function randomRangeExample() {
  const candidates = allHandClasses().filter(label => currentRangeStrategy(label).play >= 20);
  if (!candidates.length) return toast('No playable hands remain');
  showRangeHandDetail(candidates[Math.floor(Math.random() * candidates.length)]);
}

function updateRangeSituation() {
  if ($('#rangeSituation').value === 'bbDefense') $('#rangePosition').value = 'BB';
  if ($('#rangeSituation').value === 'sbVsBb') $('#rangePosition').value = 'SB';
  renderRange();
}

function updateEffectiveStack() {
  const effective = Math.min(+$(`#heroStack`).value || 0, +$(`#villainStack`).value || 0);
  $('#effectiveStack').textContent = effective.toFixed(effective % 1 ? 1 : 0);
}

function classToHand(label) {
  if (label.length === 2) return [label[0] + 's', label[1] + 'h'];
  return [label[0] + 's', label[1] + (label[2] === 's' ? 's' : 'h')];
}

function allHandClasses() {
  const classes = [];
  ranks.forEach((rowRank, row) => ranks.forEach((columnRank, column) => {
    classes.push(row === column ? rowRank + columnRank : row < column ? rowRank + columnRank + 's' : columnRank + rowRank + 'o');
  }));
  return classes;
}

function renderCustomRange() {
  $('#customRangeMatrix').innerHTML = allHandClasses().map(label => `<button type="button" class="range-cell range-toggle ${customRange.has(label) ? 'selected' : ''}" data-hand-class="${label}" aria-pressed="${customRange.has(label)}">${label}</button>`).join('');
}

function setRangePreset(preset) {
  if (preset === 'reset') customRange.clear();
  else {
    const threshold = {tight:8,standard:6,loose:4,all:0}[preset];
    customRange = new Set(allHandClasses().filter(label => E.chenScore(classToHand(label)) >= threshold));
  }
  renderCustomRange();
}

function updateCustomRangeSummary() {
  $('#customRangeSummary').textContent = customRange.size ? `${customRange.size} of 169 starting-hand classes selected` : 'Using the selected opponent-style preset';
}

function closeRangeEditor() {
  $('#rangeEditor').classList.add('hidden');
  $('#rangeEditorBtn').focus();
}

function parseHandHistory(text) {
  return window.HandHistoryParser.parse(text);
}

function importHandHistory() {
  try {
    const parsed = parseHandHistory($('#historyText').value);
    $$('#heroCards input').forEach((input, index) => input.value = displayCard(parsed.hand[index]));
    $('#street').value = parsed.street;
    $$('#boardCards input').forEach((input, index) => input.value = displayCard(parsed.board[index]));
    if (parsed.heroStack) $('#heroStack').value = parsed.heroStack;
    if (parsed.villainStack) $('#villainStack').value = parsed.villainStack;
    if (parsed.pot) $('#pot').value = parsed.pot;
    $('#bet').value = parsed.bet;
    actionHistory = parsed.actions;
    updateStreet(false);
    updateEffectiveStack();
    styleCards();
    $('#historyImporter').classList.add('hidden');
    toast(`Imported ${parsed.street.toLowerCase()} hand`);
  } catch (error) { $('#importMessage').textContent = error.message; }
}

function runComparison() {
  if (!lastResult) return;
  $('#comparisonPanel').classList.remove('hidden');
  $('#comparisonTable').innerHTML = '<p class="comparison-loading">Running six smaller simulations…</p>';
  setTimeout(() => {
    const base = lastResult.state;
    const cases = [
      ...['tight','standard','loose'].map(style => ({label:`${style[0].toUpperCase() + style.slice(1)} range`,state:{...base,opponentStyle:style,customRange:[]}})),
      ...[.33,.66,1].map(fraction => ({label:`Facing ${Math.round(fraction * 100)}% pot`,state:{...base,bet:+(base.pot * fraction).toFixed(1)}}))
    ];
    const rows = cases.map(item => ({label:item.label,result:makeRecommendation(item.state,700)}));
    $('#comparisonTable').innerHTML = `<div class="comparison-row comparison-head"><span>Scenario</span><span>Action</span><span>Equity</span><span>Call EV</span></div>${rows.map(row => `<div class="comparison-row"><span>${escapeHtml(row.label)}</span><strong>${escapeHtml(row.result.primary)}</strong><span>${row.result.equity}</span><span class="${row.result.callEvRaw > 0 ? 'positive-text' : row.result.callEvRaw < 0 ? 'negative-text' : ''}">${row.result.callEv}</span></div>`).join('')}`;
  }, 20);
}

function trainingProgress() {
  const empty = {correct:0,total:0,streak:0,best:0,points:0,evLoss:0,history:[],mistakes:[]};
  try {
    const progress = {...empty,...JSON.parse(localStorage.getItem('willieslabs-training') || '{}')};
    if (progress.scoringVersion !== 2) {
      progress.points = progress.history.reduce((total,item) => total + (item.correct ? 100 : -50),0);
      progress.scoringVersion = 2;
    }
    return progress;
  }
  catch { return empty; }
}

function saveTrainingProgress(progress) {
  progress.history = progress.history.slice(-250);
  progress.mistakes = progress.mistakes.slice(-80);
  localStorage.setItem('willieslabs-training',JSON.stringify(progress));
}

function createTrainingGame() {
  const startedAt = Date.now();
  return {startedAt,id:`game-${startedAt}-${Math.random().toString(16).slice(2)}`,total:0,correct:0,points:0,evLoss:0};
}

function loadActiveTrainingGame() {
  try {
    const saved = JSON.parse(localStorage.getItem('willieslabs-training-active') || 'null');
    return saved && saved.id ? saved : createTrainingGame();
  } catch { return createTrainingGame(); }
}

function saveActiveTrainingGame() {
  localStorage.setItem('willieslabs-training-active',JSON.stringify(trainingSession));
}

function trainingGames() {
  try { return JSON.parse(localStorage.getItem('willieslabs-training-games') || '[]'); }
  catch { return []; }
}

function archiveTrainingGame(status) {
  if (!trainingSession.total) return;
  const games = trainingGames();
  games.unshift({...trainingSession,status,endedAt:Date.now(),accuracy:Math.round(trainingSession.correct / trainingSession.total * 100)});
  localStorage.setItem('willieslabs-training-games',JSON.stringify(games.slice(0,50)));
}

function renderTrainingGames() {
  const games = trainingGames();
  $('#trainingGamesList').innerHTML = games.length ? games.map(game => `<article class="training-game-item"><div><strong>${escapeHtml(game.status || 'Completed')} game</strong><span>${new Date(game.endedAt || game.startedAt).toLocaleString()}</span></div><div><small>Score</small><b class="${game.points < 0 ? 'negative-text' : 'positive-text'}">${game.points > 0 ? '+' : ''}${game.points} pts</b></div><div><small>Correct</small><b>${game.correct} / ${game.total}</b></div><div><small>Accuracy</small><b>${game.accuracy ?? Math.round(game.correct / game.total * 100)}%</b></div></article>`).join('') : '<p class="training-games-empty">Your completed or restarted games will appear here.</p>';
}

function trainingAchievementStates(progress) {
  const games = trainingGames();
  const correctRiver = progress.history.filter(item => item.street === 'River' && item.correct).length;
  const correctMultiway = progress.history.filter(item => item.players >= 4 && item.correct).length;
  const correctSizes = progress.history.filter(item => item.sizingRequired && item.correct).length;
  return [
    {icon:'✓',name:'First Read',description:'Make one exact decision',unlocked:progress.correct >= 1},
    {icon:'⚡',name:'On a Heater',description:'Build a 3-hand streak',unlocked:progress.best >= 3},
    {icon:'R',name:'River Reader',description:'Solve five river spots',unlocked:correctRiver >= 5},
    {icon:'6',name:'Multiway Master',description:'Solve five 4+ player hands',unlocked:correctMultiway >= 5},
    {icon:'%',name:'Sizing Specialist',description:'Nail five exact bet sizes',unlocked:correctSizes >= 5},
    {icon:'★',name:'Perfect Game',description:'Finish 10 for 10',unlocked:games.some(game => game.total >= 10 && game.correct === game.total)}
  ];
}

function renderTrainingAchievements(progress) {
  $('#trainingAchievements').innerHTML = trainingAchievementStates(progress).map(achievement => `<div class="achievement-item ${achievement.unlocked ? 'unlocked' : ''}"><span>${achievement.unlocked ? achievement.icon : '·'}</span><div><strong>${escapeHtml(achievement.name)}</strong><small>${escapeHtml(achievement.description)}</small></div></div>`).join('');
}

function renderTrainingProgress() {
  const progress = trainingProgress();
  $('#trainingScore').textContent = `${progress.points} pts`;
  $('#trainingStreak').textContent = `Current streak: ${progress.streak} · Best: ${progress.best}`;
  $('#trainingAverageScore').textContent = progress.total ? Math.round(progress.points / progress.total) : 0;
  $('#trainingEvLoss').textContent = progress.evLoss.toFixed(1);
  $('#trainingAccuracy').textContent = progress.total ? `${Math.round(progress.correct / progress.total * 100)}%` : '0%';
  $('#trainingBest').textContent = progress.best;
  $('#mistakeCount').textContent = progress.mistakes.filter(mistake => mistake.due <= Date.now()).length;
  const dimension = 'category';
  const categories = {};
  progress.history.forEach(item => {
    const key = item[dimension] || 'Unknown';
    categories[key] ||= {correct:0,total:0};
    categories[key].total++;
    if (item.correct) categories[key].correct++;
  });
  $('#trainingBreakdown').innerHTML = Object.keys(categories).length ? Object.entries(categories).sort((a,b) => b[1].total - a[1].total).slice(0,8).map(([category,value]) => `<div><span>${escapeHtml(dimension === 'category' ? categoryLabel(category) : category)}</span><strong>${Math.round(value.correct / value.total * 100)}%</strong><i style="width:${value.correct / value.total * 100}%"></i></div>`).join('') : '<p>Answer a few hands to see your strengths and weaknesses.</p>';
  renderTrainingAchievements(progress);
  updateSessionGoal();
  renderTrainingGames();
}

function actionFamily(action) { return action.split(' ')[0].replace(/\d.*/, ''); }

function categoryLabel(category) {
  return {mixed:'Mixed practice',preflopOpen:'Preflop opening',facingOpen:'Facing an open',bbDefense:'Big-blind defense',threeBet:'3-bet pots',flopCbet:'Flop c-betting',draws:'Draws and pot odds',riverBluffCatch:'River bluff-catching',shortStack:'Short-stack tournament',range:'Range practice'}[category] || category;
}

function trainingCategoryForState(state) {
  if (state.gameType === 'tournament' && state.stack <= 25) return 'shortStack';
  if (state.street === 'River' && state.bet > 0) return 'riverBluffCatch';
  if (state.street !== 'Preflop' && state.bet > 0) return 'draws';
  if (state.street === 'Flop') return 'flopCbet';
  if (state.potType === 'threeBet') return 'threeBet';
  if (state.hero === 'BB' && state.bet > 0) return 'bbDefense';
  if (state.bet > 0) return 'facingOpen';
  return 'preflopOpen';
}

function difficultyMatches(result,difficulty) {
  const weight = result.actions[0][1];
  return difficulty === 'beginner' ? weight >= 70 : difficulty === 'advanced' ? weight <= 60 : weight > 55 && weight < 80;
}

function filteredTrainingTemplates() {
  return trainingTemplates;
}

function applyTrainingFilters(source) {
  const state = JSON.parse(JSON.stringify(source));
  state.opponentStyle = ['tight','standard','loose'][Math.floor(Math.random() * 3)];
  const blocked = new Set(state.board || []);
  const available = ranks.flatMap(rank => suits.map(suit => rank + suit)).filter(card => !blocked.has(card));
  const takeCard = () => available.splice(Math.floor(Math.random() * available.length),1)[0];
  state.hand = [takeCard(),takeCard()];
  return state;
}

function shuffled(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index],result[swap]] = [result[swap],result[index]];
  }
  return result;
}

function nextBalancedTrainingStreet() {
  if (!trainingStreetQueue.length) trainingStreetQueue = shuffled(['Preflop','Flop','Turn','River']);
  return trainingStreetQueue.shift();
}

function trainingActionContext(state) {
  const callers = Math.max(0,state.players - 2);
  if (state.street === 'Preflop') {
    if (state.potType === 'unopened') return {actions:[],summary:`The action folds to you in ${state.hero}.`};
    if (state.potType === 'threeBet') return {actions:[{street:'Preflop',actor:'hero',type:'raise',amount:2.5},{street:'Preflop',actor:'villain',type:'raise',amount:state.bet}],summary:`You opened to 2.5 BB. ${state.villain} reraised to ${state.bet} BB.`};
    return {actions:[{street:'Preflop',actor:'villain',type:'raise',amount:state.bet}],summary:`${state.villain} opened to ${state.bet} BB${callers ? ` and ${callers} player${callers === 1 ? '' : 's'} called` : ''}.`};
  }
  const preflop = state.potType === 'threeBet'
    ? [{street:'Preflop',actor:'villain',type:'raise',amount:9},{street:'Preflop',actor:'hero',type:'call',amount:9}]
    : [{street:'Preflop',actor:'villain',type:'raise',amount:2.5},{street:'Preflop',actor:'hero',type:'call',amount:2.5}];
  const current = state.bet > 0
    ? [{street:state.street,actor:'hero',type:'check',amount:0},{street:state.street,actor:'villain',type:'bet',amount:state.bet}]
    : [{street:state.street,actor:'villain',type:'check',amount:0}];
  const prefix = state.potType === 'threeBet' ? `${state.villain} built a 3-bet pot preflop.` : `${state.villain} raised preflop and you called.`;
  return {actions:[...preflop,...current],summary:`${prefix} ${state.bet > 0 ? `You checked and ${state.villain} bet ${state.bet} BB.` : `${state.villain} checked to you.`}`};
}

function applyTrainingConcept(state,category) {
  if (!category) return state;
  if (category === 'riverBluffCatch' && state.street === 'River') state.bet = +(state.pot * .66).toFixed(1);
  if (category === 'draws' && state.street !== 'Preflop') state.bet = +(state.pot * .5).toFixed(1);
  if (category === 'flopCbet' && state.street === 'Flop') state.bet = 0;
  if (category === 'threeBet') {
    state.potType = 'threeBet';
    if (state.street === 'Preflop') { state.pot = 12; state.bet = 9; }
  }
  if (category === 'shortStack') {
    state.stack = state.heroStack = state.villainStack = 20;
    state.gameType = 'tournament';
  }
  state.bet = Math.min(state.bet,state.stack);
  return state;
}

function randomTrainingState(street,concept=null) {
  const deck = shuffled(ranks.flatMap(rank => suits.map(suit => rank + suit)));
  const hand = [deck.pop(),deck.pop()];
  const boardCount = {Preflop:0,Flop:3,Turn:4,River:5}[street];
  const board = Array.from({length:boardCount},() => deck.pop());
  const players = 2 + Math.floor(Math.random() * 5);
  const activePositions = shuffled(['UTG','HJ','CO','BTN','SB','BB']).slice(0,players);
  const hero = activePositions[0];
  const villain = activePositions[1];
  const stack = [20,40,60,100,150][Math.floor(Math.random() * 5)];
  const opponentStyle = ['tight','standard','loose'][Math.floor(Math.random() * 3)];
  let pot;
  let bet;
  let potType;
  if (street === 'Preflop') {
    const situation = Math.floor(Math.random() * 3);
    pot = [1.5,4 + Math.max(0,players - 2) * 2.5,12 + Math.max(0,players - 2) * 3][situation];
    bet = [0,2.5,9][situation];
    potType = ['unopened','singleRaised','threeBet'][situation];
  } else {
    pot = +([5,8,12,18,25,36][Math.floor(Math.random() * 6)] * (1 + Math.max(0,players - 2) * .2)).toFixed(1);
    const fractions = [0,.33,.5,.66,1];
    bet = +(pot * fractions[Math.floor(Math.random() * fractions.length)]).toFixed(1);
    potType = ['singleRaised','threeBet'][Math.floor(Math.random() * 2)];
  }
  const state = applyTrainingConcept({street,hero,villain,activePositions,heroStack:stack,villainStack:stack,stack,pot,bet:Math.min(bet,stack),players,potType,opponentStyle,gameType:stack === 20 && Math.random() < .5 ? 'tournament' : 'cash',icmPressure:'none',rake:0,ante:0,actions:[],customRange:[],hand,board},concept);
  const context = trainingActionContext(state);
  state.actions = context.actions;
  state.actionSummary = context.summary;
  return state;
}

function generateHardRandomSpot(street,concept=null,attemptLimit=18) {
  let hardest = null;
  for (let attempt = 0; attempt < attemptLimit; attempt++) {
    const state = randomTrainingState(street,concept);
    const result = makeRecommendation(state,350);
    const gap = result.actions[0][1] - (result.actions[1]?.[1] || 0);
    if (!hardest || gap < hardest.gap || gap === hardest.gap && result.actions[0][1] < hardest.weight) hardest = {state,gap,weight:result.actions[0][1]};
    if (gap <= 10 && result.actions[0][1] <= 60) break;
  }
  return hardest.state;
}

function weakestTrainingStreet(progress) {
  const streets = {};
  progress.history.forEach(item => {
    streets[item.street] ||= {correct:0,total:0};
    streets[item.street].total++;
    if (item.correct) streets[item.street].correct++;
  });
  return Object.entries(streets).filter(([,value]) => value.total >= 2).sort((a,b) => a[1].correct / a[1].total - b[1].correct / b[1].total)[0]?.[0] || null;
}

function missedConceptForStreet(progress,street) {
  const mistake = [...progress.mistakes].reverse().find(item => item.state?.street === street);
  return mistake && Math.random() < .45 ? mistake.category : null;
}

function aggressiveAmount(state,result,family) {
  const suggested = parseFloat(result.sizing);
  if (Number.isFinite(suggested)) return suggested;
  if (family === 'Bet') return Math.min(state.stack,state.pot * .66);
  if (state.street === 'Preflop' && state.bet <= 0) return Math.min(state.stack,2.5);
  return Math.min(state.stack,Math.max(state.bet * 3,state.pot * .75));
}

function trainingAnswerChoices(state,result) {
  const choices = [];
  const expectedFamily = actionFamily(result.primary);
  let expectedChoice = expectedFamily;
  [...new Set(result.actions.map(action => actionFamily(action[0])))].forEach(family => {
    if (!['Bet','Raise'].includes(family)) {
      choices.push({key:family,label:family,family});
      return;
    }
    const target = aggressiveAmount(state,result,family);
    const candidates = family === 'Bet'
      ? [.33,.66,1].map(fraction => Math.min(state.stack,+(state.pot * fraction).toFixed(1)))
      : [target * .7,target,target * 1.4].map(amount => Math.min(state.stack,+amount.toFixed(1)));
    [...new Set(candidates)].sort((a,b) => a - b).forEach(amount => choices.push({key:`${family}:${amount}`,label:`${family} to ${amount} BB`,family,amount,target}));
    if (family === expectedFamily) expectedChoice = `${family}:${+target.toFixed(1)}`;
  });
  return {choices:shuffled(choices),expectedChoice};
}

function trainingActionScore(selected) {
  const base = E.trainingDecisionScore(trainingSpot.result.actions,selected.family,trainingSpot.state.pot);
  if (!selected.amount) return base;
  const sizingAccuracy = Math.max(50,Math.round(100 - Math.abs(Math.log(selected.amount / selected.target)) * 80));
  const score = Math.min(base.score,sizingAccuracy);
  const sizingLoss = (100 - sizingAccuracy) / 100 * Math.max(1,trainingSpot.state.pot) * .35;
  return {...base,score,evLoss:base.evLoss + sizingLoss,sizingAccuracy};
}

function trainingTechnique(state,result) {
  const primary = actionFamily(result.primary);
  if (state.street === 'River' && state.bet > 0) return 'River bluff-catching';
  if (state.bet > 0 && primary === 'Raise' && result.draw !== 'No immediate improvement' && result.draw !== '—') return 'Semi-bluff raising';
  if (state.bet > 0 && primary === 'Raise') return 'Value raising';
  if (state.bet === 0 && primary === 'Bet' && result.equityRaw < .7) return 'Thin value or protection';
  if (state.bet === 0 && primary === 'Bet') return 'Value betting';
  if (state.bet === 0 && primary === 'Check') return 'Pot control and equity realization';
  if (state.street === 'Preflop' && state.potType === 'threeBet') return 'Playing against a 3-bet';
  return 'Preflop range discipline';
}

function loadTrainingSpot(source,category=null,reviewId=null) {
  const normalized = {...source,stack:source.stack ?? Math.min(source.heroStack,source.villainStack),actions:source.actions || [],customRange:source.customRange || []};
  trainingSpot = {state:normalized,result:makeRecommendation(normalized,1200),answered:false,category:category || trainingCategoryForState(normalized),reviewId};
  const positionText = `${normalized.hero} · ${normalized.stack} BB`;
  const playerCount = Math.max(2,normalized.players || 2);
  const extraPositions = (normalized.activePositions || []).filter(position => ![normalized.hero,normalized.villain].includes(position)).slice(0,playerCount - 2);
  const extraSeats = extraPositions.map((position,index) => `<div class="table-extra-seat table-extra-seat-${index + 1}"><small>${escapeHtml(position)}</small><span>${normalized.stack} BB</span></div>`).join('');
  $('#trainingSpot').innerHTML = `<div class="table-seat villain-seat"><small>Opponent · ${escapeHtml(normalized.villain)}</small><strong>Range hidden</strong><span>${normalized.villainStack ?? normalized.stack} BB</span></div>${extraSeats}<div class="table-felt"><div class="table-action-history">${escapeHtml(normalized.actionSummary || 'Action reaches you.')}</div><div class="table-player-count">${playerCount} players in hand</div><div class="table-pot">Pot <strong>${normalized.pot}</strong></div><div class="table-board">${normalized.board.length ? normalized.board.map(card => `<b class="${['h','d'].includes(card[1]) ? 'red' : ''}">${displayCard(card)}</b>`).join('') : '<span>Preflop</span>'}</div><div class="table-action">${normalized.bet > 0 ? `Facing a ${normalized.bet} bet` : normalized.street === 'Preflop' ? 'Action is on you' : 'Checked to you'}</div></div><div class="table-seat hero-seat"><small>You · ${escapeHtml(positionText)}</small><div>${normalized.hand.map(card => `<b class="${['h','d'].includes(card[1]) ? 'red' : ''}">${displayCard(card)}</b>`).join('')}</div></div>`;
  const answerSet = trainingAnswerChoices(normalized,trainingSpot.result);
  trainingSpot.choices = answerSet.choices;
  trainingSpot.expectedChoice = answerSet.expectedChoice;
  trainingSpot.technique = trainingTechnique(normalized,trainingSpot.result);
  $('#trainingChoices').innerHTML = trainingSpot.choices.map((choice,index) => `<button type="button" data-training-choice="${index}">${escapeHtml(choice.label)}</button>`).join('');
  $('#trainingModeLabel').textContent = reviewId ? 'MISTAKE REVIEW' : categoryLabel(trainingSpot.category).toUpperCase();
  $('#trainingDifficultyBadge').textContent = `Hard · ${playerCount} players · balanced streets`;
  $('#trainingFeedback').classList.add('hidden');
  $('#trainingFeedback').innerHTML = '';
}

function newTrainingSpot() {
  const progress = trainingProgress();
  const due = progress.mistakes.filter(mistake => mistake.due <= Date.now());
  if (reviewMistakesMode && due.length) {
    const mistake = due.sort((a,b) => a.due - b.due)[0];
    loadTrainingSpot(mistake.state,mistake.category,mistake.id);
    return;
  }
  reviewMistakesMode = false;
  const street = nextBalancedTrainingStreet();
  const repeatedConcept = missedConceptForStreet(progress,street);
  const state = generateHardRandomSpot(street,repeatedConcept,weakestTrainingStreet(progress) === street ? 26 : 18);
  loadTrainingSpot(state,trainingCategoryForState(state));
}

function practiceSelectedRangeHand() {
  trainingRangeContext = allHandClasses().filter(label => currentRangeStrategy(label).play >= 20);
  if (!trainingRangeContext.length) return toast('This range has no playable hands');
  const label = trainingRangeContext[Math.floor(Math.random() * trainingRangeContext.length)];
  const state = rangeHandState(label);
  if (!state) return toast('No combinations remain after blockers');
  loadTrainingSpot(state,'range');
  $$('.nav-item').find(nav => nav.dataset.view === 'training').click();
}

function answerTraining(choice) {
  if (!trainingSpot || trainingSpot.answered) return;
  const selected = trainingSpot.choices[Number(choice)];
  if (!selected) return;
  trainingSpot.answered = true;
  const progress = trainingProgress();
  const correct = selected.key === trainingSpot.expectedChoice;
  const decisionScore = trainingActionScore(selected);
  const {bestWeight,score,evLoss} = decisionScore;
  const streakBonus = correct ? Math.min(50,progress.streak * 10) : 0;
  const awardedPoints = correct ? 100 + streakBonus : score >= 80 ? -10 : score >= 60 ? -25 : -50;
  progress.total++;
  progress.points += awardedPoints;
  progress.evLoss += evLoss;
  trainingSession.total++;
  trainingSession.points += awardedPoints;
  trainingSession.evLoss += evLoss;
  if (correct) { progress.correct++; progress.streak++; progress.best = Math.max(progress.best, progress.streak); }
  else progress.streak = 0;
  if (correct) trainingSession.correct++;
  const betRatio = trainingSpot.state.bet / Math.max(1,trainingSpot.state.pot);
  const betSize = trainingSpot.state.bet <= 0 ? 'No bet' : betRatio <= .4 ? 'Small bet' : betRatio <= .8 ? 'Medium bet' : 'Large bet';
  progress.history.push({at:new Date().toISOString(),date:new Date().toLocaleDateString(),session:trainingSession.id,category:trainingSpot.category,street:trainingSpot.state.street,position:trainingSpot.state.hero,players:trainingSpot.state.players,difficulty:'adaptive-hard',handType:trainingSpot.result.made,betSize,choice:selected.label,expected:trainingSpot.result.primary,sizingRequired:['Bet','Raise'].includes(actionFamily(trainingSpot.result.primary)),correct,score,points:awardedPoints,evLoss});
  const existingIndex = progress.mistakes.findIndex(mistake => mistake.id === trainingSpot.reviewId || mistake.key === JSON.stringify(trainingSpot.state));
  if (!correct) {
    const previous = existingIndex >= 0 ? progress.mistakes[existingIndex] : null;
    const mistake = {id:previous?.id || `${Date.now()}-${Math.random().toString(16).slice(2)}`,key:JSON.stringify(trainingSpot.state),state:trainingSpot.state,category:trainingSpot.category,attempts:(previous?.attempts || 0) + 1,interval:1,due:Date.now()};
    if (existingIndex >= 0) progress.mistakes[existingIndex] = mistake; else progress.mistakes.push(mistake);
  } else if (existingIndex >= 0) {
    const mistake = progress.mistakes[existingIndex];
    mistake.interval = Math.min(30,(mistake.interval || 1) * 2);
    mistake.due = Date.now() + mistake.interval * 86400000;
  }
  saveTrainingProgress(progress);
  saveActiveTrainingGame();
  const bestFamily = actionFamily(trainingSpot.result.primary);
  const bestAnswer = ['Bet','Raise'].includes(bestFamily) ? `${bestFamily} to ${aggressiveAmount(trainingSpot.state,trainingSpot.result,bestFamily)} BB` : trainingSpot.result.primary;
  const verdict = correct ? `Exact decision${streakBonus ? ` · ${streakBonus}-point streak bonus` : ''}` : score >= 80 ? `Close answer · best: ${bestAnswer}` : `Best answer: ${bestAnswer}`;
  const reviewHtml = `<div class="training-review-head"><div><strong class="${correct ? 'positive-text' : 'negative-text'}">${escapeHtml(verdict)}</strong><p>You chose ${escapeHtml(selected.label)} · ${awardedPoints > 0 ? '+' : ''}${awardedPoints} points · decision quality ${score}/100 · estimated EV loss ${evLoss.toFixed(1)}</p></div><span class="${correct ? 'positive-text' : 'negative-text'}">${awardedPoints > 0 ? '+' : ''}${awardedPoints}</span></div><div class="training-review-metrics"><div><small>Equity</small><strong>${trainingSpot.result.equity}</strong></div><div><small>Needed to call</small><strong>${trainingSpot.result.required}</strong></div><div><small>Call EV</small><strong>${trainingSpot.result.callEv}</strong></div><div><small>Opponent revealed</small><strong>${escapeHtml(trainingSpot.state.opponentStyle)}</strong></div></div><p class="review-explanation"><b>Concept:</b> ${escapeHtml(trainingSpot.technique)}</p><div class="training-review-actions">${trainingSpot.result.actions.map(([action,weight]) => `<div><span>${escapeHtml(action)}</span><i><b style="width:${weight}%"></b></i><strong>${weight}%</strong></div>`).join('')}</div><p>${escapeHtml(trainingSpot.result.text)}</p>${trainingSpot.result.actions.slice(1).map(([action,weight]) => `<p class="review-explanation"><b>${escapeHtml(action)}</b> has ${weight}% modeled weight, compared with ${bestWeight}% for ${escapeHtml(trainingSpot.result.primary)}.</p>`).join('')}${(trainingSpot.result.explanations || []).map(explanation => `<p class="review-explanation">${escapeHtml(explanation)}</p>`).join('')}<p class="model-note">Exact answers earn 100–150 with streak bonuses. Close mixed answers lose 10, moderate misses lose 25, and major mistakes lose 50.</p>`;
  $('#lastTrainingReview').innerHTML = reviewHtml;
  $('#lastTrainingReviewPanel').classList.remove('hidden');
  $('#lastTrainingReviewPanel').scrollTop = 0;
  const completedGame = trainingSession.total >= 10;
  if (completedGame) {
    archiveTrainingGame('Completed');
    trainingSession = createTrainingGame();
    saveActiveTrainingGame();
  }
  renderTrainingProgress();
  toast(completedGame ? `Game complete · ${progress.history.slice(-10).reduce((sum,item) => sum + item.points,0)} points` : `${correct ? 'Exact' : score >= 80 ? 'Close' : `Best: ${bestAnswer}`} · ${awardedPoints > 0 ? '+' : ''}${awardedPoints} points`);
  newTrainingSpot();
}

function updateSessionGoal() {
  let value = trainingSession.total / 10;
  const text = `${trainingSession.total} of 10 hands`;
  value = Math.max(0,Math.min(1,value));
  $('#sessionGoalText').textContent = value >= 1 ? `Goal complete · ${text}` : text;
  $('#sessionGoalPercent').textContent = `${Math.round(value * 100)}%`;
  $('#sessionGoalBar').style.width = `${value * 100}%`;
}

async function runBenchmarks() {
  $('#benchmarkResults').textContent = 'Running reference checks…';
  try {
    const response = await fetch('reference-spots.json');
    const spots = await response.json();
    const results = spots.map(spot => {
      const result = makeRecommendation(spot.state,900);
      const passed = result.equityRaw >= spot.equity[0] && result.equityRaw <= spot.equity[1] && spot.actions.includes(actionFamily(result.primary));
      return {...spot,result,passed};
    });
    $('#benchmarkResults').innerHTML = `<strong>${results.filter(result => result.passed).length} / ${results.length} checks passed</strong>${results.map(result => `<div class="benchmark-row ${result.passed ? 'pass' : 'fail'}"><span>${result.passed ? '✓' : '×'}</span><div><b>${escapeHtml(result.name)}</b><small>${result.result.primary} · equity ${result.result.equity} · expected ${Math.round(result.equity[0] * 100)}–${Math.round(result.equity[1] * 100)}%</small><small>Basis: ${escapeHtml(result.source)}</small></div></div>`).join('')}`;
  } catch (error) { $('#benchmarkResults').textContent = `Benchmark failed: ${error.message}`; }
}

$('#analyzeBtn').onclick = () => {
  const state = getState();
  const error = validate(state);
  $('#validation').textContent = error;
  if (error) return;
  $('#analyzeBtn').disabled = true;
  $('#analyzeBtn span:first-child').textContent = 'Running range simulation…';
  setTimeout(() => {
    try { renderResult(makeRecommendation(state), state); }
    catch (error) { $('#validation').textContent = `Analysis failed: ${error.message}`; }
    $('#analyzeBtn').disabled = false;
    $('#analyzeBtn span:first-child').textContent = 'Tell me the best move';
  }, 20);
};

$$('#streetTabs button').forEach(button => button.onclick = () => { $('#street').value = button.dataset.street; updateStreet(); });
$$('.card-inputs input').forEach(input => {
  input.addEventListener('click', () => openCardPicker(input));
  input.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openCardPicker(input); } });
});
$$('.nav-item').forEach(button => button.onclick = () => {
  $$('.nav-item').forEach(item => item.classList.remove('active'));
  button.classList.add('active');
  $$('.view').forEach(view => view.classList.remove('active'));
  $(`#${button.dataset.view}View`).classList.add('active');
});

$('#resetBtn').onclick = reset;
$('#randomBtn').onclick = () => setPreset(Object.keys(presets)[Math.floor(Math.random() * Object.keys(presets).length)]);
$('#rangePosition').onchange = renderRange;
$('#rangeSituation').onchange = updateRangeSituation;
$('#rangeCompareToggle').onchange = () => { $('#rangeCompareControls').classList.toggle('hidden',!$('#rangeCompareToggle').checked); renderRange(); };
$('#comparePosition').onchange = renderRange;
$('#compareSituation').onchange = renderRange;
$('#rangeMatrix').onclick = event => { const cell = event.target.closest('[data-hand-class]'); if (cell) showRangeHandDetail(cell.dataset.handClass); };
$('#closeRangeDetail').onclick = () => { selectedRangeHand = null; $('#rangeHandDetail').classList.add('hidden'); };
$('#rangeZoomOut').onclick = () => { rangeZoomLevel = Math.max(0,rangeZoomLevel - 1); renderRange(); };
$('#rangeZoomIn').onclick = () => { rangeZoomLevel = Math.min(2,rangeZoomLevel + 1); renderRange(); };
$('#useRangeHand').onclick = useSelectedRangeHand;
$('#practiceRangeHand').onclick = practiceSelectedRangeHand;
$('#compareRangeOpponent').onclick = compareSelectedAgainstRange;
$('#randomRangeHand').onclick = randomRangeExample;
$('#gameType').onchange = updateGameType;
$('#heroStack').oninput = updateEffectiveStack;
$('#villainStack').oninput = updateEffectiveStack;
$('#importHistoryBtn').onclick = () => { $('#importMessage').textContent = ''; $('#historyImporter').classList.remove('hidden'); $('#historyText').focus(); };
$('#closeHistoryImporter').onclick = () => $('#historyImporter').classList.add('hidden');
$('#parseHistoryBtn').onclick = importHandHistory;
$('#rangeEditorBtn').onclick = () => { renderCustomRange(); $('#rangeEditor').classList.remove('hidden'); $('#closeRangeEditor').focus(); };
$('#closeRangeEditor').onclick = closeRangeEditor;
$('#saveRangeBtn').onclick = () => { updateCustomRangeSummary(); closeRangeEditor(); };
$('#customRangeMatrix').onclick = event => {
  const cell = event.target.closest('[data-hand-class]');
  if (!cell) return;
  customRange.has(cell.dataset.handClass) ? customRange.delete(cell.dataset.handClass) : customRange.add(cell.dataset.handClass);
  cell.classList.toggle('selected', customRange.has(cell.dataset.handClass));
  cell.setAttribute('aria-pressed', customRange.has(cell.dataset.handClass));
};
$$('[data-range-preset]').forEach(button => button.onclick = () => setRangePreset(button.dataset.rangePreset));
$('#compareBtn').onclick = runComparison;
$('#closeComparison').onclick = () => $('#comparisonPanel').classList.add('hidden');
$('#newTrainingSpot').onclick = newTrainingSpot;
$('#trainingChoices').onclick = event => { const button = event.target.closest('[data-training-choice]'); if (button) answerTraining(button.dataset.trainingChoice); };
$('#reviewMistakes').onclick = () => {
  if (!trainingProgress().mistakes.some(mistake => mistake.due <= Date.now())) return toast('No mistakes are due for review');
  reviewMistakesMode = true;
  trainingRangeContext = null;
  newTrainingSpot();
};
$('#resetTraining').onclick = () => {
  archiveTrainingGame('Restarted');
  localStorage.removeItem('willieslabs-training');
  trainingSession = createTrainingGame();
  saveActiveTrainingGame();
  trainingStreetQueue = [];
  reviewMistakesMode = false;
  renderTrainingProgress();
  $('#lastTrainingReview').innerHTML = '';
  $('#lastTrainingReviewPanel').classList.add('hidden');
  newTrainingSpot();
  toast('Game and progress restarted');
};
$('#clearTrainingGames').onclick = () => { localStorage.removeItem('willieslabs-training-games'); renderTrainingGames(); toast('Past games cleared'); };
$('#closeLastTrainingReview').onclick = () => $('#lastTrainingReviewPanel').classList.add('hidden');
$('#runBenchmarks').onclick = runBenchmarks;
$('#clearHistory').onclick = () => { localStorage.removeItem('willieslabs-history'); renderHistory(); };
$('#pickerGrid').onclick = event => { const button = event.target.closest('.picker-card'); if (button && !button.disabled) chooseCard(button.dataset.card); };
$('#closePicker').onclick = closeCardPicker;
$('#clearCard').onclick = () => { if (activeCardInput) { activeCardInput.value = ''; styleCards(); closeCardPicker(); } };
$('#cardPicker').onclick = event => { if (event.target === $('#cardPicker')) closeCardPicker(); };
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#lastTrainingReviewPanel').classList.contains('hidden')) $('#lastTrainingReviewPanel').classList.add('hidden');
  if (event.key === 'Escape' && !$('#cardPicker').classList.contains('hidden')) closeCardPicker();
  if (event.key === 'Escape' && !$('#rangeEditor').classList.contains('hidden')) closeRangeEditor();
  if (event.key === 'Escape' && !$('#historyImporter').classList.contains('hidden')) $('#historyImporter').classList.add('hidden');
  if (event.key === 'Escape' && !$('#savedSpotDetails').classList.contains('hidden')) closeSavedSpot();
  if (event.key === 'Tab' && !$('#cardPicker').classList.contains('hidden')) {
    const focusable = $$('#cardPicker button:not(:disabled)');
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
});

$('#shareBtn').onclick = () => lastResult ? copyText(resultSummary(lastResult)) : toast('Run an analysis first');
$('#historyList').onclick = event => {
  const button = event.target.closest('[data-history-action]');
  const item = event.target.closest('.history-item');
  if (!item) return;
  const history = historyRecords();
  const index = history.findIndex(record => record.id === item.dataset.id);
  if (index < 0) return;
  const record = history[index];
  if (!button) { showSavedSpot(record); return; }
  if (button.dataset.historyAction === 'review') showSavedSpot(record);
  else if (button.dataset.historyAction === 'replay') {
    setState(record.state);
    renderResult(record.result, record.state, false);
    $$('.nav-item').find(nav => nav.dataset.view === 'solver').click();
  } else if (button.dataset.historyAction === 'duplicate') {
    history.unshift({...record,id:`${Date.now()}-${Math.random().toString(16).slice(2)}`,name:`Copy of ${historyTitle(record)}`,createdAt:new Date().toISOString()});
    localStorage.setItem('willieslabs-history', JSON.stringify(history.slice(0, 30)));
    renderHistory();
  } else if (button.dataset.historyAction === 'rename') {
    const name = prompt('Name this spot:', record.name || historyTitle(record));
    if (name !== null) { record.name = name.trim(); localStorage.setItem('willieslabs-history', JSON.stringify(history)); renderHistory(); }
  } else if (button.dataset.historyAction === 'note') {
    const note = prompt('Add a note:', record.note || '');
    if (note === null) return;
    const tags = prompt('Add comma-separated tags:', record.tags || '');
    if (tags === null) return;
    record.note = note.trim();
    record.tags = tags.trim();
    localStorage.setItem('willieslabs-history', JSON.stringify(history));
    renderHistory();
  } else if (button.dataset.historyAction === 'copy') copyText(resultSummary(record));
  else if (button.dataset.historyAction === 'delete') { history.splice(index, 1); localStorage.setItem('willieslabs-history', JSON.stringify(history)); renderHistory(); }
};
$('#historyList').onkeydown = event => {
  if (!['Enter',' '].includes(event.key) || event.target.closest('button')) return;
  const item = event.target.closest('.history-item');
  if (!item) return;
  event.preventDefault();
  const record = historyRecords().find(entry => entry.id === item.dataset.id);
  if (record) showSavedSpot(record);
};
$('#closeSavedSpot').onclick = closeSavedSpot;
$('#savedSpotDetails').onclick = event => { if (event.target === $('#savedSpotDetails')) closeSavedSpot(); };
$('#replaySavedSpot').onclick = () => {
  if (!openSavedSpot) return;
  const record = openSavedSpot;
  closeSavedSpot();
  setState(record.state);
  renderResult(record.result, record.state, false);
  $$('.nav-item').find(nav => nav.dataset.view === 'solver').click();
};

renderRange();
renderHistory();
updateStreet();
updateGameType();
updateEffectiveStack();
updateCustomRangeSummary();
renderTrainingProgress();
newTrainingSpot();
styleCards();
setInterval(updateSessionGoal,30000);
})();
