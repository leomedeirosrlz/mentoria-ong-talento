# Plano — Campanha “Deixa em dia”

**Spec:** `specs/031-campanha-deixa-em-dia/spec.md` · **Status:** Approved — aprovada pelo Thiago em 03/12/2026

> Plano técnico e de verificação. Não cria migration, não aplica DDL e não autoriza push/deploy. O detalhe de dados está em `data-model.md`; contratos em `contracts/`; execução em `tasks.md`.

## Resumo técnico

1. Criar uma superfície de destaques reutilizável: `HomeDestaques` server-side resolve curadoria/deduplicação; `BannerCarousel` client cuida de gesto, teclado, pausa e indicador.
2. Criar domínio puro da campanha para trilhas, pontos, requisitos binários, `S0`, hábito, regularização e texto acessível; UI usa **derivado agora ∪ ledger** porque o tick é diário.
3. Persistir apenas campanha/participante, ledger monotônico de pontos, regularização explícita e entrega; regularização é overlay próprio, nunca registro falso nem `cobertura`.
4. Isolar `/campanha` e `/jovem/campanha`; o 3D é lazy e pode ser desligado sem derrubar a campanha.

## Contexto técnico do repo

- Next.js 16 App Router · React 19 · TypeScript strict · Tailwind v4 · Base UI · Phosphor.
- Supabase com RLS; leitura server-side em `queries*.ts`; escrita em actions `{ ok }`/`{ error }`; validação compartilhada em `src/lib/escritas.ts`.
- Domínio puro em `src/lib/ciclo.ts` e vizinhos; demo replica RLS em TypeScript.
- Um único cron `/api/jobs/tick`, diário; jobs são idempotentes.
- Baseline já verde no HEAD `5bb448d9` conforme brief: 531 e2e passed. Não rodar a suíte baseline novamente para esta entrega de spec.

## Constitution Check

| Artigo | Como este plano cumpre | Evidência |
|---|---|---|
| A1 SLC | Cada fatia entrega fluxo completo: destaques, campanha, regularização, página, painel e operação; sem placeholder. | `tasks.md` por fase; critérios SC da spec |
| A2 RLS | Matriz papel×operação abaixo; escritas sensíveis só por RPC `security definer`; casos negados e2e. | `data-model.md`, `contracts/campanha-rpcs.md`, checklist RLS |
| A3 escritas/domínio | Regra em lib pura; actions não lançam; job consolida ledger idempotente. | testes unitários e `jobs-campanha` nas tasks |
| A4 rota pública | Nenhuma rota pública nova; `/campanha` e `/jovem/campanha` autenticadas; `/demo` segue exceção pública já existente. | testes de middleware/proxy e demo |
| A5 LGPD | Jovem menor considerado; texto livre limitado; sem endereço; inventário e retenção são tasks explícitas. | `checklists/rls-lgpd.md`, `tasks.md` |
| A6 UI | Tailwind/kit, copy pt-BR sem travessão, status textual, teclado/foco/reduced motion. | critérios da spec + e2e visual |
| A7 demo | Demo cobre mentor, especialista, híbrido/sem dupla e jovem; mutação bloqueada. | tasks de paridade e specs demo |
| A8 gates | DoD completo + e2e app/demo + schema-contract quando migration do lead existir. | `tasks.md` fase final |
| A9 migrations | Nenhuma migration criada por agente. `data-model.md` é proposta textual; lead numera/escreve/aplica. | nota explícita no data-model |
| A10 spec | Mudança multi-superfície e schema/RLS coberta por este pacote antes de código. | este pacote `specs/031-*` |

Nenhuma violação consciente planejada. Se o spike exigir Embla, CSP adicional ou alteração de autoplay, registrar desvio antes da implementação.

## Arquitetura da mudança (paths reais propostos)

```text
src/lib/campanha/                    # domínio puro: trilhas, pontos, S0, requisitos
src/lib/destaques.ts                 # curadoria/dedupe dos cards
src/components/destaques/            # HomeDestaques, BannerCarousel, CartaoDestaque
src/components/campanha/             # card, checklist, progresso, modal/detalhe
src/app/(app)/(home)/page.tsx        # slot mentor/staff
src/components/mentor-home.tsx       # recebe slot de destaques
src/app/(jovem)/jovem/page.tsx       # slot entre ProximoEncontro e JovemParaFazer
src/app/(app)/campanha/              # página adulto/staff
src/app/(app)/campanha/anistia/      # fluxo de regularização por dupla
src/app/(jovem)/jovem/campanha/      # página do jovem
src/lib/queries-campanha.ts          # leitura server-side
src/lib/actions-campanha.ts          # regularização, feedback, entrega via RPC
src/lib/jobs-campanha.ts             # consolidação diária e travas
src/lib/demo/                        # dataset e réplica de escopo
tests/campanha*.test.ts              # domínio
tests/ciclo-anistia.test.ts          # overlay/semáforo
tests/e2e/demo/destaques.spec.ts     # carrossel/homes
tests/e2e/demo/campanha*.spec.ts     # página/fallback/demo
tests/e2e/app/campanha*.spec.ts      # permitido/negado e escritas reais
supabase/migrations/                 # somente lead, fora desta entrega
docs/lgpd/inventario-dados.md        # atualização quando migration for aprovada
docs/regression-map.md               # linhas novas de invariantes
```

## Dados e migrations

O overlay SQL da migration do lead precisa reescrever pelo menos `processar_lembretes_registro`, `plano_propor`, `plano_aplicar_passo`/`sessao` e `plano_ciclo`; `rematch_dupla` depende de C15. Detalhes em `data-model.md`.

A matriz F0.3 canônica está em `Shared/realiza-banner-brindes-recon-adendo-leitores-testes.md` e deve ser baseline do overlay. Ela cobre funis TS, SQL/RPCs, jobs, Liza, demo e testes frágeis. Divergências novas encontradas na implementação voltam ao lead antes de expandir escopo.

Nenhum arquivo de migration é criado nesta fase. Proposta em `data-model.md` cobre:

- `campanhas` — configuração, janela, flags e versão de regra;
- `campanha_participantes` — trilha, `S0`, conquistas, exceção e entrega;
- `campanha_pontos` — ledger append-only por chave única;
- `campanha_anistias` — regularização explícita e anulação auditada;
- funções/RPCs de recorte e escrita sensível;
- whitelist de telemetria.

Ordem proposta quando o lead aprovar:

1. revisar schema real e matriz de permissões;
2. escrever migration nova com número livre;
3. aplicar no Supabase efêmero/local;
4. regenerar `database.types.ts` pelo processo oficial;
5. rodar schema-contract/e2e;
6. staging somente com autorização e produção só na janela de release.

Retroativo: participantes e `S0` nascem por job do D0. Nada é retroescrito em `encontros`/`registros`.

Rollback: `ativa=false` esconde superfícies; anulação de anistia desfaz overlay; pontos monotônicos permanecem e a copy operacional explica; anulação após trava não reescreve a trava automaticamente e exige tratamento operacional; erro de schema exige migration nova.

## Autorização (matriz papel × operação)

| Operação | coordenação | supervisor | mentor da dupla | mentor_especialista | mentorado | anon |
|---|---|---|---|---|---|---|
| Ler campos públicos da campanha | ✓ | ✓ | ✓ | ✓ | ✓ | ❌ |
| Ler a própria linha de participante | — | — | ✓ | ✓ | ✓ | ❌ |
| Ler todas as linhas/pontos | ✓ | pendente C11: no máximo duplas supervisionadas, sem texto | — | — | — | ❌ |
| Ler o próprio ledger | — | — | ✓ | ✓ | ✓ | ❌ |
| Registrar regularização da própria dupla | ✓ | — | ✓ | — | — | ❌ |
| Ler texto da regularização | ✓ | — | ✓ autor | — | — | ❌ |
| Ler números cobertos pelo overlay | ✓ | ✓ | ✓ | ✓ se vê a dupla | ✓ própria dupla | ❌ |
| Contestar regularização em janela de revisão, sem depender dos demais requisitos | ✓ | — | — | — | — | ❌ |
| Registrar desfecho de contestação | ✓ | — | — | — | — | ❌ |
| Anular regularização | ✓ | — | — | — | — | ❌ |
| Registrar entrega | ✓ | — | — | — | — | ❌ |
| Conceder exceção auditada | ✓ default C04 | — | — | — | — | ❌ |
| Enviar feedback final | — | — | ✓ | ✓ | ✓ | ❌ |
| Ler painel operacional completo | ✓ | pendente C11 | — | — | — | ❌ |

Toda célula de escrita permitida e negada precisa de caso e2e. Nunca conceder grant direto de escrita a cliente nas tabelas sensíveis.

## Superfícies e rotas

- `/campanha` adulto/staff autenticada; `/jovem/campanha` no shell do jovem.
- `/campanha/anistia/[duplaId]` autenticada, acesso mentor da dupla/coordenação.
- Nenhuma entrada nova em `isPublic`; verificar `src/proxy.ts`/middleware para rotas autenticadas.
- `/demo` precisa de paridade, sem mutação.
- CSP global não muda. Se o spike 3D exigir exceção, restringir às rotas da campanha, com evidência `curl -I` e coletor de violação.

## Paridade demo

- Dataset deve representar: mentor com pendências, mentor em dia, pontos altos sem termo, especialista, mentor sem dupla, híbrido e jovem com/sem encontro avaliável.
- `DEMO_MSG` em regularização, feedback, entrega e exceção.
- O overlay da anistia deve produzir o mesmo veredito no app e na demo.
- Não usar service role em contexto de jovem.

## Testes

- **Unit/domínio:** trilhas, tetos calculados, `S0`, marcos de regularização, hábito/caps, monotonicidade, união derivado ∪ ledger, requisitos binários.
- **Overlay:** `devidosDaDupla`, paridade com `saudadeDaDupla` e `jornadaDaDupla`, estado `regularizado_anistia`, anulação, instrumentos não quitados.
- **Jobs:** D0 uma vez, repetição idempotente, edição/remoção posterior não remove pontos, fora da janela não credita.
- **Componente/carrossel:** 1 card sem controles, teclado APG, pausa, reduced motion, sem scroll vertical sequestrado.
- **E2E demo:** slots, dedupe, `/campanha`, fallback sem WebGL, jovem, CLS e ausência de 3D nas homes.
- **E2E app:** permitido e negado por papel, regularização, anulação, entrega, exceção e feedback.
- **Schema:** somente depois da migration do lead; `pnpm schema:check` contra ambiente autorizado.

## Observabilidade e erro

- Eventos whitelistados: carrossel visto/trocado, clique no próximo passo, página aberta, 3D carregado/fallback com motivo técnico, conquista travada, entrega registrada.
- Nenhum texto livre nem PII no payload; jovem segue default agregado/mínimo.
- Erros de RPC aparecem inline em pt-BR; actions retornam `{ ok }` ou `{ error }`.
- Estados vazios explicam campanha encerrada, inelegível, flag desligada e sem dados sem prometer ação futura inexistente.

## Rollout

1. Aprovação desta spec pelo lead/Thiago.
2. Spikes descartáveis de carrossel e 3D; decisões registradas.
3. Migration escrita/aplicada pelo lead no ambiente efêmero/local.
4. Domínio e overlay com fixtures/demo.
5. Destaques e card da campanha.
6. Fluxo de regularização e painel da coordenação.
7. Página dedicada, fallback e viewer conforme go/no-go.
8. QA, gates e release na janela autorizada; D0 somente depois do release.

## Complexidade e desvios

| Violação | Por que | Alternativa simples rejeitada |
|---|---|---|
| Nenhuma planejada | O desenho segue constituição e regras do repo | — |

## Decisões técnicas pendentes de spike/revisão, sem bloquear aprovação da spec

1. Snap nativo × Embla se o spike reprovar iOS.
2. PBR Neutral × AgX após comparação com amostra real.
3. KTX2 × WebP e GLB embutido × arquivos externos.
4. Exceção de CSP por rota, se estritamente necessária.
5. Escolha operacional do feedback final: link manual nominado ou resposta autenticada; fallback dedicado só com aprovação.
