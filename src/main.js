/*
 * Neon Dungeon — browser UI layer.
 * All rules live in game-core.js (pure, tested in Node); this file only
 * renders state to <canvas>, forwards input and persists to localStorage.
 */
(function () {
  'use strict';
  var ND = window.NeonDungeon;
  var SAVE_KEY = 'neon-dungeon-save-v1';
  var TILE_PX = 24;

  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');
  var state = null;

  var els = {
    depth: document.getElementById('hud-depth'),
    level: document.getElementById('hud-level'),
    turn: document.getElementById('hud-turn'),
    hpText: document.getElementById('hud-hp-text'),
    hpBar: document.getElementById('hud-hp'),
    xpText: document.getElementById('hud-xp-text'),
    xpBar: document.getElementById('hud-xp'),
    atk: document.getElementById('hud-atk'),
    def: document.getElementById('hud-def'),
    gold: document.getElementById('hud-gold'),
    score: document.getElementById('hud-score'),
    inventory: document.getElementById('inventory'),
    log: document.getElementById('log'),
    seed: document.getElementById('seed'),
    saveStatus: document.getElementById('save-status'),
    overlay: document.getElementById('overlay'),
    overlayTitle: document.getElementById('overlay-title'),
    overlayText: document.getElementById('overlay-text'),
    descend: document.getElementById('btn-descend'),
    potion: document.getElementById('btn-potion')
  };

  function glyph(ch, x, y, color, size) {
    ctx.fillStyle = color;
    ctx.font = 'bold ' + (size || 17) + 'px "Consolas", "Menlo", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = color;
    ctx.shadowBlur = 9;
    ctx.fillText(ch, x * TILE_PX + TILE_PX / 2, y * TILE_PX + TILE_PX / 2 + 1);
    ctx.shadowBlur = 0;
  }

  function render() {
    canvas.width = state.width * TILE_PX;
    canvas.height = state.height * TILE_PX;
    ctx.fillStyle = '#05050f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (var y = 0; y < state.height; y++) {
      for (var x = 0; x < state.width; x++) {
        var key = x + ',' + y;
        var seen = state.visible.has(key);
        var explored = state.explored.has(key);
        if (!seen && !explored) continue;
        var tile = state.grid[y][x];
        var px = x * TILE_PX, py = y * TILE_PX;
        if (tile === ND.TILE.WALL) {
          ctx.fillStyle = seen ? '#23235c' : '#12122e';
          ctx.fillRect(px + 1, py + 1, TILE_PX - 2, TILE_PX - 2);
          ctx.strokeStyle = seen ? 'rgba(46,230,255,.35)' : 'rgba(46,230,255,.08)';
          ctx.strokeRect(px + 1.5, py + 1.5, TILE_PX - 3, TILE_PX - 3);
        } else {
          ctx.fillStyle = seen ? '#0d1230' : '#080a1c';
          ctx.fillRect(px, py, TILE_PX, TILE_PX);
          ctx.fillStyle = seen ? 'rgba(46,230,255,.16)' : 'rgba(46,230,255,.05)';
          ctx.fillRect(px + TILE_PX / 2 - 1, py + TILE_PX / 2 - 1, 2, 2);
          if (tile === ND.TILE.STAIRS && (seen || explored)) {
            glyph('>', x, y, seen ? '#2ee6ff' : '#1a6f82', 20);
          }
        }
      }
    }

    state.items.forEach(function (item) {
      if (state.visible.has(item.x + ',' + item.y)) glyph(item.glyph, item.x, item.y, item.color);
    });

    state.enemies.forEach(function (enemy) {
      if (!state.visible.has(enemy.x + ',' + enemy.y)) return;
      glyph(enemy.glyph, enemy.x, enemy.y, enemy.color, enemy.boss ? 21 : 17);
      if (enemy.hp < enemy.maxHp) { // mini health bar
        var w = TILE_PX - 6;
        ctx.fillStyle = 'rgba(255,255,255,.18)';
        ctx.fillRect(enemy.x * TILE_PX + 3, enemy.y * TILE_PX + 2, w, 3);
        ctx.fillStyle = '#ff2e88';
        ctx.fillRect(enemy.x * TILE_PX + 3, enemy.y * TILE_PX + 2, w * Math.max(0, enemy.hp / enemy.maxHp), 3);
      }
    });

    // Player with a soft halo.
    var p = state.player;
    ctx.beginPath();
    ctx.arc(p.x * TILE_PX + TILE_PX / 2, p.y * TILE_PX + TILE_PX / 2, TILE_PX * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(46,230,255,.14)';
    ctx.fill();
    glyph('@', p.x, p.y, '#ffffff', 20);

    renderHud();
  }

  function renderHud() {
    var p = state.player;
    els.depth.textContent = state.depth;
    els.level.textContent = p.level;
    els.turn.textContent = state.turn;
    els.hpText.textContent = p.hp + '/' + p.maxHp;
    els.hpBar.style.width = Math.max(0, (p.hp / p.maxHp) * 100) + '%';
    var need = ND.xpForLevel(p.level);
    els.xpText.textContent = p.xp + '/' + need;
    els.xpBar.style.width = Math.min(100, (p.xp / need) * 100) + '%';
    els.atk.textContent = p.atk;
    els.def.textContent = p.def;
    els.gold.textContent = p.gold;
    els.score.textContent = ND.calculateScore(state);

    els.inventory.innerHTML = '';
    if (!state.inventory.length) {
      var empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = 'Vazio — procure poções (!).';
      els.inventory.appendChild(empty);
    }
    state.inventory.forEach(function (slot) {
      var li = document.createElement('li');
      var name = document.createElement('span'); name.textContent = slot.name;
      var count = document.createElement('strong'); count.textContent = '× ' + slot.count;
      li.appendChild(name); li.appendChild(count);
      els.inventory.appendChild(li);
    });

    var onStairs = state.grid[p.y][p.x] === ND.TILE.STAIRS;
    els.descend.disabled = !onStairs || state.gameOver;
    var hasPotion = state.inventory.some(function (s) { return s.type === 'potion' || s.type === 'greaterPotion'; });
    els.potion.disabled = !hasPotion || state.gameOver;

    els.log.innerHTML = '';
    state.log.slice(-30).forEach(function (entry) {
      var li = document.createElement('li');
      li.className = entry.kind;
      li.textContent = entry.message;
      els.log.appendChild(li);
    });
    els.log.scrollTop = els.log.scrollHeight;

    if (state.gameOver) {
      els.overlayTitle.textContent = 'Você caiu no andar ' + state.depth;
      els.overlayText.textContent = 'Pontuação final: ' + ND.calculateScore(state) +
        ' · Nível ' + p.level + ' · ' + state.kills + ' inimigos derrotados · ' + p.gold + ' moedas.';
      els.overlay.classList.remove('hidden');
    } else {
      els.overlay.classList.add('hidden');
    }
  }

  function setStatus(msg) { els.saveStatus.textContent = msg; }

  function newGame(seed) {
    state = ND.createGame({ seed: seed || undefined });
    els.seed.value = state.seed;
    setStatus('Nova partida — seed: ' + state.seed);
    render();
  }

  function act(fn) {
    if (!state) return;
    fn();
    render();
  }

  function useBestPotion() {
    var greater = state.inventory.find(function (s) { return s.type === 'greaterPotion'; });
    var lowHp = state.player.hp <= state.player.maxHp * 0.4;
    var result = ND.useItem(state, greater && lowHp ? 'greaterPotion' : 'potion');
    if (!result.used && result.reason === 'notInInventory') ND.useItem(state, 'greaterPotion');
    if (!result.used && result.reason === 'fullHp') setStatus('Vida cheia — guarde a poção.');
  }

  document.addEventListener('keydown', function (event) {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
    var key = event.key.toLowerCase();
    var moves = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0]
    };
    if (moves[key]) {
      event.preventDefault();
      act(function () { ND.movePlayer(state, moves[key][0], moves[key][1]); });
    } else if (key === 'q') {
      act(useBestPotion);
    } else if (key === 'enter' || key === '>') {
      act(function () { ND.descend(state); });
    } else if (key === '.' || key === ' ') {
      event.preventDefault();
      act(function () { ND.waitTurn(state); });
    }
  });

  document.querySelectorAll('[data-move]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var parts = btn.getAttribute('data-move').split(',').map(Number);
      act(function () { ND.movePlayer(state, parts[0], parts[1]); });
    });
  });
  document.getElementById('btn-wait').addEventListener('click', function () {
    act(function () { ND.waitTurn(state); });
  });
  els.potion.addEventListener('click', function () { act(useBestPotion); });
  els.descend.addEventListener('click', function () { act(function () { ND.descend(state); }); });
  document.getElementById('btn-new').addEventListener('click', function () {
    newGame(els.seed.value.trim() || undefined);
  });
  document.getElementById('overlay-restart').addEventListener('click', function () { newGame(); });

  document.getElementById('btn-save').addEventListener('click', function () {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(ND.serializeGame(state)));
      setStatus('Partida salva no navegador (andar ' + state.depth + ', turno ' + state.turn + ').');
    } catch (err) { setStatus('Não foi possível salvar: ' + err.message); }
  });
  document.getElementById('btn-load').addEventListener('click', function () {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) { setStatus('Nenhum save encontrado neste navegador.'); return; }
      state = ND.deserializeGame(JSON.parse(raw));
      els.seed.value = state.seed;
      setStatus('Save carregado — andar ' + state.depth + ', turno ' + state.turn + '.');
      render();
    } catch (err) { setStatus('Save inválido: ' + err.message); }
  });
  document.getElementById('btn-clear-save').addEventListener('click', function () {
    localStorage.removeItem(SAVE_KEY);
    setStatus('Save apagado.');
  });

  // Swipe controls for touch screens.
  var touchStart = null;
  canvas.addEventListener('touchstart', function (e) {
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  canvas.addEventListener('touchend', function (e) {
    if (!touchStart) return;
    var dx = e.changedTouches[0].clientX - touchStart.x;
    var dy = e.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    act(function () {
      if (Math.abs(dx) > Math.abs(dy)) ND.movePlayer(state, dx > 0 ? 1 : -1, 0);
      else ND.movePlayer(state, 0, dy > 0 ? 1 : -1);
    });
  }, { passive: true });

  newGame();
})();
