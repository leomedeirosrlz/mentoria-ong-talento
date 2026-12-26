# Convenções de interface

Ler quando tocar qualquer UI. Convenção geral: **classes Tailwind direto no JSX** — não existe nem deve existir componente de tipografia. Referências vivas: `src/components/page-header.tsx` (título/meta de página) e `src/components/ui/label.tsx` (label de campo).

## Achar em 3 segundos (spec 042)

Quem abre a tela tem uma pergunta. A resposta precisa ser achada em até 3 segundos, sem ler a página. Antes de desenhar, escreva: **a pergunta, o elemento que responde, a ação e o que sai do primeiro olhar (e para onde vai)**.

- **Uma coisa domina.** Um elemento de nível 1 por tela: o número, o próximo encontro ou o nome. Se a foto da tela reduzida a 25% não mostra um vencedor, a hierarquia falhou.
- **Número grande com uma palavra**, nunca número dentro de frase: `Placar` (`src/components/ui/placar.tsx`), até quatro.
- **Item de lista: uma âncora, uma linha de apoio, um estado, uma ação.** O resto mora na ficha, no ⋯ ou em `Mais` (`src/components/ui/mais.tsx`).
- **Uma linha de filtros.** Busca, até quatro atalhos e `Filtros` para o resto.
- **O conteúdo começa na primeira dobra.** Importar, exportar e configurar vão para o ⋯.
- **Nada some do produto.** O que sai do primeiro olhar tem endereço novo, a um toque, com nome claro.
- **Estado continua escrito.** Ícone acompanha a palavra, não substitui.

## Hierarquia de texto — escala (papel → classes)

Quatro níveis e **dois pesos**: normal e `font-semibold`. `font-medium` resolve para o peso normal, porque na Mitr o 500 já lê como negrito.

- **1 · A resposta da tela (um por tela):** `text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]`. É o h1 do `PageHeader` ou, quando existe `Placar`, são os números; nesse caso o h1 vira `text-xl`. Saudação ("Olá, Marina") é nível 3, nunca a resposta.
- **2 · Título de seção ou cartão:** `text-lg font-semibold tracking-tight` (`CardTitle`). Se a seção precisa de explicação, o título está errado.
- **3 · Item e corpo:** `text-sm`, peso normal. Só a âncora do item (o nome, o evento) leva `font-semibold`, uma por item.
- **4 · Apoio:** `text-xs text-muted-foreground`, peso normal, uma linha por item. Apoio em negrito é proibido.
- **Rótulo de campo:** `text-sm` (`ui/label`). Rótulo de dado em ficha (`<dt>`): `text-xs text-muted-foreground`.
- **Eyebrow em caixa-alta:** só na nav e no cartão de próximo passo. Não use para nomear seção.
- **Micro/badge:** `text-[10px]` e `text-[11px]` só em badge, contador e micro-UI.

**Cor:** `text-foreground` é a camada primária (títulos, valores de dados, corpo). `text-muted-foreground` é a camada secundária — metadados, hints, labels e texto explicativo — **nunca** o valor principal de um dado. Não criar terceiro tom (`text-foreground/60` etc.) fora dos usos já estabelecidos. Papel por cor: lima = ação (um botão preenchido por tela, item ativo da nav, foco); amarelo (`--destaque`) = próximo passo, jornada, celebração — nunca alerta; status (`--danger` risco, `--warn` atenção, `--ok` feito, `--info` apoio, `--pausa`) sempre com rótulo de texto, nunca só cor; token de preenchimento nunca é cor de texto — texto de status usa o par `-text`, sobre o `-bg`.

**Espaçamento:** irmãos dentro de card: `gap-2`/`gap-3` ou `space-y-2`; título de item → metadado: `mt-0.5` (linha) / `mt-1` (bloco); linhas tabulares: `divide-y divide-border/60`; itens soltos: `space-y-2`; entre seções de página: `space-y-4`–`space-y-6`/`mt-4`+; `PageHeader` resolve `gap-x-4 gap-y-3` e `mt-1.5` título→meta.

**Truncate:** título de item não trunca. Metadado, legenda e linha única densa truncam — e quando o texto importa ele fica íntegro em `title`/`sr-only` ou na ficha de destino.

**Piso no celular:** abaixo de `sm`, texto que informa tem no mínimo 12px (`text-xs`); 10–11px só em badge/contador puro, micro-label de gráfico/calendário e `<dt>`. Padrão quando o desktop precisa da densidade: `text-xs sm:text-[11px]`.

**Exceções legítimas (não "consertar"):** linhas/tabelas densas usam `text-[13px]` de corpo base (lista de duplas, fila de acompanhamento, relatório canvas); forms/instrumentos usam `text-[15px]`→`sm:text-base` em perguntas e inputs `text-base`→`md:*` (anti-zoom iOS); badges/chips em `text-[10px]`–`[11px]`; células de calendário/grade com micro-labels próprios; cores semânticas (`--warn`, `--ok`, semáforo, destructive) sobrescrevem a camada de cor quando sinalizam estado.

## Padrões de interface (rodada out/2026)

Contexto e decisões em `docs/planos/dores-ux-2026-10/` (README + `_convencoes-execucao.md`).

- **Uma dupla, um desenho:** toda lista de duplas de staff usa `DuplaLinha` (`src/components/dupla-linha.tsx`) — situação + apoio, nomes (não truncam), motivo em até 2 linhas, encontros n/total, nota do mentor, UMA ação contextual + ⋯ + Ver ficha. Superfície neutra; cor só na pill/quadrados. A regra Lembrar/Chamar mora em `src/lib/acao-lembrete.ts`.
- **Uma contagem de saúde:** números de situação das duplas vêm só de `saudeDoRecorte` (`src/lib/agenda-coordenacao.ts`) e aparecem só via `SaudePrograma` (`src/components/saude-programa.tsx`) — home, /duplas, /agenda e /registros mostram os mesmos números por construção. Apoio é sobreposição (pill), nunca fatia nem tira do risco. Dupla em dia é neutra.
- **Container queries em componentes reutilizados:** componente que aparece em colunas de larguras diferentes (home 2/3, /duplas inteira) responde ao container (`@container` + `@4xl:`), não à tela (`lg:`). Colunas de grade compartilhadas entre linhas têm largura fixa nas bordas — `auto` desalinha a tabela.
- **A interface não explica a si mesma:** definição de regra de negócio vai num popover "Como calculamos" ou no onboarding do papel, nunca em parágrafo fixo ("Você vê / Você não faz", "não é falha da dupla" e afins saíram).
- **Páginas longas viram abas por URL** (`?aba=`, `Link` + `role=tablist`, setas/Home/End, rolagem horizontal no mobile): ficha da dupla (agora/encontros/instrumentos/pessoas), /materiais (jornada/instrumentos/biblioteca). Deep link `#registrar-<id>` sem `aba` cai na aba certa.
- **Copy:** sem travessão em texto exibido (inclusive strings geradas em `src/lib`), sem jargão interno ("semáforo", "eixo", "janela", "estação"), "Turma 1" por extenso em texto corrido (`turmaLonga`); siglas "T1" só em pill/chip.
- **Server component + ícones:** em arquivo sem `"use client"`, importar Phosphor de `@phosphor-icons/react/dist/ssr` — a entrada padrão usa `createContext` e quebra o `next build` ("createContext is not a function") quando um server component passa a importar o componente.
- **Contorno de card com filhos opacos:** `ring-inset` é sombra interna — pinta **abaixo** dos backgrounds dos filhos, então capa/lombada sólidas encostadas na borda cobrem o anel (defeito da estante de `/jovem/materiais`, 022). Nos cards-estante o realce de hover/`:focus-visible` é `outline-2 -outline-offset-2` (pinta por cima dos filhos e segue o `border-radius`), nunca `ring-inset`. Outros `ring-inset` sob filhos opacos guardam o mesmo defeito latente — a varredura global é follow-up.
- **Form denso nunca em modal pequeno:** form com 3+ campos ou select com 8+ itens não usa `DialogContent` `md`/`sm` — abre em `FormSurface` (`src/components/form-surface.tsx`), que resolve a superfície única por viewport: Dialog `lg`+ no desktop e Sheet de rodapé no celular, com a ação presa no pé (`footer` sticky; o `<form>` fica no corpo e o submit associa via `form={id}`). `md`/`sm` ficam pra confirmação, campo único ou escolha curta. Guardada por `tests/form-surface-convencao.test.ts`.
- **Header de card de dupla navega:** o cabeçalho/banner de um card de dupla é sempre um stretched link pra `/duplas/[id]` (`Link` `absolute inset-0` + `aria-label` nomeando o destino) — nunca texto morto. O stretch cobre só o bloco de identidade (header), não o corpo com CTAs; ações que convivem no mesmo bloco sobem com `relative` e o affordance visível ("Abrir dupla", chevron) pode ficar como redundância clicável. Precedentes: `duplas-lista.tsx`, `instrumentos-programa.tsx`, `mentor-home.tsx`.

## Botões e escolhas em relevo (rodada dez/2026)

O toque precisa ser óbvio para quem quase não usa tecnologia: tudo que aperta parece uma tecla, tudo que só informa fica plano. As receitas moram em `globals.css` (`--tecla*`, `--trilho`) e já têm versão clara e escura. Não reescreva sombra na mão.

- **Botão:** use `Button`/`buttonVariants`. Lima em relevo é a ação que fecha a tela (uma por tela); `outline` é a tecla neutra, em `bg-(--tecla-fundo)`. Nunca passe `bg-background` ou `bg-card` por `className` num botão: apaga o relevo e ele volta a parecer texto.
- **Escolher entre poucas opções:** `escolha(ativo)`, `ESCOLHA_ROTULO` ou `ESCOLHA_IRMA`, de `src/components/ui/escolha.ts`. Solta é tecla; escolhida fica tinta e afundada. Lima não marca escolha.
- **Alternar uma vista (abas, filtro de duas ou três posições):** trilho `bg-muted` com `shadow-[var(--trilho)]` e a opção ativa em `bg-(--tecla-fundo)` com `shadow-[var(--tecla)]`; quando o trilho é a navegação principal da tela, a ativa é lima com `--tecla-pilula`.
- **Aperto:** desce 2px (`active:translate-y-[2px]`) e troca para `--tecla-apertada`. Só isso; nada cresce nem brilha.
- **Alvo:** 44px no toque; `md:pointer-fine:` pode reduzir para 36px no mouse.
- **Cartão da Liza:** o selo do assunto sai do mapa por `kind` em `assistente-cards.tsx`. Cartão novo entra no mapa, responde ao container (`@sm:`) e continua a conversa por `PedirParaLiza`, sem abrir outra tela.

## Movimento

A gramática é uma só (spec 028; o kit mora em `src/components/ui/etapa.tsx`) — cada idioma tem uma camada, e animar na camada errada é bug de design:

- **Slide = navegação de etapa** (wizard, fluxo de perguntas): `Etapa` + `useTrocaDeEtapa` — translateX direcional curto (≤8px via `--dir`; +1 avança, −1 volta). Passos ficam montados sob `hidden`: inputs não-controlados seguem no FormData e no rascunho. O heading da etapa nova recebe foco pós-commit — nunca no handler, que pegaria o passo ainda escondido.
- **Crossfade = troca de estado no mesmo lugar** (form→resultado, fechado→carregando→pronto): `FadeTroca` (~180ms, sem direção). O painel entrante recebe foco — fases de espera que se resolvem sozinhas ficam de fora (`foco={fase !== "preparando"}`).
- **Cascata = revelação dentro de uma tela**: `.animate-enter` + `--i` inline (stagger 0–10). **Troca de filtro, busca ou ordenação sempre anima** — re-key no container da lista remonta as linhas e re-roda a entrada (≤300ms, fade+slide); nunca um repaint seco de tabela inteira.
- **`data-open` = overlay** (dialog, sheet, popover): o kit do componente já aplica.
- **Remount por `key` = gesto direto que troca conteúdo** (eixo da roda por seta/arraste): fade curto só de entrada — um crossfade `mode="wait"` ficaria atrás do dedo.

**Propriedades:** só `transform`, `opacity` e `background-color` animam. `transition-all` é proibido; `transition-[width|height|max-width|left|top|margin]` também — barra de progresso desenha `scaleX` com `origin-left` + `transition-transform`, nunca `width`. `will-change` só just-in-time. Marcador que segue o ponteiro 1:1 não transiciona posição (ficaria atrás do dedo). Exceções são documentadas in situ com "(spec 028)": segmentos empilhados de gráfico (`barra-segmentada`/`registros-painel`), marcador `left,top` de `sparkline`, tween `width,height` do `assistente-bolha`, `transition-[height]` do `Collapsible.Panel`.

**Reduced-motion é global:** o guard de `prefers-reduced-motion` em `globals.css` + `MotionConfig reducedMotion="user"` do layout zeram tudo — não adicionar media query por componente, `useReducedMotion` local nem desligar animação à mão.
