(function () {
  const parser = typeof HandHistoryParser !== 'undefined' ? HandHistoryParser : require('../hand-history.js');
  let passed = 0;
  function assert(condition, message) { if (!condition) throw new Error(message); passed++; }

  const sample = `PokerStars Hand #1
Seat 1: Hero ($100 in chips)
Seat 2: Villain ($100 in chips)
Dealt to Hero [As Kh]
Hero: raises $2 to $3
Villain: calls $3
*** FLOP *** [Qs Jd 7c]
Hero: checks
Villain: bets $4
Hero: calls $4
*** TURN *** [Qs Jd 7c] [2h]
Hero: checks
Villain: checks
*** RIVER *** [Qs Jd 7c 2h] [Tc]
Hero: bets $12
Villain: calls $12
Total pot $39`;

  const result = parser.parse(sample);
  assert(result.heroName === 'Hero', 'hero name');
  assert(result.hand.join(' ') === 'As Kh', 'hole cards');
  assert(result.board.join(' ') === 'Qs Jd 7c 2h Tc', 'five-card board');
  assert(result.street === 'River', 'river street');
  assert(result.heroStack === 100 && result.villainStack === 100, 'seat stacks');
  assert(result.actions.length === 9, 'ordered action count');
  assert(result.actions[0].type === 'raise' && result.actions[0].amount === 3, 'raise-to amount');
  assert(result.actions[3].actor === 'villain' && result.actions[3].amount === 4, 'opponent flop bet');

  let invalid = false;
  try { parser.parse('not a hand history'); } catch { invalid = true; }
  assert(invalid, 'invalid histories are rejected');

  const message = `${passed} hand-history tests passed`;
  if (typeof module === 'object' && module.exports && typeof console !== 'undefined') console.log(message);
  return message;
})();
