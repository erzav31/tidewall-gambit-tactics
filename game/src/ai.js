// Tidewall Gambit — enemy AI. Each foe scores every tile it can reach by the best attack it
// could make from there (kill > damage > closing distance), flees floodwater, prefers cover,
// and ranged foes keep their distance instead of walking into melee.
import { reachableTiles, attackTargets, damagePreview, manhattan, isFlooded, terrainAt, moveUnit, attack, effectiveRange, livingHeroes } from './state.js';

function bestShotFrom(game, foe, x, y) {
  const ghost = { ...foe, x, y };
  const range = foe.range + (terrainAt(game, x, y).hill ? 1 : 0);
  let best = null;
  for (const hero of livingHeroes(game)) {
    if (manhattan(ghost, hero) > range) continue;
    const { dmg, lethal } = damagePreview(game, ghost, hero);
    const score = dmg * 10 + (lethal ? 500 : 0) + (hero.maxHp - hero.hp); // finish the wounded
    if (!best || score > best.score) best = { hero, dmg, score };
  }
  return best;
}

export function planFoeTurn(game, foe) {
  const tiles = [[foe.x, foe.y], ...[...reachableTiles(game, foe).keys()].map(k => k.split(',').map(Number))];
  let best = null;
  for (const [x, y] of tiles) {
    const shot = bestShotFrom(game, foe, x, y);
    const nearest = Math.min(...livingHeroes(game).map(h => Math.abs(h.x - x) + Math.abs(h.y - y)));
    let score = shot ? 1000 + shot.score : -nearest * 12;
    if (isFlooded(game, y)) score -= 260;                       // get out of the water
    if (terrainAt(game, x, y).cover) score += 25;               // reedwood cover
    if (terrainAt(game, x, y).hill && foe.range > 1) score += 30; // hill extends ranged reach
    if (foe.range > 1 && nearest <= 1) score -= 90;             // archers don't hug blades
    score += game.rng() * 4;                                    // tiny jitter, seeded
    if (!best || score > best.score) best = { x, y, shot, score };
  }
  return best;
}

// Executes one full foe activation; returns a short summary for the log/tests.
export function runFoeTurn(game, foe) {
  const plan = planFoeTurn(game, foe);
  let moved = false, dealt = 0, targetName = null;
  if (plan.x !== foe.x || plan.y !== foe.y) moved = moveUnit(game, foe, plan.x, plan.y);
  const targets = attackTargets(game, foe);
  if (targets.length) {
    targets.sort((a, b) => damagePreview(game, foe, b).dmg - damagePreview(game, foe, a).dmg || a.hp - b.hp);
    targetName = targets[0].name;
    dealt = attack(game, foe, targets[0]);
  }
  foe.acted = true;
  return { moved, dealt, targetName, range: effectiveRange(game, foe) };
}
