# Tasks: motor de destaques da retrospectiva agregada

**Spec:** `specs/034-retrospectiva-motor-de-destaques/spec.md` · **Plano:** `specs/034-retrospectiva-motor-de-destaques/plan.md`

## Fase 0: contrato

- [x] T001 Tipos de momento `horas`, `assuntos`, `persona` e `capa.inicioTurma` — `src/lib/retrospectiva-momentos.ts` — tsc
- [x] T002 Motor puro com limiares e soma de horas — `src/lib/retrospectiva-destaques.ts` — `retrospectiva-destaques.test.ts`
- [x] T003 Estágio em `montarSequenciaDaEdicao`, com um fato por tela no roteiro — `src/lib/retrospectiva-edicao-cenas.ts` — testes de carga, dry-run e cenas
- [x] T004 Telas, perguntas, durações e `cartão.horas` — `src/lib/retrospectiva-agregada-telas.ts` — `retrospectiva-ritmo.test.ts`
- [x] T005 História pessoal: soma, junção e escolha do apelido — `src/lib/retrospectiva-individual.ts` — `retrospectiva-individual.test.ts`
- [x] T006 Fixtures da demo pelas mesmas funções — `src/components/retrospectiva/fixtures-demo.ts` — testes de roteiro

## Fase 1: US1 e US5 (P1)

- [x] T007 [US1] "Oi, {nome}" da Liza antes do convite — `intro-abertura.tsx` — `retrospectiva-ritmo.test.ts` + captura
- [x] T008 [US1] Animação da turma ao primeiro encontro na capa — `cena-primeira-conversa.tsx`, `cenas-agregadas.tsx` — `tests/retrospectiva-primeiro-dia.test.tsx`
- [x] T009 [US5] "Como especialista" no mentor — telas, cena, card e cartaz — `retrospectiva-cartaz-marca.test.tsx`

## Fase 2: US2 e US3 (P1)

- [x] T010 [P] [US2] Cena de horas e modelo de cartaz — `cena-horas-agregada.tsx`, `cartaz-agregado.ts` — testes de horas e cartaz
- [x] T011 [P] [US3] Assuntos que se abrem e apelido — `cena-assuntos-agregada.tsx`, `explorar-assuntos.tsx` — `tests/retrospectiva-assuntos-agregada.test.tsx`
- [x] T012 [P] [US3] Modo leitura com horas, assuntos e apelido — `modo-linear-agregado.tsx` — mesmo teste

## Fase 3: US4 (P2)

- [x] T013 [US4] Apelido por modelo no lote, com flag — `src/lib/retrospectiva-apelido-ia.ts` — teste com provedor mockado
- [x] T014 [US4] Reaplicação viva só a partir da publicada — `src/lib/retrospectiva-edicao-agregada.ts` — teste de publicação viva

## Fase 4: polimento

- [x] T015 Mapa de regressão e índice de specs — `docs/regression-map.md`, `specs/README.md`
- [x] T016 DoD completo e varredura visual da demo (jovem, mentor e breve, em 390 e 1280)

## Fase 5: US6 (P1), bug de registros e resumo das notas

- [x] T017 [US6] Próximo passo padrão fora e "outro" com detalhe — `src/lib/retrospectiva.ts` — `retrospectiva.test.ts`
- [x] T018 [US6] Recorte do mentor sem Roda da Vida e sem atividade da lista fixa — `src/lib/retrospectiva-edicao.ts` — `retrospectiva-recorte-mentor.test.ts`
- [x] T019 [US6] Registros numa tela só, curados — `src/lib/retrospectiva-paginas.ts`, `cenas-agregadas.tsx` — `tests/retrospectiva-paginas.test.ts`
- [x] T020 [US6] Resumo das notas por modelo no lote, com flag, validador e hash própria — `src/lib/retrospectiva-notas-ia.ts`, `retrospectiva-notas-ia-server.ts`, `retrospectiva-lote.ts`, `retrospectiva-dry-run.ts`, `jobs-retrospectiva.ts` — `retrospectiva-notas-ia.test.ts`
- [x] T021 [US6] Reaplicação viva só a partir da publicada — `src/lib/retrospectiva-edicao-agregada.ts` — mesmo teste

