# Neon Dungeon — Arquitetura

## Princípio central: lógica pura, tela burra

```
index.html ──► src/main.js ──► window.NeonDungeon (src/game-core.js)
                                    ▲
tests/game-core.test.js ── require ─┘   (Node, sem DOM)
```

- **`src/game-core.js`** — todas as regras: RNG com seed, geração procedural,
  pathfinding BFS, campo de visão, combate, IA, inventário, progressão,
  serialização de save. Não toca em DOM, `localStorage` nem relógio
  (exceto gerar uma seed padrão quando nenhuma é informada). É um script
  clássico com export duplo: no navegador expõe `window.NeonDungeon`; em
  Node, `module.exports`. Isso permite abrir o jogo direto de `file://`
  (módulos ES seriam bloqueados por CORS) e testar com `node --test` sem
  bundler nem dependências.
- **`src/main.js`** — só apresentação: desenha o estado em `<canvas>`,
  atualiza o HUD, traduz teclado/toque/cliques em chamadas ao núcleo e
  persiste o save em `localStorage`.
- **`src/styles.css`** — tema neon e layout responsivo (D-pad aparece em
  telas estreitas).

## Estado do jogo

Um único objeto serializável (`state`): grade de tiles (`0` parede,
`1` chão, `2` escada), salas, escada, jogador, inventário, inimigos, itens
no chão, registro de eventos, andar/turno/abates, seed e `rngState`.
`visible`/`explored` são `Set`s em memória e viram arrays no save.

As ações (`movePlayer`, `waitTurn`, `useItem`, `descend`) mutam o estado e
devolvem um objeto de resultado (`{ moved, attacked, killed, reason, … }`),
o que torna cada regra diretamente testável sem simular a interface. Ações
inválidas (parede, sem poção, fora da escada, jogo encerrado) devolvem
`reason` e **não** consomem turno nem alteram o estado.

## Determinismo

Toda aleatoriedade passa por um mulberry32 cujo estado de 32 bits vive em
`state.rngState`. Cada ação recria o RNG a partir desse estado, usa e grava
de volta (`withRng`). Consequências: mesma seed + mesmas ações ⇒ mesma
partida; save/load no meio de uma partida não muda o futuro dela.

## Geração de dungeon

1. Sorteia salas sem sobreposição (com 1 casa de respiro) até o alvo
   (7–10) ou 300 tentativas.
2. Liga os centros das salas em sequência com corredores em L — conectividade
   total por construção, sem precisar de flood-fill corretivo.
3. Jogador nasce no centro da primeira sala; a escada vai para o centro da
   sala mais distante (Manhattan).
4. Inimigos e itens ocupam casas de chão livres, longe do jogador e fora
   da escada; o chefe (andares múltiplos de 5) nasce perto da escada.

## Save

`serializeGame(state)` → objeto JSON puro (com `version`);
`deserializeGame(data)` valida versão, grade e jogador e lança `Error` com
mensagem clara para saves corrompidos — a UI mostra o erro em vez de
quebrar. A chave no navegador é `neon-dungeon-save-v1`.

## Testes e CI

`npm test` roda `node --test` (Node ≥ 18, zero instalação). A suíte
cobre determinismo, conectividade em 40 seeds, combate/críticos, IA e
pathfinding, inventário/loot, progressão, chefe, FOV, save/load e uma
simulação de partida de até 300 turnos com invariantes checadas a cada
passo. O workflow `.github/workflows/ci.yml` roda sintaxe + testes em
Node 20 e 22 a cada push/PR.

## Como estender

- **Novo inimigo**: adicione uma entrada em `ENEMY_TYPES` (símbolo, cor,
  atributos, `minDepth`) — geração, IA, HUD e escalonamento já cuidam do resto.
- **Novo item**: entrada em `ITEM_TYPES` + efeito em `pickupAtPlayer` (ao
  pegar) ou em `useItem` (se for consumível com `heal`).
- **Novo andar especial / tamanho de mapa**: `createGame({ width, height })`
  já aceita dimensões; o canvas se ajusta sozinho.
- **Regras novas**: implemente no núcleo como função pura sobre `state`,
  devolva um resultado com `reason` para os casos inválidos e cubra com
  teste antes de ligar na UI.
