'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ND = require('../src/game-core.js');

function reachable(grid, start, goal) {
  const path = ND.findPath(grid, start, goal);
  return Array.isArray(path) && path.length > 0;
}

test('seeded RNG is deterministic and bounded', () => {
  const a = ND.createRng('iran-2026');
  const b = ND.createRng('iran-2026');
  const seqA = Array.from({ length: 20 }, () => a.next());
  const seqB = Array.from({ length: 20 }, () => b.next());
  assert.deepEqual(seqA, seqB);
  seqA.forEach((v) => assert.ok(v >= 0 && v < 1));
  const c = ND.createRng('outra-seed');
  assert.notDeepEqual(seqA, Array.from({ length: 20 }, () => c.next()));
  const rng = ND.createRng(42);
  for (let i = 0; i < 200; i++) {
    const v = rng.int(3, 7);
    assert.ok(v >= 3 && v <= 7);
  }
});

test('dungeon generation: dimensions, border walls, rooms and stairs', () => {
  const d = ND.generateDungeon({ seed: 'dungeon-1', width: 34, height: 22 });
  assert.equal(d.grid.length, 22);
  assert.equal(d.grid[0].length, 34);
  assert.ok(d.rooms.length >= 4, 'expected several rooms');
  for (let x = 0; x < 34; x++) {
    assert.equal(d.grid[0][x], ND.TILE.WALL);
    assert.equal(d.grid[21][x], ND.TILE.WALL);
  }
  assert.equal(d.grid[d.stairs.y][d.stairs.x], ND.TILE.STAIRS);
  assert.notDeepEqual(d.start, d.stairs);
});

test('dungeon is fully connected: stairs reachable for many seeds', () => {
  for (let i = 0; i < 40; i++) {
    const d = ND.generateDungeon({ seed: 'seed-' + i });
    assert.ok(reachable(d.grid, d.start, d.stairs), 'stairs unreachable for seed-' + i);
    d.rooms.forEach((room) => {
      assert.ok(reachable(d.grid, d.start, { x: room.cx, y: room.cy }),
        'room unreachable for seed-' + i);
    });
  }
});

test('same seed generates the same dungeon, different seed differs', () => {
  const a = ND.generateDungeon({ seed: 'repetivel' });
  const b = ND.generateDungeon({ seed: 'repetivel' });
  const c = ND.generateDungeon({ seed: 'diferente' });
  assert.deepEqual(a.grid, b.grid);
  assert.notDeepEqual(a.grid, c.grid);
});

test('createGame sets up player, enemies, items, inventory and FOV', () => {
  const s = ND.createGame({ seed: 'inicio' });
  assert.equal(s.depth, 1);
  assert.equal(s.player.hp, s.player.maxHp);
  assert.equal(s.player.level, 1);
  assert.ok(s.enemies.length >= 6);
  assert.ok(s.items.length >= 3);
  assert.equal(s.inventory[0].type, 'potion');
  assert.equal(s.inventory[0].count, 2);
  assert.ok(s.visible.has(s.player.x + ',' + s.player.y));
  // Enemies never spawn on top of the player or the stairs.
  s.enemies.forEach((e) => {
    assert.ok(Math.abs(e.x - s.player.x) + Math.abs(e.y - s.player.y) >= 5);
    assert.ok(!(e.x === s.stairs.x && e.y === s.stairs.y));
    assert.equal(s.grid[e.y][e.x], ND.TILE.FLOOR);
  });
});

test('movement: walls block, floor moves and advances the turn', () => {
  const s = ND.createGame({ seed: 'movimento' });
  // Find a wall direction from the player, if any; otherwise teleport next to one.
  s.player.x = 1; s.player.y = 1;
  const blocked = ND.movePlayer(s, 0, -1); // border wall
  assert.equal(blocked.moved, false);
  assert.equal(blocked.reason, 'wall');
  assert.equal(s.turn, 0, 'bumping a wall must not consume a turn');

  const s2 = ND.createGame({ seed: 'movimento-2' });
  s2.enemies = []; s2.items = [];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const open = dirs.find(([dx, dy]) => ND.isWalkable(s2.grid, s2.player.x + dx, s2.player.y + dy));
  assert.ok(open);
  const before = { x: s2.player.x, y: s2.player.y };
  const result = ND.movePlayer(s2, open[0], open[1]);
  assert.equal(result.moved, true);
  assert.equal(s2.player.x, before.x + open[0]);
  assert.equal(s2.player.y, before.y + open[1]);
  assert.equal(s2.turn, 1);
  assert.equal(ND.movePlayer(s2, 1, 1).reason, 'invalidDirection');
});

test('bump combat: attacking kills, grants XP/gold and counts the kill', () => {
  const s = ND.createGame({ seed: 'combate' });
  s.enemies = [{
    id: 999, type: 'slime', name: 'Slime Neon', glyph: 's', color: '#fff',
    boss: false, hp: 1, maxHp: 8, atk: 1, def: 0, xp: 7, gold: 5,
    x: s.player.x + 1, y: s.player.y
  }];
  s.grid[s.player.y][s.player.x + 1] = ND.TILE.FLOOR;
  const goldBefore = s.player.gold;
  const result = ND.movePlayer(s, 1, 0);
  assert.equal(result.attacked, true);
  assert.equal(result.killed, true);
  assert.equal(s.enemies.length, 0);
  assert.equal(s.kills, 1);
  assert.equal(s.player.gold, goldBefore + 5);
  assert.ok(s.player.xp >= 7 || s.player.level > 1);
});

test('calculateDamage never deals less than 1 and crits hit harder', () => {
  const weak = { atk: 1 }, tank = { def: 50 };
  for (let i = 0; i < 50; i++) {
    assert.ok(ND.calculateDamage(weak, tank, ND.createRng(i)).damage >= 1);
  }
  // Deterministic crit check: scan seeds until a crit appears.
  let sawCrit = false;
  for (let i = 0; i < 200 && !sawCrit; i++) {
    const r = ND.calculateDamage({ atk: 10 }, { def: 0 }, ND.createRng('crit-' + i));
    if (r.crit) { sawCrit = true; assert.ok(r.damage >= 13); }
  }
  assert.ok(sawCrit, 'expected at least one crit in 200 rolls');
});

test('enemy turn: adjacent enemy damages the player; death ends the game', () => {
  const s = ND.createGame({ seed: 'inimigo' });
  s.grid[s.player.y][s.player.x + 1] = ND.TILE.FLOOR;
  s.enemies = [{
    id: 1, type: 'brute', name: 'Brutamontes', glyph: 'B', color: '#fff',
    boss: false, hp: 30, maxHp: 30, atk: 8, def: 2, xp: 10, gold: 0,
    x: s.player.x + 1, y: s.player.y
  }];
  const hpBefore = s.player.hp;
  ND.waitTurn(s);
  assert.ok(s.player.hp < hpBefore);
  assert.equal(s.gameOver, false);

  s.player.hp = 1;
  ND.waitTurn(s);
  assert.equal(s.player.hp, 0);
  assert.equal(s.gameOver, true);
  assert.equal(ND.movePlayer(s, 1, 0).reason, 'gameOver');
  assert.equal(ND.waitTurn(s).waited, false);
});

test('enemy pathfinding chases the player around obstacles', () => {
  const s = ND.createGame({ seed: 'perseguicao' });
  // Open a small arena manually for a deterministic chase.
  for (let y = 1; y < 10; y++) for (let x = 1; x < 14; x++) s.grid[y][x] = ND.TILE.FLOOR;
  s.player.x = 2; s.player.y = 5;
  s.enemies = [{
    id: 2, type: 'goblin', name: 'Goblin', glyph: 'g', color: '#fff',
    boss: false, hp: 12, maxHp: 12, atk: 1, def: 0, xp: 5, gold: 0, x: 9, y: 5
  }];
  s.items = [];
  const distBefore = Math.abs(s.enemies[0].x - s.player.x);
  ND.waitTurn(s);
  const distAfter = Math.abs(s.enemies[0].x - s.player.x) + Math.abs(s.enemies[0].y - s.player.y);
  assert.ok(distAfter < distBefore, 'enemy should move closer');
});

test('findPath returns null for unreachable goals and a path otherwise', () => {
  const grid = [
    [0, 0, 0, 0, 0],
    [0, 1, 1, 0, 1],
    [0, 1, 0, 0, 1],
    [0, 1, 1, 1, 1],
    [0, 0, 0, 0, 0]
  ];
  const path = ND.findPath(grid, { x: 1, y: 1 }, { x: 4, y: 1 });
  assert.ok(path.length >= 7);
  assert.deepEqual(path[0], { x: 1, y: 1 });
  assert.deepEqual(path[path.length - 1], { x: 4, y: 1 });
  assert.equal(ND.findPath(grid, { x: 1, y: 1 }, { x: 0, y: 0 }), null);
});

test('potions heal, are consumed, and cannot be wasted at full HP', () => {
  const s = ND.createGame({ seed: 'pocao' });
  s.enemies = [];
  assert.equal(ND.useItem(s, 'potion').reason, 'fullHp');
  assert.equal(s.inventory[0].count, 2, 'potion must not be consumed at full HP');
  s.player.hp = 10;
  const result = ND.useItem(s, 'potion');
  assert.equal(result.used, true);
  assert.equal(s.player.hp, 24); // 10 + 14 heal
  assert.equal(s.inventory[0].count, 1);
  s.player.hp = 5;
  ND.useItem(s, 'potion');
  assert.equal(s.inventory.find((i) => i.type === 'potion'), undefined);
  s.player.hp = 5;
  assert.equal(ND.useItem(s, 'potion').reason, 'notInInventory');
});

test('pickups: gold, blade, aegis and potions apply their effects', () => {
  const s = ND.createGame({ seed: 'loot' });
  s.enemies = [];
  const px = s.player.x, py = s.player.y;
  s.grid[py][px + 1] = ND.TILE.FLOOR;
  const atkBefore = s.player.atk, defBefore = s.player.def;

  s.items = [{ id: 1, type: 'blade', name: 'Lâmina', glyph: '/', color: '#fff', amount: 1, x: px + 1, y: py }];
  assert.equal(ND.movePlayer(s, 1, 0).pickedUp, 'blade');
  assert.equal(s.player.atk, atkBefore + 1);

  s.items = [{ id: 2, type: 'aegis', name: 'Égide', glyph: '[', color: '#fff', amount: 1, x: px, y: py }];
  assert.equal(ND.movePlayer(s, -1, 0).pickedUp, 'aegis');
  assert.equal(s.player.def, defBefore + 1);

  s.items = [{ id: 3, type: 'gold', name: 'Moedas', glyph: '$', color: '#fff', amount: 17, x: px + 1, y: py }];
  ND.movePlayer(s, 1, 0);
  assert.equal(s.player.gold, 17);

  s.items = [{ id: 4, type: 'potion', name: 'Poção', glyph: '!', color: '#fff', amount: 1, x: px, y: py }];
  ND.movePlayer(s, -1, 0);
  assert.equal(s.inventory.find((i) => i.type === 'potion').count, 3);
});

test('level up increases stats, heals partially and raises XP cost', () => {
  const s = ND.createGame({ seed: 'nivel' });
  s.player.hp = 5;
  const events = ND.gainXp(s, ND.xpForLevel(1));
  assert.equal(events.length, 1);
  assert.equal(s.player.level, 2);
  assert.equal(s.player.maxHp, 36);
  assert.equal(s.player.atk, 7);
  assert.equal(s.player.def, 2);
  assert.ok(s.player.hp > 5);
  assert.ok(ND.xpForLevel(3) > ND.xpForLevel(2));
  // Big XP grant can chain multiple levels.
  ND.gainXp(s, 500);
  assert.ok(s.player.level >= 5);
});

test('descend only works on stairs, regenerates and scales enemies', () => {
  const s = ND.createGame({ seed: 'descer' });
  assert.equal(ND.descend(s).reason, 'notOnStairs');
  s.player.x = s.stairs.x; s.player.y = s.stairs.y;
  s.player.hp = 10;
  const result = ND.descend(s);
  assert.equal(result.descended, true);
  assert.equal(s.depth, 2);
  assert.equal(s.player.hp, 14, 'descending restores a little HP');
  assert.ok(s.enemies.length > 0);
  assert.ok(ND.isWalkable(s.grid, s.player.x, s.player.y));
  assert.ok(reachable(s.grid, s.player, s.stairs));
});

test('boss spawns on depth 5 and killing it sets victory', () => {
  const s = ND.createGame({ seed: 'chefao' });
  for (let d = 1; d < 5; d++) {
    s.player.x = s.stairs.x; s.player.y = s.stairs.y;
    s.player.hp = s.player.maxHp;
    ND.descend(s);
  }
  assert.equal(s.depth, 5);
  const boss = s.enemies.find((e) => e.boss);
  assert.ok(boss, 'boss must spawn on depth 5');
  // Teleport next to the boss and finish it.
  s.enemies = [Object.assign({}, boss, { hp: 1, x: s.player.x + 1, y: s.player.y })];
  s.grid[s.player.y][s.player.x + 1] = ND.TILE.FLOOR;
  const result = ND.movePlayer(s, 1, 0);
  assert.equal(result.killed, true);
  assert.equal(s.victory, true);
});

test('FOV: walls block sight and explored tiles are remembered', () => {
  const s = ND.createGame({ seed: 'visao' });
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) s.grid[y][x] = ND.TILE.FLOOR;
  for (let y = 0; y < s.height; y++) s.grid[y][10] = ND.TILE.WALL; // vertical wall
  s.player.x = 8; s.player.y = 10;
  s.explored = new Set();
  ND.computeVisible(s);
  assert.ok(s.visible.has('8,10'));
  assert.ok(s.visible.has('10,10'), 'the wall itself is visible');
  assert.ok(!s.visible.has('12,10'), 'tiles behind the wall are hidden');
  assert.ok(!s.visible.has('8,1'), 'tiles beyond the view radius are hidden');
  assert.ok(s.explored.has('8,10'));
});

test('save round-trip preserves the whole game state', () => {
  const s = ND.createGame({ seed: 'save-1' });
  s.enemies = s.enemies.slice(0, 2);
  ND.waitTurn(s);
  s.player.gold = 123;
  const json = JSON.stringify(ND.serializeGame(s));
  const restored = ND.deserializeGame(JSON.parse(json));
  assert.equal(restored.seed, s.seed);
  assert.equal(restored.depth, s.depth);
  assert.equal(restored.turn, s.turn);
  assert.equal(restored.player.gold, 123);
  assert.deepEqual(restored.grid, s.grid);
  assert.deepEqual(restored.player, s.player);
  assert.deepEqual(restored.inventory, s.inventory);
  assert.equal(restored.enemies.length, 2);
  assert.ok(restored.visible instanceof Set);
  assert.ok(restored.explored instanceof Set);
  // The restored game stays playable and deterministic.
  assert.equal(typeof ND.waitTurn(restored).waited, 'boolean');
});

test('deserialize rejects corrupt saves', () => {
  assert.throws(() => ND.deserializeGame(null), /inválido/);
  assert.throws(() => ND.deserializeGame({ version: 99 }), /versão/);
  assert.throws(() => ND.deserializeGame({ version: 1 }), /grade/);
  assert.throws(() => ND.deserializeGame({ version: 1, grid: [[1]] }), /jogador/);
});

test('score combines gold, kills, depth and level', () => {
  const s = ND.createGame({ seed: 'pontos' });
  s.player.gold = 40; s.kills = 3; s.depth = 4; s.player.level = 2;
  assert.equal(ND.calculateScore(s), 40 + 30 + 300 + 100);
});

test('a full simulated run stays consistent for 300 random turns', () => {
  const s = ND.createGame({ seed: 'simulacao' });
  const rng = ND.createRng('jogador-aleatorio');
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < 300 && !s.gameOver; i++) {
    if (s.player.hp < 12) ND.useItem(s, 'potion');
    const onStairs = s.grid[s.player.y][s.player.x] === ND.TILE.STAIRS;
    if (onStairs) { ND.descend(s); continue; }
    // Head toward the stairs most of the time, wander otherwise.
    if (rng.chance(0.8)) {
      const path = ND.findPath(s.grid, s.player, s.stairs);
      if (path && path.length > 1) {
        ND.movePlayer(s, path[1].x - s.player.x, path[1].y - s.player.y);
        continue;
      }
    }
    const d = rng.pick(dirs);
    ND.movePlayer(s, d[0], d[1]);
    assert.ok(s.player.hp >= 0 && s.player.hp <= s.player.maxHp);
    assert.ok(ND.isWalkable(s.grid, s.player.x, s.player.y));
    s.enemies.forEach((e) => assert.ok(ND.isWalkable(s.grid, e.x, e.y)));
  }
  assert.ok(s.turn > 0);
});
