# 037 — Deslop dos fluxos do mentor

**Status:** Approved · **Origem:** pedido do Thiago (25/dez/2026): tirar a cara de IA, polir modais, formulários e superfícies escondidas, e deixar os fluxos principais do mentor usáveis por quem não tem familiaridade com tecnologia.
**Fora de escopo:** schema, RLS, server actions, prompts da Liza (`src/lib/ia/**`), retrospectiva e campanha.

## Direção

A identidade do Instituto e `docs/convencoes/conventions-ui.md` mandam. As skills de deslop servem só como lista de detecção: nenhuma troca paleta, fonte (Mitr), eyebrow documentado ou os banners no topo da home (decisão de dez/2026). Deslop aqui começa por **remover** e **renomear**, não por enfeitar.

Pessoa de referência: mentora voluntária, 58 anos, usa o celular com fonte grande, abre o app uma vez por semana e tem medo de apertar o botão errado.

## Regras de uso simples

1. **Uma ação preenchida por bloco de decisão.** O resto é `outline` ou `ghost`.
2. **O botão diz o que acontece**, com verbo e objeto. Título de modal também: "Remarcar o 4º encontro", nunca só "4º encontro".
3. **Ação só com ícone não existe** nos fluxos do mentor quando há espaço para o texto. No `⋯`, `aria-label` com o objeto.
4. **Botão desabilitado diz o motivo** ao lado, em texto. Melhor ainda: deixa clicar e aponta o campo que falta, com foco e rolagem até ele.
5. **Toque de 44px** no celular; texto que informa tem 12px ou mais; ação decisiva no desktop usa `size="lg"` (36px).
6. **O mesmo aviso aparece uma vez.** Repetição em lista vira uma frase acima da lista.
7. **Sem jargão:** nada de "semáforo", "desfecho", "vence no caminho", "projeção", "rito", "×" como separador, "enc.", "T2" em texto corrido.
8. **Mudar de tela não perde o que foi digitado**; erro fala o que houve e o que fazer.

## Glossário de ações (texto visível e nome acessível)

| Ação | Fora do contexto do encontro | Dentro da linha/card do encontro | Aposentados |
|---|---|---|---|
| Registrar | `Registrar 2º encontro` | `Registrar encontro` | "Registrar como foi", "Preencher registro", "Registrar encontro 2", "Registrar" sozinho |
| Registrar sessão (trilha especialista) | `Registrar sessão` | `Registrar sessão` | |
| Encontro que já ocorreu sem agendar | `Registrar encontro já realizado` | idem | |
| Agendar | `Agendar 7º encontro` | `Agendar encontro` | "Marcar data", "Agendar próximo encontro" |
| Remarcar | `Remarcar 4º encontro` | `Remarcar encontro` | "Remarcar 4º", "Remarcar na ficha" |
| Desmarcar | `Desmarcar encontro` | idem | |
| Não ocorreu | `Não aconteceu` | idem | |
| Falar com a coordenação | `Pedir apoio` | idem | "Preciso de ajuda" como botão |
| Abrir a dupla | `Abrir dupla` | | "Ver ficha" nas telas do mentor |
| Sair de confirmação | `Voltar` | | "Cancelar" em confirmação |
| Sair de formulário | `Cancelar` | | |

Confirmação: título em pergunta, uma frase com a consequência, botão com o verbo da consequência (`Marcar como não realizado`, `Cancelar pedido`) e `Voltar`. Nunca "Sim, ..." nem "Cancelar" ao lado de "Cancelar pedido".

## Aceite por fluxo

- **Kit:** caixa de múltipla escolha é quadrada; item de menu tem 44px no toque; popover nunca passa da tela; aviso não cobre a ação no celular; véu igual em modal e folha.
- **Início:** a pendência da semana é compreensível sem rolar o card inteiro; nenhum texto espremido por botão em 360px; legenda na ordem da barra.
- **Dupla:** cabeçalho alinhado no celular; encontro que já passou nunca aparece como "próximo" com link de chamada; o plano explica a regra uma vez.
- **Agendar, remarcar e registrar:** título e texto do modo certo; campos com o mesmo rótulo visual; erro leva ao campo.
- **Entrada e perfil:** instrução só quando se aplica; nenhuma célula sem rótulo.
- **Instrumentos, apoio e especialista:** todo pedido em aberto diz o que foi pedido e a quem.
- Conferido em 390 e 1440, claro e escuro, com modais abertos.
- Paridade: tudo funciona em `/demo`.

## Donos

Cada arquivo tem um dono por rodada; ninguém edita fora do próprio pacote. `src/components/ui/**`, `form-surface.tsx`, `globals.css` e `tests/e2e/**` são do orquestrador.
