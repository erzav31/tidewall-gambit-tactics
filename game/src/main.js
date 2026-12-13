// Tidewall Gambit — browser shell: mouse + keyboard input, side panels (turn order, active
// unit card, damage preview, battle log), foe-turn animation pacing, map progression.
import { TILE, MAPS } from './config.js';
import { createGame, activeUnit, endTurn, moveUnit, attack, attackTargets, reachableTiles,
         useAbility, abilityTargets, damagePreview, unitAt, terrainAt, isFlooded,
         livingFoes, roundsUntilTide, effectiveRange } from './state.js';
import { runFoeTurn } from './ai.js';
import { drawBoard } from './render.js';
import { stagedGame } from './shots.js';
import { sfx } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');
let game = shot ? stagedGame(shot, seed) : createGame(0, seed);
const ui = { cursor: null, abilityMode: false, abilityTargets: [], flash: null, hover: null };
let busy = false; // true while foe turns animate

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);

function refreshPanels() {
  const active = activeUnit(game);
  $('mapPill').innerHTML = `Map <b>${game.mapIndex + 1}/3</b> ${game.map.name}`;
  $('roundPill').innerHTML = `Round <b>${game.round}</b>`;
  const until = roundsUntilTide(game);
  $('tidePill').innerHTML = game.tideRows
    ? `🌊 Tide at row <b>${9 - game.tideRows}</b> · rises in <b>${until}</b>`
    : `🌊 Tide rises in <b>${until}</b> rounds`;
  $('foePill').innerHTML = `Foes left <b>${livingFoes(game).length}</b> · Kills <b>${game.kills}</b>`;
  $('order').innerHTML = game.order.filter(u => u.alive || u === active).map(u => {
    const idx = game.order.indexOf(u);
    const cls = ['chip', u.side, u === active ? 'now' : '', idx < game.turnIdx ? 'done' : ''].join(' ');
    return `<div class="${cls}">${u.glyph} ${u.boss ? 'WARDEN' : u.name}<small>spd ${u.speed} · ${u.hp}hp</small></div>`;
  }).join('');
  if (active) {
    const terr = terrainAt(game, active.x, active.y);
    $('unitCard').innerHTML =
      `<div class="name">${active.glyph} ${active.name} <span class="dim">— ${active.cls}${active.side === 'foe' ? ' (foe)' : ''}</span></div>` +
      `<div class="hpbar ${active.side === 'foe' ? 'foe' : ''}"><i style="width:${100 * active.hp / active.maxHp}%"></i></div>` +
      `HP <b>${active.hp}/${active.maxHp}</b> · ATK <b>${active.atk}</b> · DEF <b>${active.def}</b> · ` +
      `Move <b>${active.rooted > 0 ? '0 (rooted 📌)' : active.move}</b> · Range <b>${effectiveRange(game, active)}</b><br>` +
      `<span class="dim">Standing on ${terr.name}${isFlooded(game, active.y) ? ' · 🌊 flooded (−4/round)' : ''}</span>` +
      (active.ability ? `<br>✦ <b>${active.ability}</b> ${active.cooldown > 0 ? `<span class="bad">(ready in ${active.cooldown})</span>` : '<span class="good">(ready — Q)</span>'}<br><span class="dim">${active.abilityText}</span>` : '');
  }
  $('log').innerHTML = game.log.slice(0, 7).map(line => `<div>${line}</div>`).join('');
  const heroTurn = active && active.side === 'hero' && !game.over && !busy;
  $('abilityBtn').disabled = !(heroTurn && active.ability && active.cooldown === 0 && !active.acted);
  $('abilityBtn').textContent = ui.abilityMode ? '✦ Pick a violet target…' : `✦ ${active?.ability || 'Ability'} (Q)`;
  $('waitBtn').disabled = !heroTurn;
  updatePreview();
  if (game.over) showOverlay();
}

function updatePreview() {
  const active = activeUnit(game);
  const box = $('preview');
  if (!active || active.side !== 'hero' || game.over) {
    box.innerHTML = game.over ? '<span class="big">Battle over.</span>' : '<span class="dim">Enemy is moving… watch the red rings: that is their reach next turn.</span>';
    return;
  }
  const hovered = ui.hover ? unitAt(game, ui.hover.x, ui.hover.y) : null;
  if (hovered && hovered.side === 'foe' && attackTargets(game, active).includes(hovered)) {
    const p = damagePreview(game, active, hovered);
    box.innerHTML = `<span class="big">${active.name} → ${hovered.name}: ${p.dmg} damage</span>` +
      `${p.lethal ? ' <span class="bad">☠ LETHAL</span>' : ''}<br>` +
      `<span class="dim">ATK ${active.atk} − DEF ${hovered.def}${p.cover ? ' − cover 3' : ''}${p.flank ? ' + flank 2' : ''}` +
      ` · foe HP ${hovered.hp} → ${Math.max(0, hovered.hp - p.dmg)}</span>`;
    return;
  }
  const targets = attackTargets(game, active);
  if (ui.abilityMode) {
    box.innerHTML = `<span class="big">✦ ${active.ability}</span><br><span class="dim">${active.abilityText} Click a violet-ringed unit.</span>`;
  } else if (targets.length && !active.acted) {
    box.innerHTML = targets.map(foe => {
      const p = damagePreview(game, active, foe);
      return `<span class="big">−${p.dmg}</span> to <b>${foe.name}</b> (${foe.hp}hp)${p.lethal ? ' <span class="bad">☠ lethal</span>' : ''}`;
    }).join('<br>') + '<br><span class="dim">Click a red-ringed foe to strike.</span>';
  } else if (!active.moved) {
    box.innerHTML = `<span class="big">Move ${active.name}</span> — blue tiles show reach (number = cost).<br>` +
      `<span class="dim">Red wash = strike range ${effectiveRange(game, active)}. End north of the 🌊 tide line.</span>`;
  } else {
    box.innerHTML = `<span class="big">${active.name} has moved.</span><br><span class="dim">No foe in range — Space to wait, or Q for ${active.ability || 'ability'}.</span>`;
  }
}

function showOverlay() {
  const ov = $('overlay');
  ov.style.display = 'flex';
  if (game.over === 'campaign') {
    $('ovTitle').textContent = '🏆 THE COAST IS FREE';
    $('ovText').innerHTML = `The Tidewarden breaks and the tide goes out for good.<br>` +
      `Campaign won in <b>${game.round} rounds</b> on the final map · <b>${game.kills} kills</b> · <b>${game.damageDealt} damage dealt</b>.<br>Press <b>R</b> to play the campaign again.`;
    sfx.win();
  } else if (game.over === 'map') {
    $('ovTitle').textContent = '🏆 MAP CLEARED';
    $('ovText').innerHTML = `${game.map.name} is yours — ${game.kills} kills, ${game.damageDealt} damage dealt, round ${game.round}.<br>` +
      `Next: <b>${MAPS[game.mapIndex + 1].name}</b> — ${MAPS[game.mapIndex + 1].goal}<br>Press <b>Enter</b> to advance.`;
    sfx.win();
  } else {
    $('ovTitle').textContent = '🌊 THE TIDE TAKES ALL';
    $('ovText').innerHTML = `Your banner drowns on ${game.map.name} in round ${game.round} with ${livingFoes(game).length} foes standing.<br>Press <b>R</b> to retry the map — keep moving north, use reedwood cover, flank for +2.`;
    sfx.lose();
  }
}

function afterHeroAction() {
  ui.abilityMode = false; ui.abilityTargets = [];
  const active = activeUnit(game);
  if (game.over || (active.moved && active.acted)) { endTurn(game); }
  refreshPanels();
  maybeRunFoes();
}

function maybeRunFoes() {
  if (game.over || busy) return;
  const active = activeUnit(game);
  if (!active || active.side === 'hero') return;
  busy = true; refreshPanels();
  const step = () => {
    const unit = activeUnit(game);
    if (game.over || !unit || unit.side === 'hero') { busy = false; refreshPanels(); return; }
    const before = game.tideRows;
    const result = runFoeTurn(game, unit);
    ui.flash = { x: unit.x, y: unit.y };
    if (result.dealt) sfx.hit();
    endTurn(game);
    if (game.tideRows > before) sfx.tide();
    refreshPanels();
    setTimeout(step, shot ? 0 : 620);
  };
  setTimeout(step, shot ? 0 : 450);
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / TILE);
  const y = Math.floor((event.clientY - rect.top) / TILE);
  return x >= 0 && y >= 0 && x < 12 && y < 9 ? { x, y } : null;
}

function clickTile(tile) {
  if (!tile || busy || game.over) return;
  const active = activeUnit(game);
  if (!active || active.side !== 'hero') return;
  ui.cursor = tile;
  const clicked = unitAt(game, tile.x, tile.y);
  if (ui.abilityMode) {
    const target = ui.abilityTargets.find(u => u.x === tile.x && u.y === tile.y);
    if (target) {
      useAbility(game, active, target);
      ui.flash = { x: target.x, y: target.y };
      active.cls === 'Lanternbearer' ? sfx.heal() : sfx.ability();
      afterHeroAction();
    }
    return;
  }
  if (clicked && clicked.side === 'foe' && !active.acted && attackTargets(game, active).includes(clicked)) {
    const wasAlive = clicked.alive;
    attack(game, active, clicked);
    ui.flash = { x: clicked.x, y: clicked.y };
    wasAlive && !clicked.alive ? sfx.kill() : sfx.hit();
    afterHeroAction();
    return;
  }
  if (!active.moved && reachableTiles(game, active).has(tile.x + ',' + tile.y)) {
    moveUnit(game, active, tile.x, tile.y);
    sfx.move();
    afterHeroAction();
    return;
  }
  refreshPanels();
}

canvas.addEventListener('click', event => clickTile(tileFromEvent(event)));
canvas.addEventListener('mousemove', event => { ui.hover = tileFromEvent(event); updatePreview(); });

function toggleAbility() {
  const active = activeUnit(game);
  if (!active || active.side !== 'hero' || busy || game.over) return;
  if (ui.abilityMode) { ui.abilityMode = false; ui.abilityTargets = []; refreshPanels(); return; }
  const targets = abilityTargets(game, active);
  if (!targets.length) return;
  if (targets.length === 1 && targets[0] === active) { // self ability fires at once
    useAbility(game, active, active); sfx.ability(); afterHeroAction(); return;
  }
  ui.abilityMode = true; ui.abilityTargets = targets; refreshPanels();
}

function waitTurn() {
  const active = activeUnit(game);
  if (!active || active.side !== 'hero' || busy || game.over) return;
  active.moved = true; active.acted = true;
  game.log.unshift(`⏳ ${active.name} waits.`);
  afterHeroAction();
}

function restart(nextMap = false) {
  $('overlay').style.display = 'none';
  game = createGame(nextMap ? Math.min(2, game.mapIndex + 1) : (game.over === 'campaign' ? 0 : game.mapIndex), seed);
  ui.abilityMode = false; ui.flash = null; busy = false;
  refreshPanels(); maybeRunFoes();
}

$('abilityBtn').addEventListener('click', toggleAbility);
$('waitBtn').addEventListener('click', waitTurn);
$('restartBtn').addEventListener('click', () => restart(false));

window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  const active = activeUnit(game);
  if (game.over === 'map' && key === 'enter') return restart(true);
  if (key === 'r') return restart(false);
  if (key === 'q') return toggleAbility();
  if (key === ' ' || key === 'spacebar') { event.preventDefault(); return waitTurn(); }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[key]) {
    event.preventDefault();
    const base = ui.cursor || (active ? { x: active.x, y: active.y } : { x: 0, y: 0 });
    ui.cursor = { x: Math.max(0, Math.min(11, base.x + dirs[key][0])), y: Math.max(0, Math.min(8, base.y + dirs[key][1])) };
    ui.hover = ui.cursor; updatePreview();
  }
  if (key === 'enter' && ui.cursor) clickTile(ui.cursor);
});

function frame(t) {
  drawBoard(ctx, game, ui, t);
  requestAnimationFrame(frame);
}
refreshPanels();
maybeRunFoes();
requestAnimationFrame(frame);
// Exposed for logic tests / screenshot staging checks.
window.__tidewall = { get game() { return game; }, ui };
