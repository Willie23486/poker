(function () {
  const engine = typeof PokerEngine !== 'undefined' ? PokerEngine : require('../poker-engine.js');
  let passed = 0;

  function assert(condition, message) {
    if (!condition) throw new Error(message);
    passed++;
  }

  function equal(actual, expected, message) {
    assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }

  equal(engine.describe(['As','Ks','Qs','Js','Ts']).name, 'Straight flush', 'royal flush');
  equal(engine.describe(['As','2d','3c','4h','5s']).score, [4,5], 'wheel straight');
  equal(engine.describe(['9s','9h','9d','9c','As']).name, 'Four of a kind', 'four of a kind');
  equal(engine.describe(['Ks','Kh','Kd','2c','2s']).name, 'Full house', 'full house');
  equal(engine.describe(['Ks','2d','7c','9h','3s']).name, 'High card', 'king high classification');
  equal(engine.handClass(['2d','Ks']), 'K2o', 'high card ordering');
  equal(engine.handClass(['As','Qs']), 'AQs', 'suited hand class');
  assert(engine.compareScores(engine.evaluate(['As','Ah','7c','6d','2s']), engine.evaluate(['Ks','Kh','7c','6d','2s'])) > 0, 'aces beat kings');
  assert(Math.abs(engine.potOdds(5, 5) - 1/3) < .0001, 'pot odds use pot before the current bet');
  assert(Math.abs(engine.callEV(.4, 5, 5, 0) - 1) < .0001, 'positive call EV');
  equal(engine.positionEdge('CO','BB'), 1, 'cutoff is in position against big blind');
  equal(engine.positionEdge('UTG','CO'), -1, 'UTG is out of position against cutoff');
  equal(engine.positionEdge('BB','BTN'), -1, 'big blind is out of position against button');
  ['UTG','UTG+1','UTG+2','UTG+3','LJ','HJ','CO','BTN','SB'].forEach(position => {
    equal(engine.openingFrequency(['As','Ah'],position), 100, `aces always open from ${position}`);
    equal(engine.openingFrequency(['7s','2h'],position), 0, `seven-deuce folds first in from ${position}`);
  });
  let duplicateError = false;
  try { engine.simulateEquity({hand:['As','As'],board:[],iterations:1}); }
  catch { duplicateError = true; }
  assert(duplicateError, 'duplicate cards are rejected');
  const equity = engine.simulateEquity({hand:['As','Ah'],board:[],opponents:1,style:'random',potType:'limped',iterations:700,seed:'test'});
  assert(equity > .77 && equity < .91, `aces equity is plausible (${equity})`);
  const sixPlayerEquity = engine.simulateEquity({hand:['As','Ah'],board:[],opponents:5,style:'random',potType:'limped',iterations:700,seed:'six-player'});
  assert(sixPlayerEquity < equity, `six-player simulation accounts for all five opponents (${sixPlayerEquity})`);
  const custom = engine.simulateDetails({hand:['As','Ah'],board:[],opponents:1,allowedClasses:['72o'],iterations:250,seed:'custom'});
  assert(custom.equity > .78, `exact custom range is honored (${custom.equity})`);
  assert(custom.iterations === 250 && custom.wins + custom.ties + custom.losses > .99, 'detailed simulation reports outcomes');
  const boardTie = engine.simulateDetails({hand:['2c','3d'],board:['As','Ks','Qs','Js','Ts'],opponents:1,style:'random',iterations:50,seed:'tie'});
  assert(boardTie.ties === 1 && boardTie.equity === .5, 'board-only royal flush splits the pot');
  ['firstIn','facingOpen','facing3bet','bbDefense','sbVsBb'].forEach(situation => {
    const strategy = engine.rangeStrategy(['As','Ks'],{position:'BTN',situation,stackBb:100,gameType:'cash'});
    assert(strategy.raise + strategy.call + strategy.fold === 100, `${situation} frequencies total 100`);
  });
  assert(engine.rangeStrategy(['As','Ah'],{position:'UTG',situation:'firstIn'}).raise > engine.rangeStrategy(['7s','2h'],{position:'UTG',situation:'firstIn'}).raise, 'premium hands open more often');
  assert(engine.rangeStrategy(['As','Ks'],{position:'BTN',situation:'firstIn'}).call === 0, 'first-in model does not limp');
  assert(engine.availableComboCount('AA') === 6 && engine.availableComboCount('AKs') === 4 && engine.availableComboCount('AKo') === 12, 'starting-hand combination counts');
  assert(engine.availableComboCount('AA',['As']) === 3 && engine.availableComboCount('AKs',['As']) === 3, 'dead cards remove blocked combinations');
  const bestDecision = engine.trainingDecisionScore([['Raise',70],['Call',25],['Fold',5]],'Raise',10);
  assert(bestDecision.score === 100 && bestDecision.evLoss === 0, 'best training decision receives full credit');
  const closeDecision = engine.trainingDecisionScore([['Raise',55],['Call',45]],'Call',10);
  assert(closeDecision.score > 80 && closeDecision.evLoss === 1, 'close alternatives receive partial credit by model regret');
  const badDecision = engine.trainingDecisionScore([['Raise',90],['Fold',10]],'Fold',10);
  assert(badDecision.score === 0 && badDecision.evLoss === 8, 'large mistakes receive larger estimated EV loss');

  const message = `${passed} poker-engine tests passed`;
  if (typeof module === 'object' && module.exports && typeof console !== 'undefined') console.log(message);
  return message;
})();
