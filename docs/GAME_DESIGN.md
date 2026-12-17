# Neon Dungeon — Design do jogo

## Objetivo

Descer o maior número de andares possível. Cada andar tem uma escada (`>`)
em algum lugar do mapa; ficar sobre ela e pressionar `Enter` desce para o
próximo andar (e recupera 4 de vida). A partida termina quando a vida chega
a zero; a pontuação final combina moedas, inimigos derrotados, profundidade
e nível: `moedas + abates×10 + (andar−1)×100 + nível×50`.

## Turnos

O jogo é estritamente por turno: nada se move até você agir. Mover, atacar,
usar item e esperar consomem um turno — depois da sua ação, todos os
inimigos agem. Esbarrar numa parede **não** consome turno.

## Combate

- Ataque é por contato (*bump attack*): mover-se na direção de um inimigo ataca.
- Dano = `máx(1, ATQ − DEF + variação(−1..+2))`.
- 10% de chance de crítico: dano ×1,5 (arredondado para baixo, mínimo 1).
- A mesma fórmula vale para os inimigos atacando você.

## Progressão

- XP para o próximo nível: `20 + (nível−1)×15`.
- Ao subir de nível: vida máxima +6, ATQ +1, DEF +1 em níveis pares e
  recuperação imediata de 40% da vida máxima. XP excedente é carregado
  (vários níveis de uma vez são possíveis).

## Inimigos

| Símbolo | Nome | Vida | ATQ | DEF | XP | Moedas | A partir do andar |
|---|---|---|---|---|---|---|---|
| `s` | Slime Neon | 8 | 3 | 0 | 6 | 4 | 1 |
| `g` | Goblin do Beco | 12 | 4 | 1 | 10 | 8 | 1 |
| `k` | Esqueleto | 16 | 5 | 1 | 15 | 10 | 2 |
| `w` | Espectro | 14 | 7 | 0 | 22 | 16 | 3 |
| `B` | Brutamontes | 30 | 8 | 2 | 34 | 24 | 4 |
| `S` | Sentinela Neon (chefe) | 55 | 10 | 3 | 90 | 80 | 5, 10, 15… |

Escalonamento por andar: vida, XP e moedas ×(1 + (andar−1)×0,18);
ATQ +1 a cada 2 andares; DEF +1 a cada 4 andares. Quantidade por andar:
`mín(6 + andar×2, 18)`, mais o chefe nos andares múltiplos de 5 (ele nasce
perto da escada). Inimigos nunca nascem a menos de 5 casas de distância
(Manhattan) do ponto de partida do jogador.

### IA

- Adjacente ao jogador → ataca.
- Enxerga o jogador (distância Manhattan ≤ 8 e linha de visada livre) →
  persegue pelo caminho mais curto (BFS), desviando de paredes e de outros
  inimigos; nunca pisa na casa do jogador.
- Caso contrário → 35% de chance de vagar para uma casa vizinha livre.

## Itens

| Símbolo | Item | Efeito |
|---|---|---|
| `!` | Poção de Vida | Cura 14 (inventário, empilhável) |
| `!` | Poção Maior (andar 3+) | Cura 30 (inventário) |
| `*` | Elixir de Vigor | Vida máxima +5 e cura 10 (inventário) |
| `/` | Lâmina Neon | ATQ +1 permanente ao pegar |
| `[` | Égide Neon | DEF +1 permanente ao pegar |
| `$` | Moedas | 5–15 + 2×andar moedas |

Você começa com 2 poções. Usar item consome um turno; poção não é gasta
com a vida cheia. A tecla `Q` usa a poção comum, ou a maior se a vida
estiver abaixo de 40% e você tiver uma.

## Mapa e visão

Grade 34×22. Salas retangulares (4–8 × 3–6) posicionadas sem sobreposição
e ligadas em sequência por corredores em L — isso garante que toda sala e a
escada sejam alcançáveis a partir do início. A escada fica no centro da sala
mais distante do ponto de partida.

Campo de visão: raio 6 com linha de visada de Bresenham; paredes são
visíveis, mas bloqueiam o que está atrás. Casas já vistas ficam no mapa em
tom apagado (memória), sem mostrar inimigos ou itens.

## Seeds e save

A seed define toda a aleatoriedade (geração, inimigos, itens e rolagens de
combate) via mulberry32: mesma seed + mesmas ações = mesma partida. O save
(localStorage, chave `neon-dungeon-save-v1`) guarda o estado completo,
incluindo o estado interno do RNG, então continuar um save é idêntico a não
ter parado.
