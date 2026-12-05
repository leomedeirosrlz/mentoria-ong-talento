# Research — T002: matriz F0.3 → task, dono e teste

**Spec:** `specs/031-campanha-deixa-em-dia/spec.md` · **Fonte:** `/home/thiago/OpenBot/Shared/realiza-031-execucao-plan.md`, Anexo A · **Data:** 03/12/2026

Transcrição documental aprovada da matriz F0.3. Este arquivo não altera regra de produto, não cria decisão nova e não substitui `spec.md`, `plan.md` ou `tasks.md`.

## Matriz F0.3

| Linha do adendo F0.3 | Task | Onda | Dono | Teste |
|---|---|---|---|---|
| `saudadeDaDupla` (central) | T013a | 1 | implementer | `tests/ciclo-anistia.test.ts`, `tests/ciclo-semaforo.test.ts` |
| `jornadaDaDupla` + estado novo | T013a, T033 | 1–2 | implementer + uiux | `ciclo-anistia`, `tests/estado-encontro.test.ts` |
| `montarPlanoEmDia` (`plano-em-dia.ts:203`) | T013a | 1 | implementer | `src/lib/plano-em-dia.test.ts`, `tests/plano-em-dia.test.ts`, `tests/plano-overlay.test.ts` |
| Limbo/pendência (`agenda-minha.ts:299,312,327`) | T013a | 1 | implementer | `tests/agenda-minha.test.ts` |
| `alvoAgendamento`/`encontroEsperado`/`defasadosVencidos` | T013a | 1 | implementer | `ciclo-anistia` |
| `passosCobertosCandidatos` + `registro-contexto.ts` (guarda negativa) | T013a | 1 | implementer | `tests/ciclo-cobertura.test.ts`, `tests/registro-sessao.test.ts` + caso novo |
| `agenda-coordenacao.ts` (pendência, fila, badges, síntese, recorte; `pulsoDoRecorte` fica fora) | T013b | 2 | implementer | `tests/agenda-coordenacao.test.ts` |
| `agenda-auxiliar.ts` | T013b | 2 | implementer | `tests/agenda-auxiliar.test.ts` |
| `painel-dia.ts` | T013b | 2 | implementer | `tests/painel-dia.test.ts` |
| `registros.ts` (`panoramaRegistros`, revisar linha a linha) | T013b | 2 | implementer | teste novo de panorama |
| `sua-semana.ts` (`precisaDeVoce`) | T013b | 2 | implementer | unit novo |
| `actions-plano.ts` | T013b | 2 | implementer | `src/lib/plano2-auditoria.test.ts` + caso |
| `acao-lembrete.ts` | T034 | 2 | implementer | unit novo |
| `dupla-resumo.ts` + hash | T034, T066 | 2 | implementer | `tests/dupla-resumo.test.ts` |
| `estado-encontro.ts` | T033 | 2 | implementer + uiux | `tests/estado-encontro.test.ts` |
| `relatorios/{dados,operacional,digest,contexto}.ts` | T035 | 2 | implementer | `tests/relatorios-operacional.test.ts`, `tests/digest-semanal.test.ts` + fixtures |
| Export CSV (`api/export/route.ts:934-978`) | T035 | 2 | implementer | `tests/export-route.test.ts`, `tests/relatorios-csv.test.ts` |
| `jobs.ts` (snapshots; o histórico não se reescreve) | T066 | 2 | implementer | `tests/saude-snapshots.test.ts` + caso |
| `agenda-calendario.tsx`, `encontro-row.tsx`, `agenda-por-mentorado.tsx`, ficha `duplas/[id]/page.tsx` | T033 | 2 | implementer + uiux | e2e demo `agenda-*`, `duplas` |
| Agenda do jovem `(jovem)/jovem/agenda/page.tsx` | T013b, T050 | 2–3 | implementer + uiux | e2e demo de agenda do jovem |
| `mentor-home.tsx` e home do jovem (copy) | herda central; rótulo via frente C | 3 | C pluga | `destaques`, `campanha` |
| `pendencias-jovem.ts` (encontro sem desfecho) | T013b, **depois de T062** | 3 | implementer | `tests/pendencias-jovem.test.ts` |
| Liza: `ia/queries.ts` (`IA_SAUDE_SELECT`) + tools listadas no adendo §3.3 | T034 (dados após T006/T007) | 3 | implementer | `tests/ia-tools.test.ts`, `tests/ia-allowlist.test.ts` |
| Demo `ia.ts`, `queries.ts`, `data.ts` | T014 | 3 | implementer (dono do demo na Onda 3) | `tests/demo-datas.test.ts` + paridade app × demo |
| SQL: `processar_lembretes_registro`, `plano_propor`, `plano_aplicar_passo`/`sessao`, `plano_ciclo`, `rematch_dupla` | T061 | 2–3 | lead | `tests/campanha-anistia-sql.spec.ts` (permitido/negado + invariantes) |
| SQL sem overlay: `dupla_encerramento_auto`, `marcar_aconteceu_mentorado`, `plano_responder`, `jovem_plano`, cobertura/avaliação | T061 (não tocar) | — | lead | invariantes atuais verdes |
| Testes frágeis (adendo §7.1) | T062, T063 | 2 | front-hydrogen-1 (com T020) | os próprios specs + asserts novos das lacunas §7.3 |
| Gestos do jovem (adendo §4) | T049, T052 | 1–3 | worker | `tests/campanha-*` (crédito na primeira detecção; o ledger é a prova) |
| Feedback final (adendo §5) | T052 | 2–3 | worker | unit + e2e app |
| Plantão (adendo §6) | T018: só como aviso | 1 | front-hydrogen-1 | `tests/destaques.test.ts` |

## Divergências a levar ao lead

- `tasks.md` tem a task guarda-chuva T013, mas não explicita as subdivisões operacionais T013a/T013b/T013c usadas no Anexo A. A transcrição preserva a nomenclatura do plano de execução; o lead decide se quer refletir essas subdivisões em `tasks.md` ou mantê-las apenas como recorte de execução.
