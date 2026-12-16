# Plano: motor de destaques da retrospectiva agregada

**Spec:** `specs/034-retrospectiva-motor-de-destaques/spec.md` · **Status:** Draft

## Resumo técnico

- Um estágio puro (`src/lib/retrospectiva-destaques.ts`) entra em `montarSequenciaDaEdicao`, antes do roteiro. Ele lê a `RetroCarga`, que a RLS do leitor já entrega (`dados.inicioTurma`, `dados.conversas`, `minutosEmDupla`). Para cada capítulo, ele acrescenta os momentos `horas`, `assuntos` e `persona` e marca `capa.inicioTurma`.
- O roteiro recebe `horas` e `tema` vazios quando o fato já tem tela. É a regra "um fato, uma tela".
- As telas novas (`horas`, `assuntos`, `persona`) entram em `agruparCenasEmTelas`. A história pessoal (`historiasPessoais`) soma as horas com o escopo honesto (`horasDaEdicao`), junta os assuntos das duplas de mentoria e escolhe um apelido.
- O apelido por modelo usa o encanamento de copy que já existe (`montarCopyDosCapitulos` → `processarCopyRetrospectiva` → `copyPorCapitulo` persistido), roda só no lote e volta à leitura viva só a partir da versão publicada.
- Não se cria tabela, RPC, rota, segunda engine de copy nem segundo player. As cenas reaproveitam os componentes do player individual por props estreitas.

## Constitution Check

| Artigo | Como este plano cumpre | Evidência |
|---|---|---|
| A1 SLC | Cada destaque tem limiar. Abaixo dele, não há tela. Sem placeholder. | `retrospectiva-destaques.test.ts` |
| A2 RLS | Sem leitura nova. Tudo vem da carga sob a sessão do leitor. | `retrospectiva-carga.ts` sem mudança de query |
| A3 domínio | O motor é puro. A soma de horas e as regras de escolha ficam em `src/lib`. | testes de domínio |
| A4 rota pública | Não se aplica. | |
| A5 LGPD | Apelido: só ids de categoria e contagens. Resumo das notas (US6): notas do próprio mentor, higienizadas, autorizado pelo Thiago; só o resumo validado e revisado é gravado. | testes sobre a string do prompt e sobre a montagem |
| A6 UI | Kit e Tailwind/CSS modules já usados no player. Copy sem travessão. Botões com foco gerenciado. | eslint + testes de render |
| A7 demo | As fixtures passam pelas mesmas funções da produção. | `fixtures-demo.ts` |
| A8 gates | tsc, eslint, vitest e guard. | DoD |
| A9 migrations | Nenhuma. | |
| A10 spec | Esta pasta. | |

## Arquitetura da mudança

```text
src/lib/retrospectiva-momentos.ts        # tipos horas, assuntos, persona; capa.inicioTurma
src/lib/retrospectiva-destaques.ts       # motor: limiares, aplicar na edição, horasDaEdicao
src/lib/retrospectiva-edicao-cenas.ts    # estágio no montarSequenciaDaEdicao + dedup no roteiro
src/lib/retrospectiva-roteiro.ts         # destaques não mudam a escolha do fecho
src/lib/retrospectiva-agregada-telas.ts  # telas novas, perguntas, durações, cartão.horas
src/lib/retrospectiva-individual.ts      # soma, junção e escolha na história pessoal
src/lib/retrospectiva-apelido-ia.ts      # apelido por modelo (lote, flag)
src/lib/retrospectiva-edicao-agregada.ts # reaplicação viva do apelido e do resumo publicados
src/lib/retrospectiva-notas-ia.ts        # resumo das notas do mentor: prompt, validador e aplicador (puro)
src/lib/retrospectiva-notas-ia-server.ts # flag, chamada ao modelo e leitura das notas (só o lote)
src/components/retrospectiva/*           # cenas reaproveitadas, cartaz de horas, modo leitura
```

## Dados e migrations

Nenhuma. Os momentos novos viajam em `montagem_cenas.sequencia` (jsonb). A leitura viva recalcula a partir da carga.

O motor não cria migration. A branch depende da 0255 (fila e publicação) e leva o aviso por e-mail, que pede uma migration nova do lead. Pendências e SQL sugerido em `docs/pendencias-release-retrospectiva.md`.

## Autorização

Sem operação nova. A coordenação continua revisando pela fila existente.

## Paridade demo

`obterCenasAgregadasDemo` ganha turma, minutos por capítulo e temas que já classificam. A jovem vê o apelido; o mentor com duas duplas, não.

## Testes

- **Unit:**
  - motor (crescimento 1, 3 e 14; sem duração; especialista; turma);
  - soma de horas;
  - história (ordem, junção, apelido);
  - cartaz de horas;
  - cenas com `parado`;
  - apelido por modelo com o provedor mockado.
- **Regressão:** a fala de horas e tema da Liza sai quando há tela (testes de carga, dry-run e roteiro atualizados).

## Rollout

1. Código e testes.
2. Preview na 3099, com autorização.
3. PR.
4. A flag `RETROSPECTIVA_APELIDO_IA` fica desligada até a coordenação testar o lote em staging.
   - Para ligar: a flag `=1` e um provedor configurado. O lote só persiste com `RETROSPECTIVA_LOTE_PERSISTIR=1` e `confirm=1`.
   - Cada pessoa pode esperar até 2,5 s pelo modelo. Reduza o `limite` do lote ao ligar.
   - O `fontes_hash` não inclui o apelido. Uma edição já gerada só ganha o apelido do modelo quando as fontes mudam ou quando a revisão rejeita o rascunho e ele é gerado de novo.

5. A flag `RETROSPECTIVA_NOTAS_IA` também fica desligada por padrão e exige provedor configurado.
   - Com ela, o job lê as notas de cada mentor sob a sessão efêmera dele (`carregarNotasPessoaReal`) e chama o modelo uma vez por dupla, com até 12 s de prazo. Reduza o `limite` do lote ao ligar.
   - O `fontes_hash` ganha as duplas que receberam resumo. Ligar a flag depois de um rascunho só de regra abre uma versão nova na fila; rodar de novo com o mesmo conjunto é no-op, então o texto que a coordenação revisou não muda sozinho.

## Resumo das notas do mentor (US6)

- **Entrada:** por encontro realizado com nota escrita, tema, reflexões, observações e o detalhe do próximo passo "outro". Cada nota é aparada em 600 caracteres; nomes da dupla, e-mails, telefones, links e números longos viram marcadores. No máximo os 24 encontros mais recentes.
- **Saída:** JSON com de dois a cinco `{numero, titulo, resumo}`. O validador descarta item com número fora do prompt, repetido, título acima de 40 ou resumo acima de 170 caracteres, nome, contato, número longo, travessão, aspas, emoji, primeira pessoa do leitor ou assunto sensível. Com menos de dois válidos, nada.
- **Onde fica:** um momento `registros` com `origem: "resumo-notas"` no rascunho, no lugar dos trechos. A tela pergunta "Das suas anotações, o que ficou de cada conversa?" e mostra título, encontro e resumo, sem aspas. A fala da Liza muda para "Você anotou o que ouviu. Resumi os momentos que mais marcaram." Na capa com primeiro dia, o rodapé não repete essa fala: mostra a distância entre o início da turma e a primeira conversa.
- **Leitura viva:** `resumosDaMontagemPublicada` lê só a versão publicada e devolve o resumo por dupla; `cargaComRegistrosResumidos` o coloca antes da montagem da sequência.

## Validação da copy do apelido

O apelido é um nome curto criado sobre o assunto dominante, e as palavras dele não vêm do fato. Por isso, `validarCenaRetro` não exige âncora de vocabulário (`termosSemAncora`) na cena `perfil` com fato `persona:<id>`. O resto da validação continua valendo: número inventado, data, inferência vedada, vazamento interno e forma. A forma é de até três palavras de letras, com hífen permitido, em até 24 caracteres. Qualquer outra cena segue ancorada.

O raw do lote só traz o apelido. Então o dry-run processa só a cena `perfil` (`cenaIds: ["perfil"]`), e as outras cenas não viram omissões.

## Complexidade e desvios

| Violação | Por que | Alternativa simples rejeitada |
|---|---|---|
| A pergunta do apelido nomeia a dupla, contra a regra das perguntas. | O apelido é da dupla, não da pessoa. | Pergunta sem "dupla": perde o sentido que o Thiago pediu. |
