// Tidewall Gambit — pure battle rules. No DOM here: the same module drives the browser game
// and the Node logic tests, so every number the UI previews is the number the rules apply.
import { COLS, ROWS, HEROES, FOES, TERRAIN, MAPS, TIDE_EVERY, FLOOD_DAMAGE } from './config.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

let nextId = 1;
function spawn(template, side, x, y, name) {
  return {
    id: nextId++, side, x, y, name: name || template.cls, cls: template.cls,
    glyph: template.glyph, shape: template.shape, boss: !!template.boss,
    hp: template.hp, maxHp: template.hp, atk: template.atk, def: template.def,
    move: template.move, range: template.range, speed: template.speed,
    ability: template.ability || null, abilityText: template.abilityText || '',
    cooldownMax: template.cooldown || 0, cooldown: 0,
    moved: false, acted: false, rooted: 0, guarding: false, alive: true,
  };
}

export function createGame(mapIndex = 0, seed = 7) {
  const map = MAPS[mapIndex];
  nextId = 1;
  const units = [];
  HEROES.forEach((h, i) => units.push(spawn(h, 'hero', map.heroes[i][0], map.heroes[i][1], h.name)));
  map.foes.forEach(([kind, x, y]) => units.push(spawn(FOES[kind], 'foe', x, y)));
  const game = {
    mapIndex, map, units, round: 1, tideRows: 0, rng: makeRng(seed),
    log: [`${map.name} — ${map.goal}`], over: null, kills: 0, damageDealt: 0,
    order: [], turnIdx: 0,
  };
  startRound(game, true);
  return game;
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (game, x, y) => TERRAIN[game.map.grid[y][x]];
export const isFlooded = (game, y) => y >= ROWS - game.tideRows;
export const unitAt = (game, x, y) => game.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const activeUnit = game => game.order[game.turnIdx] || null;
export const livingFoes = game => game.units.filter(u => u.alive && u.side === 'foe');
export const livingHeroes = game => game.units.filter(u => u.alive && u.side === 'hero');

export function effectiveRange(game, unit) {
  return unit.range + (terrainAt(game, unit.x, unit.y).hill ? 1 : 0);
}

// Dijkstra over terrain costs; flooded tiles cost +1, walls and bodies block.
export function reachableTiles(game, unit) {
  const budget = unit.rooted > 0 ? 0 : unit.move;
  const dist = new Map([[unit.x + ',' + unit.y, 0]]);
  const frontier = [[0, unit.x, unit.y]];
  while (frontier.length) {
    frontier.sort((a, b) => a[0] - b[0]);
    const [d, x, y] = frontier.shift();
    if (d > dist.get(x + ',' + y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(game, nx, ny);
      if (!isFinite(t.cost)) continue;
      const body = unitAt(game, nx, ny);
      if (body && body !== unit) continue;
      const nd = d + t.cost + (isFlooded(game, ny) ? 1 : 0);
      if (nd <= budget && nd < (dist.get(nx + ',' + ny) ?? Infinity)) {
        dist.set(nx + ',' + ny, nd);
        frontier.push([nd, nx, ny]);
      }
    }
  }
  dist.delete(unit.x + ',' + unit.y);
  return dist; // "x,y" -> movement cost spent
}

// Tiles the unit could strike from where it stands (for the red range overlay).
export function strikeTiles(game, unit, range = effectiveRange(game, unit)) {
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= 1 && d <= range) tiles.push(x + ',' + y);
  }
  return tiles;
}

export function attackTargets(game, unit) {
  const range = effectiveRange(game, unit);
  return game.units.filter(u => u.alive && u.side !== unit.side && manhattan(unit, u) <= range);
}

// One honest damage formula, shared by preview and resolution:
// atk − def, −3 if the defender stands in reedwood cover, +2 flank when an ally of the
// attacker is adjacent to the defender on the opposite side, halved against a guarding unit.
export function damagePreview(game, attacker, defender, baseAtk = attacker.atk) {
  const cover = terrainAt(game, defender.x, defender.y).cover || 0;
  const opposite = game.units.some(u => u.alive && u.side === attacker.side && u !== attacker &&
    Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) === 1 &&
    Math.sign(u.x - defender.x) === -Math.sign(attacker.x - defender.x) &&
    Math.sign(u.y - defender.y) === -Math.sign(attacker.y - defender.y));
  let dmg = Math.max(1, baseAtk - defender.def - cover + (opposite ? 2 : 0));
  if (defender.guarding) dmg = Math.max(1, Math.floor(dmg / 2));
  return { dmg, cover, flank: opposite, lethal: dmg >= defender.hp };
}

function log(game, text) { game.log.unshift(text); game.log = game.log.slice(0, 30); }

function hurt(game, unit, dmg, source) {
  unit.hp -= dmg;
  if (source && source.side === 'hero') game.damageDealt += dmg;
  if (unit.hp <= 0 && unit.alive) {
    unit.hp = 0; unit.alive = false;
    if (unit.side === 'foe') game.kills++;
    log(game, `💀 ${unit.name} (${unit.cls}) falls!`);
  }
  checkEnd(game);
}

function checkEnd(game) {
  if (game.over) return;
  if (livingFoes(game).length === 0) {
    game.over = game.mapIndex >= MAPS.length - 1 ? 'campaign' : 'map';
    log(game, game.over === 'campaign' ? '🏆 The Tidewarden breaks — the coast is free!' : '🏆 Map cleared!');
  } else if (livingHeroes(game).length === 0) {
    game.over = 'defeat';
    log(game, '🌊 The tide takes the last of the banner…');
  }
}

export function moveUnit(game, unit, x, y) {
  if (!reachableTiles(game, unit).has(x + ',' + y)) return false;
  unit.x = x; unit.y = y; unit.moved = true;
  log(game, `${unit.glyph} ${unit.name} moves to ${String.fromCharCode(65 + x)}${y + 1}.`);
  return true;
}

export function attack(game, attacker, defender) {
  const { dmg, cover, flank } = damagePreview(game, attacker, defender);
  attacker.acted = true;
  log(game, `${attacker.glyph} ${attacker.name} hits ${defender.name} for ${dmg}` +
    `${flank ? ' (flank +2)' : ''}${cover ? ' (cover −3)' : ''}.`);
  hurt(game, defender, dmg, attacker);
  // A guarding Tideblade counters for 6.
  if (defender.alive && defender.guarding && manhattan(attacker, defender) <= 1) {
    log(game, `↩ ${defender.name} ripostes for 6.`);
    hurt(game, attacker, 6, defender);
  }
  return dmg;
}

// Abilities return {ok, text}; targeting rules live here so UI and AI share them.
export function abilityTargets(game, unit) {
  if (!unit.ability || unit.cooldown > 0) return [];
  switch (unit.id && unit.cls) {
    case 'Tideblade': return [unit];
    case 'Longbow': return game.units.filter(u => u.alive && u.side === 'foe' && manhattan(unit, u) <= 4);
    case 'Stormcaller': return game.units.filter(u => u.alive && u.side === 'foe' && manhattan(unit, u) <= 3);
    case 'Lanternbearer': return game.units.filter(u => u.alive && u.side === 'hero' && manhattan(unit, u) <= 3 && (u.hp < u.maxHp || u.rooted > 0));
    case 'Pikewarden': return game.units.filter(u => u.alive && u.side === 'foe' && manhattan(unit, u) <= 2);
    default: return [];
  }
}

export function useAbility(game, unit, target) {
  if (unit.cooldown > 0 || unit.acted) return { ok: false, text: 'Ability not ready.' };
  unit.acted = true; unit.cooldown = unit.cooldownMax;
  if (unit.cls === 'Tideblade') {
    unit.guarding = true;
    log(game, `🛡 ${unit.name} takes Riposte Stance — half damage, counters for 6.`);
  } else if (unit.cls === 'Longbow') {
    target.rooted = 1;
    log(game, `📌 ${unit.name} pins ${target.name} — rooted for 1 round, 7 damage.`);
    hurt(game, target, 7, unit);
  } else if (unit.cls === 'Stormcaller') {
    const arcs = game.units.filter(u => u.alive && u.side === 'foe' && u !== target && manhattan(target, u) === 1);
    log(game, `⚡ Chain Lightning: ${target.name} takes 8${arcs.length ? `, arcing 5 to ${arcs.length} more` : ''}.`);
    hurt(game, target, 8, unit);
    arcs.forEach(u => hurt(game, u, 5, unit));
  } else if (unit.cls === 'Lanternbearer') {
    const healed = Math.min(14, target.maxHp - target.hp);
    target.hp += healed; target.rooted = 0;
    log(game, `✚ ${unit.name} mends ${target.name} for ${healed} HP.`);
  } else if (unit.cls === 'Pikewarden') {
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    const behind = unitAt(game, target.x + dx, target.y + dy);
    log(game, `♞ Piercing Charge: ${target.name} takes 9${behind && behind.side === 'foe' ? `, through to ${behind.name} for 9` : ''}.`);
    hurt(game, target, 9, unit);
    if (behind && behind.alive && behind.side === 'foe') hurt(game, behind, 9, unit);
  }
  return { ok: true };
}

export function startRound(game, first = false) {
  if (!first) {
    game.round++;
    if (game.round % TIDE_EVERY === 1 && game.round > 1 && game.tideRows < ROWS - 2) {
      game.tideRows++;
      log(game, `🌊 THE TIDE RISES — row ${ROWS - game.tideRows + 1} floods! (${FLOOD_DAMAGE} dmg to anyone standing in it)`);
    }
    for (const u of game.units) {
      if (!u.alive) continue;
      if (isFlooded(game, u.y)) { log(game, `🌊 ${u.name} is caught in the flood (−${FLOOD_DAMAGE} HP).`); hurt(game, u, FLOOD_DAMAGE, null); }
      if (u.cooldown > 0) u.cooldown--;
      if (u.rooted > 0) u.rooted--;
      u.guarding = false;
    }
  }
  for (const u of game.units) { u.moved = false; u.acted = false; }
  // Initiative: speed desc, heroes win ties, then id — a stable, readable turn order.
  game.order = game.units.filter(u => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
  game.turnIdx = 0;
  checkEnd(game);
}

// Advance to the next living unit; wraps into a new round (and a possible tide rise).
export function endTurn(game) {
  if (game.over) return;
  do { game.turnIdx++; } while (game.turnIdx < game.order.length && !game.order[game.turnIdx].alive);
  if (game.turnIdx >= game.order.length) startRound(game);
}

export function roundsUntilTide(game) {
  const next = game.round % TIDE_EVERY === 1 ? game.round + TIDE_EVERY : game.round + 1;
  return Math.max(0, next - game.round);
}
