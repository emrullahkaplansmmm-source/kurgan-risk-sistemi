import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialGame, advanceGame, produceUnit, buildTower, toggleRun,
  TOWER_SLOTS, UNIT_BLUEPRINTS, terrainFor,
} from './engine.js';

function freezeDeep(value) {
  Object.freeze(value);
  for (const child of Object.values(value)) {
    if (child && typeof child === 'object' && !Object.isFrozen(child)) freezeDeep(child);
  }
  return value;
}

test('paused and completed games cannot advance or restart through the run button', () => {
  const game = createInitialGame();
  assert.equal(advanceGame(game), game);
  const running = toggleRun(game);
  assert.equal(running.running, true);
  assert.equal(toggleRun(running).running, false);
  const won = { ...game, winner: 'player' };
  assert.equal(toggleRun(won), won);
  assert.equal(produceUnit(won, 'soldier'), won);
  assert.equal(buildTower(won, TOWER_SLOTS[0]), won);
});

test('state transitions are immutable and repeatable under React StrictMode', () => {
  const game = freezeDeep({ ...createInitialGame(), running: true });
  assert.deepEqual(advanceGame(game), advanceGame(game));
  assert.deepEqual(produceUnit(game, 'soldier'), produceUnit(game, 'soldier'));
  assert.deepEqual(buildTower(game, TOWER_SLOTS[0]), buildTower(game, TOWER_SLOTS[0]));
  assert.equal(game.tick, 0);
});

test('production charges exact resources, uses unique IDs and never overlaps units', () => {
  let game = { ...createInitialGame(), resources: { gold: 10000, energy: 10000 } };
  const cost = UNIT_BLUEPRINTS.soldier;
  const next = produceUnit(game, 'soldier');
  assert.equal(next.resources.gold, game.resources.gold - cost.gold);
  assert.equal(next.resources.energy, game.resources.energy - cost.energy);
  game = next;
  for (let i = 0; i < 15; i += 1) game = produceUnit(game, 'soldier');
  assert.equal(new Set(game.units.map((unit) => `${unit.x},${unit.y}`)).size, game.units.length);
  assert.equal(new Set(game.units.map((unit) => unit.id)).size, game.units.length);
  const full = produceUnit(game, 'soldier');
  assert.deepEqual(full.resources, game.resources);
  assert.equal(full.units.length, game.units.length);
  const broke = { ...game, resources: { gold: 0, energy: 0 } };
  assert.deepEqual(produceUnit(broke, 'tank').resources, broke.resources);
});

test('towers require a valid empty slot and cannot be charged twice', () => {
  const game = createInitialGame();
  assert.equal(buildTower(game, { x: 0, y: 0 }), game);
  const built = buildTower(game, TOWER_SLOTS[0]);
  assert.equal(built.towers.length, game.towers.length + 1);
  assert.equal(built.resources.gold, game.resources.gold - 120);
  const duplicate = buildTower(built, TOWER_SLOTS[0]);
  assert.deepEqual(duplicate.resources, built.resources);
  assert.equal(duplicate.towers.length, built.towers.length);
  const occupied = { ...game, units: [{ ...game.units[0], ...TOWER_SLOTS[0] }] };
  assert.deepEqual(buildTower(occupied, TOWER_SLOTS[0]).resources, occupied.resources);
});

test('mining credits remaining ore once and never drives a mine below zero', () => {
  const game = createInitialGame();
  game.running = true;
  game.units = [{ ...game.units[0], x: 2, y: 11 }];
  game.mines[0].amount = 3;
  const next = advanceGame(game);
  assert.equal(next.mines[0].amount, 0);
  assert.equal(next.resources.gold, game.resources.gold + 24 + 3);
  assert.equal(game.mines[0].amount, 3);
  assert.ok(advanceGame(next).mines.every((mine) => mine.amount >= 0));
});

test('enemy waves arrive on schedule and level gains award a one-time bonus', () => {
  const game = { ...createInitialGame(), running: true, tick: 6, units: [] };
  const before = advanceGame(game);
  assert.equal(before.units.length, 0);
  const wave = advanceGame(before);
  assert.equal(wave.units.filter((unit) => unit.team === 'enemy').length, 1);
  assert.equal(wave.nextEnemyWave, 17);
  const level = advanceGame({ ...game, tick: 27, nextEnemyWave: 100 });
  assert.equal(level.level, 2);
  assert.equal(level.resources.gold, game.resources.gold + 24 + 90);
  const later = advanceGame(level);
  assert.equal(later.level, 2);
  assert.equal(later.resources.gold, level.resources.gold + 24);
});

test('units can route around the ridge without walking through terrain or other entities', () => {
  let game = { ...createInitialGame(), running: true, nextEnemyWave: 1000, towers: [], mines: [] };
  game.units = [{ ...game.units[0], x: 6, y: 7 }];
  for (let i = 0; i < 60; i += 1) {
    game = advanceGame(game);
    const unit = game.units[0];
    assert.notEqual(terrainFor(unit.x, unit.y), 'ridge');
    assert.ok(unit.x >= 0 && unit.x < 16 && unit.y >= 0 && unit.y < 16);
  }
  assert.ok(game.bases.enemy.hp < game.bases.enemy.maxHp);
});

test('destroying a base finishes the game and restart returns a fresh initial state', () => {
  const game = { ...createInitialGame(), running: true, towers: [], mines: [] };
  game.bases.enemy.hp = 1;
  game.units = [{ ...game.units[0], x: 13, y: 2 }];
  const won = advanceGame(game);
  assert.equal(won.winner, 'player');
  assert.equal(won.running, false);
  assert.equal(advanceGame(won), won);
  assert.deepEqual(createInitialGame(), createInitialGame());
  assert.equal(createInitialGame().mines[0].amount, 185);
  const loss = { ...createInitialGame(), running: true, towers: [], mines: [] };
  loss.bases.player.hp = 1;
  loss.units = [{ ...loss.units[1], x: 2, y: 13 }];
  assert.equal(advanceGame(loss).winner, 'enemy');
});

test('a complete battle makes progress without overlaps or negative resources', () => {
  let game = toggleRun(createInitialGame());
  for (let tick = 0; tick < 300 && !game.winner; tick += 1) {
    if (tick % 3 === 0) game = produceUnit(game, tick % 6 === 0 ? 'tank' : 'soldier');
    game = advanceGame(game);
    assert.equal(new Set(game.units.map((unit) => `${unit.x},${unit.y}`)).size, game.units.length);
    assert.ok(game.units.every((unit) => terrainFor(unit.x, unit.y) !== 'ridge'));
    assert.ok(game.resources.gold >= 0 && game.resources.energy >= 0);
    assert.ok(game.mines.every((mine) => mine.amount >= 0));
  }
  assert.equal(game.winner, 'player');
  assert.ok(game.mines.some((mine) => mine.amount === 0));
});
