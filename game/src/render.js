// Tidewall Gambit — canvas renderer. Board is 12×9 tiles of 65px (780×585) plus a 27px
// coordinate strip. Units are drawn as distinct silhouettes per class with glyph, HP bar and
// name plate, so the screenshot reads without a legend. Range overlays never hide the board:
// translucent fills with bold outlines, attackable foes get a red ring + damage number.
import { COLS, ROWS, TILE } from './config.js';
import { terrainAt, isFlooded, reachableTiles, strikeTiles, attackTargets, damagePreview, activeUnit } from './state.js';

const TERRAIN_FILL = { '.': ['#7fae56', '#74a24e'], 'f': ['#3f7a3a', '#386e34'], 'h': ['#c2a15c', '#b5944f'],
                       'w': ['#6b7280', '#5f6773'], '~': ['#3d8fa8', '#358198'] };

function shapePath(ctx, shape, cx, cy, r) {
  ctx.beginPath();
  if (shape === 'circle') ctx.arc(cx, cy, r, 0, Math.PI * 2);
  else if (shape === 'diamond') { ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); }
  else if (shape === 'triangle') { ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy + r * 0.85); ctx.lineTo(cx - r, cy + r * 0.85); ctx.closePath(); }
  else if (shape === 'square') ctx.rect(cx - r * 0.88, cy - r * 0.88, r * 1.76, r * 1.76);
  else { // star / hex: polygon with alternating radius for star
    const points = shape === 'star' ? 10 : 6;
    for (let i = 0; i < points; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / points;
      const rad = shape === 'star' && i % 2 ? r * 0.62 : r;
      const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  }
}

function drawTerrain(ctx, game, ch, x, y, t) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = TERRAIN_FILL[ch][(x + y) % 2];
  ctx.fillRect(px, py, TILE, TILE);
  ctx.save();
  ctx.translate(px, py);
  if (ch === 'f') { // reedwood: three canopy blobs
    ctx.fillStyle = '#2c5c2a';
    for (const [cx, cy, r] of [[20, 24, 15], [44, 20, 13], [32, 42, 16]]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#57a047';
    for (const [cx, cy, r] of [[16, 18, 8], [40, 14, 7], [28, 36, 9]]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === 'h') { // dune hill: chevrons
    ctx.strokeStyle = '#8a6d33'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const off of [0, 14]) {
      ctx.beginPath(); ctx.moveTo(14, 44 - off); ctx.lineTo(32, 26 - off); ctx.lineTo(50, 44 - off); ctx.stroke();
    }
  } else if (ch === 'w') { // broken seawall: stone blocks
    ctx.fillStyle = '#4b5563'; ctx.fillRect(3, 10, 59, 45);
    ctx.strokeStyle = '#374151'; ctx.lineWidth = 3;
    ctx.strokeRect(3, 10, 59, 45);
    ctx.beginPath(); ctx.moveTo(3, 32); ctx.lineTo(62, 32); ctx.moveTo(22, 10); ctx.lineTo(22, 32);
    ctx.moveTo(44, 32); ctx.lineTo(44, 55); ctx.stroke();
  } else if (ch === '~') { // channel waves
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const wy of [22, 40]) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) ctx.lineTo(8 + i * 12, wy + Math.sin(t / 300 + i + x) * 3);
      ctx.stroke();
    }
  } else { // plain: sparse grass tufts, deterministic per tile
    ctx.strokeStyle = 'rgba(46,90,40,.5)'; ctx.lineWidth = 2;
    const s = (x * 31 + y * 17) % 40;
    for (const [gx, gy] of [[12 + s % 20, 46], [40 - s % 16, 20]]) {
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 9);
      ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 10); ctx.stroke();
    }
  }
  ctx.restore();
  if (isFlooded(game, y)) { // tide water over the tile, animated
    const grad = ctx.createLinearGradient(px, py, px, py + TILE);
    grad.addColorStop(0, 'rgba(14,116,164,.72)'); grad.addColorStop(1, 'rgba(8,64,110,.88)');
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(186,240,253,.8)'; ctx.lineWidth = 2.5; ctx.beginPath();
    for (let i = 0; i <= 6; i++) ctx.lineTo(px + i * (TILE / 6), py + 8 + Math.sin(t / 260 + i * 1.3 + x) * 3);
    ctx.stroke();
    ctx.font = 'bold 13px Georgia'; ctx.fillStyle = '#e0f2fe'; ctx.textAlign = 'center';
    ctx.fillText('🌊 −4', px + TILE / 2, py + TILE - 6);
  }
}

function drawUnit(ctx, game, u, t, isActive) {
  const cx = u.x * TILE + TILE / 2, cy = u.y * TILE + TILE / 2 - 4;
  const r = u.boss ? 27 : 23;
  ctx.save();
  if (isActive) { // pulsing gold halo under the active unit
    ctx.strokeStyle = `rgba(255,215,94,${0.75 + Math.sin(t / 180) * 0.25})`;
    ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, r + 7, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
  shapePath(ctx, u.shape, cx, cy, r);
  const grad = ctx.createRadialGradient(cx - 8, cy - 10, 4, cx, cy, r + 4);
  if (u.side === 'hero') { grad.addColorStop(0, '#38bdf8'); grad.addColorStop(1, '#075985'); }
  else if (u.boss) { grad.addColorStop(0, '#f59e0b'); grad.addColorStop(1, '#7c2d12'); }
  else { grad.addColorStop(0, '#f87171'); grad.addColorStop(1, '#7f1d1d'); }
  ctx.fillStyle = grad; ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.lineWidth = 3; ctx.strokeStyle = u.side === 'hero' ? '#e0f2fe' : '#fee2e2'; ctx.stroke();
  ctx.font = `${u.boss ? 26 : 21}px Georgia`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(u.glyph, cx, cy + 1);
  if (u.guarding) { ctx.font = '16px Georgia'; ctx.fillText('🛡', cx + r - 2, cy - r + 4); }
  if (u.rooted > 0) { ctx.font = '15px Georgia'; ctx.fillText('📌', cx - r + 2, cy - r + 4); }
  // name plate + HP bar under the unit
  ctx.font = 'bold 11.5px Georgia';
  const label = u.boss ? 'TIDEWARDEN' : u.name;
  const w = Math.max(46, ctx.measureText(label).width + 10);
  ctx.fillStyle = 'rgba(4,12,20,.82)';
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy + r - 3, w, 24, 5); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(label, cx, cy + r + 5);
  ctx.fillStyle = '#3f1d24'; ctx.fillRect(cx - w / 2 + 3, cy + r + 12, w - 6, 6);
  ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#4ade80' : '#f87171';
  ctx.fillRect(cx - w / 2 + 3, cy + r + 12, (w - 6) * Math.max(0, u.hp / u.maxHp), 6);
  ctx.font = 'bold 10px Georgia'; ctx.fillStyle = '#e8f1f8';
  ctx.fillText(`${u.hp}/${u.maxHp}`, cx, cy + r + 15.5);
  ctx.restore();
}

export function drawBoard(ctx, game, ui, t) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE + 27);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrain(ctx, game, game.map.grid[y][x], x, y, t);
  const active = activeUnit(game);
  const heroTurn = active && active.side === 'hero' && !game.over;
  if (heroTurn && !active.moved && !ui.abilityMode) { // blue move range with cost numbers
    for (const [key, cost] of reachableTiles(game, active)) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillStyle = 'rgba(56,189,248,.34)'; ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(125,211,252,.9)'; ctx.lineWidth = 2;
      ctx.strokeRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.font = 'bold 12px Georgia'; ctx.fillStyle = '#e0f2fe'; ctx.textAlign = 'left';
      ctx.fillText(cost, x * TILE + 6, y * TILE + 16);
    }
  }
  if (heroTurn && !active.acted) { // red strike range + damage numbers on foes in reach
    ctx.fillStyle = 'rgba(239,68,68,.24)';
    for (const key of strikeTiles(game, active)) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    }
    for (const foe of attackTargets(game, active)) {
      const { dmg, lethal } = damagePreview(game, active, foe);
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 4;
      ctx.strokeRect(foe.x * TILE + 3, foe.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = lethal ? '#dc2626' : '#7f1d1d';
      ctx.beginPath(); ctx.roundRect(foe.x * TILE + TILE - 40, foe.y * TILE + 3, 37, 20, 5); ctx.fill();
      ctx.font = 'bold 13px Georgia'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText(lethal ? `☠ ${dmg}` : `−${dmg}`, foe.x * TILE + TILE - 21, foe.y * TILE + 17);
    }
  }
  if (ui.abilityMode && heroTurn) { // violet ability targets
    for (const target of ui.abilityTargets) {
      ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(target.x * TILE + TILE / 2, target.y * TILE + TILE / 2, 30, 0, Math.PI * 2); ctx.stroke();
      ctx.font = 'bold 15px Georgia'; ctx.fillStyle = '#e9d5ff'; ctx.textAlign = 'center';
      ctx.fillText('✦ ABILITY', target.x * TILE + TILE / 2, target.y * TILE + 14);
    }
  }
  // grid lines + coordinates
  ctx.strokeStyle = 'rgba(10,25,40,.35)'; ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(x * TILE, 0); ctx.lineTo(x * TILE, ROWS * TILE); ctx.stroke(); }
  for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * TILE); ctx.lineTo(COLS * TILE, y * TILE); ctx.stroke(); }
  ctx.fillStyle = '#0b1622'; ctx.fillRect(0, ROWS * TILE, COLS * TILE, 27);
  ctx.font = 'bold 13px Georgia'; ctx.fillStyle = '#9fc3dd'; ctx.textAlign = 'center';
  for (let x = 0; x < COLS; x++) ctx.fillText(String.fromCharCode(65 + x), x * TILE + TILE / 2, ROWS * TILE + 19);
  // tide warning line on the next row to flood
  const nextRow = ROWS - game.tideRows - 1;
  if (nextRow >= 0) {
    ctx.strokeStyle = `rgba(45,212,191,${0.6 + Math.sin(t / 200) * 0.4})`; ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.moveTo(0, (nextRow + 1) * TILE); ctx.lineTo(COLS * TILE, (nextRow + 1) * TILE); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = 'bold 13px Georgia'; ctx.fillStyle = '#99f6e4'; ctx.textAlign = 'right';
    ctx.fillText('🌊 tide line — floods next rise', COLS * TILE - 8, (nextRow + 1) * TILE - 7);
  }
  if (ui.cursor) {
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3.5;
    ctx.strokeRect(ui.cursor.x * TILE + 4, ui.cursor.y * TILE + 4, TILE - 8, TILE - 8);
  }
  for (const u of game.units) if (u.alive) drawUnit(ctx, game, u, t, u === active);
  if (ui.flash) { // hit flash ring
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(ui.flash.x * TILE + TILE / 2, ui.flash.y * TILE + TILE / 2, 34, 0, Math.PI * 2); ctx.stroke();
  }
}

export { terrainAt };
