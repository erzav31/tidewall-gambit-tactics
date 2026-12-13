// Tidewall Gambit — static data: the 5 hero classes, 7 foe kinds, terrain and the 3 campaign maps.
// The twist: every 2 rounds the tide floods one more row from the south edge. Flooded tiles deal
// 4 damage at round start and cost double movement, so the whole battle is pushed north into the foe.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 65;
export const TIDE_EVERY = 2;      // rounds between tide rises
export const FLOOD_DAMAGE = 4;

// glyph: drawn inside the unit disc; shape: silhouette family so classes read at a glance.
export const HEROES = [
  { id: 'blade',  name: 'Mara',  cls: 'Tideblade', glyph: '⚔', shape: 'diamond', hp: 36, atk: 11, def: 3, move: 5, range: 1, speed: 9,
    ability: 'Riposte Stance', abilityText: 'Guard: take half damage and counter for 6 until your next turn.', cooldown: 3 },
  { id: 'archer', name: 'Fen',   cls: 'Longbow',   glyph: '🏹', shape: 'triangle', hp: 28, atk: 10, def: 2, move: 5, range: 3, speed: 11,
    ability: 'Pinning Shot', abilityText: 'Range 4 shot for 7 that roots the foe (move 0) for 1 round.', cooldown: 3 },
  { id: 'mage',   name: 'Isolde', cls: 'Stormcaller', glyph: '⚡', shape: 'star', hp: 22, atk: 12, def: 0, move: 4, range: 2, speed: 7,
    ability: 'Chain Lightning', abilityText: 'Hit a foe within 3 for 8, arcing 5 to every foe beside it.', cooldown: 4 },
  { id: 'cleric', name: 'Bram',  cls: 'Lanternbearer', glyph: '✚', shape: 'circle', hp: 28, atk: 7, def: 2, move: 5, range: 1, speed: 8,
    ability: 'Lantern Mend', abilityText: 'Heal an ally within 3 for 14 and cleanse root.', cooldown: 3 },
  { id: 'lancer', name: 'Sable', cls: 'Pikewarden', glyph: '♞', shape: 'hex', hp: 32, atk: 10, def: 2, move: 6, range: 2, speed: 10,
    ability: 'Piercing Charge', abilityText: 'Strike through a foe within 2: 9 to it and 9 to the foe behind it.', cooldown: 3 },
];

export const FOES = {
  husk:    { cls: 'Brine Husk',   glyph: '☠', shape: 'square', hp: 16, atk: 6,  def: 1, move: 4, range: 1, speed: 6 },
  spitter: { cls: 'Foamspitter',  glyph: '◉', shape: 'triangle', hp: 13, atk: 7, def: 0, move: 4, range: 3, speed: 8 },
  brute:   { cls: 'Reef Brute',   glyph: '⬣', shape: 'hex',    hp: 30, atk: 9, def: 3, move: 3, range: 1, speed: 4 },
  eel:     { cls: 'Glass Eel',    glyph: '∿', shape: 'diamond', hp: 12, atk: 7, def: 0, move: 7, range: 1, speed: 12 },
  acolyte: { cls: 'Drown Acolyte', glyph: '☾', shape: 'star',  hp: 15, atk: 8,  def: 1, move: 4, range: 2, speed: 7 },
  crab:    { cls: 'Siege Crab',   glyph: '♋', shape: 'square', hp: 32, atk: 8,  def: 3, move: 2, range: 1, speed: 3 },
  warden:  { cls: 'THE TIDEWARDEN', glyph: '♛', shape: 'star', hp: 44, atk: 10, def: 3, move: 4, range: 2, speed: 9, boss: true },
};

// terrain chars: . sand/grass plain, f forest (cover: -3 damage taken, cost 2), h hill (+1 range, cost 2),
// w wall (impassable, blocks nothing else), ~ shallow channel (cost 2)
export const TERRAIN = {
  '.': { name: 'Open ground', cost: 1 },
  'f': { name: 'Reedwood (cover −3 dmg)', cost: 2, cover: 3 },
  'h': { name: 'Dune hill (+1 range)', cost: 2, hill: true },
  'w': { name: 'Broken seawall', cost: Infinity },
  '~': { name: 'Shallow channel', cost: 2 },
};

// Each map: 9 rows of 12 chars (row 0 = north, where the foes hold), hero spawns, foe list.
// The tide floods from row 8 upward, so heroes start in the south and must advance.
export const MAPS = [
  {
    name: 'The Drowning Causeway',
    goal: 'Rout all 7 foes before the tide takes the causeway.',
    grid: [
      '....ww......',
      '..f....f..h.',
      '....~~......',
      '.h..~~...f..',
      '.....ww.....',
      '..f......f..',
      '....h.......',
      '.f......h.f.',
      '............',
    ],
    heroes: [[2, 8], [4, 8], [6, 8], [8, 8], [10, 8]],
    foes: [
      ['husk', 3, 2], ['husk', 8, 2], ['spitter', 6, 1], ['eel', 10, 3],
      ['acolyte', 5, 3], ['brute', 6, 4], ['husk', 1, 4],
    ],
  },
  {
    name: 'Reedwood Ambush',
    goal: 'Glass Eels hunt your back line — rout all 8 foes.',
    grid: [
      '..f..ww..f..',
      '.f......h...',
      '...ff..ff...',
      'h....~~....f',
      '..f..~~..f..',
      '.f...ww.....',
      '....f....h..',
      '..h......f..',
      '............',
    ],
    heroes: [[1, 8], [3, 8], [5, 8], [8, 8], [10, 8]],
    foes: [
      ['eel', 0, 3], ['eel', 11, 3], ['spitter', 3, 1], ['spitter', 8, 1],
      ['brute', 5, 3], ['acolyte', 6, 2], ['husk', 4, 4], ['husk', 7, 4],
    ],
  },
  {
    name: 'The Tidewarden’s Gate',
    goal: 'Break THE TIDEWARDEN and his 5 guards at the seawall gate.',
    grid: [
      'wwwww..wwwww',
      '....f..f....',
      '.h........h.',
      '...ww..ww...',
      '..f......f..',
      '.....hh.....',
      '.f........f.',
      '....~..~....',
      '............',
    ],
    heroes: [[2, 8], [4, 8], [6, 8], [8, 8], [10, 8]],
    foes: [
      ['warden', 6, 1], ['crab', 5, 2], ['crab', 7, 2], ['acolyte', 3, 1],
      ['eel', 1, 4], ['spitter', 10, 3],
    ],
  },
];
