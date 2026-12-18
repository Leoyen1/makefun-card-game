// Lanternfall — Duel of the Night Market.
// A complete card battler: build a board of market spirits, trade blows
// with an AI rival across three gates, and keep your lantern lit.
// State lives in one object; render() redraws the table from it after
// every action, so mouse, keyboard and the AI all share one code path.

import { CARDS, PLAYER_DECK, RIVALS, KEYWORD_LABEL } from './cards.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const LANES = 4;
const MAX_ENERGY = 6;
const HAND_LIMIT = 7;

// Seeded RNG so screenshot staging (?seed=) is reproducible; normal play
// seeds from the clock.
const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed')) || (Date.now() % 2147483647);
function rand() {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
}
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

let uid = 1;
function makeCard(id) {
  const def = CARDS[id];
  return {
    uid: uid++, id, def,
    atk: def.atk ?? 0, hp: def.hp ?? 0, maxHp: def.hp ?? 0,
    keywords: new Set(def.keywords ?? []),
    ready: false, justPlayed: false,
  };
}

const G = {
  phase: 'title', // title | player | rival | over
  gate: 0,
  round: 1,
  score: 0,
  beaten: [false, false, false],
  player: null,
  rival: null,
  selectedHand: -1,     // index into player hand, or -1
  selectedAttacker: -1, // lane index, or -1
  keyboardTarget: 0,    // highlighted target among current choices
  busy: false,
  stats: { played: 0, slain: 0, damage: 0 },
  log: [],
};

function makeSide(name, hp, deckIds) {
  return {
    name, hp, maxHp: hp,
    deck: shuffle(deckIds), hand: [], board: Array(LANES).fill(null),
    energy: 0, maxEnergy: 0, fatigue: 0,
  };
}

function log(msg) {
  G.log.push(msg);
  if (G.log.length > 14) G.log.shift();
  $('log').innerHTML = G.log.map((m) => `<div>${m}</div>`).join('');
}

function floater(anchorEl, text, cls) {
  if (!anchorEl) return;
  const r = anchorEl.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `floater ${cls}`;
  el.textContent = text;
  el.style.left = `${r.left + r.width / 2 - 14}px`;
  el.style.top = `${r.top + 6}px`;
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

function creatureEl(sideKey, lane) {
  return document.querySelector(`#${sideKey}-lane [data-lane="${lane}"]`);
}

// ---------------- core rules ----------------

function draw(side, sideKey, count = 1) {
  for (let i = 0; i < count; i++) {
    if (side.deck.length === 0) {
      side.fatigue += 1;
      side.hp -= side.fatigue;
      log(`${side.name}'s deck is empty — fatigue burns ${side.fatigue} light.`);
      floater($(sideKey === 'player' ? 'player-strip' : 'rival-strip'), `-${side.fatigue}`, 'dmg');
      continue;
    }
    const card = makeCard(side.deck.pop());
    if (side.hand.length >= HAND_LIMIT) {
      log(`${side.name}'s hand is full; ${card.def.name} drifts away.`);
    } else {
      side.hand.push(card);
      if (sideKey === 'player') sfx.draw();
    }
  }
}

function startTurn(side, sideKey) {
  side.maxEnergy = Math.min(MAX_ENERGY, side.maxEnergy + 1);
  side.energy = side.maxEnergy;
  for (const c of side.board) if (c) { c.ready = true; c.justPlayed = false; }
  draw(side, sideKey, 1);
}

function guardsOf(side) {
  return side.board.map((c, i) => (c && c.keywords.has('guard') ? i : -1)).filter((i) => i >= 0);
}

function damageCreature(ownerKey, lane, amount, sourceName) {
  const side = G[ownerKey];
  const c = side.board[lane];
  if (!c || amount <= 0) return;
  c.hp -= amount;
  floater(creatureEl(ownerKey, lane), `-${amount}`, 'dmg');
  const el = creatureEl(ownerKey, lane);
  if (el) el.classList.add('hit');
  log(`${sourceName} hits ${c.def.name} for ${amount}.`);
  if (c.hp <= 0) {
    if (el) el.classList.add('dying');
    side.board[lane] = null;
    if (ownerKey === 'rival') { G.stats.slain += 1; G.score += 25; }
    log(`${c.def.name} is snuffed out.`);
    sfx.death();
  } else {
    sfx.hurt();
  }
}

function damageHero(sideKey, amount, sourceName) {
  const side = G[sideKey];
  side.hp -= amount;
  floater($(sideKey === 'player' ? 'player-strip' : 'rival-strip'), `-${amount}`, 'dmg');
  const portrait = sideKey === 'player' ? null : $('rival-portrait');
  if (portrait) { portrait.classList.remove('shake'); void portrait.offsetWidth; portrait.classList.add('shake'); }
  log(`${sourceName} strikes ${side.name} for ${amount}.`);
  if (sideKey === 'rival') { G.stats.damage += amount; G.score += amount * 4; }
  sfx.hurt();
}

function healHero(sideKey, amount) {
  const side = G[sideKey];
  const healed = Math.min(amount, side.maxHp - side.hp);
  side.hp += healed;
  if (healed > 0) {
    floater($(sideKey === 'player' ? 'player-strip' : 'rival-strip'), `+${healed}`, 'heal');
    log(`${side.name} restores ${healed} light.`);
    sfx.heal();
  }
  return healed;
}

function checkEnd() {
  if (G.phase === 'over') return true;
  if (G.rival.hp <= 0) { endDuel(true); return true; }
  if (G.player.hp <= 0) { endDuel(false); return true; }
  return false;
}

// Resolve a card's arrival / spell effect. target: {kind:'creature',side,lane}
// | {kind:'hero',side} | null.
function resolveEffect(sideKey, card, target) {
  const foeKey = sideKey === 'player' ? 'rival' : 'player';
  const side = G[sideKey];
  const foe = G[foeKey];
  const fx = card.def.onPlay;
  if (!fx) return;
  switch (fx.type) {
    case 'spark_random': {
      const lanes = foe.board.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
      if (lanes.length) damageCreature(foeKey, lanes[Math.floor(rand() * lanes.length)], fx.amount, card.def.name);
      else damageHero(foeKey, fx.amount, card.def.name);
      break;
    }
    case 'spark_all':
    case 'damage_all_enemy':
      foe.board.forEach((c, i) => { if (c) damageCreature(foeKey, i, fx.amount, card.def.name); });
      break;
    case 'summon': {
      const lane = side.board.findIndex((c) => !c);
      if (lane >= 0) {
        const token = makeCard(fx.card);
        token.ready = token.keywords.has('swift');
        token.justPlayed = !token.ready;
        side.board[lane] = token;
        log(`A ${token.def.name} bows onto the table.`);
      }
      break;
    }
    case 'rally':
      side.board.forEach((c) => {
        if (c && c.uid !== card.uid) { c.atk += fx.amount; }
      });
      log(`${card.def.name}'s drumbeat rallies the line (+${fx.amount} attack).`);
      break;
    case 'heal_hero':
      healHero(sideKey, fx.amount);
      break;
    case 'heal_draw':
      healHero(sideKey, fx.amount);
      draw(side, sideKey, 1);
      break;
    case 'draw':
      draw(side, sideKey, fx.amount);
      break;
    case 'buff': {
      const c = target ? side.board[target.lane] : null;
      if (c) {
        c.atk += fx.atk; c.hp += fx.hp; c.maxHp += fx.hp;
        floater(creatureEl(sideKey, target.lane), `+${fx.atk}/+${fx.hp}`, 'buff');
        log(`${c.def.name} is tied with golden thread (+${fx.atk}/+${fx.hp}).`);
      }
      draw(side, sideKey, 1);
      break;
    }
    case 'damage':
      if (target.kind === 'hero') damageHero(target.side, fx.amount, card.def.name);
      else damageCreature(target.side, target.lane, fx.amount, card.def.name);
      break;
    default:
      break;
  }
}

// Play hand card `handIdx` for sideKey. lane for creatures, target for spells.
function playCard(sideKey, handIdx, lane = -1, target = null) {
  const side = G[sideKey];
  const card = side.hand[handIdx];
  if (!card || card.def.cost > side.energy) return false;
  if (card.def.kind === 'creature' && (lane < 0 || side.board[lane])) return false;
  side.energy -= card.def.cost;
  side.hand.splice(handIdx, 1);
  if (sideKey === 'player') { G.stats.played += 1; G.score += 5; }
  if (card.def.kind === 'creature') {
    card.ready = card.keywords.has('swift');
    card.justPlayed = !card.ready;
    side.board[lane] = card;
    log(`${side.name} plays ${card.def.name} (${card.atk}/${card.hp}).`);
    sfx.play();
    resolveEffect(sideKey, card, target);
  } else {
    log(`${side.name} casts ${card.def.name}.`);
    sfx.spell();
    resolveEffect(sideKey, card, target);
  }
  render();
  checkEnd();
  return true;
}

function attack(sideKey, lane, target) {
  const foeKey = sideKey === 'player' ? 'rival' : 'player';
  const attacker = G[sideKey].board[lane];
  if (!attacker || !attacker.ready) return false;
  attacker.ready = false;
  const el = creatureEl(sideKey, lane);
  if (el) el.classList.add(sideKey === 'player' ? 'lunge-up' : 'lunge-down');
  sfx.attack();
  const dealt = attacker.atk;
  if (target.kind === 'hero') {
    damageHero(foeKey, dealt, attacker.def.name);
  } else {
    const defender = G[foeKey].board[target.lane];
    const back = defender ? defender.atk : 0;
    damageCreature(foeKey, target.lane, dealt, attacker.def.name);
    if (back > 0 && G[sideKey].board[lane]) {
      damageCreature(sideKey, lane, back, defender ? defender.def.name : 'retaliation');
    }
  }
  if (attacker.keywords.has('drain') && dealt > 0) healHero(sideKey, dealt);
  setTimeout(render, 240);
  render();
  checkEnd();
  return true;
}

// ---------------- rival AI ----------------
// Heuristic duelist: spend energy on the best-value plays, remove threats
// with spells, trade up where possible, otherwise go for the lantern.
// Skill gates how much of that it actually does (1 = sleepy, 3 = sharp).

function aiValue(card) {
  if (card.def.kind === 'creature') {
    let v = card.atk * 1.15 + card.hp;
    if (card.keywords.has('guard')) v += 1.2;
    if (card.keywords.has('swift')) v += 0.8;
    if (card.keywords.has('drain')) v += 0.8;
    if (card.def.onPlay) v += 1.4;
    return v;
  }
  return card.def.cost * 1.6 + 1;
}

function aiTakeTurn() {
  const rival = G.rival;
  const skill = RIVALS[G.gate].skill;
  const steps = [];

  // 1) Play cards while energy lasts, best value first.
  let guard = 0;
  while (guard++ < 8) {
    const playable = rival.hand
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => c.def.cost <= rival.energy)
      .filter(({ c }) => c.def.kind !== 'creature' || rival.board.some((b) => !b))
      .filter(({ c }) => c.def.target !== 'friendly_creature' || rival.board.some(Boolean))
      .sort((a, b) => aiValue(b.c) - aiValue(a.c));
    if (!playable.length) break;
    // Sleepy rivals sometimes hold back for no reason.
    if (skill === 1 && rand() < 0.22) break;
    const { c, i } = playable[0];
    steps.push(() => {
      const idx = rival.hand.indexOf(c);
      if (idx < 0 || c.def.cost > rival.energy) return;
      if (c.def.kind === 'creature') {
        // Guard creatures take the middle lanes.
        const lanes = rival.board.map((b, l) => (b ? -1 : l)).filter((l) => l >= 0);
        const lane = c.keywords.has('guard')
          ? lanes.sort((a, b) => Math.abs(a - 1.5) - Math.abs(b - 1.5))[0]
          : lanes[0];
        playCard('rival', idx, lane);
      } else {
        playCard('rival', idx, -1, aiSpellTarget(c, skill));
      }
    });
    // Reserve the energy/board space so the plan stays legal.
    rival.energy -= c.def.cost;
    rival.hand.splice(i, 1);
    if (c.def.kind === 'creature') {
      const lane = rival.board.findIndex((b) => !b);
      rival.board[lane] = c; // placeholder, replaced when the step runs
      c._plannedLane = lane;
    }
    steps[steps.length - 1].planned = c;
  }
  // Undo the reservations; the steps replay them for real, in order.
  for (const step of steps) {
    const c = step.planned;
    rival.energy += c.def.cost;
    if (c.def.kind === 'creature' && c._plannedLane !== undefined) {
      rival.board[c._plannedLane] = null;
      delete c._plannedLane;
    }
    rival.hand.push(c);
  }

  // 2) Attack with everything ready.
  steps.push(() => {
    for (let lane = 0; lane < LANES; lane++) {
      const c = rival.board[lane];
      if (!c || !c.ready) continue;
      attack('rival', lane, aiAttackTarget(c, skill));
      if (G.phase === 'over') break;
    }
  });

  // Run the plan with pauses so the player can follow it.
  G.busy = true;
  render();
  let delay = 650;
  for (const step of steps) {
    setTimeout(() => { if (G.phase === 'rival') { step(); render(); } }, delay);
    delay += 780;
  }
  setTimeout(() => {
    if (G.phase !== 'rival') return;
    G.busy = false;
    beginPlayerTurn();
  }, delay + 350);
}

function aiSpellTarget(card, skill) {
  const fx = card.def.onPlay;
  if (!fx || card.def.target === 'none') return null;
  if (card.def.target === 'friendly_creature') {
    let best = -1; let bestScore = -1;
    G.rival.board.forEach((c, i) => {
      if (c && c.atk + c.hp > bestScore) { bestScore = c.atk + c.hp; best = i; }
    });
    return best >= 0 ? { kind: 'creature', side: 'rival', lane: best } : null;
  }
  // Damage spells: finish the player if possible, else remove the
  // scariest creature it can kill, else chip the hero.
  if (skill >= 2 && G.player.hp <= fx.amount) return { kind: 'hero', side: 'player' };
  let best = -1; let bestAtk = -1;
  G.player.board.forEach((c, i) => {
    if (c && c.hp <= fx.amount && c.atk > bestAtk) { bestAtk = c.atk; best = i; }
  });
  if (best >= 0) return { kind: 'creature', side: 'player', lane: best };
  if (skill === 3) {
    let threat = -1; let threatAtk = 3;
    G.player.board.forEach((c, i) => { if (c && c.atk > threatAtk) { threatAtk = c.atk; threat = i; } });
    if (threat >= 0) return { kind: 'creature', side: 'player', lane: threat };
  }
  return { kind: 'hero', side: 'player' };
}

function aiAttackTarget(attacker, skill) {
  const guards = guardsOf(G.player);
  if (guards.length) {
    // Hit the guard we can kill, else the weakest guard.
    const killable = guards.filter((l) => G.player.board[l].hp <= attacker.atk);
    const lane = killable.length
      ? killable.sort((a, b) => G.player.board[b].atk - G.player.board[a].atk)[0]
      : guards.sort((a, b) => G.player.board[a].hp - G.player.board[b].hp)[0];
    return { kind: 'creature', side: 'player', lane };
  }
  if (skill >= 2) {
    // Favourable trade: kill a creature worth more than the attacker,
    // or any kill that survives.
    let best = -1; let bestGain = 0;
    G.player.board.forEach((c, i) => {
      if (!c || c.hp > attacker.atk) return;
      const survives = attacker.hp > c.atk;
      const gain = c.atk * 1.2 + c.hp - (survives ? 0 : attacker.atk + attacker.hp * 0.6);
      if (gain > bestGain) { bestGain = gain; best = i; }
    });
    if (best >= 0) return { kind: 'creature', side: 'player', lane: best };
    // Remove a drain/swift threat even at a loss when sharp.
    if (skill === 3) {
      const threat = G.player.board.findIndex(
        (c) => c && c.hp <= attacker.atk && (c.keywords.has('drain') || c.atk >= 5),
      );
      if (threat >= 0) return { kind: 'creature', side: 'player', lane: threat };
    }
  }
  return { kind: 'hero', side: 'player' };
}

// ---------------- turn flow ----------------

function beginPlayerTurn() {
  G.phase = 'player';
  G.round += 1;
  startTurn(G.player, 'player');
  log(`— Round ${G.round}: your turn. —`);
  sfx.turn();
  render();
  checkEnd();
}

function endPlayerTurn() {
  if (G.phase !== 'player' || G.busy) return;
  clearSelection();
  G.phase = 'rival';
  startTurn(G.rival, 'rival');
  log(`— ${G.rival.name}'s turn. —`);
  render();
  if (checkEnd()) return;
  aiTakeTurn();
}

function startDuel(gate) {
  G.gate = gate;
  G.round = 0;
  G.phase = 'player';
  G.busy = false;
  G.stats = { played: 0, slain: 0, damage: 0 };
  G.log = [];
  clearSelection();
  const rivalDef = RIVALS[gate];
  G.player = makeSide('You', 24, PLAYER_DECK);
  G.rival = makeSide(rivalDef.name, rivalDef.hp, rivalDef.deck);
  draw(G.player, 'player', 4);
  draw(G.rival, 'rival', 4);
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  log(`Gate ${gate + 1}: ${rivalDef.name}, ${rivalDef.title}.`);
  log(`“${rivalDef.taunt}”`);
  beginPlayerTurn();
}

function endDuel(won) {
  G.phase = 'over';
  G.busy = false;
  clearSelection();
  const rivalDef = RIVALS[G.gate];
  let heading; let text; let glyph; let btn;
  if (won) {
    G.beaten[G.gate] = true;
    const bonus = G.player.hp * 10 + Math.max(0, 300 - G.round * 20) + (G.gate + 1) * 150;
    G.score += bonus;
    sfx.win();
    if (G.gate === 2) {
      heading = 'The Last Lantern Is Yours';
      glyph = '🏮';
      text = 'The Lantern King bows, and every stall in the market lights at once. '
        + 'You carried your flame through all three gates of the longest night.';
      btn = 'Play the market again';
    } else {
      heading = `Gate ${G.gate + 1} Opened`;
      glyph = '✦';
      text = `${rivalDef.name} steps aside with a bow. Beyond the gate, `
        + `${RIVALS[G.gate + 1].name} is already shuffling.`;
      btn = `Duel ${RIVALS[G.gate + 1].name}`;
    }
    log(`Victory over ${rivalDef.name}! Bonus +${bonus}.`);
  } else {
    sfx.lose();
    heading = 'Your Lantern Goes Out';
    glyph = '☾';
    text = `${rivalDef.name} catches your falling lantern and sets it gently on a stall. `
      + '“Come back tomorrow night,” they say. The market always reopens.';
    btn = `Retry against ${rivalDef.name}`;
    log(`Defeat at gate ${G.gate + 1}.`);
  }
  $('end-glyph').textContent = glyph;
  $('end-heading').textContent = heading;
  $('end-text').textContent = text;
  $('end-btn').textContent = btn;
  $('end-stats').innerHTML = [
    [G.score, 'Score'], [G.round, 'Rounds'], [G.stats.played, 'Cards played'],
    [G.stats.slain, 'Creatures snuffed'], [`${Math.max(0, G.player.hp)} 🏮`, 'Light left'],
  ].map(([v, l]) => `<div class="es"><b>${v}</b><span>${l}</span></div>`).join('');
  render();
  setTimeout(() => $('end-screen').classList.remove('hidden'), 900);
}

// ---------------- selection & input ----------------

function clearSelection() {
  G.selectedHand = -1;
  G.selectedAttacker = -1;
  G.keyboardTarget = 0;
}

function selectedCard() {
  return G.selectedHand >= 0 ? G.player.hand[G.selectedHand] : null;
}

// What can the current selection legally hit? Returns target descriptors.
function legalTargets() {
  const card = selectedCard();
  if (card) {
    if (card.def.kind === 'creature') {
      return G.player.board.map((c, i) => (c ? null : { kind: 'lane', lane: i })).filter(Boolean);
    }
    if (card.def.target === 'none') return [{ kind: 'cast' }];
    if (card.def.target === 'friendly_creature') {
      return G.player.board.map((c, i) => (c ? { kind: 'creature', side: 'player', lane: i } : null)).filter(Boolean);
    }
    // 'any': enemy creatures + rival hero (guards do not block spells)
    const targets = G.rival.board.map((c, i) => (c ? { kind: 'creature', side: 'rival', lane: i } : null)).filter(Boolean);
    targets.push({ kind: 'hero', side: 'rival' });
    return targets;
  }
  if (G.selectedAttacker >= 0) {
    const guards = guardsOf(G.rival);
    if (guards.length) return guards.map((lane) => ({ kind: 'creature', side: 'rival', lane }));
    const targets = G.rival.board.map((c, i) => (c ? { kind: 'creature', side: 'rival', lane: i } : null)).filter(Boolean);
    targets.push({ kind: 'hero', side: 'rival' });
    return targets;
  }
  return [];
}

function confirmTarget(target) {
  const card = selectedCard();
  if (card) {
    const idx = G.selectedHand;
    clearSelection();
    if (target.kind === 'lane') playCard('player', idx, target.lane);
    else if (target.kind === 'cast') playCard('player', idx);
    else playCard('player', idx, -1, target);
  } else if (G.selectedAttacker >= 0) {
    const lane = G.selectedAttacker;
    clearSelection();
    attack('player', lane, target);
  }
  render();
}

function onHandClick(idx) {
  if (G.phase !== 'player' || G.busy) return;
  const card = G.player.hand[idx];
  if (!card) return;
  if (card.def.cost > G.player.energy) { sfx.error(); hint(`Not enough energy for ${card.def.name} (needs ${card.def.cost} ◆).`); return; }
  if (card.def.kind === 'creature' && G.player.board.every(Boolean)) { sfx.error(); hint('Your side of the table is full.'); return; }
  if (card.def.target === 'friendly_creature' && !G.player.board.some(Boolean)) { sfx.error(); hint('Golden Thread needs a friendly creature.'); return; }
  G.selectedAttacker = -1;
  G.selectedHand = G.selectedHand === idx ? -1 : idx;
  G.keyboardTarget = 0;
  sfx.select();
  if (G.selectedHand >= 0) {
    hint(card.def.kind === 'creature'
      ? `Choose a glowing slot for ${card.def.name}.`
      : card.def.target === 'none'
        ? `Press Enter or click ${card.def.name} again to cast it.`
        : `Choose a glowing target for ${card.def.name}.`);
  }
  render();
}

function onLaneClick(sideKey, lane) {
  if (G.phase !== 'player' || G.busy) return;
  const targets = legalTargets();
  const hit = targets.find((t) => (t.kind === 'lane' && sideKey === 'player' && t.lane === lane)
    || (t.kind === 'creature' && t.side === sideKey && t.lane === lane));
  if (hit) { confirmTarget(hit); return; }
  if (sideKey === 'player') {
    const c = G.player.board[lane];
    if (c && c.ready) {
      G.selectedHand = -1;
      G.selectedAttacker = G.selectedAttacker === lane ? -1 : lane;
      G.keyboardTarget = 0;
      sfx.select();
      hint(guardsOf(G.rival).length
        ? `${c.def.name} must attack a Guard first.`
        : `Choose what ${c.def.name} attacks.`);
      render();
    } else if (c) {
      hint(c.justPlayed ? `${c.def.name} just arrived — it attacks next turn (Swift strikes at once).` : `${c.def.name} has already attacked this turn.`);
    }
  }
}

function onRivalPortraitClick() {
  if (G.phase !== 'player' || G.busy) return;
  const hit = legalTargets().find((t) => t.kind === 'hero');
  if (hit) confirmTarget(hit);
  else if (G.selectedAttacker >= 0 && guardsOf(G.rival).length) hint('A Guard blocks the way — attack it first.');
}

function hint(msg) { $('hint-line').textContent = msg; }

document.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'm') { toggleMute(); return; }
  if (key === 'h') { $('help-screen').classList.toggle('hidden'); return; }
  if (G.phase === 'title') {
    if (key === 'enter' || key === ' ') startDuel(0);
    return;
  }
  if (G.phase === 'over') {
    if (key === 'enter') $('end-btn').click();
    return;
  }
  if (G.phase !== 'player' || G.busy) return;
  if (key >= '1' && key <= '7') { onHandClick(Number(key) - 1); return; }
  if (key === 'e') { endPlayerTurn(); return; }
  if (key === 'r') { startDuel(G.gate); return; }
  if (key === 'escape') { clearSelection(); render(); return; }
  const targets = legalTargets();
  if (!targets.length) return;
  if (key === 'arrowright' || key === 'arrowdown') {
    G.keyboardTarget = (G.keyboardTarget + 1) % targets.length;
    render();
  } else if (key === 'arrowleft' || key === 'arrowup') {
    G.keyboardTarget = (G.keyboardTarget - 1 + targets.length) % targets.length;
    render();
  } else if (key === 'enter' || key === ' ') {
    e.preventDefault();
    confirmTarget(targets[Math.min(G.keyboardTarget, targets.length - 1)]);
  }
});

// ---------------- rendering ----------------

function cardArt(card) {
  return `<div class="art" style="--hue:${card.def.hue}">${card.def.glyph}</div>`;
}
function keywordChips(card) {
  if (card.def.kind === 'spell') return '<span class="kw spell">Spell</span>';
  return [...card.keywords].map((k) => `<span class="kw">${KEYWORD_LABEL[k]}</span>`).join('');
}
function statsHtml(card) {
  if (card.def.kind !== 'creature') return '';
  const hurt = card.hp < card.maxHp ? ' hurt' : '';
  return `<div class="stats"><span class="stat atk" title="Attack">⚔${card.atk}</span>`
    + `<span class="stat hp${hurt}" title="Health">♥${card.hp}</span></div>`;
}

function renderHand() {
  const hand = $('player-hand');
  hand.innerHTML = '';
  G.player.hand.forEach((card, i) => {
    const el = document.createElement('div');
    el.className = 'card'
      + (i === G.selectedHand ? ' selected' : '')
      + (card.def.cost > G.player.energy || G.phase !== 'player' ? ' unaffordable' : '');
    el.style.transform = `rotate(${(i - (G.player.hand.length - 1) / 2) * 2.2}deg)`;
    el.innerHTML = `<div class="cost" title="Energy cost">${card.def.cost}</div>`
      + `<div class="card-name">${card.def.name}</div>`
      + cardArt(card)
      + `<div class="kind-line">${keywordChips(card)}</div>`
      + `<div class="card-text">${card.def.text}</div>`
      + statsHtml(card);
    el.title = `${card.def.name} — press ${i + 1}`;
    el.addEventListener('click', () => {
      // Clicking a selected no-target spell casts it.
      if (i === G.selectedHand && card.def.kind === 'spell' && card.def.target === 'none') {
        confirmTarget({ kind: 'cast' });
      } else onHandClick(i);
    });
    hand.appendChild(el);
  });
  $('rival-hand').innerHTML = G.rival.hand.map(() => '<div class="card-back">🏮</div>').join('');
}

function renderLane(sideKey) {
  const laneEl = $(`${sideKey}-lane`);
  laneEl.innerHTML = '';
  const targets = G.phase === 'player' ? legalTargets() : [];
  const kbTarget = targets[Math.min(G.keyboardTarget, Math.max(0, targets.length - 1))];
  for (let lane = 0; lane < LANES; lane++) {
    const c = G[sideKey].board[lane];
    if (!c) {
      const slot = document.createElement('div');
      const placeable = sideKey === 'player' && targets.some((t) => t.kind === 'lane' && t.lane === lane);
      slot.className = 'slot' + (placeable ? ' placeable' : '');
      slot.dataset.lane = lane;
      slot.textContent = placeable ? '✦' : '·';
      slot.addEventListener('click', () => onLaneClick(sideKey, lane));
      laneEl.appendChild(slot);
      continue;
    }
    const el = document.createElement('div');
    const isTarget = targets.some((t) => t.kind === 'creature' && t.side === sideKey && t.lane === lane);
    el.className = 'creature'
      + (sideKey === 'player' && c.ready && G.phase === 'player' ? ' ready' : '')
      + (sideKey === 'player' && !c.ready ? ' exhausted' : '')
      + (sideKey === 'player' && G.selectedAttacker === lane ? ' attacking' : '')
      + (isTarget ? (sideKey === 'player' ? ' friendly-target' : ' targetable') : '');
    if (kbTarget && kbTarget.kind === 'creature' && kbTarget.side === sideKey && kbTarget.lane === lane) {
      el.style.outline = '3px dashed #ffffff';
      el.style.outlineOffset = '3px';
    }
    el.dataset.lane = lane;
    el.innerHTML = `<div class="c-name">${c.def.name}</div>`
      + cardArt(c)
      + `<div class="kind-line">${keywordChips(c)}</div>`
      + statsHtml(c);
    el.title = `${c.def.name} ${c.atk}/${c.hp} — ${c.def.text}`;
    el.addEventListener('click', () => onLaneClick(sideKey, lane));
    laneEl.appendChild(el);
  }
}

function energyPips(side) {
  let out = '';
  for (let i = 0; i < side.maxEnergy; i++) {
    out += i < side.energy ? '◆' : '<span class="spent">◆</span>';
  }
  return out || '—';
}

function render() {
  if (!G.player) return;
  const rivalDef = RIVALS[G.gate];
  $('rival-name').textContent = rivalDef.name;
  $('rival-title').textContent = rivalDef.title;
  $('rival-taunt').textContent = `“${rivalDef.taunt}”`;
  $('rival-glyph').textContent = rivalDef.glyph;
  $('rival-portrait').style.setProperty('--hue', rivalDef.hue);
  const heroTargetable = G.phase === 'player'
    && legalTargets().some((t) => t.kind === 'hero');
  $('rival-portrait').classList.toggle('targetable', heroTargetable);
  $('rival-light').textContent = `🏮 ${Math.max(0, G.rival.hp)} / ${G.rival.maxHp}`;
  $('rival-light').classList.toggle('low', G.rival.hp <= 6);
  $('player-light').textContent = `🏮 ${Math.max(0, G.player.hp)} / ${G.player.maxHp}`;
  $('player-light').classList.toggle('low', G.player.hp <= 6);
  $('rival-energy').innerHTML = energyPips(G.rival);
  $('player-energy').innerHTML = energyPips(G.player);
  $('rival-deck').textContent = `🂠 ${G.rival.deck.length} in deck · ${G.rival.hand.length} in hand`;
  $('player-deck').textContent = `🂠 ${G.player.deck.length} in deck`;
  $('gate-label').textContent = `Gate ${G.gate + 1} of 3 — ${rivalDef.name}`;
  $('round-label').textContent = `Round ${Math.max(1, G.round)}`;
  $('score-label').textContent = `Score ${G.score}`;
  $('turn-banner').textContent = G.phase === 'player' ? '✦ Your turn ✦'
    : G.phase === 'rival' ? `${rivalDef.name} is thinking…`
      : G.phase === 'over' ? 'The duel is decided' : '';
  $('end-turn').disabled = G.phase !== 'player' || G.busy;
  $('end-turn').textContent = G.phase === 'rival' ? 'Rival’s turn…' : 'End turn ⏎';
  renderLane('rival');
  renderLane('player');
  renderHand();
}

// ---------------- title screen ----------------

function renderTitle() {
  $('rival-cards').innerHTML = RIVALS.map((r, i) => `
    <div class="rival-card${G.beaten[i] ? ' beaten' : ''}" style="--hue:${r.hue}">
      <div class="r-glyph">${r.glyph}</div>
      <div class="r-name">${r.name}</div>
      <div class="r-title">${r.title}</div>
      <div class="r-hp">🏮 ${r.hp} light</div>
    </div>`).join('');
  const next = G.beaten.findIndex((b) => !b);
  $('start-btn').textContent = next === -1
    ? 'Light your lantern — duel Old Fen again'
    : `Light your lantern — duel ${RIVALS[next].name}`;
  $('start-btn').onclick = () => { G.score = 0; startDuel(next === -1 ? 0 : next); };
}

function toggleMute() {
  setMuted(!isMuted());
  $('mute-btn').classList.toggle('off', isMuted());
}

// ---------------- fireflies ----------------

function fireflies() {
  const canvas = $('fireflies');
  const ctx2d = canvas.getContext('2d');
  let w; let h;
  const resize = () => { w = canvas.width = innerWidth; h = canvas.height = innerHeight; };
  resize();
  addEventListener('resize', resize);
  const motes = Array.from({ length: 70 }, () => ({
    x: rand() * innerWidth, y: rand() * innerHeight,
    r: 0.8 + rand() * 2.0, phase: rand() * Math.PI * 2, speed: 0.12 + rand() * 0.3,
  }));
  (function tick(t) {
    ctx2d.clearRect(0, 0, w, h);
    for (const m of motes) {
      m.y -= m.speed;
      m.x += Math.sin(t / 1600 + m.phase) * 0.25;
      if (m.y < -6) { m.y = h + 6; m.x = rand() * w; }
      const glow = 0.35 + 0.65 * Math.abs(Math.sin(t / 900 + m.phase));
      ctx2d.beginPath();
      ctx2d.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx2d.fillStyle = `rgba(255, 205, 110, ${0.55 * glow})`;
      ctx2d.shadowColor = 'rgba(255, 190, 90, 0.9)';
      ctx2d.shadowBlur = 9 * glow;
      ctx2d.fill();
    }
    requestAnimationFrame(tick);
  })(0);
}

// ---------------- screenshot staging ----------------
// ?shot=cover|battle|victory|defeat builds a real mid-game table from the
// game's own state so screenshots are honest renders, never composites.
function stageShot(kind) {
  G.score = kind === 'cover' ? 0 : 640;
  startDuel(kind === 'battle' ? 1 : 0);
  const put = (sideKey, lane, id, ready = true, hpDelta = 0) => {
    const c = makeCard(id);
    c.ready = ready;
    c.justPlayed = !ready;
    c.hp += hpDelta;
    G[sideKey].board[lane] = c;
    return c;
  };
  if (kind === 'cover') {
    // Title over a dressed table: the market mid-festival.
    put('rival', 1, 'stone_lion'); put('rival', 2, 'koi_dancer');
    put('player', 1, 'bamboo_guard'); put('player', 2, 'crane_rider');
    G.player.hand = ['paper_fox', 'festival_dragon', 'firecracker', 'jade_serpent', 'lantern_blessing'].map(makeCard);
    G.player.energy = 5; G.player.maxEnergy = 5;
    G.rival.energy = 4; G.rival.maxEnergy = 5;
    G.phase = 'title';
    $('title-screen').classList.remove('hidden');
    renderTitle();
    render();
    return;
  }
  if (kind === 'battle') {
    put('rival', 0, 'shadow_puppeteer');
    put('rival', 1, 'stone_lion', true, -2);
    put('rival', 3, 'paper_puppet');
    put('player', 0, 'bamboo_guard', true, -1);
    put('player', 1, 'storm_drummer');
    put('player', 2, 'koi_dancer', false);
    G.player.hand = ['midnight_bell', 'jade_serpent', 'paper_fox', 'golden_thread', 'second_helping'].map(makeCard);
    G.player.hp = 17; G.rival.hp = 14;
    G.player.energy = 5; G.player.maxEnergy = 6;
    G.rival.energy = 2; G.rival.maxEnergy = 6;
    G.round = 6;
    G.selectedAttacker = 1;
    log('Storm Drummer’s drumbeat rallies the line (+1 attack).');
    log('Madame Vesper casts Firecracker String.');
    hint('Choose what Storm Drummer attacks — the Stone Lion guards the way.');
    render();
    return;
  }
  if (kind === 'victory' || kind === 'defeat') {
    put('player', 1, 'festival_dragon');
    put('player', 2, 'jade_serpent', true, -2);
    put('rival', 1, 'iron_tortoise', true, -5);
    G.player.hand = ['paper_fox', 'lantern_blessing', 'crane_rider'].map(makeCard);
    G.round = 9;
    G.stats = { played: 14, slain: 7, damage: 26 };
    if (kind === 'victory') { G.player.hp = 11; G.rival.hp = 0; }
    else { G.player.hp = 0; G.rival.hp = 8; }
    G.player.energy = 3; G.player.maxEnergy = 6;
    render();
    endDuel(kind === 'victory');
    // Show the end panel immediately for the still.
    $('end-screen').classList.remove('hidden');
  }
}

// ---------------- boot ----------------

$('end-turn').addEventListener('click', endPlayerTurn);
$('rival-portrait').addEventListener('click', onRivalPortraitClick);
$('mute-btn').addEventListener('click', toggleMute);
$('help-btn').addEventListener('click', () => $('help-screen').classList.toggle('hidden'));
$('help-close').addEventListener('click', () => $('help-screen').classList.add('hidden'));
$('end-btn').addEventListener('click', () => {
  $('end-screen').classList.add('hidden');
  if (G.rival.hp <= 0 && G.gate < 2) startDuel(G.gate + 1);
  else if (G.rival.hp <= 0) { G.beaten = [false, false, false]; G.score = 0; renderTitle(); $('title-screen').classList.remove('hidden'); G.phase = 'title'; }
  else startDuel(G.gate);
});
$('end-again').addEventListener('click', () => {
  $('end-screen').classList.add('hidden');
  G.phase = 'title';
  renderTitle();
  $('title-screen').classList.remove('hidden');
});

// A dressed table behind the title screen from the first paint.
G.player = makeSide('You', 24, PLAYER_DECK);
G.rival = makeSide(RIVALS[0].name, RIVALS[0].hp, RIVALS[0].deck);
draw(G.player, 'player', 5);
draw(G.rival, 'rival', 4);
G.player.energy = 3; G.player.maxEnergy = 3;
renderTitle();
render();
fireflies();

const shot = params.get('shot');
if (shot) stageShot(shot);
