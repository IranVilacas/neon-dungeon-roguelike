# Neon Dungeon — Roguelike

[Português](#português) · [English](#english)

---

## Português

Roguelike por turno jogável no navegador, feito com **HTML, CSS e JavaScript puros — zero dependências**. Cada partida gera uma masmorra procedural nova (ou reproduzível, com seed): explore salas e corredores no escuro, lute encostando nos inimigos, pegue poções e equipamentos, suba de nível, encontre a escada e desça o mais fundo que conseguir. A cada 5 andares, uma **Sentinela Neon** guarda a escada.

### Como jogar

Abra o `index.html` no navegador — funciona direto do arquivo, sem servidor. Se preferir servir localmente:

```bash
npm start          # python3 -m http.server 8000
# depois abra http://localhost:8000
```

| Ação | Teclas / gesto |
|---|---|
| Mover / atacar (encostar no inimigo) | `WASD`, setas, botões na tela ou deslizar o dedo |
| Usar poção | `Q` ou botão **Usar poção** |
| Descer a escada (`>`) | `Enter` ou `>` sobre a escada, ou botão **Descer** |
| Esperar um turno | `.` ou `Espaço` |
| Salvar / carregar | Botões **Salvar** / **Carregar** (localStorage do navegador) |
| Nova partida com seed | Digite uma seed e clique **Novo jogo** — mesma seed, mesma dungeon |

Símbolos: `@` você · `s g k w B S` inimigos · `!` poção · `*` elixir · `/` lâmina (+1 ATQ) · `[` égide (+1 DEF) · `$` moedas · `>` escada.

### Recursos

- **Dungeon procedural** com salas e corredores conectados (escada sempre alcançável), gerada por RNG com seed (mulberry32) — partidas reproduzíveis e compartilháveis pela seed.
- **Combate por turno** estilo *bump attack*, com dano variável, críticos (10%, ×1,5), defesa e barra de vida dos inimigos.
- **Inimigos com IA**: perseguem você por pathfinding BFS quando enxergam você; vagam pelo mapa quando não enxergam. Tipos novos conforme o andar e chefe a cada 5 andares, com escalonamento de atributos por profundidade.
- **Progressão**: XP, níveis (vida máxima, ATQ e DEF sobem), moedas, pontuação final.
- **Inventário**: poções empilháveis, poção maior e elixir de vigor; equipamentos aplicam bônus permanentes ao pegar.
- **Campo de visão** com linha de visada (paredes bloqueiam) e memória do mapa explorado.
- **Save local** em `localStorage`, com validação de versão e de formato ao carregar.
- **Responsivo e acessível**: D-pad e swipe no celular, foco visível, `aria-label`s, registro de eventos.
- **Lógica pura e testável**: todas as regras vivem em `src/game-core.js`, sem DOM; a camada de tela (`src/main.js`) só desenha e repassa entrada. Testes com o runner nativo do Node, sem instalar nada.

### Testes

```bash
npm test       # node --test  (requer Node >= 18)
npm run check  # verificação de sintaxe dos arquivos JS
```

A suíte cobre: determinismo do RNG e da geração, conectividade da dungeon em 40 seeds, movimento e colisão, combate e críticos, IA e pathfinding, poções e loot, level up, descida de andar, chefe do andar 5, campo de visão, save/load (round-trip e saves corrompidos) e uma simulação de partida de até 300 turnos.

### Estrutura

```
neon-dungeon-roguelike/
├── index.html              # página do jogo
├── src/
│   ├── game-core.js        # regras puras (geração, combate, IA, save) — testável
│   ├── main.js             # canvas, HUD, teclado/toque, localStorage
│   └── styles.css          # tema neon, layout responsivo
├── tests/
│   └── game-core.test.js   # testes com node --test
├── docs/
│   ├── GAME_DESIGN.md      # regras, inimigos, itens e balanceamento
│   └── ARCHITECTURE.md     # decisões técnicas e como estender
└── .github/workflows/ci.yml
```

Detalhes em [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) e [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Licença

MIT — veja [LICENSE](LICENSE). Arte e código originais, sem assets de terceiros.

---

## English

A turn-based roguelike playable in the browser, built with **plain HTML, CSS and JavaScript — zero dependencies**. Every run generates a new procedural dungeon (or a reproducible one, via seed): explore rooms and corridors in the dark, fight by bumping into enemies, grab potions and gear, level up, find the stairs and descend as deep as you can. Every 5 floors, a **Neon Sentinel** guards the stairs.

### How to play

Open `index.html` in your browser — it works straight from the file, no server needed. Or serve it locally:

```bash
npm start          # python3 -m http.server 8000
# then open http://localhost:8000
```

| Action | Keys / gesture |
|---|---|
| Move / attack (bump into an enemy) | `WASD`, arrow keys, on-screen buttons or swipe |
| Use a potion | `Q` or the **Usar poção** button |
| Descend the stairs (`>`) | `Enter` or `>` while on the stairs, or the **Descer** button |
| Wait a turn | `.` or `Space` |
| Save / load | **Salvar** / **Carregar** buttons (browser localStorage) |
| New game with a seed | Type a seed and click **Novo jogo** — same seed, same dungeon |

Symbols: `@` you · `s g k w B S` enemies · `!` potion · `*` elixir · `/` blade (+1 ATK) · `[` aegis (+1 DEF) · `$` coins · `>` stairs.

### Features

- **Procedural dungeon** of connected rooms and corridors (stairs always reachable), generated by a seeded RNG (mulberry32) — reproducible, shareable runs.
- **Turn-based bump combat** with damage variance, critical hits (10%, ×1.5), defense and enemy health bars.
- **Enemy AI**: BFS pathfinding pursuit when they can see you, wandering otherwise. New enemy types unlock with depth, a boss every 5 floors, and stats scale with depth.
- **Progression**: XP, levels (max HP, ATK and DEF go up), coins, final score.
- **Inventory**: stackable potions, greater potion and vigor elixir; gear grants permanent bonuses on pickup.
- **Field of view** with line of sight (walls block it) and explored-map memory.
- **Local save** in `localStorage`, with version and shape validation on load.
- **Responsive and accessible**: D-pad and swipe on mobile, visible focus, aria labels, event log.
- **Pure, testable logic**: all rules live in `src/game-core.js` with no DOM access; the UI layer (`src/main.js`) only renders and forwards input. Tests use Node's built-in runner — nothing to install.

### Tests

```bash
npm test       # node --test  (requires Node >= 18)
npm run check  # syntax check for the JS files
```

The suite covers RNG and generation determinism, dungeon connectivity across 40 seeds, movement and collision, combat and crits, AI and pathfinding, potions and loot, leveling, descending, the floor-5 boss, field of view, save/load (round-trip and corrupt saves) and a simulated run of up to 300 turns.

### License

MIT — see [LICENSE](LICENSE). Original code and art, no third-party assets.
