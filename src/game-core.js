/*
 * Neon Dungeon — pure game logic (no DOM, no dependencies).
 * Works in the browser as a classic script (window.NeonDungeon)
 * and in Node via CommonJS (module.exports), so it can be unit-tested
 * with `node --test` and also opened straight from file://.
 */
(function (global) {
  'use strict';

  var TILE = { WALL: 0, FLOOR: 1, STAIRS: 2 };
  var SAVE_VERSION = 1;
  var DEFAULT_WIDTH = 34;
  var DEFAULT_HEIGHT = 22;
  var VIEW_RADIUS = 6;

  var ENEMY_TYPES = [
    { type: 'slime',    name: 'Slime Neon',      glyph: 's', color: '#39ff88', hp: 8,  atk: 3, def: 0, xp: 6,  gold: 4,  minDepth: 1 },
    { type: 'goblin',   name: 'Goblin do Beco',  glyph: 'g', color: '#b6ff2e', hp: 12, atk: 4, def: 1, xp: 10, gold: 8,  minDepth: 1 },
    { type: 'skeleton', name: 'Esqueleto',       glyph: 'k', color: '#e8f6ff', hp: 16, atk: 5, def: 1, xp: 15, gold: 10, minDepth: 2 },
    { type: 'wraith',   name: 'Espectro',        glyph: 'w', color: '#c792ff', hp: 14, atk: 7, def: 0, xp: 22, gold: 16, minDepth: 3 },
    { type: 'brute',    name: 'Brutamontes',     glyph: 'B', color: '#ff9f2e', hp: 30, atk: 8, def: 2, xp: 34, gold: 24, minDepth: 4 },
    { type: 'sentinel', name: 'Sentinela Neon',  glyph: 'S', color: '#ff2e88', hp: 55, atk: 10, def: 3, xp: 90, gold: 80, minDepth: 5, boss: true }
  ];

  var ITEM_TYPES = {
    potion:        { type: 'potion',        name: 'Poção de Vida',        glyph: '!', color: '#ff4d6d', heal: 14 },
    greaterPotion: { type: 'greaterPotion', name: 'Poção Maior',          glyph: '!', color: '#ff2e88', heal: 30 },
    elixir:        { type: 'elixir',        name: 'Elixir de Vigor',      glyph: '*', color: '#2ee6ff', heal: 10, maxHpBonus: 5 },
    blade:         { type: 'blade',         name: 'Lâmina Neon (+1 ATQ)', glyph: '/', color: '#ffe62e', atkBonus: 1 },
    aegis:         { type: 'aegis',         name: 'Égide Neon (+1 DEF)',  glyph: '[', color: '#2e9bff', defBonus: 1 },
    gold:          { type: 'gold',          name: 'Moedas',               glyph: '$', color: '#ffd22e' }
  };

  /* ---------------- Seeded RNG (mulberry32) ---------------- */

  function hashSeed(seed) {
    var str = String(seed == null ? 'neon-dungeon' : seed);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    var state = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
    if (state === 0) state = 0x9e3779b9;
    var rng = {
      next: function () {
        state = (state + 0x6d2b79f5) >>> 0;
        var t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      int: function (min, max) { // inclusive
        return min + Math.floor(rng.next() * (max - min + 1));
      },
      pick: function (arr) { return arr[Math.floor(rng.next() * arr.length)]; },
      chance: function (p) { return rng.next() < p; },
      getState: function () { return state >>> 0; },
      setState: function (s) { state = s >>> 0; }
    };
    return rng;
  }

  /* ---------------- Dungeon generation ---------------- */

  function inBounds(grid, x, y) {
    return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
  }
  function isWalkable(grid, x, y) {
    return inBounds(grid, x, y) && grid[y][x] !== TILE.WALL;
  }

  function carveCorridor(grid, x1, y1, x2, y2, rng) {
    var x = x1, y = y1;
    var horizontalFirst = rng.chance(0.5);
    function carveH() { while (x !== x2) { grid[y][x] = TILE.FLOOR; x += x2 > x ? 1 : -1; } grid[y][x] = TILE.FLOOR; }
    function carveV() { while (y !== y2) { grid[y][x] = TILE.FLOOR; y += y2 > y ? 1 : -1; } grid[y][x] = TILE.FLOOR; }
    if (horizontalFirst) { carveH(); carveV(); } else { carveV(); carveH(); }
  }

  function generateDungeon(options) {
    options = options || {};
    var width = Math.max(16, options.width || DEFAULT_WIDTH);
    var height = Math.max(12, options.height || DEFAULT_HEIGHT);
    var rng = options.rng || createRng(options.seed);
    var roomTarget = options.roomCount || rng.int(7, 10);

    var grid = [];
    for (var y = 0; y < height; y++) {
      var row = [];
      for (var x = 0; x < width; x++) row.push(TILE.WALL);
      grid.push(row);
    }

    var rooms = [];
    var attempts = 0;
    while (rooms.length < roomTarget && attempts < 300) {
      attempts++;
      var w = rng.int(4, 8), h = rng.int(3, 6);
      var rx = rng.int(1, width - w - 2), ry = rng.int(1, height - h - 2);
      var overlaps = rooms.some(function (r) {
        return rx <= r.x + r.w && rx + w >= r.x && ry <= r.y + r.h && ry + h >= r.y;
      });
      if (overlaps) continue;
      var room = { x: rx, y: ry, w: w, h: h, cx: rx + Math.floor(w / 2), cy: ry + Math.floor(h / 2) };
      rooms.push(room);
      for (var yy = ry; yy < ry + h; yy++)
        for (var xx = rx; xx < rx + w; xx++) grid[yy][xx] = TILE.FLOOR;
    }
    // Fallback room so generation can never produce an empty map.
    if (rooms.length === 0) {
      var fr = { x: 2, y: 2, w: 6, h: 5, cx: 5, cy: 4 };
      rooms.push(fr);
      for (var fy = fr.y; fy < fr.y + fr.h; fy++)
        for (var fx = fr.x; fx < fr.x + fr.w; fx++) grid[fy][fx] = TILE.FLOOR;
    }

    // Connect rooms in sequence: guarantees every room (and the stairs)
    // is reachable from the start.
    for (var i = 1; i < rooms.length; i++) {
      carveCorridor(grid, rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy, rng);
    }

    var start = { x: rooms[0].cx, y: rooms[0].cy };
    var stairsRoom = rooms[0], best = -1;
    rooms.forEach(function (r) {
      var d = Math.abs(r.cx - start.x) + Math.abs(r.cy - start.y);
      if (d > best) { best = d; stairsRoom = r; }
    });
    var stairs = { x: stairsRoom.cx, y: stairsRoom.cy };
    if (stairs.x === start.x && stairs.y === start.y) stairs = { x: start.x + 1, y: start.y };
    grid[stairs.y][stairs.x] = TILE.STAIRS;
    grid[start.y][start.x] = TILE.FLOOR;

    return { grid: grid, rooms: rooms, start: start, stairs: stairs, width: width, height: height };
  }

  /* ---------------- Pathfinding (BFS) ---------------- */

  function findPath(grid, start, goal, blocked) {
    blocked = blocked || {};
    if (!isWalkable(grid, goal.x, goal.y)) return null;
    var key = function (x, y) { return x + ',' + y; };
    var queue = [{ x: start.x, y: start.y }];
    var prev = {}; prev[key(start.x, start.y)] = null;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (queue.length) {
      var cur = queue.shift();
      if (cur.x === goal.x && cur.y === goal.y) {
        var path = [], node = cur;
        while (node) { path.unshift({ x: node.x, y: node.y }); node = prev[key(node.x, node.y)]; }
        return path;
      }
      for (var i = 0; i < dirs.length; i++) {
        var nx = cur.x + dirs[i][0], ny = cur.y + dirs[i][1], k = key(nx, ny);
        if (k in prev || !isWalkable(grid, nx, ny)) continue;
        if (blocked[k] && !(nx === goal.x && ny === goal.y)) continue;
        prev[k] = cur; queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  /* ---------------- Field of view ---------------- */

  function hasLineOfSight(grid, x1, y1, x2, y2) {
    var dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    var sx = x1 < x2 ? 1 : -1, sy = y1 < y2 ? 1 : -1;
    var err = dx - dy, x = x1, y = y1;
    while (!(x === x2 && y === y2)) {
      var e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
      if (x === x2 && y === y2) break;
      if (grid[y][x] === TILE.WALL) return false;
    }
    return true;
  }

  function computeVisible(state) {
    var visible = new Set();
    var p = state.player, r = VIEW_RADIUS;
    for (var y = p.y - r; y <= p.y + r; y++) {
      for (var x = p.x - r; x <= p.x + r; x++) {
        if (!inBounds(state.grid, x, y)) continue;
        var dist = Math.sqrt((x - p.x) * (x - p.x) + (y - p.y) * (y - p.y));
        if (dist > r + 0.5) continue;
        if (hasLineOfSight(state.grid, p.x, p.y, x, y)) {
          visible.add(x + ',' + y);
          state.explored.add(x + ',' + y);
        }
      }
    }
    state.visible = visible;
    return visible;
  }

  /* ---------------- Entities / game creation ---------------- */

  var nextId = 1;

  function scaleStats(base, depth) {
    var s = 1 + (depth - 1) * 0.18;
    return {
      hp: Math.round(base.hp * s),
      atk: base.atk + Math.floor((depth - 1) / 2),
      def: base.def + Math.floor((depth - 1) / 4),
      xp: Math.round(base.xp * s),
      gold: Math.round(base.gold * s)
    };
  }

  function freeFloorTiles(state, minDistFromPlayer) {
    var taken = {};
    state.enemies.forEach(function (e) { taken[e.x + ',' + e.y] = true; });
    state.items.forEach(function (it) { taken[it.x + ',' + it.y] = true; });
    taken[state.stairs.x + ',' + state.stairs.y] = true;
    var tiles = [];
    for (var y = 0; y < state.grid.length; y++)
      for (var x = 0; x < state.grid[0].length; x++) {
        if (state.grid[y][x] !== TILE.FLOOR || taken[x + ',' + y]) continue;
        if (Math.abs(x - state.player.x) + Math.abs(y - state.player.y) < minDistFromPlayer) continue;
        tiles.push({ x: x, y: y });
      }
    return tiles;
  }

  function populateLevel(state, rng) {
    state.enemies = []; state.items = [];
    var depth = state.depth;
    var pool = ENEMY_TYPES.filter(function (t) { return !t.boss && depth >= t.minDepth; });
    var count = Math.min(6 + depth * 2, 18);
    var tiles = freeFloorTiles(state, 5);

    function takeTile() {
      if (!tiles.length) return null;
      return tiles.splice(Math.floor(rng.next() * tiles.length), 1)[0];
    }
    function addEnemy(template, tile) {
      var st = scaleStats(template, depth);
      state.enemies.push({
        id: nextId++, type: template.type, name: template.name, glyph: template.glyph,
        color: template.color, boss: !!template.boss,
        hp: st.hp, maxHp: st.hp, atk: st.atk, def: st.def, xp: st.xp, gold: st.gold,
        x: tile.x, y: tile.y
      });
    }
    for (var i = 0; i < count; i++) {
      var t = takeTile(); if (!t) break;
      addEnemy(rng.pick(pool), t);
    }
    if (depth % 5 === 0) { // boss guards the stairs every 5 depths
      var bossTile = null;
      var near = tiles.filter(function (tl) {
        return Math.abs(tl.x - state.stairs.x) + Math.abs(tl.y - state.stairs.y) <= 3;
      });
      bossTile = near.length ? near[0] : takeTile();
      if (bossTile) {
        tiles = tiles.filter(function (tl) { return tl !== bossTile; });
        addEnemy(ENEMY_TYPES[ENEMY_TYPES.length - 1], bossTile);
      }
    }

    var itemPool = ['potion', 'potion', 'gold', 'gold', 'blade', 'aegis', 'elixir'];
    if (depth >= 3) itemPool.push('greaterPotion');
    var itemCount = rng.int(4, 6);
    for (var j = 0; j < itemCount; j++) {
      var tile = takeTile(); if (!tile) break;
      var type = rng.pick(itemPool), def = ITEM_TYPES[type];
      state.items.push({
        id: nextId++, type: type, name: def.name, glyph: def.glyph, color: def.color,
        amount: type === 'gold' ? rng.int(5, 15) + depth * 2 : 1, x: tile.x, y: tile.y
      });
    }
  }

  function log(state, message, kind) {
    state.log.push({ message: message, kind: kind || 'info', turn: state.turn });
    if (state.log.length > 80) state.log.splice(0, state.log.length - 80);
  }

  function createGame(options) {
    options = options || {};
    var seed = options.seed == null || options.seed === '' ? 'neon-' + Date.now() : options.seed;
    var rng = createRng(seed);
    var dungeon = generateDungeon({ width: options.width, height: options.height, rng: rng });
    var state = {
      version: SAVE_VERSION,
      seed: String(seed),
      rngState: rng.getState(),
      depth: 1, turn: 0, kills: 0, gameOver: false, victory: false,
      grid: dungeon.grid, rooms: dungeon.rooms, stairs: dungeon.stairs,
      width: dungeon.width, height: dungeon.height,
      player: {
        x: dungeon.start.x, y: dungeon.start.y,
        hp: 30, maxHp: 30, atk: 6, def: 1, level: 1, xp: 0, gold: 0
      },
      inventory: [{ type: 'potion', name: ITEM_TYPES.potion.name, count: 2 }],
      enemies: [], items: [], log: [],
      visible: new Set(), explored: new Set()
    };
    populateLevel(state, rng);
    state.rngState = rng.getState();
    log(state, 'Você desce para a masmorra neon. Encontre a escada (>) e sobreviva!', 'system');
    computeVisible(state);
    return state;
  }

  function withRng(state, fn) {
    var rng = createRng(0); rng.setState(state.rngState);
    var result = fn(rng);
    state.rngState = rng.getState();
    return result;
  }

  /* ---------------- Combat & progression ---------------- */

  function calculateDamage(attacker, defender, rng) {
    var variance = rng.int(-1, 2);
    var crit = rng.chance(0.10);
    var damage = Math.max(1, attacker.atk - defender.def + variance);
    if (crit) damage = Math.max(1, Math.floor(damage * 1.5));
    return { damage: damage, crit: crit };
  }

  function xpForLevel(level) { return 20 + (level - 1) * 15; }

  function gainXp(state, amount) {
    var p = state.player, events = [];
    p.xp += amount;
    while (p.xp >= xpForLevel(p.level)) {
      p.xp -= xpForLevel(p.level);
      p.level += 1;
      p.maxHp += 6; p.atk += 1;
      if (p.level % 2 === 0) p.def += 1;
      p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.4));
      log(state, 'Nível ' + p.level + '! ATQ e vida máxima aumentaram.', 'level');
      events.push({ type: 'levelUp', level: p.level });
    }
    return events;
  }

  function calculateScore(state) {
    return state.player.gold + state.kills * 10 + (state.depth - 1) * 100 + state.player.level * 50;
  }

  function enemyAt(state, x, y) {
    return state.enemies.find(function (e) { return e.x === x && e.y === y; }) || null;
  }
  function itemAt(state, x, y) {
    return state.items.find(function (it) { return it.x === x && it.y === y; }) || null;
  }

  function addToInventory(state, type) {
    var slot = state.inventory.find(function (s) { return s.type === type; });
    if (slot) slot.count += 1;
    else state.inventory.push({ type: type, name: ITEM_TYPES[type].name, count: 1 });
  }

  function pickupAtPlayer(state) {
    var item = itemAt(state, state.player.x, state.player.y);
    if (!item) return null;
    state.items = state.items.filter(function (it) { return it !== item; });
    var p = state.player, def = ITEM_TYPES[item.type];
    if (item.type === 'gold') {
      p.gold += item.amount;
      log(state, 'Você pegou ' + item.amount + ' moedas.', 'loot');
    } else if (item.type === 'blade') {
      p.atk += def.atkBonus; log(state, 'Você equipou: ' + def.name + '.', 'loot');
    } else if (item.type === 'aegis') {
      p.def += def.defBonus; log(state, 'Você equipou: ' + def.name + '.', 'loot');
    } else {
      addToInventory(state, item.type);
      log(state, 'Você guardou: ' + def.name + ' (tecla Q ou botão Usar).', 'loot');
    }
    return item;
  }

  function attackEnemy(state, enemy, rng) {
    var result = calculateDamage(state.player, enemy, rng);
    enemy.hp -= result.damage;
    log(state, 'Você acerta ' + enemy.name + ' por ' + result.damage + (result.crit ? ' (CRÍTICO!)' : '') + '.', 'combat');
    if (enemy.hp <= 0) {
      state.enemies = state.enemies.filter(function (e) { return e !== enemy; });
      state.kills += 1;
      state.player.gold += enemy.gold;
      log(state, enemy.name + ' derrotado! +' + enemy.xp + ' XP, +' + enemy.gold + ' moedas.', 'kill');
      if (enemy.boss) {
        state.victory = true;
        log(state, 'A Sentinela Neon caiu! Você venceu este andar — desça ou continue explorando.', 'level');
      }
      gainXp(state, enemy.xp);
      return true;
    }
    return false;
  }

  /* ---------------- Enemy turn ---------------- */

  function enemyTurn(state, rng) {
    if (state.gameOver) return;
    var p = state.player;
    // Snapshot: enemies may die only on the player's turn, but order is stable.
    state.enemies.slice().forEach(function (enemy) {
      if (state.gameOver) return;
      var dist = Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y);
      if (dist === 1) {
        var result = calculateDamage(enemy, p, rng);
        p.hp -= result.damage;
        log(state, enemy.name + ' acerta você por ' + result.damage + (result.crit ? ' (CRÍTICO!)' : '') + '.', 'hurt');
        if (p.hp <= 0) {
          p.hp = 0; state.gameOver = true;
          log(state, 'Você caiu no andar ' + state.depth + '. Pontuação: ' + calculateScore(state) + '.', 'system');
        }
        return;
      }
      var blocked = {};
      state.enemies.forEach(function (e) { if (e !== enemy) blocked[e.x + ',' + e.y] = true; });
      var canSee = dist <= 8 && hasLineOfSight(state.grid, enemy.x, enemy.y, p.x, p.y);
      if (canSee) {
        var path = findPath(state.grid, enemy, p, blocked);
        if (path && path.length > 2) { // path[1] is next step; never step onto player
          enemy.x = path[1].x; enemy.y = path[1].y;
        } else if (path && path.length === 2) {
          // Adjacent after all (diagonal LOS case): handled next turn as attack.
        }
      } else if (rng.chance(0.35)) { // wander
        var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        var d = rng.pick(dirs), nx = enemy.x + d[0], ny = enemy.y + d[1];
        if (isWalkable(state.grid, nx, ny) && !blocked[nx + ',' + ny] && !(nx === p.x && ny === p.y)) {
          enemy.x = nx; enemy.y = ny;
        }
      }
    });
  }

  function endPlayerTurn(state, rng) {
    state.turn += 1;
    enemyTurn(state, rng);
    computeVisible(state);
  }

  /* ---------------- Player actions ---------------- */

  function movePlayer(state, dx, dy) {
    if (state.gameOver) return { moved: false, reason: 'gameOver' };
    if (Math.abs(dx) + Math.abs(dy) !== 1) return { moved: false, reason: 'invalidDirection' };
    var nx = state.player.x + dx, ny = state.player.y + dy;
    if (!isWalkable(state.grid, nx, ny)) return { moved: false, reason: 'wall' };
    return withRng(state, function (rng) {
      var enemy = enemyAt(state, nx, ny);
      if (enemy) {
        var killed = attackEnemy(state, enemy, rng);
        endPlayerTurn(state, rng);
        return { moved: false, attacked: true, killed: killed };
      }
      state.player.x = nx; state.player.y = ny;
      var picked = pickupAtPlayer(state);
      if (state.grid[ny][nx] === TILE.STAIRS) {
        log(state, 'Escada para baixo! Pressione Enter / > ou o botão Descer.', 'system');
      }
      endPlayerTurn(state, rng);
      return { moved: true, pickedUp: picked ? picked.type : null, onStairs: state.grid[ny][nx] === TILE.STAIRS };
    });
  }

  function waitTurn(state) {
    if (state.gameOver) return { waited: false, reason: 'gameOver' };
    return withRng(state, function (rng) {
      log(state, 'Você espera um turno.', 'info');
      endPlayerTurn(state, rng);
      return { waited: true };
    });
  }

  function useItem(state, type) {
    if (state.gameOver) return { used: false, reason: 'gameOver' };
    type = type || 'potion';
    var slot = state.inventory.find(function (s) { return s.type === type && s.count > 0; });
    if (!slot) return { used: false, reason: 'notInInventory' };
    var def = ITEM_TYPES[type];
    if (!def || !def.heal) return { used: false, reason: 'notUsable' };
    if (state.player.hp >= state.player.maxHp && !def.maxHpBonus) {
      return { used: false, reason: 'fullHp' };
    }
    return withRng(state, function (rng) {
      slot.count -= 1;
      if (slot.count <= 0) state.inventory = state.inventory.filter(function (s) { return s !== slot; });
      if (def.maxHpBonus) state.player.maxHp += def.maxHpBonus;
      var before = state.player.hp;
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + def.heal);
      log(state, 'Você usou ' + def.name + ' e recuperou ' + (state.player.hp - before) + ' de vida.', 'heal');
      endPlayerTurn(state, rng);
      return { used: true, healed: state.player.hp - before };
    });
  }

  function descend(state) {
    if (state.gameOver) return { descended: false, reason: 'gameOver' };
    if (state.grid[state.player.y][state.player.x] !== TILE.STAIRS) {
      return { descended: false, reason: 'notOnStairs' };
    }
    return withRng(state, function (rng) {
      state.depth += 1;
      state.victory = false;
      var dungeon = generateDungeon({ width: state.width, height: state.height, rng: rng });
      state.grid = dungeon.grid; state.rooms = dungeon.rooms; state.stairs = dungeon.stairs;
      state.player.x = dungeon.start.x; state.player.y = dungeon.start.y;
      state.explored = new Set();
      populateLevel(state, rng);
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 4);
      log(state, 'Você desce para o andar ' + state.depth + '. Os inimigos ficam mais fortes...', 'system');
      state.turn += 1;
      computeVisible(state);
      return { descended: true, depth: state.depth };
    });
  }

  /* ---------------- Save / load (plain JSON) ---------------- */

  function serializeGame(state) {
    return {
      version: SAVE_VERSION,
      seed: state.seed, rngState: state.rngState,
      depth: state.depth, turn: state.turn, kills: state.kills,
      gameOver: state.gameOver, victory: state.victory,
      width: state.width, height: state.height,
      grid: state.grid, rooms: state.rooms, stairs: state.stairs,
      player: Object.assign({}, state.player),
      inventory: state.inventory.map(function (s) { return Object.assign({}, s); }),
      enemies: state.enemies.map(function (e) { return Object.assign({}, e); }),
      items: state.items.map(function (it) { return Object.assign({}, it); }),
      log: state.log.slice(-30),
      explored: Array.from(state.explored)
    };
  }

  function deserializeGame(data) {
    if (!data || typeof data !== 'object') throw new Error('Save inválido: não é um objeto.');
    if (data.version !== SAVE_VERSION) throw new Error('Save inválido: versão ' + data.version + ' não suportada.');
    if (!Array.isArray(data.grid) || !data.grid.length || !Array.isArray(data.grid[0])) {
      throw new Error('Save inválido: grade ausente.');
    }
    if (!data.player || typeof data.player.hp !== 'number' || typeof data.player.x !== 'number') {
      throw new Error('Save inválido: jogador ausente.');
    }
    var state = {
      version: SAVE_VERSION,
      seed: String(data.seed || 'neon-dungeon'), rngState: data.rngState >>> 0,
      depth: data.depth || 1, turn: data.turn || 0, kills: data.kills || 0,
      gameOver: !!data.gameOver, victory: !!data.victory,
      width: data.width || data.grid[0].length, height: data.height || data.grid.length,
      grid: data.grid, rooms: data.rooms || [], stairs: data.stairs,
      player: Object.assign({}, data.player),
      inventory: (data.inventory || []).map(function (s) { return Object.assign({}, s); }),
      enemies: (data.enemies || []).map(function (e) { return Object.assign({}, e); }),
      items: (data.items || []).map(function (it) { return Object.assign({}, it); }),
      log: data.log || [],
      visible: new Set(), explored: new Set(data.explored || [])
    };
    computeVisible(state);
    return state;
  }

  var api = {
    TILE: TILE, SAVE_VERSION: SAVE_VERSION, VIEW_RADIUS: VIEW_RADIUS,
    ENEMY_TYPES: ENEMY_TYPES, ITEM_TYPES: ITEM_TYPES,
    hashSeed: hashSeed, createRng: createRng,
    generateDungeon: generateDungeon, findPath: findPath,
    hasLineOfSight: hasLineOfSight, computeVisible: computeVisible,
    isWalkable: isWalkable, inBounds: inBounds,
    createGame: createGame, movePlayer: movePlayer, waitTurn: waitTurn,
    useItem: useItem, descend: descend,
    calculateDamage: calculateDamage, xpForLevel: xpForLevel, gainXp: gainXp,
    calculateScore: calculateScore, enemyAt: enemyAt, itemAt: itemAt,
    serializeGame: serializeGame, deserializeGame: deserializeGame
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.NeonDungeon = api;
})(typeof window !== 'undefined' ? window : globalThis);
