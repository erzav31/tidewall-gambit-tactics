// Tidewall Gambit — screenshot staging. ?shot=play|boss|win builds a real mid-battle position
// by playing the actual rules (moves, attacks, abilities, foe turns, tide rises), then leaves
// a hero active with move + strike ranges on screen. Nothing is faked or composited.
import { createGame, activeUnit, endTurn, moveUnit, attack, attackTargets, useAbility,
         abilityTargets, reachableTiles, livingFoes, damagePreview } from './state.js';
import { runFoeTurn } from './ai.js';

function heroByName(game, name) { return game.units.find(u => u.name === name); }

// Competent hero driver for staging: heal the wounded, fire abilities at clusters,
// focus the weakest foe in reach, otherwise advance to the tile with the best next shot.
function autoHero(game, hero) {
  const abilities = abilityTargets(game, hero);
  if (hero.cls === 'Lanternbearer' && abilities.length) {
    const hurt = abilities.filter(u => u.hp <= u.maxHp - 8).sort((a, b) => a.hp - b.hp)[0];
    if (hurt) { useAbility(game, hero, hurt); return; }
  }
  if (hero.cls === 'Stormcaller' && abilities.length) {
    const clustered = abilities.find(t => livingFoes(game).some(f => f !== t && Math.abs(f.x - t.x) + Math.abs(f.y - t.y) === 1));
    if (clustered) { useAbility(game, hero, clustered); return; }
  }
  if (hero.cls === 'Tideblade' && hero.hp <= 14 && abilities.length) { useAbility(game, hero, hero); return; }
  let targets = attackTargets(game, hero);
  if (!targets.length) {
    const foes = livingFoes(game);
    const tiles = [[hero.x, hero.y], ...[...reachableTiles(game, hero).keys()].map(k => k.split(',').map(Number))];
    tiles.sort((a, b) => {
      const score = ([x, y]) => {
        const nearest = Math.min(...foes.map(f => Math.abs(f.x - x) + Math.abs(f.y - y)));
        const canShoot = nearest <= hero.range ? -100 : 0;
        const tooClose = hero.range > 1 && nearest <= 1 ? 40 : 0;
        return canShoot + tooClose + nearest * 4 + y; // prefer north, out of the tide
      };
      return score(a) - score(b);
    });
    if (tiles[0][0] !== hero.x || tiles[0][1] !== hero.y) moveUnit(game, hero, tiles[0][0], tiles[0][1]);
    targets = attackTargets(game, hero);
  }
  if (targets.length) {
    targets.sort((a, b) => (damagePreview(game, hero, b).lethal - damagePreview(game, hero, a).lethal) || a.hp - b.hp);
    attack(game, hero, targets[0]);
  } else if (hero.cls === 'Longbow' && abilities.length) {
    useAbility(game, hero, abilities.sort((a, b) => b.speed - a.speed)[0]); // pin the fastest foe
  }
}

function playUntil(game, stop) {
  let guard = 0;
  while (!game.over && guard++ < 600) {
    const unit = activeUnit(game);
    if (!unit || stop(game, unit)) break;
    if (unit.side === 'foe') runFoeTurn(game, unit);
    else autoHero(game, unit);
    endTurn(game);
  }
  return game;
}

export function stagedGame(shot, seed = 7) {
  if (shot === 'boss') {
    // Map 3, round 3: tide has flooded the south row, archer Fen to act vs the Warden's guard.
    return playUntil(createGame(2, seed), (g, u) => g.round === 3 && u.name === 'Fen');
  }
  if (shot === 'win') {
    // Full auto-battle of the final map through the real rules to the campaign-end overlay.
    return playUntil(createGame(2, seed), () => false);
  }
  // Cover shot: map 1, round 3, tide up one row, Fen active with move + strike ranges showing.
  const game = playUntil(createGame(0, seed), (g, u) => g.round === 3 && u.name === 'Fen');
  const fen = heroByName(game, 'Fen');
  if (fen.alive) { fen.moved = false; fen.acted = false; }
  return game;
}

export { heroByName, autoHero, playUntil };
