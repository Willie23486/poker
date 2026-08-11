(function (root, factory) {
  const parser = factory();
  if (typeof module === 'object' && module.exports) module.exports = parser;
  root.HandHistoryParser = parser;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const rankSet = new Set('AKQJT98765432');
  const suitMap = {s:'s',h:'h',d:'d',c:'c','♠':'s','♥':'h','♦':'d','♣':'c'};

  function normalizeCard(raw) {
    const value = String(raw || '').trim().replace('10','T');
    const rank = value[0]?.toUpperCase();
    const suit = suitMap[value[1]?.toLowerCase()] || suitMap[value[1]];
    return rankSet.has(rank) && suit ? rank + suit : null;
  }

  function parse(text) {
    const heroMatch = text.match(/Dealt to\s+(.+?)\s+\[([^\]]+)\]/i);
    if (!heroMatch) throw new Error('Could not find a “Dealt to … [cards]” line.');
    const heroName = heroMatch[1].trim();
    const hand = heroMatch[2].trim().split(/\s+/).map(normalizeCard).filter(Boolean);
    if (hand.length !== 2) throw new Error('Could not read both hole cards.');

    const board = [];
    const flop = text.match(/\*\*\* FLOP \*\*\*\s*\[([^\]]+)\]/i);
    if (flop) board.push(...flop[1].trim().split(/\s+/).map(normalizeCard).filter(Boolean));
    const turn = text.match(/\*\*\* TURN \*\*\*[^\n]*\]\s*\[([^\]]+)\]/i);
    if (turn) board.push(normalizeCard(turn[1].trim()));
    const river = text.match(/\*\*\* RIVER \*\*\*[^\n]*\]\s*\[([^\]]+)\]/i);
    if (river) board.push(normalizeCard(river[1].trim()));
    const boardLine = text.match(/Board\s+\[([^\]]+)\]/i);
    if (!board.length && boardLine) board.push(...boardLine[1].trim().split(/\s+/).map(normalizeCard).filter(Boolean));
    const cleanBoard = board.filter(Boolean);
    const street = cleanBoard.length >= 5 ? 'River' : cleanBoard.length === 4 ? 'Turn' : cleanBoard.length === 3 ? 'Flop' : 'Preflop';

    const actions = [];
    let currentStreet = 'Preflop';
    text.split(/\r?\n/).forEach(line => {
      const marker = line.match(/\*\*\* (FLOP|TURN|RIVER)/i);
      if (marker) currentStreet = marker[1][0].toUpperCase() + marker[1].slice(1).toLowerCase();
      const match = line.match(/^([^:]+):\s+(checks|bets|calls|raises|folds)/i);
      if (!match) return;
      const type = {checks:'check',bets:'bet',calls:'call',raises:'raise',folds:'fold'}[match[2].toLowerCase()];
      const amounts = [...line.matchAll(/(?:\$|€|£)([\d.]+)/g)].map(amount => +amount[1]);
      actions.push({street:currentStreet,actor:match[1].trim() === heroName ? 'hero' : 'villain',type,amount:amounts.at(-1) || 0});
    });

    const seats = [...text.matchAll(/^Seat \d+:\s+(.+?)\s+\((?:\$|€|£)?([\d.]+) in chips\)/gim)];
    const heroSeat = seats.find(match => match[1].trim() === heroName);
    const villainSeat = seats.find(match => match[1].trim() !== heroName);
    const totalPot = text.match(/Total pot\s+(?:\$|€|£)?([\d.]+)/i);
    const lastBet = [...actions].reverse().find(action => action.street === street && action.actor === 'villain' && ['bet','raise'].includes(action.type));
    const bet = lastBet?.amount || 0;
    const total = totalPot ? +totalPot[1] : null;
    const pot = total ? Math.max(.5, total - bet * 2) : null;
    return {heroName,hand,board:cleanBoard,street,actions,heroStack:heroSeat ? +heroSeat[2] : null,villainStack:villainSeat ? +villainSeat[2] : null,pot,bet};
  }

  return {normalizeCard,parse};
});
