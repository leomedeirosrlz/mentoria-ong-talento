# 038 — Guia da Liza na tela real

**Status:** Approved · **Origem:** pedido do Thiago (25/dez/2026): trocar as miniaturas do onboarding por um guia na tela de verdade, com a Liza explicando como fazer as principais ações pela primeira vez.
**Depende de:** 037 (glossário de ações e regras de uso simples).
**Fora de escopo:** schema, server actions, o assistente de IA (a Liza do guia é a personagem, com textos fixos; funciona com a bolha desligada, que é o padrão fora da demo), guia do jovem e da coordenação (o motor já nasce pronto para eles, o conteúdo vem depois).

## Decisões

1. **O wizard fica só com o que coleta dado** (consentimento, foto, trajetória, termo). O passo "O que você pode fazer aqui" sai para o mentor DPP; os outros papéis seguem com ele.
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
- Testes: régua pura em `tests/guia-liza.test.ts`; e2e na demo cobrindo abrir, avançar pelo elemento real, pular e rever.
