# 038 — Guia da Liza na tela real

**Status:** Approved · **Origem:** pedido do Thiago (25/dez/2026): trocar as miniaturas do onboarding por um guia na tela de verdade, com a Liza explicando como fazer as principais ações pela primeira vez.
**Depende de:** 037 (glossário de ações e regras de uso simples).
**Fora de escopo:** schema, server actions, o assistente de IA (a Liza do guia é a personagem, com textos fixos; funciona com a bolha desligada, que é o padrão fora da demo).
**Segunda rodada (26/dez/2026):** guias do jovem, da coordenação e do auxiliar, e medição de uso.

## Decisões

1. **O wizard fica só com o que coleta dado** (consentimento, foto, trajetória, termo). O passo "O que você pode fazer aqui" sai para mentor DPP, coordenação, auxiliar e jovem; só a especialista sem DPP segue com ele.
2. **Dois formatos, um para cada lugar:**
   - **Guia na página** (`GuiaLiza`): escurece a tela, deixa um recorte em volta do elemento real e a Liza fala num balão ao lado. O elemento continua clicável: tocar nele faz a ação de verdade.
   - **Fala no formulário** (`DicaLiza`): faixa no topo do próprio modal ou passo, com a Liza e uma ou duas frases. Nunca há recorte por cima de modal: o véu do guia ficaria fora da área de foco do Dialog, e tocar nele fecharia o formulário.
3. **Quem vê:** só quem ainda não fez aquela ação, medido por dado que a página já carrega (nenhum encontro marcado, nenhum registro, nenhum pedido). Mentor com histórico não vê nada sozinho. Todo mundo pode pedir de novo em Ajuda.
4. **Memória no aparelho** (`localStorage`, por pessoa), como as falas da Liza. Como a régua principal é o dado real, trocar de aparelho não reabre guia de ação já feita. Na demo a memória é da aba (`sessionStorage`).
5. **No máximo um guia de página por sessão**, e nunca por cima de modal aberto, de link profundo (`#âncora`) ou de tela de erro.

## Guias do mentor

| Guia | Formato | Onde | Quando abre sozinho |
|---|---|---|---|
| `inicio` | página, até 4 paradas | `/` | logo após o wizard, ou sem nenhum encontro realizado |
| `dupla` | página, até 4 paradas | `/duplas/[id]` | primeira visita, dupla com até 1 encontro realizado |
| `agendar` | fala no formulário | modal de agendar | nenhum encontro marcado por ela ainda |
| `registrar` | fala no formulário, uma por passo | `/duplas/[id]/registrar/[encontroId]` | nenhum registro ainda |
| `apoio` | fala no formulário | modal de pedir apoio | nenhum pedido ainda |
| `horarios` | fala no formulário | `/perfil#horarios` | especialista sem horário aberto |

Paradas usam `data-guia="<nome>"` no elemento real, nunca texto ou classe. Alvo ausente ou invisível: a parada é pulada; se nenhuma sobrar, o guia não abre e não conta como visto.

## Guias do jovem

| Guia | Formato | Onde | Quando abre sozinho |
|---|---|---|---|
| `jovem-inicio` | página, até 4 paradas (próximo encontro, para fazer, ajuda, onde rever) | `/jovem` | logo após o wizard, ou sem encontro realizado |
| `jovem-agenda` | página, até 3 paradas (marcar, remarcar, o que espera resposta) | `/jovem/agenda` | sem encontro realizado |
| `jovem-agendar` | fala no formulário | seletor de dia e hora | nenhum encontro ainda |
| `jovem-avaliar` | fala no formulário | diálogo de avaliação | nenhuma avaliação enviada |
| `jovem-ajuda` | fala no formulário | diálogo de pedir ajuda | nenhum pedido ainda |

O "Me mostra" do `jovem-agendar` nunca aponta o botão que marca direto a data sugerida: aponta o que abre o seletor.

## Guias da coordenação e do auxiliar

| Guia | Formato | Onde | Quando abre sozinho |
|---|---|---|---|
| `equipe-inicio` | página, até 4 paradas (lista do dia, ficha, onde rever) | `/` | só logo após o wizard |
| `equipe-dupla` | página, 1 parada (toque na dupla) | `/` | nunca, só a pedido |
| `equipe-apoio` | página, 1 parada (toque em Abrir apoio; avisa que o campo abre em Nota interna) | `/` | nunca, só a pedido |

O painel não traz dado que diga se a pessoa da equipe já fez algo, então quem já usava o app não vê nada sozinho. O auxiliar lê "suas duplas": ele não vê pedidos de especialista nem duplas fora do escopo.

Na Ajuda, os itens cujo alvo mora no início (`/`) seguem o papel principal: quem é da equipe e também mentor não vê os do mentor que apontam para lá.

## Medição

Ação `dialog` (a RPC filtra por lista fechada), superfície `guia_liza`, meta `{ guia, ev, passo, n, de, origem }` e mais nada.

- `ev`: `abriu` uma vez por abertura; `passo` em cada parada a partir da 2ª; `concluiu` ao terminar a última; `pulou` ao sair antes. Nunca os dois.
- `n`/`de`: posição a partir de 1 entre as paradas presentes naquela abertura. `origem`: `auto` ou `pedido`.
- Nas falas, a abertura vale pela vida do formulário: `concluiu` é o "Entendi" no último passo ou a ação concluída; fechar antes é `pulou`.
- O "porta" (balão que aponta o botão antes do formulário) não emite: quem conta é a fala que ele abre.
- A demonstração não envia; a prova é por teste (`tests/guia-liza.test.ts`, `tests/guia-liza-medicao.test.tsx`).

## Voz

Primeira pessoa, frase curta, uma ideia por parada, com o nome do jovem quando houver. Diz **o que acontece** ao tocar e **quem fica sabendo**. Até 140 caracteres por parada. Sem travessão, sem jargão, sem "clique" (use "toque"). Só afirma o que o produto faz: conferir no código antes de escrever ("o jovem recebe um aviso" só se recebe).

## Aceite

- "Pular" sempre visível, com alvo de 44px; Esc fecha; fechar não pede confirmação.
- Teclado e leitor de tela: o balão recebe foco, tem nome acessível e "1 de 3" lido; ao sair, o foco volta ao elemento.
- O alvo rola para dentro da tela, livre do header e da nav; o balão nunca o cobre, em 360, 390 e 1440, com fonte grande.
- Girar o aparelho, abrir teclado ou mudar o conteúdo reposiciona o recorte.
- `prefers-reduced-motion` respeitado pelo guard global.
- Balão da bolha da Liza e avisos automáticos ficam quietos enquanto o guia está aberto: nunca duas Lizas falando.
- Nenhum guia abre sozinho para a persona madura da demo; `?guia=<id>` abre qualquer um a pedido.
- Testes: régua pura em `tests/guia-liza.test.ts`; eventos em `tests/guia-liza-medicao.test.tsx`; e2e na demo cobrindo abrir, avançar pelo elemento real, pular e rever.
