# Tasks — Campanha “Deixa em dia”

**Spec:** `specs/031-campanha-deixa-em-dia/spec.md` · **Plano:** `specs/031-campanha-deixa-em-dia/plan.md`
**Formato:** `- [ ] TNNN [P?] [US?] Descrição — path — verificação`

> Nenhuma task autoriza migration por agente. Toda task de schema é do lead. Não rodar novamente a suíte baseline já verde no HEAD `5bb448d9`; gates novos rodam por fatia.

## Fase 0 — Governança, recon e spikes

- [x] T001 Aprovação da spec 031 pelo lead/Thiago — `specs/031-campanha-deixa-em-dia/*` — revisão humana com Constitution Check sem violação.
- [ ] T002 [P] Incorporar a matriz F0.3 canônica do adendo — TS, SQL/views/RPCs, jobs, Liza, demo e testes — `plan.md`/implementação usam o adendo como baseline; divergência nova volta ao lead.
- [ ] T003 [P] Spike descartável carrossel nativo/enhancer — branch/rota de laboratório descartável — checklist go/no-go com iPhone/Android, long task, CLS, teclado, leitor de tela, pausa e reduced motion.
- [ ] T004 [P] Spike descartável estúdio 3D/CPO86 — branch/rota de laboratório descartável — checklist go/no-go de CSP, fallback, KTX2/Meshopt, memória, perda de contexto, pôster × primeiro frame.
- [ ] T005 Instalar/verificar ferramentas de asset autorizadas — documento de pesquisa/notas da spec ou relatório de spike — saída de `blender --version`, `gltf-transform --version`, `ktx/toktx --version` conforme binário real.

## Fase 1 — Contrato de dados, alçada do lead

- [ ] T006 Migrations efetivas da campanha — `supabase/migrations/0250_campanha_deixa_em_dia.sql` + `supabase/migrations/0251_campanha_overlay_anistia.sql` — existem e estão aplicadas nos ambientes autorizados; resta revisão humana de schema real, RLS, grants, funções, índices, guards, owners, bootstrap/ativação por RPCs, lock matrix, enforcement SQL da C05 e ordem.
- [ ] T007 Regenerar tipos — `src/lib/database.types.ts` — processo oficial + `pnpm schema:check` no ambiente autorizado.
- [ ] T008 Inventário LGPD e retenção — `docs/lgpd/inventario-dados.md`, `docs/lgpd/politica-retencao.md` — revisão humana cobrindo participantes, ledger, regularização, feedback, entrega, telemetria e prazos de purga.
- [ ] T009 Whitelist de telemetria — migration do lead + `src/lib/produto-eventos*` — testes de ações aceitas/rejeitadas, sem PII/texto livre.

## Fase 2 — Fundação de domínio e overlay

- [ ] T010 [US2] Domínio puro da campanha — `src/lib/campanha/*` — `pnpm test tests/campanha*` cobrindo trilhas, tetos calculados, pontos, requisitos binários, texto acessível e união derivado ∪ ledger.
- [ ] T011 [US2] Simulação de personas — `tests/campanha-simulacao.test.ts` — reproduzir personas do advisor e critérios `S0=0`, marcos, caps, monotonicidade e “pontos altos sem kit”.
- [ ] T012 [US3] Helper `devidosDaDupla` — `src/lib/ciclo.ts` — testes de paridade com `saudadeDaDupla` e `jornadaDaDupla`, incluindo distinção atraso × pendência/limbo.
- [ ] T013 [US3] Overlay da regularização — `src/lib/ciclo.ts` + leitores mapeados em T002 — `tests/ciclo-anistia.test.ts` cobrindo sem anistia, viva, anulada, passo pós-D0, instrumentos e avaliação do jovem.
- [ ] T014 [US3] Espelho demo do overlay — `src/lib/demo/*` — teste de paridade app/demo.
- [ ] T015 [P] Linha nova de invariantes — `docs/regression-map.md` — cobertura da regularização, overlay e pontos monotônicos.

## Fase 3 — Destaques editoriais

- [ ] T016 [US1] Curadoria/dedupe pura — `src/lib/destaques.ts` — `tests/destaques.test.ts` cobrindo 0/1/5+ cards, termo absorvido, documentos consolidados, urgente primeiro e itens estruturais fora.
- [ ] T017 [US1] `BannerCarousel` + `CartaoDestaque` — `src/components/destaques/*` — testes de componente/teclado/pausa/reduced motion; 1 card sem controles.
- [ ] T018 [US1] Adaptadores de termo, disponibilidade, documentos e avisos — `src/components/destaques/*` — mesmo nome acessível/destino; plantão só pode aparecer como conteúdo editorial de aviso, sem tipo dedicado nem CTA novo.
- [ ] T019 [US1] Integração mentor/staff — `src/app/(app)/(home)/page.tsx`, `src/components/mentor-home.tsx` — e2e/demo sem banner solto duplicado e CLS < 0,01.
- [ ] T020 [US1] Integração jovem — `src/app/(jovem)/jovem/page.tsx` — `ProximoEncontro` acima, `PedirAjudaLinha` fora, grade deduplicada.
- [ ] T021 [US1] Integração coordenação/supervisão — `src/components/dashboard-coordenacao.tsx`, `src/app/(app)/(home)/page.tsx` — slot operacional sem campanha pessoal para papel puro.
- [ ] T022 [US1] E2E destaques — `tests/e2e/demo/destaques.spec.ts` — mobile 375×667 e desktop 1440×900, ordem, CLS, controles e reduced motion.
- [ ] T023 [US1] Regression guard de Liza/FAB — `tests/e2e/demo/liza-posicao.spec.ts` — verde sem trocar seletor.

## Fase 4 — Dados, jobs e card da campanha

- [ ] T024 [US2] Queries server — `src/lib/queries-campanha.ts` — leitura por papel com `React.cache`; sem service role em contexto de jovem; `npx tsc --noEmit`.
- [ ] T025 [US2] Actions da campanha — `src/lib/actions-campanha.ts`, `src/lib/escritas.ts` — retorno `{ ok }`/`{ error }`, validação compartilhada.
- [ ] T026 [US2] Job `campanha_d0` — `src/lib/jobs-campanha.ts`, registro no tick — `tests/jobs-campanha.test.ts` prova execução uma vez, congelamento, snapshot excluindo coberturas já aprovadas e nenhuma escrita fora das RPCs de configuração.
- [ ] T027 [US2] Job `campanha_creditos` — `src/lib/jobs-campanha.ts`, tick — repetição idempotente, edição/remoção posterior não remove pontos, fora da janela não credita; crédito recorrente só quando agendado ≥24h antes e registrado ≤24h depois em `America/Sao_Paulo`; cutoff único capturado antes da primeira leitura, batches determinísticos por `profile_id`, fail-fast sem skip por participante e consolidação registrada só após rodada completa.
- [ ] T028 [US2] Card âncora mentor/staff — `src/components/campanha/*` + slot de destaques — critérios de progresso, requisitos, copy calma e ausência de ranking/cadeado.
- [ ] T029 [US4] Card da campanha do jovem — `src/components/campanha/*` + home do jovem — flag `superficies.jovem`; sem dependência de mentor/responsável.
- [ ] T030 [US2] Telemetria de interação — `src/lib/produto-eventos*` + componentes — payload whitelistado sem PII.

## Fase 5 — Regularização do período

- [ ] T031 [US3] Fluxo `/campanha/anistia/[duplaId]` — `src/app/(app)/campanha/anistia/*` — duas etapas no padrão de wizard, contagem exata e confirmação.
- [ ] T032 [US3] Action/RPC de registro — `src/lib/actions-campanha.ts` + RPC do lead — e2e permitido, idempotente e papel negado.
- [ ] T033 [US3] Estados visuais de regularizado — componentes de dupla/semáforo/jornada conforme T002 — “regularizado por resumo”, nunca como encontro realizado.
- [ ] T034 [US3] Lembretes e Liza não cobram item regularizado — arquivos mapeados por T002 — testes dedicados.
- [ ] T035 [US3] Relatórios e exportação CSV separam realizado, plano e regularizado — `src/lib/relatorios/*`, `src/app/api/export/route.ts` — testes de agregação/leitura e CSV com representação separada.
- [ ] T036 [US3] Espera e máquina de contestação de 72h — domínio + job + painel — testes de clock fixo: antes de 72h não trava, silêncio após 72h trava, contestação pendente impede, rejeição mantém a âncora original, espera aberta dentro da janela pode vencer depois do fim sem novos pontos, regularização no dia 1 com demais requisitos no dia 10 aceita contestação entre dias 1 e 4, trava na primeira consolidação após o dia 10 sem contestação e recusa contestação no dia 10.

## Fase 6 — Painel da coordenação e operação

- [ ] T037 [US5] Painel `/campanha` operacional ou seção protegida definida pelo lead — `src/app/(app)/campanha/*` — lista participantes, trilha, pontos, kits, datas e estado de entrega.
- [ ] T038 [US5] Registrar entrega — action + RPC — e2e coordenação permitido; mentor/jovem/anon negados.
- [ ] T039 [US5] Regularizações e sinais de cuidado — painel — 3 estados separados e sinais de conversa 1:1 sem punição automática; lista regularizações em janela de revisão desde o envio, com tempo restante até `âncora + 72h`, mesmo com demais requisitos pendentes; teste de painel/e2e confirma listagem, contagem regressiva e separação de contestações pendentes.
- [ ] T040 [US5] Exceção auditada — action + RPC — motivo/autor visíveis à coordenação; papel negado testado.
- [ ] T041 [US5] LGPD da operação — painel e queries — sem endereço, sem PII excessiva, texto de anistia fora do alcance do jovem.

## Fase 7 — Página dedicada e estúdio 3D

- [ ] T042 [US6] `/campanha` sem 3D — `src/app/(app)/campanha/*` — requisitos, progresso, pontos, checklist, popover e entrega; e2e demo.
- [ ] T043 [US6] `/jovem/campanha` sem 3D — `src/app/(jovem)/jovem/campanha/*` — linguagem do jovem, trilha 70/60 e redirect/404 por flag; e2e demo.
- [ ] T044 [US6] Assets/pôsteres/cutouts — pipeline de assets documentado — validação visual e de direitos; não usar foto de catálogo sem permissão.
- [ ] T045 [US6] Viewer `three` isolado — `src/components/campanha/3d/*` ou path aprovado no spike — lazy, render on demand, API pequena, dispose.
- [ ] T046 [US6] Tiering/fallback — `src/lib/campanha/tiering.ts` + viewer — testes sem WebGL, saveData, contexto perdido e escolha manual.
- [ ] T047 [US6] Guardas de CSP/3D — `next.config.ts` se necessário + `tests/e2e/demo/campanha-3d.spec.ts` — homes sem `window.__THREE__`/GLB; CSP global intacta.
- [ ] T048 [US6] A11y do viewer — componentes 3D — botões de ângulo/zoom, alternativa textual, teclado e reduced motion.

## Fase 8 — Jovem, feedback e fechamento

- [ ] T049 [US4] Trilha do jovem no domínio — `src/lib/campanha/*` — 70/60, participação condicional, avaliação pontua envio, responsável nunca bloqueia.
- [ ] T050 [US4] Estado visual neutro de período regularizado — superfícies do jovem — sem culpa/conquista falsa; validação uiux.
- [ ] T051 [US4] Correção ou fallback do primeiro login do termo do jovem — fluxo de documentos — e2e do caminho do card até o termo.
- [ ] T052 [US2] Feedback final — link manual nominado ou resposta autenticada em `formulario_respostas`; RPC `campanha_feedback_enviar` só como fallback aprovado — teste idempotente, identidade do participante e sem texto livre.
- [ ] T053 [US4] Revisão jurídica/copy do incentivo ao termo do jovem — copy final + evidência de aprovação — bloqueante para go-live do jovem.

## Fase 9 — Paridade, endurecimento e release

- [ ] T054 [P] Paridade demo completa — `src/lib/demo/*` + specs demo — personas/estados da spec e mutações `DEMO_MSG`.
- [ ] T055 [P] E2E app de papéis permitidos/negados — `tests/e2e/app/campanha*.spec.ts` — cobre matriz do plano.
- [ ] T056 [P] Revisão independente de RLS/LGPD/anistia — checklists em `specs/031-campanha-deixa-em-dia/checklists/` — revisor humano marca todos os itens.
- [ ] T057 QA em aparelho real — relatório/screens/vídeos — iPhone e Android médio; carrossel e 3D/fallback.
- [ ] T058 DoD completo — comandos de `plan.md` — saída colada no PR; e2e local conforme `docs/convencoes/ci-e2e.md`.
- [ ] T059 Runbook do D0 — documento operacional ou seção do PR — migration em staging, validação, release, sequência exclusiva `campanha_configurar` com `ativa=false`/`superficies={"equipe":true,"jovem":true,"estudio3d":true}` → `campanha_kits_estoque_definir(...,40)` → job `campanha_d0` → conferência de `S0` e participantes com 2+ duplas → `campanha_ativar`; sem INSERT/UPDATE direto; exceção tardia escala ao lead.
- [ ] T060 Encerramento da campanha — job final/flags/retenção — estado pós-campanha sem novos incentivos e purga conforme retenção aprovada.

## Fase 10 — Emendas da revisão independente

- [ ] T061 Overlay SQL existente, alçada do lead — `processar_lembretes_registro`, `plano_propor`, `plano_aplicar_passo`/`sessao`, `plano_ciclo`, decisão `rematch_dupla` — migration do lead + teste dedicado `tests/campanha-anistia-sql.spec.ts` ou equivalente com permitido/negado e invariantes.
- [ ] T062 Adaptar testes frágeis do F0.3 — `tests/e2e/app/jovem.spec.ts`, `tests/e2e/app/jovem-onboarding.spec.ts`, `tests/e2e/demo/chamados.spec.ts`, `tests/e2e/app/avaliacao.spec.ts`, `tests/e2e/demo/notificacoes.spec.ts`, `tests/e2e/demo/disponibilidade-matriz.spec.ts` e demais testes do adendo §7 — preservar nomes acessíveis/destinos, filtrar `termo`/`aviso` promovidos de `JovemParaFazer` só na Home e tratar empty-state.
- [ ] T063 Card de aviso navegável — adaptador de aviso/`AvisosSection` — abrir seção já expandida ou preservar âncora/id navegável sem depender de `#avisos` fechado; e2e demo.
- [ ] T064 Contestação e desfecho de kit em 72h — action/RPC/painel — e2e coordenação permitido; participante/supervisor/anon negados; autor+motivo persistidos; contestação única por participante × campanha e não sobrescrita; trava bloqueada enquanto pendente; desfecho `rejeitada` mantém a âncora original e `procedente` é gravado atomicamente pela anulação.
- [ ] T065 Anulação administrativa de regularização — action/RPC/painel — e2e permitido/negado; overlay some, pontos monotônicos permanecem, motivo/autor auditados; anulação com contestação pendente grava desfecho `procedente` atomicamente; após trava não reescreve `kit_completo_em`, marca revisão/ajuste e bloqueia entrega; reenvio comum após anulação é negado.
- [ ] T066 Revisão da semântica de snapshots históricos — jobs/resumos/relatórios — snapshots antigos não reescritos; novos aplicam overlay; teste de regressão.

## Fase 11 — Delta de fechamento v2 antes de C3/C5

- [ ] T067 Conferir R7/rematch pós-D0 no domínio — `src/lib/campanha/*`, com SQL já existente em `0250` — cobertura pré-D0 afeta snapshot; pós-D0 só overlay operacional e regra 16/12 de jovem participante; nunca altera `S0`, estoque, participação, entrega ou kit adulto.
- [ ] T068 Implementar bootstrap/ativação auditados — RPCs `campanha_configurar`, `campanha_kits_estoque_definir`, `campanha_ativar`, `campanha_desativar`, `campanha_superficies_definir` + `campanha_config_eventos` — teste SQL cobre sequência completa sem INSERT/UPDATE direto, ativação antes do D0 negada e kill switch sem apagar fatos.
- [ ] T069 Implementar prova transacional de consolidação/liberação — `campanha_consolidacao_registrar`, travas com cutoff e `campanha_entrega_liberar` — teste SQL cobre cutoff único, token posterior falhando, rodada incompleta sem consolidação, espera aberta, contestação pendente, desfecho/mutação posterior e entrega bloqueada.
- [ ] T070 Aplicar lock matrix canônica — todas as RPCs mutadoras/liberação — mutações que alteram pré-condição seguram `campanhas FOR SHARE`, consolidação/liberação `FOR UPDATE`, ordem global sem inversão; teste permanente com sessões concorrentes reais: liberação × trava, entrega × estoque, anulação × trava, revogação × trava e duas entregas no pool de 40.
- [ ] T071 Enforcement SQL da C05 — `registrar_produto_eventos` + `campanha_produto_evento_server` — mentorado autenticado gravando `campanha_*` resulta em zero linha mesmo forçando beacon; papel real e whitelist validados no servidor.
- [ ] T072 Implementar helpers de rematch/cobertura — `campanha_rematch_numeros_kit`, `campanha_participante_tem_regularizacao_viva`, aprovação/revogação comum — teste SQL cobre linhagem, ciclo, fato real posterior, revogação automática/manual pelo mesmo caminho e bloqueio transacional de entrega pendente.
- [ ] T073 Validar `rematch_dupla` já corrigido na migration existente `0251` — mapa transacional de `sessao_id`, cópia de coberturas reais, sem copiar anistia/texto/estoque de campanha e com overlay operacional usando `anistia_numeros_cobertos`.
- [ ] T074 Conferir vocabulário do ledger, owners/guards e C11 — migration + teste SQL permanente — `origem in ('derivado','excecao')`, UPDATE/DELETE direto negado, escrita fora de RPC definer negada, owners de funções/views iguais aos do ambiente e supervisão limitada a números/estado neutro de dupla supervisionada, sem painel/texto/motivo/autor/escrita.

## Dependências

1. T001 bloqueia implementação de produto; T002 informa T013/T034/T035.
2. T006–T009 são do lead e bloqueiam dados reais, mas não impedem domínio/UI com fixtures/demo.
3. T010–T015 precedem card, fluxo de regularização e painel.
4. T016–T023 podem rodar em paralelo com domínio.
5. 3D depende de go/no-go T004 e não bloqueia lançamento com pôsteres.
6. Go-live do jovem depende de C03/C06 e T053; a ativação inicial aprovada já liga `jovem` e `estudio3d`, mas qualquer incidente operacional é mitigado por `campanha_superficies_definir`/kill switch.
7. T067–T074 são pré-condições documentais/SQL para C3b/C4/C5 contra dados reais; C3 pode preparar harness sem migration própria.
