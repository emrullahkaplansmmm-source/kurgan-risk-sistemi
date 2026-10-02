export const MAP_SIZE = 16;
export const TICK_MS = 650;

export const UNIT_BLUEPRINTS = {
  soldier: {
    label: 'Asker',
    icon: '🪖',
    hp: 62,
    attack: 11,
    range: 1,
    speed: 1,
    gold: 55,
    energy: 10,
    reward: 24,
  },
  tank: {
    label: 'Tank',
    icon: '🛡️',
    hp: 145,
    attack: 24,
    range: 2,
    speed: 1,
    gold: 145,
    energy: 32,
    reward: 58,
  },
};

export const TOWER_BLUEPRINT = {
  label: 'Savunma Kulesi',
  icon: '🗼',
  hp: 175,
  attack: 18,
  range: 3,
  gold: 120,
  energy: 42,
};

const BASE_STATS = {
  player: { hp: 620, x: 1, y: 13, icon: '🐯', label: 'Kaplan Üssü' },
  enemy: { hp: 620, x: 14, y: 2, icon: '☠️', label: 'Düşman Üssü' },
};

export const TOWER_SLOTS = [
  { x: 3, y: 10 },
  { x: 5, y: 13 },
  { x: 10, y: 2 },
  { x: 12, y: 5 },
];

export const terrainFor = (x, y) => {
  const ridge = (x === 7 && y > 2 && y < 13) || (x === 8 && y > 3 && y < 12);
  const ore = (x === 2 && y === 11) || (x === 13 && y === 4) || (x === 5 && y === 6) || (x === 10 && y === 9);
  if (ridge) return 'ridge';
  if (ore) return 'ore';
  if ((x + y) % 7 === 0) return 'forest';
  return 'plain';
};

const makeUnit = (type, team, idSeed, level = 1, spawn = team === 'player' ? { x: 2, y: 13 } : { x: 13, y: 2 }) => {
  const blueprint = UNIT_BLUEPRINTS[type];
  const hp = blueprint.hp + (level - 1) * (type === 'tank' ? 12 : 6);
  return {
    id: `${team}-${type}-${idSeed}`,
    type,
    team,
    x: spawn.x,
    y: spawn.y,
    hp,
    maxHp: hp,
    attack: blueprint.attack + (level - 1),
    attackCooldown: 0,
  };
};

export const createInitialGame = () => ({
  running: false,
  tick: 0,
  level: 1,
  nextEnemyWave: 8,
  nextEntityId: 0,
  message: 'Komutan, savaşı başlat ve Kaplan Üssü’nü koru.',
  resources: { gold: 320, energy: 130 },
  enemyResources: { gold: 260, energy: 110 },
  bases: {
    player: { ...BASE_STATS.player, team: 'player', maxHp: BASE_STATS.player.hp },
    enemy: { ...BASE_STATS.enemy, team: 'enemy', maxHp: BASE_STATS.enemy.hp },
  },
  units: [makeUnit('soldier', 'player', 'initial'), makeUnit('soldier', 'enemy', 'initial')],
  towers: [
    { id: 'player-tower-home', team: 'player', x: 3, y: 12, hp: 175, maxHp: 175, attackCooldown: 0 },
    { id: 'enemy-tower-home', team: 'enemy', x: 12, y: 3, hp: 175, maxHp: 175, attackCooldown: 0 },
  ],
  explosions: [],
  mines: [
    { id: 'mine-1', x: 2, y: 11, amount: 185 },
    { id: 'mine-2', x: 13, y: 4, amount: 220 },
    { id: 'mine-3', x: 5, y: 6, amount: 260 },
    { id: 'mine-4', x: 10, y: 9, amount: 175 },
  ],
  winner: null,
});

const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const cellOccupied = (game, x, y) => {
  if (game.units.some((unit) => unit.x === x && unit.y === y && unit.hp > 0)) return true;
  if (game.towers.some((tower) => tower.x === x && tower.y === y && tower.hp > 0)) return true;
  return Object.values(game.bases).some((base) => base.x === x && base.y === y && base.hp > 0);
};

const findTarget = (actor, game, range) => {
  const enemies = [
    ...game.units.filter((unit) => unit.team !== actor.team && unit.hp > 0),
    ...game.towers.filter((tower) => tower.team !== actor.team && tower.hp > 0),
    game.bases[actor.team === 'player' ? 'enemy' : 'player'],
  ];
  return enemies
    .filter((target) => target.hp > 0 && distance(actor, target) <= range)
    .sort((a, b) => distance(actor, a) - distance(actor, b))[0];
};

const damageTarget = (draft, target, damage) => {
  if (!target) return;
  target.hp = Math.max(0, target.hp - damage);
  if (target.hp === 0) {
    draft.explosions.push({ id: `boom-${draft.nextEntityId++}`, x: target.x, y: target.y, ttl: 4 });
    if (target.team === 'enemy') {
      draft.resources.gold += target.type ? UNIT_BLUEPRINTS[target.type].reward : 90;
    }
  }
};

const moveTowardEnemyBase = (unit, game) => {
  const targetBase = game.bases[unit.team === 'player' ? 'enemy' : 'player'];
  // Search around ridges rather than requiring every step to approach the base.
  const range = UNIT_BLUEPRINTS[unit.type].range;
  const queue = [{ x: unit.x, y: unit.y, first: null }];
  const seen = new Set([`${unit.x},${unit.y}`]);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const cell = queue[cursor];
    if (cell.first && distance(cell, targetBase) <= range) {
      unit.x = cell.first.x;
      unit.y = cell.first.y;
      return;
    }
    const neighbors = [
      { x: cell.x + 1, y: cell.y }, { x: cell.x - 1, y: cell.y },
      { x: cell.x, y: cell.y + 1 }, { x: cell.x, y: cell.y - 1 },
    ].sort((a, b) => distance(a, targetBase) - distance(b, targetBase));
    for (const next of neighbors) {
      const key = `${next.x},${next.y}`;
      if (seen.has(key) || next.x < 0 || next.y < 0 || next.x >= MAP_SIZE || next.y >= MAP_SIZE) continue;
      if (terrainFor(next.x, next.y) === 'ridge' || cellOccupied(game, next.x, next.y)) continue;
      seen.add(key);
      queue.push({ ...next, first: cell.first || next });
    }
  }
};

const spawnCell = (game, team) => {
  const preferred = team === 'player' ? { x: 2, y: 13 } : { x: 13, y: 2 };
  const candidates = [];
  for (let y = 0; y < MAP_SIZE; y += 1) {
    for (let x = 0; x < MAP_SIZE; x += 1) {
      if (distance({ x, y }, preferred) <= 2 && terrainFor(x, y) !== 'ridge' && !cellOccupied(game, x, y)) candidates.push({ x, y });
    }
  }
  return candidates.sort((a, b) => distance(a, preferred) - distance(b, preferred))[0];
};

const runEnemyWave = (draft) => {
  if (draft.tick < draft.nextEnemyWave) return;
  const size = 1 + Math.floor(draft.level / 2);
  let produced = 0;
  for (let index = 0; index < size; index += 1) {
    const type = draft.level > 1 && index % 2 === 0 ? 'tank' : 'soldier';
    const cost = UNIT_BLUEPRINTS[type];
    const spawn = spawnCell(draft, 'enemy');
    if (!spawn || draft.enemyResources.gold < cost.gold || draft.enemyResources.energy < cost.energy) break;
    draft.enemyResources.gold -= cost.gold;
    draft.enemyResources.energy -= cost.energy;
    draft.units.push(makeUnit(type, 'enemy', draft.nextEntityId++, draft.level, spawn));
    produced += 1;
  }
  draft.nextEnemyWave = draft.tick + Math.max(5, 10 - draft.level);
  draft.message = produced ? `Düşman ${produced} birliklik saldırı dalgası gönderdi!` : 'Düşman yeni saldırı için hazırlanıyor.';
};

export const advanceGame = (game) => {
  if (!game.running || game.winner) return game;
  const draft = structuredClone(game);
  draft.tick += 1;
  draft.resources.gold += 22 + draft.towers.filter((tower) => tower.team === 'player').length * 2;
  draft.resources.energy = Math.min(150 + draft.level * 12, draft.resources.energy + 9);
  draft.enemyResources.gold += 19;
  draft.enemyResources.energy += 8;
  draft.explosions = draft.explosions.map((boom) => ({ ...boom, ttl: boom.ttl - 1 })).filter((boom) => boom.ttl > 0);

  for (const mine of draft.mines) {
    const gatherers = draft.units.filter((unit) => unit.team === 'player' && unit.hp > 0 && distance(unit, mine) <= 1).length;
    const mined = Math.min(mine.amount, gatherers * (7 + draft.level));
    if (mined > 0) {
      mine.amount -= mined;
      draft.resources.gold += mined;
      draft.message = `Madenden ${mined} altın toplandı.`;
    }
  }

  runEnemyWave(draft);

  for (const unit of draft.units) {
    if (unit.hp <= 0) continue;
    const blueprint = UNIT_BLUEPRINTS[unit.type];
    const target = findTarget(unit, draft, blueprint.range);
    if (target && unit.attackCooldown <= 0) {
      damageTarget(draft, target, unit.attack);
      unit.attackCooldown = 1;
    } else if (!target) {
      moveTowardEnemyBase(unit, draft);
    } else {
      unit.attackCooldown -= 1;
    }
  }

  for (const tower of draft.towers) {
    if (tower.hp <= 0) continue;
    const target = findTarget(tower, draft, TOWER_BLUEPRINT.range);
    if (target && tower.attackCooldown <= 0) {
      damageTarget(draft, target, TOWER_BLUEPRINT.attack);
      tower.attackCooldown = 1;
    } else if (tower.attackCooldown > 0) {
      tower.attackCooldown -= 1;
    }
  }

  draft.units = draft.units.filter((unit) => unit.hp > 0);
  draft.towers = draft.towers.filter((tower) => tower.hp > 0);

  const nextLevel = 1 + Math.floor(draft.tick / 28) + Math.floor((BASE_STATS.enemy.hp - draft.bases.enemy.hp) / 170);
  if (nextLevel > draft.level) {
    draft.level = nextLevel;
    draft.resources.gold += 90;
    draft.resources.energy = Math.min(150 + draft.level * 12, draft.resources.energy + 35);
    draft.message = `Seviye ${draft.level}! Komuta merkezi güçlendi.`;
  }

  if (draft.bases.enemy.hp <= 0) {
    draft.running = false;
    draft.winner = 'player';
    draft.message = 'Zafer! Düşman üssü düştü.';
  } else if (draft.bases.player.hp <= 0) {
    draft.running = false;
    draft.winner = 'enemy';
    draft.message = 'Yenilgi! Kaplan Üssü kaybedildi.';
  }

  return draft;
};

export const produceUnit = (game, type) => {
  if (game.winner || !Object.hasOwn(UNIT_BLUEPRINTS, type)) return game;
  const cost = UNIT_BLUEPRINTS[type];
  if (game.resources.gold < cost.gold || game.resources.energy < cost.energy) return { ...game, message: `${cost.label} için yeterli kaynak yok.` };
  const spawn = spawnCell(game, 'player');
  if (!spawn) return { ...game, message: 'Üretim alanı dolu; birliklerin ilerlemesini bekle.' };
  return {
    ...game,
    nextEntityId: game.nextEntityId + 1,
    resources: { gold: game.resources.gold - cost.gold, energy: game.resources.energy - cost.energy },
    units: [...game.units, makeUnit(type, 'player', game.nextEntityId, game.level, spawn)],
    message: `${cost.label} üretildi ve cepheye yollandı.`,
  };
};

export const buildTower = (game, slot) => {
  if (game.winner || !TOWER_SLOTS.some((item) => item.x === slot.x && item.y === slot.y)) return game;
  if (cellOccupied(game, slot.x, slot.y)) return { ...game, message: 'Bu savunma noktası dolu.' };
  if (game.resources.gold < TOWER_BLUEPRINT.gold || game.resources.energy < TOWER_BLUEPRINT.energy) return { ...game, message: 'Savunma kulesi için yeterli altın veya enerji yok.' };
  return {
    ...game,
    resources: { gold: game.resources.gold - TOWER_BLUEPRINT.gold, energy: game.resources.energy - TOWER_BLUEPRINT.energy },
    towers: [...game.towers, { id: `tower-${slot.x}-${slot.y}`, team: 'player', x: slot.x, y: slot.y, hp: 175, maxHp: 175, attackCooldown: 0 }],
    message: 'Yeni savunma kulesi aktif edildi.',
  };
};

export const toggleRun = (game) => game.winner ? game : {
  ...game, running: !game.running, message: game.running ? 'Savaş duraklatıldı.' : 'Savaş başladı!',
};
